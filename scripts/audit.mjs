import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { byRoute, navItems, pages, pillars, routes } from "./site-map.mjs";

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
  const navCurrent = [...nav.matchAll(/aria-current="page"/g)].length;
  assert.equal(navCurrent, 1, `${route}: primary nav needs one aria-current`);
  const activeLabel = nav.match(/aria-current="page"[^>]*>.*?<span>([^<]+)<\/span>/s)?.[1];
  assert.equal(
    activeLabel,
    page.pillar ? pillars.find(({ id }) => id === page.pillar).label : "Overview",
    route,
  );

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

console.log(
  `Navigation, metadata, anchors, offline assets and ${routes.length} routes verified.`,
);
