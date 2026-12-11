// Stages and verifies the deployed artifact.
//
// One authority for what ships: the root files, the asset directories, and one
// generated redirect stub per legacy route from site-map.mjs. A new route is
// published automatically, and a missing asset fails here instead of 404ing in
// production. The hand-maintained copy list is gone.
//
//   npm run site
//   npm run site -- --out /tmp/macro-longevity-site

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { pages } from "./site-map.mjs";

const ROOT = process.cwd();
const DEFAULT_OUT = "_site";

export const ROOT_FILES = [
  "index.html",
  "offline.html",
  "sw.js",
  "manifest.json",
  "favicon.svg",
  "robots.txt",
  "sitemap.xml",
  ".nojekyll",
];

export const ASSET_DIRS = ["css", "js", "fonts", "icons", "images", "viz"];

// Never ship the working tree: sources, tooling and local state stay local.
export const FORBIDDEN = [
  "src",
  "scripts",
  "tests",
  "node_modules",
  "reference",
  ".git",
  ".opencode",
  ".wrangler",
  "playwright-report",
  "test-results",
];

// Tooling that lives beside the rendered infographics but is not part of the
// site. The deploy workflow runs it from the repository, not from _site/.
export const EXCLUDED = ["viz/render.sh"];

const isFile = (file) => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

const isExternal = (reference) => /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/iu.test(reference);

