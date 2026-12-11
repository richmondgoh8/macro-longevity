import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { bookSections, navItems, pages, pillars, routes } from "./site-map.mjs";
import { buildBook } from "./build-book.mjs";
import { buildIndex } from "./build-search-index.mjs";
import { render as renderDecisions } from "./build-decisions.mjs";
import { render as renderAtlas } from "./build-atlas.mjs";
import {
  render as renderBenchmarks,
  renderThresholds,
  THRESHOLDS_TARGET,
} from "./build-benchmarks.mjs";
import { BANDS, BP_BANDS } from "../js/data/thresholds.js";
import { SG_MARKERS } from "../js/data/screening.js";

const read = (file) => readFileSync(file, "utf8");
const local = (file, reference) => new URL(reference, `https://example.test/app/${file}`);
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

// Modules are fetched by their exact specifier, so an import that drops the
// precache's ?v= query misses the cache and fails offline. Both static imports
// and lazy dynamic imports are checked.
const cacheByPath = new Map();
for (const asset of cacheAssets) {
  const path = assetPath(asset);
  const query = new URL(asset).search.replace(/^\?/u, "");
  if (!cacheByPath.has(path)) cacheByPath.set(path, new Set());
  cacheByPath.get(path).add(query);
}
let checkedImports = 0;
for (const name of readdirSync("js", { recursive: true })) {
  if (!name.endsWith(".js")) continue;
  const source = read(`js/${name}`);
  for (const [, spec] of source.matchAll(
    /(?:\bfrom\s*|import\s*\(\s*|\bimport\s+)["'](\.[^"']+?\.js[^"']*)["']/g,
  )) {
    const resolved = local(`js/${name}`, spec);
    const path = assetPath(resolved.href);
    checkedImports += 1;
    assert(existsSync(path), `js/${name}: missing import target ${spec}`);
    assert(
      cacheByPath.has(path) && cacheByPath.get(path).has(resolved.search.replace(/^\?/u, "")),
      `js/${name}: import "${spec}" does not match the precached URL`,
    );
  }
}
assert(checkedImports > 0, "import audit matched no precached module");

// The cache identity must track the precache contents, so a returning reader is
// never served a list that no longer matches the site (AGENTS.md §5).
const staticAssets = [
  ...read("sw.js")
    .split("const STATIC_ASSETS = [")[1]
    .split("];")[0]
    .matchAll(/'([^']+)'|"([^"]+)"/g),
].map(([, single, double]) => (single ?? double).trim());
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

// ---------- one document ----------
const book = read("index.html");
const expected = buildBook();
assert.equal(book, expected.index, "index.html is stale: run npm run book");

assert.match(book, /rel="canonical" href="https:\/\/hazelah\.me\/macro-longevity\/"/u);
assert.match(book, /rel="manifest"/u);
assert.match(book, /script-src 'self';/u);
assert.doesNotMatch(book, /\son\w+="|<script>/iu, "index.html: no inline scripts or handlers");
assert.equal([...book.matchAll(/<h1\b/g)].length, 1, "index.html: exactly one h1");
assert.equal([...book.matchAll(/<main\b/g)].length, 1, "index.html: exactly one main");

const levels = [...book.matchAll(/<h([1-6])\b/g)].map(([, level]) => Number(level));
levels.reduce((previous, level) => {
  assert(level <= previous + 1, `index.html: heading level jumps from h${previous} to h${level}`);
  return level;
}, levels[0]);

const ids = [...book.matchAll(/\bid="([^"]+)"/gu)].map(([, id]) => id);
assert.equal(
  new Set(ids).size,
  ids.length,
  `index.html: duplicate ids ${ids.filter((id, i) => ids.indexOf(id) !== i)}`,
);

const idSet = new Set(ids);
for (const [, attr, value] of book.matchAll(
  /\b(aria-labelledby|aria-describedby|aria-controls|aria-owns|headers|for|list|form)="([^"]+)"/gu,
)) {
  for (const id of value.split(/\s+/u)) {
    if (id) assert(idSet.has(id), `index.html: ${attr} points at missing id ${id}`);
  }
}

