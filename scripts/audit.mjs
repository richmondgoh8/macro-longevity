import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { byRoute, navItems, pages, pillars, routes } from "./site-map.mjs";
import { buildIndex } from "./build-search-index.mjs";
import { render as renderDecisions } from "./build-decisions.mjs";
import { render as renderAtlas } from "./build-atlas.mjs";

const read = (file) => readFileSync(file, "utf8");
const local = (file, reference) =>
  new URL(reference, `https://example.test/app/${file}`);
const cacheAssets = [
  ...read("sw.js")
    .split("const STATIC_ASSETS = [")[1]
    .split("];")[0]
    .matchAll(/['"]([^'"]+)['"]/g),
]
  .map(([, asset]) => local("index.html", asset).href)
  .filter((asset) => !asset.endsWith("/"));

const assetPath = (href) => {
  const url = new URL(href);
  assert.equal(url.origin, "https://example.test", href);
  return url.pathname.slice("/app/".length) || "index.html";
};

for (const asset of cacheAssets) {
  const file = assetPath(asset);
  assert(existsSync(file), `Missing cached asset: ${file}`);
}

// The cache identity must track the precache contents, so a returning reader is
// never served a list that no longer matches the site (AGENTS.md §5).
const staticAssets = [
  ...read("sw.js")
    .split("const STATIC_ASSETS = [")[1]
    .split("];")[0]
    .matchAll(/'([^']+)'|"([^"]+)"/g),
].map(([, single, double]) => (single ?? double).trim());
// The identity has to change when a precached file's contents change, not just
// when the list changes: editing a page otherwise left installed readers on the
// old copy, because the cache name stayed the same. "./" maps to index.html.
const assetContents = staticAssets
  .map((asset) => {
    const file = asset.split("?")[0].replace(/^\.\//u, "");
    if (file === "" || file.endsWith("/")) return "";
    try {
      return read(file);
    } catch {
      return "";
    }
  })
  .join("\n");
const assetDigest = createHash("sha256")
  .update(JSON.stringify(staticAssets))
  .update(assetContents)
  .digest("hex")
  .slice(0, 6);
const cacheName = read("sw.js").match(/const CACHE_NAME = `\$\{CACHE_PREFIX\}([^`]+)`/u)?.[1];
assert(cacheName, "sw.js: CACHE_NAME must derive from CACHE_PREFIX");
assert.match(
  cacheName,
  new RegExp(`^v\\d+-${assetDigest}$`, "u"),
  `sw.js: STATIC_ASSETS changed without bumping CACHE_NAME. Expected vN-${assetDigest}`,
);

const navLabels = [...navItems.map(({ label }) => label), "Chapters"];

for (const route of routes) {
  const page = byRoute.get(route);
  const html = read(route);
  assert.match(html, /rel="canonical"/, route);
  assert.match(html, /rel="manifest"/, route);
  assert.match(html, /script-src 'self';/u, route);
  assert.doesNotMatch(html, /\son\w+="|<script>/iu, route);
  assert.equal([...html.matchAll(/<h1\b/g)].length, 1, route);
  const levels = [...html.matchAll(/<h([1234])\b/g)].map(([, level]) => Number(level));
  levels.reduce((previous, level) => {
    assert(
      level <= previous + 1,
      `${route}: heading level jumps from h${previous} to h${level}`,
    );
    return level;
  }, levels[0]);

  const nav = html.match(/<nav class="site-nav"[^>]*>(.*?)<\/nav>/s)?.[1] || "";
  assert(nav, `${route}: missing primary nav`);
  assert.deepEqual(
    [...nav.matchAll(/<span>([^<]+)<\/span>/g)].map(([, label]) => label),
    navLabels,
    route,
  );
  // The Atlas is a standalone reference, so it lives in the chapter sheet
  // rather than taking one of the five primary pillar slots.
  const navCurrent = [...nav.matchAll(/aria-current="page"/g)].length;
  if (page.kind === "atlas") {
    assert.equal(navCurrent, 0, `${route}: the Atlas must not claim a pillar nav slot`);
    assert.match(
      html,
      /class="chapter-atlas"[^>]*aria-current="location"/,
      `${route}: chapter sheet must mark the Atlas current`,
    );
  } else {
    assert.equal(navCurrent, 1, `${route}: primary nav needs one aria-current`);
    const activeLabel = nav.match(/aria-current="page"[^>]*>.*?<span>([^<]+)<\/span>/s)?.[1];
    assert.equal(
      activeLabel,
      page.pillar ? pillars.find(({ id }) => id === page.pillar).label : "Overview",
      route,
    );
  }

  const subnav = html.match(/<nav class="subpillar-nav"[^>]*>(.*?)<\/nav>/s)?.[1];
  if (page.pillar && page.sub) {
    assert(subnav, `${route}: missing subpillar-nav`);
    assert.equal(
      [...subnav.matchAll(/aria-current="page"/g)].length,
      1,
      `${route}: subpillar-nav needs one active pill`,
    );
    const pillar = pillars.find(({ id }) => id === page.pillar);
    assert.match(subnav, /class="subpillar-back"/, `${route}: missing back link`);
    assert.deepEqual(
      [...subnav.matchAll(/>([^<>]+)<\/a>/g)].map(([, label]) => label.trim()),
      [`← ${pillar.label} overview`, ...pillar.subs.map(({ label }) => label)],
      route,
    );
  } else {
    assert.equal(
      subnav,
      undefined,
      `${route}: subpillar-nav should only appear on sub-pillar pages`,
    );
  }

  const sectionNav = html.match(/<nav class="section-nav"[^>]*>(.*?)<\/nav>/s)?.[1] || "";
  assert(sectionNav, `${route}: missing section-nav`);
  for (const [, href] of sectionNav.matchAll(/href="([^"]+)"/g)) {
    assert(href.startsWith("#"), `${route}: section-nav must only link in-page (${href})`);
    assert(
      html.includes(`id="${href.slice(1)}"`),
      `${route}: section-nav target missing for ${href}`,
    );
  }

  for (const [, reference] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(?:https:|tel:|mailto:)/.test(reference)) continue;
    if (reference.startsWith("#")) {
      assert(
        html.includes(`id="${reference.slice(1)}"`),
        `${route}: missing anchor target ${reference}`,
      );
      continue;
    }
    const url = local(route, reference);
    const file = assetPath(url.href);
    assert(existsSync(file), `${route}: broken link ${reference}`);
    if (reference.includes(".html") || reference.endsWith("/")) {
      if (url.hash) {
        assert(
          read(file).includes(`id="${url.hash.slice(1)}"`),
          `${route}: missing anchor ${url.hash} in ${file}`,
        );
      }
    } else {
      assert(
        cacheAssets.includes(url.href),
        `${route}: cache is missing ${reference}`,
      );
    }
  }
}

for (const route of routes) {
  const pathname = route === "index.html" ? "" : route;
  assert(
    read("sitemap.xml").includes(
      `https://hazelah.me/macro-longevity/${pathname}</loc>`,
    ),
    `sitemap missing ${route}`,
  );
}