function targetFor(out, base, reference) {
  if (isExternal(reference)) throw new Error(`${reference} is not a local path`);
  const clean = reference.split(/[?#]/u)[0];
  if (!clean) return null;
  // The site is served from a project path (GitHub Pages), so a root-relative
  // URL would leave the deployment and 404 there.
  if (clean.startsWith("/")) {
    throw new Error(`root-relative ${reference} breaks project-path hosting`);
  }
  const path = resolve(base, clean);
  const file = /\/$/u.test(clean) || path === out ? resolve(path, "index.html") : path;
  if (file !== out && !file.startsWith(out + sep)) {
    throw new Error(`${reference} escapes the site root`);
  }
  return file;
}

const refs = (html) =>
  [...html.matchAll(/\b(?:href|src|poster|data-module)="([^"]+)"/gu)].map(([, ref]) => ref);

function verify(out) {
  const problems = [];
  const report = (message) => problems.push(message);

  for (const file of ROOT_FILES) {
    if (!isFile(resolve(out, file))) report(`missing ${file}`);
  }

  let checkedStubs = 0;
  for (const page of pages) {
    if (page.route === "index.html") continue;
    const file = resolve(out, page.route);
    if (!isFile(file)) {
      report(`missing legacy stub ${page.route} (run npm run book)`);
      continue;
    }
    const html = readFileSync(file, "utf8");
    if (!html.includes('http-equiv="refresh"') || !html.includes(`#${page.section}`)) {
      report(`legacy stub ${page.route} does not redirect to #${page.section}`);
    }
    checkedStubs += 1;
  }

  let checkedAssets = 0;
  for (const file of ["index.html", "offline.html"]) {
    const source = resolve(out, file);
    if (!isFile(source)) continue;
    const base = dirname(source);
    for (const reference of refs(readFileSync(source, "utf8"))) {
      if (isExternal(reference)) continue;
      checkedAssets += 1;
      let target;
      try {
        target = targetFor(out, base, reference);
      } catch (error) {
        report(`${file}: ${error.message}`);
        continue;
      }
      if (target && !isFile(target)) report(`${file}: missing ${reference}`);
    }
  }

  let checkedManifest = 0;
  const manifestFile = resolve(out, "manifest.json");
  if (!isFile(manifestFile)) {
    report("missing manifest.json");
  } else {
    let manifest;
    try {
      manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
    } catch {
      report("manifest.json is not valid JSON");
    }
    const entries = [
      ...(Array.isArray(manifest?.icons) ? manifest.icons : []),
      ...(Array.isArray(manifest?.screenshots) ? manifest.screenshots : []),
      ...(Array.isArray(manifest?.shortcuts) ? manifest.shortcuts : []).flatMap((shortcut) =>
        Array.isArray(shortcut.icons) ? shortcut.icons : [],
      ),
    ];
    for (const { src } of entries) {
      checkedManifest += 1;
      try {
        const target = targetFor(out, out, src);
        if (!target || !isFile(target)) report(`manifest.json: missing ${src}`);
      } catch (error) {
        report(`manifest.json: ${error.message}`);
      }
    }
  }

  let checkedPrecache = 0;
  const swFile = resolve(out, "sw.js");
  if (!isFile(swFile)) {
    report("missing sw.js");
  } else {
    const sw = readFileSync(swFile, "utf8");
    const block = sw.split("const STATIC_ASSETS = [")[1]?.split("];")[0];
    if (!block) report("sw.js: STATIC_ASSETS block not found");
    for (const [, asset] of (block ?? "").matchAll(/['"]([^'"]+)['"]/gu)) {
      checkedPrecache += 1;
      try {
        const target = targetFor(out, out, asset);
        if (target && !isFile(target)) report(`sw.js: missing precached ${asset}`);
      } catch (error) {
        report(`sw.js: ${error.message}`);
      }
    }
  }

  for (const name of FORBIDDEN) {
    if (existsSync(resolve(out, name))) report(`must not ship ${name}/`);
  }
  for (const file of EXCLUDED) {
    if (existsSync(resolve(out, file))) report(`must not ship ${file}`);
  }

  if (problems.length) {
    throw new Error(`_site is not deployable:\n- ${problems.join("\n- ")}`);
  }
  return {
    checkedAssets,
    checkedManifest,
    checkedPrecache,
    checkedStubs,
  };
}

export const verifySite = (out = DEFAULT_OUT) => verify(resolve(ROOT, out));

// The staging directory is deleted before it is rebuilt, so the target is
// checked before anything touches the disk. Only _site/ may be staged inside
// the repository; anywhere else (a temporary directory) is allowed.
export function resolveStageTarget(root, out) {
  const base = resolve(root);
  const target = resolve(base, out);
  if (target === resolve("/") || target === base || base.startsWith(target + sep)) {
    throw new Error(`refusing to stage into ${target}`);
  }
  if (target.startsWith(base + sep) && target !== resolve(base, DEFAULT_OUT)) {
    throw new Error(`only ${DEFAULT_OUT}/ may be staged inside the repository`);
  }
  return target;
}

export function publishSite(out = DEFAULT_OUT) {
  const target = resolveStageTarget(ROOT, out);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });

  for (const file of ROOT_FILES) {
    const source = resolve(ROOT, file);
    if (!isFile(source)) throw new Error(`missing ${file}`);
    cpSync(source, resolve(target, file));
  }
  for (const dir of ASSET_DIRS) {
    const source = resolve(ROOT, dir);
    if (!existsSync(source)) throw new Error(`missing ${dir}/`);
    cpSync(source, resolve(target, dir), { recursive: true });
  }
  for (const file of EXCLUDED) rmSync(resolve(target, file), { force: true });

  let stubsCopied = 0;
  for (const page of pages) {
    if (page.route === "index.html") continue;
    const source = resolve(ROOT, page.route);
    if (!isFile(source)) throw new Error(`missing stub ${page.route}: run npm run book`);
    const destination = resolve(target, page.route);
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(source, destination);
    stubsCopied += 1;
  }

  return { out: target, stubsCopied, ...verify(target) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  let out = DEFAULT_OUT;
  let verifyOnly = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--verify-only") {
      verifyOnly = true;
      continue;
    }
    if (arg === "--out") {
      const value = args[index + 1];
      if (!value || value.startsWith("-")) throw new Error("--out needs a directory");
      out = value;
      index += 1;
      continue;
    }
    throw new Error(`unknown argument: ${arg}`);
  }
  if (verifyOnly) {
    if (!existsSync(resolve(ROOT, out, "manifest.json"))) {
      throw new Error(`${resolve(ROOT, out)} is not staged: run npm run site`);
    }
    const result = verifySite(out);
    console.log(
      `Verified ${result.checkedStubs} legacy stubs, ${result.checkedAssets} asset references, ` +
        `${result.checkedManifest} manifest files and ${result.checkedPrecache} precache entries.`,
    );
  } else {
    const result = publishSite(out);
    console.log(
      `Staged ${result.stubsCopied} legacy stubs into ${result.out} and verified ` +
        `${result.checkedAssets} asset references, ${result.checkedManifest} manifest files ` +
        `and ${result.checkedPrecache} precache entries.`,
    );
  }
}
