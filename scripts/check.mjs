import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
let passes = 0;

function check(name, fn) {
  try {
    fn();
    passes += 1;
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function equal(actual, expected, message) {
  assert(
    actual === expected,
    `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
  );
}

function read(rel) {
  return readFileSync(resolve(root, rel), "utf8");
}

function exists(rel) {
  return existsSync(resolve(root, rel));
}

function flatten(object, prefix = "", out = new Map()) {
  for (const [key, value] of Object.entries(object)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      flatten(value, path, out);
    } else {
      out.set(path, value);
    }
  }
  return out;
}

function hasPath(object, dotted) {
  return dotted.split(".").every((key) => {
    if (!object || typeof object !== "object" || !(key in object)) return false;
    object = object[key];
    return true;
  });
}

function parseScalar(raw) {
  const value = raw.trim();
  if (value.startsWith('"') && value.endsWith('"')) return JSON.parse(value);
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1);
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value === "true") return true;
  if (value === "false") return false;
  return value;
}

function parseYamlSubset(text) {
  const rootObject = {};
  const stack = [{ indent: -1, object: rootObject }];

  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue;
    const indent = rawLine.match(/^ */)[0].length;
    const line = rawLine.trim();
    const match = line.match(/^([^:]+):(?:\s*(.*))?$/);
    assert(match, `unsupported frontmatter line: ${line}`);

    let key = match[1].trim();
    if (
      (key.startsWith('"') && key.endsWith('"')) ||
      (key.startsWith("'") && key.endsWith("'"))
    ) {
      key = key.slice(1, -1);
    }
    const rest = (match[2] ?? "").trim();

    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }
    const parent = stack[stack.length - 1].object;

    if (rest === "") {
      const child = {};
      parent[key] = child;
      stack.push({ indent, object: child });
    } else {
      parent[key] = parseScalar(rest);
    }
  }

  return rootObject;
}

function extractVars(css) {
  const vars = {};
  const re = /--([a-z0-9-]+)\s*:\s*([^;]+);/g;
  for (const match of css.matchAll(re)) {
    vars[`--${match[1]}`] = match[2].replace(/\s+/g, " ").trim();
  }
  return vars;
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16) / 255);
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function pngSize(rel) {
  const buffer = readFileSync(resolve(root, rel));
  assert(buffer.length > 24, `${rel} is too small to be a PNG`);
  assert(buffer.readUInt32BE(0) === 0x89504e47, `${rel} is not a PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

const requiredFiles = [
  "index.html",
  "manifest.json",
  "sw.js",
  "styles/tokens.css",
  "styles/app.css",
  "js/app.js",
  "DESIGN.md",
  ".impeccable/design.json",
  "README.md",
  "AGENTS.md",
  "assets/fonts/archivo-latin.woff2",
  "assets/fonts/plexmono-400-latin.woff2",
  "assets/fonts/plexmono-500-latin.woff2",
  "assets/fonts/OFL-Archivo.txt",
  "assets/fonts/OFL-IBMPlexMono.txt",
  "assets/icons/favicon-32.png",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable-512.png",
];

check("required files exist", () => {
  const missing = requiredFiles.filter((file) => !exists(file));
  assert(missing.length === 0, `missing: ${missing.join(", ")}`);
});

const designMd = read("DESIGN.md");
const frontmatterMatch = designMd.match(/^---\n([\s\S]*?)\n---\n/);
let frontmatter = {};
let flatFrontmatter = new Map();

check("DESIGN.md frontmatter parses", () => {
  assert(frontmatterMatch, "DESIGN.md must start with YAML frontmatter");
  frontmatter = parseYamlSubset(frontmatterMatch[1]);
  flatFrontmatter = flatten(frontmatter);
  equal(frontmatter.name, "Macro Longevity", "frontmatter name");
  assert(frontmatter.colors && frontmatter.typography, "colors and typography required");
  assert(frontmatter.rounded && frontmatter.spacing, "rounded and spacing required");
  const allowed = new Set([
    "name",
    "description",
    "colors",
    "typography",
    "rounded",
    "spacing",
    "components",
  ]);
  for (const key of Object.keys(frontmatter)) {
    assert(allowed.has(key), `top-level token group "${key}" belongs in the sidecar`);
  }
});

const tokensCssRaw = read("styles/tokens.css");
const tokensCss = stripCssComments(tokensCssRaw);
const mediaMarker = "@media (min-width: 48rem)";
const markerIndex = tokensCss.indexOf(mediaMarker);
let baseVars = {};
let mdVars = {};

check("tokens.css structure", () => {
  assert(markerIndex > 0, `tokens.css needs ${mediaMarker}`);
  baseVars = extractVars(tokensCss.slice(0, markerIndex));
  mdVars = extractVars(tokensCss.slice(markerIndex));
  assert(baseVars["--color-bg"], "--color-bg missing");
  assert(tokensCss.includes("color-scheme: light dark"), "color-scheme default missing");
  assert(tokensCss.includes(":root[data-theme=\"light\"]"), "light override missing");
  assert(tokensCss.includes(":root[data-theme=\"dark\"]"), "dark override missing");
  assert(baseVars["--color-bg"].includes("light-dark("), "--color-bg must use light-dark()");
});

check("colors match DESIGN.md frontmatter", () => {
  for (const [name, value] of Object.entries(frontmatter.colors)) {
    equal(
      String(baseVars[`--${name}`]).toLowerCase(),
      String(value).toLowerCase(),
      `--${name}`
    );
  }
});

const familyVars = {
  [frontmatter.typography.display.fontFamily]: "--font-sans",
  [frontmatter.typography["horizon-label"].fontFamily]: "--font-mono",
};

check("typography matches DESIGN.md frontmatter", () => {
  equal(
    baseVars["--font-sans"],
    frontmatter.typography.display.fontFamily,
    "--font-sans"
  );
  equal(
    baseVars["--font-mono"],
    frontmatter.typography["horizon-label"].fontFamily,
    "--font-mono"
  );

  const propVars = {
    fontSize: "text",
    fontWeight: "weight",
    lineHeight: "leading",
    letterSpacing: "tracking",
  };

  const checkRole = (role, spec, vars, suffix = "") => {
    const familyVar = familyVars[spec.fontFamily];
    assert(familyVar, `role ${role} uses an unknown font family`);
    equal(baseVars[familyVar], spec.fontFamily, `${role} fontFamily`);
    for (const [prop, prefix] of Object.entries(propVars)) {
      if (spec[prop] === undefined) continue;
      const cssVar = `--${prefix}-${role}${suffix}`;
      equal(String(vars[cssVar]), String(spec[prop]), `${role} ${prop} (${cssVar})`);
    }
  };

  for (const [role, spec] of Object.entries(frontmatter.typography)) {
    if (role === "md") continue;
    checkRole(role, spec, baseVars);
  }
  for (const [role, spec] of Object.entries(frontmatter.typography.md)) {
    checkRole(role, spec, mdVars);
  }
});

check("radius and spacing match DESIGN.md frontmatter", () => {
  for (const [key, value] of Object.entries(frontmatter.rounded)) {
    equal(baseVars[`--radius-${key}`], String(value), `--radius-${key}`);
  }
  for (const [key, value] of Object.entries(frontmatter.spacing)) {
    equal(baseVars[`--space-${key}`], String(value), `--space-${key}`);
  }
});

const sidecar = JSON.parse(read(".impeccable/design.json"));
const extensions = sidecar.extensions ?? {};

check("design.json sidecar follows schemaVersion 2", () => {
  equal(sidecar.schemaVersion, 2, "schemaVersion");
  assert(sidecar.title === "Design System: Macro Longevity", "sidecar title");
  assert(!Number.isNaN(Date.parse(sidecar.generatedAt)), "generatedAt must be ISO-8601");
  assert(Array.isArray(extensions.shadows) && extensions.shadows.length === 0, "shadows must be []");
  assert(Array.isArray(extensions.motion) && extensions.motion.length > 0, "motion extensions missing");
  assert(
    Array.isArray(extensions.breakpoints) && extensions.breakpoints.length > 0,
    "breakpoint extensions missing"
  );
  assert(Array.isArray(sidecar.components) && sidecar.components.length >= 5, "component previews missing");
  assert(sidecar.narrative && typeof sidecar.narrative === "object", "narrative missing");
});

check("colorMeta aligns with frontmatter colors", () => {
  const metaKeys = Object.keys(extensions.colorMeta ?? {}).sort();
  const colorKeys = Object.keys(frontmatter.colors).sort();
  equal(metaKeys.join(","), colorKeys.join(","), "colorMeta keys");
  for (const [name, meta] of Object.entries(extensions.colorMeta)) {
    equal(String(meta.canonical).toLowerCase(), String(frontmatter.colors[name]).toLowerCase(), `${name} canonical`);
    assert(meta.role && meta.displayName, `${name} needs role and displayName`);
    assert(Array.isArray(meta.tonalRamp) && meta.tonalRamp.length === 8, `${name} needs an 8-step tonalRamp`);
    for (const step of meta.tonalRamp) {
      assert(/^#[0-9A-Fa-f]{6}$/.test(step), `${name} ramp step ${step} is not a hex color`);
    }
  }
});

check("typographyMeta aligns with frontmatter roles", () => {
  const metaKeys = Object.keys(extensions.typographyMeta ?? {}).sort();
  const roles = Object.keys(frontmatter.typography).filter((key) => key !== "md").sort();
  equal(metaKeys.join(","), roles.join(","), "typographyMeta keys");
  for (const [role, meta] of Object.entries(extensions.typographyMeta)) {
    assert(meta.displayName && meta.purpose, `${role} needs displayName and purpose`);
  }
});

check("motion and breakpoints align with CSS", () => {
  for (const item of extensions.motion) {
    equal(baseVars[`--${item.name}`], item.value, `motion token --${item.name}`);
  }
  const appCss = stripCssComments(read("styles/app.css"));
  const tokenCssForBreakpoint = stripCssComments(read("styles/tokens.css"));
  for (const breakpoint of extensions.breakpoints) {
    const query = `@media (min-width: ${breakpoint.value})`;
    assert(appCss.includes(query), `app.css is missing ${query}`);
    if (breakpoint.name === "md") {
      assert(tokenCssForBreakpoint.includes(query), `tokens.css is missing ${query}`);
    }
  }
});

check("frontmatter component references resolve", () => {
  for (const [path, value] of flatFrontmatter) {
    if (typeof value !== "string") continue;
    for (const match of value.matchAll(/\{([^}]+)\}/g)) {
      assert(
        flatFrontmatter.has(match[1]) || hasPath(frontmatter, match[1]),
        `${path} references missing token {${match[1]}}`
      );
    }
  }
});

check("design.json components are self-contained previews", () => {
  const componentKeys = new Set(Object.keys(frontmatter.components ?? {}));
  for (const component of sidecar.components) {
    assert(component.name && component.kind && component.html && component.css, "component fields missing");
    assert(component.html.includes("ds-"), `${component.name} HTML needs ds- classes`);
    assert(component.css.includes(".ds-"), `${component.name} CSS needs ds- classes`);
    assert(!/#[0-9a-f]{3,8}\b/i.test(component.css), `${component.name} CSS contains a raw hex color`);
    if (component.refersTo) {
      assert(componentKeys.has(component.refersTo), `${component.name} refersTo unknown ${component.refersTo}`);
    }
  }
});

check("design.json narrative is verbatim from DESIGN.md", () => {
  const { northStar, overview, keyCharacteristics, rules, dos, donts } = sidecar.narrative;
  assert(northStar && designMd.includes(northStar), "northStar not found in DESIGN.md");
  for (const paragraph of overview.split(/\n\n+/)) {
    assert(designMd.includes(paragraph.trim()), `overview paragraph not found: ${paragraph.slice(0, 48)}…`);
  }
  for (const item of keyCharacteristics) {
    assert(designMd.includes(`- ${item}`), `key characteristic not found: ${item}`);
  }
  for (const rule of rules) {
    assert(designMd.includes(`**${rule.name}.** ${rule.body}`), `rule not found: ${rule.name}`);
  }
  for (const item of [...dos, ...donts]) {
    assert(designMd.includes(`- ${item}`), `do/don't not found: ${item}`);
  }
});

check("palette contrast pairs meet WCAG AA", () => {
  const colors = frontmatter.colors;
  const pairs = [
    ["ink", "paper", 4.5],
    ["ink-muted", "paper", 4.5],
    ["ink", "paper-deep", 4.5],
    ["ink-muted", "paper-deep", 4.5],
    ["signal", "paper", 4.5],
    ["signal", "paper-deep", 4.5],
    ["ink", "signal-wash", 4.5],
    ["night-ink", "night", 4.5],
    ["night-muted", "night", 4.5],
    ["night-ink", "night-raised", 4.5],
    ["night-muted", "night-raised", 4.5],
    ["night-signal", "night", 4.5],
    ["night-signal", "night-raised", 4.5],
    ["night-ink", "night-selection", 4.5],
  ];
  for (const [fg, bg, minimum] of pairs) {
    const ratio = contrast(colors[fg], colors[bg]);
    assert(ratio >= minimum, `${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs ${minimum}:1`);
  }
});

check("CSS keeps colors and fonts inside the token layer", () => {
  const appCss = stripCssComments(read("styles/app.css"));
  assert(!/#[0-9a-f]{3,8}\b/i.test(appCss), "app.css contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(appCss), "app.css contains a raw rgb/hsl color");
  const js = read("js/app.js");
  assert(!/#[0-9a-f]{3,8}\b/i.test(js), "app.js contains a raw hex color");
});

check("local CSS assets exist", () => {
  for (const [cssFile, cssText] of [
    ["styles/tokens.css", tokensCssRaw],
    ["styles/app.css", read("styles/app.css")],
  ]) {
    const base = dirname(resolve(root, cssFile));
    for (const match of stripCssComments(cssText).matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      const target = match[1];
      if (target.startsWith("data:")) continue;
      assert(!target.startsWith("/") && !/^https?:/i.test(target), `${cssFile} has non-relative URL ${target}`);
      const full = resolve(base, target);
      assert(!isAbsolute(target) || full.startsWith(root), `${cssFile} URL escapes root`);
      assert(existsSync(full), `${cssFile} references missing file ${target}`);
    }
  }
});

const html = read("index.html");

check("index.html semantic structure", () => {
  equal((html.match(/<main\b/g) ?? []).length, 1, "main count");
  equal((html.match(/<h1\b/g) ?? []).length, 1, "h1 count");
  equal((html.match(/<h2\b/g) ?? []).length, 3, "horizon h2 count");
  equal((html.match(/<article\b/g) ?? []).length, 7, "pillar article count");
  equal((html.match(/<h3\b/g) ?? []).length, 7, "pillar h3 count");
  assert(html.includes('<html lang="en-SG">'), "html lang");
  assert(html.includes('name="viewport"'), "viewport meta missing");
  assert(html.includes('rel="manifest"'), "manifest link missing");
  assert(html.includes('rel="icon"'), "favicon link missing");
  assert(html.includes('rel="apple-touch-icon"'), "apple touch icon missing");
  assert(html.includes("color-scheme") === false, "color-scheme belongs in CSS, not HTML");
  assert(!/<style[\s>]/i.test(html), "inline style block found");
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), "inline script found");
  assert(!/\sstyle="/i.test(html), "inline style attribute found");
  assert(html.indexOf("<h1") < html.indexOf("<h2"), "h2 appears before h1");
  assert(html.indexOf("<h2") < html.indexOf("<h3"), "h3 appears before h2");

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  equal(new Set(ids).size, ids.length, "duplicate ids");
  for (const match of html.matchAll(/\saria-labelledby="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert(ids.includes(id), `aria-labelledby references missing id ${id}`);
    }
  }
  assert(html.includes('class="skip-link" href="#pillars"'), "skip link must target #pillars");
  assert(html.includes('id="pillars"'), "#pillars target missing");
});

check("index.html head metadata", () => {
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
  assert(title.length >= 20 && title.length <= 65, `title length ${title.length}`);
  assert(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert(html.includes('<meta name="theme-color" content="#F4F0E8">'), "initial theme-color");
  assert(!/<link[^>]+rel="canonical"/.test(html), "canonical URL waits for a known deployment origin");
});

check("index.html uses only existing relative URLs", () => {
  const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((match) => match[1]);
  for (const ref of refs) {
    if (ref.startsWith("#")) continue;
    assert(!ref.startsWith("/"), `root-relative URL not allowed: ${ref}`);
    assert(!/^[a-z]+:/i.test(ref), `external URL not allowed: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "./" || path === "") {
      assert(exists("index.html"), "home link target missing");
    } else {
      assert(exists(path), `missing local target: ${ref}`);
    }
  }
});

const manifest = JSON.parse(read("manifest.json"));

check("manifest.json is valid and Phase 1 only", () => {
  equal(manifest.name, "Macro Longevity", "manifest name");
  equal(manifest.short_name, "Longevity", "manifest short_name");
  equal(manifest.lang, "en-SG", "manifest lang");
  equal(manifest.display, "standalone", "manifest display");
  equal(manifest.id, "./", "manifest id");
  equal(manifest.start_url, "./", "manifest start_url");
  equal(manifest.scope, "./", "manifest scope");
  equal(String(manifest.theme_color).toLowerCase(), String(frontmatter.colors.paper).toLowerCase(), "manifest theme_color");
  equal(String(manifest.background_color).toLowerCase(), String(frontmatter.colors.paper).toLowerCase(), "manifest background_color");
  assert(!manifest.shortcuts && !manifest.screenshots, "shortcuts and screenshots wait for real routes");
  const purposes = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose ?? "any"}`);
  for (const required of ["192x192:any", "512x512:any", "512x512:maskable"]) {
    assert(purposes.includes(required), `manifest missing icon ${required}`);
  }
  for (const icon of manifest.icons) {
    assert(!icon.src.startsWith("/") && !/^https?:/i.test(icon.src), `manifest icon must be relative: ${icon.src}`);
    assert(exists(icon.src), `manifest icon missing: ${icon.src}`);
    const [w, h] = icon.sizes.split("x").map(Number);
    const size = pngSize(icon.src);
    equal(size.width, w, `${icon.src} width`);
    equal(size.height, h, `${icon.src} height`);
  }
});

check("icon PNG dimensions match their roles", () => {
  const sizes = {
    "assets/icons/favicon-32.png": 32,
    "assets/icons/apple-touch-icon.png": 180,
    "assets/icons/icon-192.png": 192,
    "assets/icons/icon-512.png": 512,
    "assets/icons/icon-maskable-512.png": 512,
  };
  for (const [file, size] of Object.entries(sizes)) {
    const png = pngSize(file);
    equal(png.width, size, `${file} width`);
    equal(png.height, size, `${file} height`);
  }
});

const sw = read("sw.js");

check("service worker precaches exactly the Phase 1 shell", () => {
  const block = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
  assert(block, "PRECACHE array missing");
  const entries = [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  const expected = [
    "./index.html",
    "./styles/tokens.css",
    "./styles/app.css",
    "./js/app.js",
    "./manifest.json",
    "./assets/fonts/archivo-latin.woff2",
    "./assets/fonts/plexmono-400-latin.woff2",
    "./assets/fonts/plexmono-500-latin.woff2",
    "./assets/icons/favicon-32.png",
    "./assets/icons/apple-touch-icon.png",
    "./assets/icons/icon-192.png",
    "./assets/icons/icon-512.png",
    "./assets/icons/icon-maskable-512.png",
  ];
  equal(entries.length, expected.length, "precache entry count");
  for (const entry of expected) {
    assert(entries.includes(entry), `precache missing ${entry}`);
  }
  for (const entry of entries) {
    assert(entry.startsWith("./"), `precache entry must be relative: ${entry}`);
    assert(exists(entry.slice(2)), `precache target missing: ${entry}`);
  }
  assert(sw.includes('const SHELL = "./index.html";'), "SHELL constant");
  assert(sw.includes("request.mode === \"navigate\""), "navigation handling missing");
  assert(!/^https?:/im.test(sw), "service worker references an external URL");
  assert(/const VERSION = "[^"]+";/.test(sw), "VERSION constant missing");
});

const appCss = read("styles/app.css");

check("responsive layout contract is present", () => {
  assert(appCss.includes("@media (min-width: 48rem)"), "48rem breakpoint missing");
  assert(appCss.includes("@media (min-width: 78rem)"), "78rem breakpoint missing");
  assert(appCss.includes("@media (prefers-reduced-motion: reduce)"), "reduced-motion rule missing");
  assert(appCss.includes("min-height: 44px"), "44px touch target rule missing");
  assert(appCss.includes("outline: 2px solid var(--color-accent)"), "visible focus ring missing");
  assert(appCss.includes("overflow-x: hidden") === false, "do not mask overflow with overflow-x: hidden");
  assert(appCss.includes("min-height: 3rem"), "48px desktop row rhythm missing");
});

if (failures.length > 0) {
  console.error(`Static checks failed (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Static checks passed (${passes}).`);