// Section order and identity come from the one map.
const sectionIds = [...book.matchAll(/<section class="book-section[^"]*" id="([^"]+)"/gu)].map(
  ([, id]) => id,
);
assert.deepEqual(
  sectionIds,
  bookSections.map(({ section }) => section),
  "index.html: section order does not match site-map",
);

for (const page of bookSections) {
  const start = book.indexOf(` id="${page.section}" data-book-section`);
  assert(start >= 0, `missing section ${page.section}`);
  const next = book.indexOf('<section class="book-section', start + 1);
  const body = book.slice(start, next > 0 ? next : book.indexOf("</main>"));
  assert.match(body, /<h[12]\b/u, `${page.section}: missing a section title`);
  assert.match(body, /<nav class="section-nav"/u, `${page.section}: missing sticky sub-tabs`);

  for (const [, nav] of body.matchAll(/<nav class="section-nav"[^>]*>([\s\S]*?)<\/nav>/gu)) {
    const links = [...nav.matchAll(/href="([^"]+)"/gu)].map(([, href]) => href);
    assert(links.length > 0, `${page.section}: empty section-nav`);
    for (const href of links) {
      assert(href.startsWith("#"), `${page.section}: section-nav must only link in-page (${href})`);
      assert(idSet.has(href.slice(1)), `${page.section}: section-nav target missing for ${href}`);
    }
  }
}

// Every internal link is an in-document hash; pages do not link to pages.
for (const [, reference] of book.matchAll(/(?:href|src)="([^"]+)"/gu)) {
  if (/^(?:https:|tel:|mailto:|data:)/.test(reference)) continue;
  if (reference.startsWith("#")) {
    assert(idSet.has(reference.slice(1)), `index.html: missing anchor target ${reference}`);
    continue;
  }
  const url = local("index.html", reference);
  const file = assetPath(url.href);
  assert(!file.endsWith(".html"), `index.html: internal page link ${reference}`);
  assert(existsSync(file), `index.html: broken asset ${reference}`);
  if (/\.(?:js|css)$/u.test(file)) {
    assert(cacheAssets.includes(url.href), `index.html: cache is missing ${reference}`);
  }
}

// The offline fallback is precached by itself, so every asset it names must be
// in the precache too: a stylesheet on a leftover ?v= renders it unstyled with
// no network to fall back on.
for (const [, reference] of read("offline.html").matchAll(/(?:href|src)="([^"]+)"/gu)) {
  if (/^(?:https:|tel:|mailto:|data:)/.test(reference) || reference.startsWith("#")) continue;
  const url = local("offline.html", reference);
  const file = assetPath(url.href);
  assert(existsSync(file), `offline.html: broken asset ${reference}`);
  if (/\.(?:js|css)$/u.test(file)) {
    assert(cacheAssets.includes(url.href), `offline.html: cache is missing ${reference}`);
  }
}

for (const [, module] of book.matchAll(/data-module="([^"]+)"/gu)) {
  assert(
    cacheAssets.includes(local("index.html", module).href),
    `index.html: lazy module is not precached: ${module}`,
  );
}

// Header: three destinations, one current.
const nav = book.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/u)?.[1] ?? "";
assert(nav, "index.html: missing primary nav");
assert.deepEqual(
  [...nav.matchAll(/<span>([^<]+)<\/span>/gu)].map(([, label]) => label),
  navItems.map(({ label }) => label),
  "index.html: primary nav labels",
);
assert.deepEqual(
  [...nav.matchAll(/href="#([^"]+)"/gu)].map(([, href]) => href),
  navItems.map(({ key }) => key),
  "index.html: primary nav targets",
);
assert.equal(
  [...nav.matchAll(/aria-current="page"/gu)].length,
  1,
  "index.html: primary nav needs one aria-current",
);

// Contents sheet lists the whole book.
const contents =
  book.match(/<template id="chapter-sheet-chapters">([\s\S]*?)<\/template>/u)?.[1] ?? "";
assert(contents, "index.html: missing contents template");
for (const page of bookSections) {
  assert(contents.includes(`href="#${page.section}"`), `contents sheet is missing ${page.section}`);
}