const expectedPages = pages
  .filter(({ pillar }) => pillar)
  .map(({ route }) => route.split("/").at(-2) + "/" + route.split("/").at(-1))
  .sort();
const actualPages = [];
for (const dir of readdirSync("pages", { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  for (const file of readdirSync(`pages/${dir.name}`)) {
    if (file.endsWith(".html")) actualPages.push(`${dir.name}/${file}`);
  }
}
assert.deepEqual(actualPages.sort(), expectedPages, "pages/ tree does not match site-map");
assert.deepEqual(
  readdirSync("pages").filter((entry) => entry.endsWith(".html")),
  [],
  "legacy flat pages must be removed",
);

const manifest = JSON.parse(read("manifest.json"));
for (const key of ["id", "start_url", "scope"]) assert.equal(manifest[key], "./");
for (const { src } of manifest.icons) {
  assert(cacheAssets.includes(local("index.html", src).href), `icon not cached: ${src}`);
}
for (const { url } of manifest.shortcuts) {
  const file = assetPath(local("index.html", url).href);
  assert(existsSync(file), `manifest shortcut missing: ${url}`);
}

for (const file of [
  "sw.js",
  ...readdirSync("js", { recursive: true })
    .filter((entry) => entry.endsWith(".js"))
    .map((entry) => `js/${entry}`),
  ...readdirSync("scripts")
    .filter((entry) => entry.endsWith(".mjs"))
    .map((entry) => `scripts/${entry}`),
]) {
  execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
}
assert.match(read("_headers"), /script-src 'self';/);
assert.match(read(".assetsignore"), /^reference\/$/m);

// Ranked decisions: the data file is the source of truth. Compare the whole
// rendered block, not a hash of the input, so a change to the builder or a hand
// edit inside the markers fails here too.
const claimsData = JSON.parse(read("scripts/data/claims.json"));
const overview = read("index.html");
const decisionBlock = overview.match(/<!-- @decisions:start -->[\s\S]*?<!-- \/decisions:end -->/u);
assert(decisionBlock, "index.html is missing the decisions block");
assert.equal(decisionBlock[0], renderDecisions(claimsData), "index.html decisions are stale: run npm run decisions");

// The Atlas is rendered from the same ledger, so it fails when either the data
// or the builder drifts from the page.
const atlasBlock = read("evidence/index.html").match(/<!-- @atlas:start -->[\s\S]*?<!-- \/atlas:end -->/u);
assert(atlasBlock, "evidence/index.html is missing the atlas block");
assert.equal(atlasBlock[0], renderAtlas(claimsData), "evidence/index.html is stale: run npm run atlas");

// The palette index is derived from the pages, so a stale copy would return
// sections that no longer exist. Compare it byte for byte.
assert.equal(read("js/data/search-index.json"), JSON.stringify(buildIndex()), "search index is stale: run npm run search-index");
assert.match(read("sw.js"), /"js\/search\.js\?v=\d+"/u, "palette loader must be precached");

console.log(
  `Navigation, metadata, anchors, offline assets, ${claimsData.claims.length} claims, ${claimsData.claims.filter((claim) => claim.inDecisions).length} decisions and ${routes.length} routes verified.`,
);
