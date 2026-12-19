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
  "assets/fonts/newsreader-latin.woff2",
  "assets/fonts/newsreader-italic-latin.woff2",
  "assets/fonts/publicsans-latin.woff2",
  "assets/fonts/OFL-Newsreader.txt",
  "assets/fonts/OFL-PublicSans.txt",
  "assets/icons/favicon-32.png",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable-512.png"
];

check("required files exist", () => {
  const missing = requiredFiles.filter((file) => !exists(file));
  assert(missing.length === 0, `missing: ${missing.join(", ")}`);
});

check("legacy fonts removed", () => {
  const legacy = [
    "assets/fonts/archivo-latin.woff2",
    "assets/fonts/plexmono-400-latin.woff2",
    "assets/fonts/plexmono-500-latin.woff2",
    "assets/fonts/OFL-Archivo.txt",
    "assets/fonts/OFL-IBMPlexMono.txt"
  ];
  const remaining = legacy.filter((file) => exists(file));
  assert(remaining.length === 0, `legacy fonts still present: ${remaining.join(", ")}`);
  for (const file of requiredFiles.filter((f) => f.endsWith(".woff2"))) {
    const buffer = readFileSync(resolve(root, file));
    assert(buffer.subarray(0, 4).toString("utf8") === "wOF2", `${file} is not a woff2 file`);
  }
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
  assert(frontmatter.components, "components required");
  const allowed = new Set([
    "name",
    "description",
    "colors",
    "typography",
    "rounded",
    "spacing",
    "components"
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
let allTokenVars = {};

check("tokens.css structure", () => {
  assert(markerIndex > 0, `tokens.css needs ${mediaMarker}`);
  baseVars = extractVars(tokensCss.slice(0, markerIndex));
  mdVars = extractVars(tokensCss.slice(markerIndex));
  allTokenVars = extractVars(tokensCss);
  assert(baseVars["--color-bg"], "--color-bg missing");
  assert(tokensCss.includes("color-scheme: light dark"), "color-scheme default missing");
  assert(tokensCss.includes(':root[data-theme="light"]'), "light override missing");
  assert(tokensCss.includes(':root[data-theme="dark"]'), "dark override missing");
  assert(baseVars["--color-bg"].includes("light-dark("), "--color-bg must use light-dark()");
  assert(!baseVars["--font-mono"] && !tokensCss.includes("--font-mono"), "obsolete --font-mono present");
  assert(!/Archivo|Plex\s*Mono|plexmono/i.test(tokensCss), "legacy font reference in tokens.css");
  assert(tokensCss.includes('url("../assets/fonts/newsreader-latin.woff2")'), "Newsreader roman @font-face missing");
  assert(tokensCss.includes('url("../assets/fonts/newsreader-italic-latin.woff2")'), "Newsreader italic @font-face missing");
  assert(tokensCss.includes('url("../assets/fonts/publicsans-latin.woff2")'), "Public Sans @font-face missing");
  assert(tokensCss.includes("font-style: italic"), "Newsreader italic font-style missing");
});

check("colors match DESIGN.md frontmatter", () => {
  equal(Object.keys(frontmatter.colors).length, 26, "color count");
  for (const [name, value] of Object.entries(frontmatter.colors)) {
    equal(
      String(baseVars[`--${name}`]).toLowerCase(),
      String(value).toLowerCase(),
      `--${name}`
    );
    const lower = String(value).toLowerCase();
    assert(lower !== "#000000" && lower !== "#ffffff" && lower !== "#000" && lower !== "#fff", `${name} must not be pure black or white`);
  }
});

check("semantic tone tokens use light-dark()", () => {
  const required = [
    "--color-accent",
    "--color-accent-soft",
    "--color-ochre",
    "--color-ochre-soft",
    "--color-oxide",
    "--color-oxide-soft",
    "--color-indigo",
    "--color-indigo-soft",
    "--color-selection-bg",
    "--color-selection-text"
  ];
  for (const name of required) {
    assert(baseVars[name], `${name} missing`);
    assert(baseVars[name].includes("light-dark("), `${name} must use light-dark()`);
  }
});

const familyVars = {
  [frontmatter.typography.display.fontFamily]: "--font-serif",
  [frontmatter.typography.lede.fontFamily]: "--font-sans"
};

check("typography matches DESIGN.md frontmatter", () => {
  equal(
    baseVars["--font-serif"],
    frontmatter.typography.display.fontFamily,
    "--font-serif"
  );
  equal(
    baseVars["--font-sans"],
    frontmatter.typography.lede.fontFamily,
    "--font-sans"
  );

  const propVars = {
    fontSize: "text",
    fontWeight: "weight",
    lineHeight: "leading",
    letterSpacing: "tracking"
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
    if (spec.fontSize) {
      const rem = parseFloat(spec.fontSize);
      assert(rem >= 0.75, `${role} font size ${spec.fontSize} is below the 0.75rem floor`);
      if (role === "lede" || role === "pillar-focus") {
        assert(rem >= 0.875, `${role} font size ${spec.fontSize} is below the 0.875rem floor`);
      }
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
      const lower = step.toLowerCase();
      assert(lower !== "#000000" && lower !== "#ffffff", `${name} ramp step must not be pure black or white`);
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
    ["signal", "signal-wash", 4.5],
    ["ochre", "paper", 4.5],
    ["ochre", "paper-deep", 4.5],
    ["ochre", "ochre-wash", 4.5],
    ["ink", "ochre-wash", 4.5],
    ["oxide", "paper", 4.5],
    ["oxide", "paper-deep", 4.5],
    ["oxide", "oxide-wash", 4.5],
    ["ink", "oxide-wash", 4.5],
    ["indigo", "paper", 4.5],
    ["indigo", "paper-deep", 4.5],
    ["indigo", "indigo-wash", 4.5],
    ["ink", "indigo-wash", 4.5],
    ["night-ink", "night", 4.5],
    ["night-muted", "night", 4.5],
    ["night-ink", "night-raised", 4.5],
    ["night-muted", "night-raised", 4.5],
    ["night-signal", "night", 4.5],
    ["night-signal", "night-raised", 4.5],
    ["night-ink", "night-selection", 4.5],
    ["night-signal", "night-selection", 4.5],
    ["night-ochre", "night", 4.5],
    ["night-ochre", "night-raised", 4.5],
    ["night-ochre", "night-ochre-wash", 4.5],
    ["night-ink", "night-ochre-wash", 4.5],
    ["night-oxide", "night", 4.5],
    ["night-oxide", "night-raised", 4.5],
    ["night-oxide", "night-oxide-wash", 4.5],
    ["night-ink", "night-oxide-wash", 4.5],
    ["night-indigo", "night", 4.5],
    ["night-indigo", "night-raised", 4.5],
    ["night-indigo", "night-indigo-wash", 4.5],
    ["night-ink", "night-indigo-wash", 4.5]
  ];
  for (const [fg, bg, minimum] of pairs) {
    const ratio = contrast(colors[fg], colors[bg]);
    assert(ratio >= minimum, `${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs ${minimum}:1`);
  }
});

const appCssRaw = read("styles/app.css");
const appCss = stripCssComments(appCssRaw);

check("CSS keeps colors and fonts inside the token layer", () => {
  assert(!/#[0-9a-f]{3,8}\b/i.test(appCss), "app.css contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(appCss), "app.css contains a raw rgb/hsl color");
  const js = read("js/app.js");
  assert(!/#[0-9a-f]{3,8}\b/i.test(js), "app.js contains a raw hex color");
  for (const match of appCss.matchAll(/font-family\s*:\s*([^;]+);/g)) {
    assert(
      /^var\(--font-(serif|sans)\)$/.test(match[1].trim()),
      `app.css has a raw font-family: ${match[1].trim()}`
    );
  }
});

check("app.css respects type floors and bans decorative gradients", () => {
  assert(!/gradient\(/i.test(appCss), "app.css contains a gradient");
  assert(!/overflow-x\s*:\s*hidden/i.test(appCss), "do not mask overflow with overflow-x: hidden");
  for (const match of appCss.matchAll(/font-size\s*:\s*([^;]+);/g)) {
    const value = match[1].trim();
    if (value.endsWith("rem")) {
      assert(parseFloat(value) >= 0.75, `app.css font-size ${value} is below 0.75rem`);
    } else if (value.endsWith("px")) {
      assert(parseFloat(value) >= 12, `app.css font-size ${value} is below 12px`);
    } else if (value.startsWith("var(--")) {
      const varName = value.slice(4, -1).trim();
      assert(allTokenVars[varName], `app.css font-size references missing token ${varName}`);
    } else {
      assert(false, `app.css uses an unapproved font-size value: ${value}`);
    }
  }
});

check("local CSS assets exist", () => {
  for (const [cssFile, cssText] of [
    ["styles/tokens.css", tokensCssRaw],
    ["styles/app.css", appCssRaw]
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
const footerMatch = html.match(/<footer\b[\s\S]*?<\/footer>/);
const footerHtml = footerMatch ? footerMatch[0] : "";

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
  assert(!html.includes("pillar-tags"), "keyword column markup must be removed");
  assert(!appCss.includes("pillar-tags"), "keyword column styles must be removed");

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  equal(new Set(ids).size, ids.length, "duplicate ids");
  for (const match of html.matchAll(/\saria-labelledby="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert(ids.includes(id), `aria-labelledby references missing id ${id}`);
    }
  }
  assert(html.includes('class="skip-link" href="#pillars"'), "skip link must target #pillars");
  assert(html.includes('id="pillars"'), "#pillars target missing");

  const order = [
    'class="horizon horizon-daily"',
    'class="horizon horizon-inputs"',
    'class="horizon horizon-scoreboard"',
    'class="reading-key"'
  ].map((marker) => html.indexOf(marker));
  for (const at of order) assert(at >= 0, "horizon/aside marker missing");
  assert(order.every((at, i) => i === 0 || at > order[i - 1]), "DOM order must be 01, 02, 03, Reading key");

  const indices = [...html.matchAll(/<span class="pillar-index"[^>]*>(\d{2})<\/span>/g)].map((m) => m[1]);
  equal(indices.join(","), "01,02,03,04,05,06,07", "pillar index order");
});

check("index.html renders the icon-only theme toggle", () => {
  const buttonMatch = html.match(/<button[^>]*data-theme-toggle[^>]*>([\s\S]*?)<\/button>/);
  assert(buttonMatch, "theme toggle button missing");
  const opening = buttonMatch[0].slice(0, buttonMatch[0].indexOf(">") + 1);
  assert(/\bhidden\b/.test(opening), "theme toggle must start hidden");
  assert(/aria-label="Switch to (dark|light) theme"/.test(opening), "theme toggle needs an action aria-label");
  const inner = buttonMatch[1];
  equal((inner.match(/<svg\b/g) ?? []).length, 2, "theme toggle needs moon and sun SVGs");
  equal((inner.match(/stroke="currentColor"/g) ?? []).length, 2, "theme icons must use currentColor");
  equal((inner.match(/aria-hidden="true"/g) ?? []).length, 2, "theme icons must be aria-hidden");
  const leftover = inner
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .trim();
  assert(leftover === "", `theme toggle must be icon-only, found: ${leftover.slice(0, 40)}`);
  const jsSource = read("js/app.js");
  assert(!jsSource.includes("textContent"), "js/app.js must not overwrite the theme button content");
  assert(jsSource.includes('setAttribute("aria-label", "Switch to " + next + " theme")'), "JS must update aria-label without replacing icon content");
});

check("index.html carries the corrected evidence and schematic panel", () => {
  const requiredStrings = [
    "7–8 h",
    "5–7k",
    "≥25 g",
    "RDA → UL",
    "nightly reference¹",
    "steps / day²",
    "fibre daily³",
    "Schematic bands · not to scale",
    "not to scale",
    "risk-stratified",
    "ApoB",
    "g/L",
    "GLINR Studios",
    "thesvg"
  ];
  for (const text of requiredStrings) {
    assert(html.includes(text), `expected copy missing: ${text}`);
  }
  for (const banned of ["10k", "7–9 h", "25–30 g", "draft figures", "data poster sample"]) {
    assert(!html.toLowerCase().includes(banned.toLowerCase()), `stale draft copy found: ${banned}`);
  }
  equal((html.match(/class="marker"/g) ?? []).length, 6, "marker count");
  equal((html.match(/class="marker-track"/g) ?? []).length, 6, "marker track count");
  equal((html.match(/<dt class="stat-label">/g) ?? []).length, 3, "stat ribbon entries");
  equal((html.match(/class="stat-value"/g) ?? []).length, 3, "stat ribbon values");
  for (const unit of ["mmHg", "%", "mg/L", "g/L", "mmol/L"]) {
    assert(html.includes(`>${unit}<`), `marker unit missing: ${unit}`);
  }
  assert((html.match(/https:\/\//g) ?? []).length >= 5, "footer needs sources and icon credit links");
  assert(footerHtml.includes('class="sources"') && footerHtml.includes("GeroScience 2025") && footerHtml.includes("2026 ACC Scientific Statement") && footerHtml.includes("WHO 2023 carbohydrate guideline"), "footer source citations incomplete");
  assert(footerHtml.includes("https://creativecommons.org/licenses/by/4.0/"), "CC BY 4.0 credit link missing");
  assert(footerHtml.includes("https://thesvg.org/"), "thesvg credit link missing");
});

check("index.html head metadata", () => {
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
  assert(title.length >= 20 && title.length <= 65, `title length ${title.length}`);
  assert(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert(html.includes('<meta name="theme-color" content="#F4F0E8">'), "initial theme-color");
  assert(!/<link[^>]+rel="canonical"/.test(html), "canonical URL waits for a known deployment origin");
  for (const font of [
    "assets/fonts/newsreader-latin.woff2",
    "assets/fonts/newsreader-italic-latin.woff2",
    "assets/fonts/publicsans-latin.woff2"
  ]) {
    assert(html.includes(`<link rel="preload" href="${font}"`), `preload missing for ${font}`);
  }
  assert(!/archivo|plexmono/i.test(html), "legacy font preload remains");
});

check("index.html uses only existing relative URLs (https allowed only in footer)", () => {
  const footerStart = html.indexOf("<footer");
  let footerExternal = 0;
  for (const match of html.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const attr = match[1];
    const ref = match[2];
    const inFooter = footerStart !== -1 && match.index > footerStart;
    if (inFooter && attr === "href" && ref.startsWith("https://")) {
      footerExternal += 1;
      continue;
    }
    if (ref.startsWith("#")) continue;
    assert(!ref.startsWith("/"), `root-relative URL not allowed: ${ref}`);
    assert(!/^[a-z][a-z0-9+.-]*:/i.test(ref), `external URL only allowed for footer source/credit links: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "./" || path === "") {
      assert(exists("index.html"), "home link target missing");
    } else {
      assert(exists(path), `missing local target: ${ref}`);
    }
  }
  assert(footerExternal >= 5, `expected footer source and credit links, found ${footerExternal}`);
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
    "assets/icons/icon-maskable-512.png": 512
  };
  for (const [file, size] of Object.entries(sizes)) {
    const png = pngSize(file);
    equal(png.width, size, `${file} width`);
    equal(png.height, size, `${file} height`);
  }
});

const sw = read("sw.js");

check("service worker precaches exactly the Phase 1 shell", () => {
  assert(sw.includes('const VERSION = "phase1-v2";'), "VERSION must be phase1-v2");
  const block = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
  assert(block, "PRECACHE array missing");
  const entries = [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  const expected = [
    "./index.html",
    "./styles/tokens.css",
    "./styles/app.css",
    "./js/app.js",
    "./manifest.json",
    "./assets/fonts/newsreader-latin.woff2",
    "./assets/fonts/newsreader-italic-latin.woff2",
    "./assets/fonts/publicsans-latin.woff2",
    "./assets/icons/favicon-32.png",
    "./assets/icons/apple-touch-icon.png",
    "./assets/icons/icon-192.png",
    "./assets/icons/icon-512.png",
    "./assets/icons/icon-maskable-512.png"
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
  assert(sw.includes('request.mode === "navigate"'), "navigation handling missing");
  assert(!/^https?:/im.test(sw), "service worker references an external URL");
  assert(!/archivo|plexmono/i.test(sw), "legacy font in service worker precache");
});

check("responsive layout contract is present", () => {
  assert(appCss.includes("@media (min-width: 48rem)"), "48rem breakpoint missing");
  assert(appCss.includes("@media (min-width: 78rem)"), "78rem breakpoint missing");
  assert(appCss.includes("@media (prefers-reduced-motion: reduce)"), "reduced-motion rule missing");
  assert(appCss.includes("min-height: 44px"), "44px touch target rule missing");
  assert(appCss.includes("width: 44px") && appCss.includes("height: 44px"), "44px theme button rule missing");
  assert(appCss.includes("outline: 2px solid var(--color-accent)"), "visible focus ring missing");
  assert(appCss.includes("min-height: 3rem"), "row rhythm rule missing");
  assert(appCss.includes(":root[data-theme=\"dark\"] .theme-icon-sun"), "dark theme sun icon rule missing");
  assert(appCss.includes("prefers-color-scheme: dark"), "OS dark icon rule missing");
  assert(appCss.includes(":root:not([data-theme=\"light\"]) .theme-icon-sun"), "OS dark guarded icon rule missing");
  for (const tone of ["--color-ochre", "--color-oxide", "--color-indigo", "--color-accent-soft"]) {
    assert(appCss.includes(`var(${tone})`), `app.css does not use ${tone}`);
  }
  for (const marker of [".horizon-daily", ".horizon-inputs", ".horizon-scoreboard", ".reading-key", "grid-column", "grid-row"]) {
    assert(appCss.includes(marker), `report grid placement missing ${marker}`);
  }
});

if (failures.length > 0) {
  console.error(`Static checks failed (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Static checks passed (${passes}).`);