// ---------- legacy URLs ----------
assert.equal(expected.stubs.size, routes.filter((route) => route !== "index.html").length);
for (const [route, html] of expected.stubs) {
  assert.equal(read(route), html, `${route}: stale redirect stub`);
  assert.match(html, /rel="canonical" href="https:\/\/hazelah\.me\/macro-longevity\/#/u, route);
  assert.match(html, /name="robots" content="noindex"/u, route);
  assert.match(html, /http-equiv="refresh" content="0; url=.*#/u, route);
}
assert.deepEqual(
  readdirSync(".")
    .filter((entry) => entry.endsWith(".html"))
    .sort(),
  ["index.html", "offline.html"],
  "the book is the only page document at the root",
);

for (const page of pages) {
  assert(existsSync(page.source), `missing source ${page.source}`);
}

const expectedPages = pages
  .filter(({ pillar }) => pillar)
  .map(({ route }) => route.split("/").at(-2) + "/" + route.split("/").at(-1))
  .sort();
const actualPages = [];
for (const dir of readdirSync("src/pages", { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  for (const file of readdirSync(`src/pages/${dir.name}`)) {
    if (file.endsWith(".html")) actualPages.push(`${dir.name}/${file}`);
  }
}
assert.deepEqual(actualPages.sort(), expectedPages, "src/pages does not match site-map");

const sitemap = read("sitemap.xml");
assert.equal([...sitemap.matchAll(/<loc>/gu)].length, 1, "sitemap should list the one document");
assert.match(sitemap, /<loc>https:\/\/hazelah\.me\/macro-longevity\/<\/loc>/u);

const manifest = JSON.parse(read("manifest.json"));
for (const key of ["id", "start_url", "scope"]) assert.equal(manifest[key], "./");
for (const { src } of manifest.icons) {
  assert(cacheAssets.includes(local("index.html", src).href), `icon not cached: ${src}`);
}
for (const { url } of manifest.shortcuts) {
  const section = url.match(/^\.\/#([^/]+)$/u)?.[1];
  assert(section && idSet.has(section), `manifest shortcut target missing: ${url}`);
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
const legacySource =
  read("sw.js").match(/const LEGACY_SECTIONS = new Set\(\[([\s\S]*?)\]\);/u)?.[1] ?? "";
const legacySet = new Set([...legacySource.matchAll(/"([^"]+)"/gu)].map(([, id]) => id));
assert.deepEqual(
  [...legacySet].sort(),
  [...new Set(pages.map(({ section }) => section))].filter((id) => id !== "benchmarks").sort(),
  "sw.js: LEGACY_SECTIONS is stale",
);

assert.match(read("_headers"), /script-src 'self';/u);
assert.match(read(".assetsignore"), /^reference\/$/mu);
assert.match(read(".assetsignore"), /^src\/$/mu);

// ---------- generated blocks ----------
const claimsData = JSON.parse(read("scripts/data/claims.json"));
const guideSource = read("src/guide/index.html");
const decisionBlock = guideSource.match(
  /<!-- @decisions:start -->[\s\S]*?<!-- \/decisions:end -->/u,
);
assert(decisionBlock, "src/guide/index.html is missing the decisions block");
assert.equal(
  decisionBlock[0],
  renderDecisions(claimsData),
  "decisions are stale: run npm run decisions && npm run book",
);

const benchmarksData = JSON.parse(read("scripts/data/benchmarks.json"));
const homeSource = read("src/index.html");
const benchmarkBlock = homeSource.match(
  /<!-- @benchmarks:start -->[\s\S]*?<!-- \/@benchmarks:end -->/u,
);
assert(benchmarkBlock, "src/index.html is missing the benchmarks block");
assert.equal(
  benchmarkBlock[0],
  renderBenchmarks(benchmarksData),
  "benchmarks are stale: run npm run benchmarks && npm run book",
);
assert.doesNotMatch(
  benchmarkBlock[0],
  /<(?:form|input|select|textarea)\b/iu,
  "benchmark board must not collect input",
);
assert.equal(
  [...benchmarkBlock[0].matchAll(/class="benchmark-card"/g)].length,
  8,
  "benchmark board needs 8 markers",
);

// The tracker's status bands are generated from the same JSON as the board, so
// a clinical update is one edit and the two surfaces cannot disagree.
assert.equal(
  read(THRESHOLDS_TARGET),
  renderThresholds(benchmarksData),
  "tracker thresholds are stale: run npm run benchmarks",
);
assert.doesNotMatch(
  read("js/health-dashboard.js"),
  /const BANDS\s*=/u,
  "the tracker must import its bands from js/data/thresholds.js",
);

// Every marker the tracker can render needs a band for every unit it offers,
// so a renamed id or a new report unit cannot silently lose its status pill.
for (const marker of SG_MARKERS) {
  if (marker.id === "bp") {
    assert.equal(BP_BANDS.systolic.length, 2, "thresholds: bp systolic band");
    assert.equal(BP_BANDS.diastolic.length, 2, "thresholds: bp diastolic band");
    continue;
  }
  for (const unit of marker.units) {
    assert.equal(BANDS[marker.id]?.[unit]?.length, 2, `thresholds: missing ${marker.id} ${unit}`);
  }
}

const atlasSource = read("src/evidence/index.html");
const atlasBlock = atlasSource.match(/<!-- @atlas:start -->[\s\S]*?<!-- \/atlas:end -->/u);
assert(atlasBlock, "src/evidence/index.html is missing the atlas block");
assert.equal(
  atlasBlock[0],
  renderAtlas(claimsData),
  "atlas is stale: run npm run atlas && npm run book",
);

assert.equal(
  read("js/data/search-index.json"),
  JSON.stringify(buildIndex()),
  "search index is stale: run npm run search-index",
);
assert.match(read("sw.js"), /"js\/search\.js\?v=\d+"/u, "palette loader must be precached");

console.log(
  `One document, ${bookSections.length} sections, ${pillars.length} pillars, ${claimsData.claims.length} claims, ${expected.stubs.size} redirect stubs and ${routes.length} legacy URLs verified.`,
);
