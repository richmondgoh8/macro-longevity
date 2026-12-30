import { existsSync, readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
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

function cssBlockAt(css, start) {
  const open = css.indexOf("{", start);
  assert(open !== -1, "CSS block opening brace missing");
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error("unterminated CSS block");
}

function assertReflowProse(css, prefix, label, { safety80 = false, expander96 = false } = {}) {
  const requireRule = (source, selector) => {
    const start = source.indexOf(`${selector} {`);
    assert(start !== -1, `${label} missing ${selector} rule`);
    return cssBlockAt(source, start);
  };
  assert(requireRule(css, `.${prefix}-expander-body p`).includes("max-width: 68ch;"), `${label} base expander prose must keep the 68ch measure`);
  assert(requireRule(css, `.${prefix}-safety-card p:last-child`).includes("max-width: 68ch;"), `${label} base safety prose must keep the 68ch measure`);
  const wideStart = css.indexOf("@media (min-width: 64rem)");
  assert(wideStart !== -1, `${label} 64rem breakpoint missing`);
  const wide = cssBlockAt(css, wideStart);
  const bodyRule = requireRule(wide, `.${prefix}-expander-body`);
  const pRule = requireRule(wide, `.${prefix}-expander-body p`);
  const safetyRule = requireRule(wide, `.${prefix}-safety-card p:last-child`);
  const safetySpanRule = requireRule(wide, `.${prefix}-safety-card p:last-child > span`);
  const gap = "column-gap: clamp(var(--space-6), 3vw, var(--space-10));";
  assert(
    bodyRule.includes("display: grid;") &&
      bodyRule.includes("grid-template-columns: repeat(2, minmax(0, 68ch));") &&
      bodyRule.includes("justify-content: center;") &&
      bodyRule.includes(gap) &&
      bodyRule.includes("row-gap: var(--space-3);") &&
      bodyRule.includes("align-items: start;") &&
      bodyRule.includes("padding-top: var(--space-3);") &&
      bodyRule.includes("font-size: 0.9375rem;") &&
      pRule.includes("margin-top: 0;") &&
      pRule.includes("max-width: none;") &&
      !wide.includes(`.${prefix}-expander-body > :first-child`),
    `${label} must pair expander paragraphs in a centered two-column grid from 64rem`
  );
  assert(
    safetyRule.includes("max-width: none;") &&
      safetyRule.includes("columns: 2;") &&
      safetyRule.includes(gap) &&
      safetySpanRule.includes("display: block;") &&
      safetySpanRule.includes("break-inside: avoid;") &&
      !wide.includes(`.${prefix}-safety-card {`) &&
      !wide.includes(`.${prefix}-safety-kicker {`),
    `${label} safety copy must fill full-width intact-sentence columns from 64rem`
  );
  assert(!/column-count\s*:|orphans\s*:|widows\s*:/.test(css), `${label} must not use column-count, orphans or widows`);
  const columnRules = [...css.matchAll(/(?:^|[;{\s])columns\s*:/g)].length;
  assert(columnRules === (safety80 ? 2 : 1), `${label} multi-column rules must be limited to the safety copy (${columnRules})`);
  if (safety80) {
    const safetyWideStart = css.indexOf("@media (min-width: 80rem)");
    assert(safetyWideStart !== -1, `${label} 80rem breakpoint missing`);
    const safetyWide = cssBlockAt(css, safetyWideStart);
    const safetyWideRule = requireRule(safetyWide, `.${prefix}-safety-card p:last-child`);
    assert(
      safetyWideRule.includes("columns: 3;") && !safetyWide.includes(`.${prefix}-expander-body`),
      `${label} must widen multi-sentence safety copy to three columns from 80rem`
    );
  } else {
    assert(!css.includes("@media (min-width: 80rem)"), `${label} must keep safety copy at two columns without an 80rem breakpoint`);
  }
  if (expander96) {
    const ultraStart = css.indexOf("@media (min-width: 96rem)");
    assert(ultraStart !== -1, `${label} 96rem breakpoint missing`);
    const ultra = cssBlockAt(css, ultraStart);
    assert(
      ultra.includes(`.${prefix}-expander-body:has(> p:nth-child(3):last-child) {`) &&
        ultra.includes("grid-template-columns: repeat(3, minmax(0, 68ch));") &&
        !ultra.includes(`.${prefix}-safety-card`),
      `${label} must only expand three-paragraph answers to three bounded columns from 96rem`
    );
  } else {
    assert(!css.includes("@media (min-width: 96rem)"), `${label} must keep two paragraph columns without a 96rem breakpoint`);
  }
}

function assertSafetySpans(html, prefix, count, label) {
  const block = html.match(new RegExp(`<div class="${prefix}-safety-card">[\\s\\S]*?<\\/div>`))?.[0] ?? "";
  const spans = block.match(/<span>/g) ?? [];
  assert(spans.length === count, `${label} safety copy must keep ${count} intact sentence spans`);
  assert(!/<p>[^<]/.test(block), `${label} safety copy must not leave raw text outside sentence spans`);
}

function assertIconMarkup(markup, label) {
  const svgs = [...markup.matchAll(/<svg\b[^>]*>([\s\S]*?)<\/svg>/g)];
  equal(svgs.length, 2, `${label} SVG count`);
  equal((markup.match(/aria-hidden="true"/g) ?? []).length, 2, `${label} aria-hidden count`);
  equal((markup.match(/focusable="false"/g) ?? []).length, 2, `${label} focusable count`);
  const allowedTags = new Set(["svg", "circle", "line", "mask"]);
  for (const [index, svg] of svgs.entries()) {
    const opening = svg[0].slice(0, svg[0].indexOf(">") + 1);
    for (const attribute of ['width="14"', 'height="14"', 'viewBox="0 0 24 24"']) {
      assert(opening.includes(attribute), `${label} icon ${index + 1} missing ${attribute}`);
    }
    for (const tag of svg[0].matchAll(/<\/?([a-z][a-z0-9-]*)\b/gi)) {
      assert(
        allowedTags.has(tag[1].toLowerCase()),
        `${label} icon ${index + 1} uses disallowed SVG tag <${tag[1]}>`
      );
    }
  }
  assert(
    !/#[0-9a-f]{3,8}\b/i.test(markup),
    `${label} inline SVG must not contain raw hex colors`
  );
}

function assertIconSwapCss(css, className, label) {
  const blockFor = (source, selector) => {
    const start = source.indexOf(`${selector} {`);
    assert(start !== -1, `${label} missing ${selector} rule`);
    return cssBlockAt(source, start);
  };
  assert(
    blockFor(css, `.${className}-sun`).includes("display: none"),
    `${label} sun icon must start hidden`
  );
  assert(
    blockFor(css, `:root[data-theme="dark"] .${className}-moon`).includes("display: none"),
    `${label} dark-theme moon icon must hide`
  );
  assert(
    blockFor(css, `:root[data-theme="dark"] .${className}-sun`).includes("display: block"),
    `${label} dark-theme sun icon must show`
  );
  const mediaStart = css.indexOf("@media (prefers-color-scheme: dark)");
  assert(mediaStart !== -1, `${label} OS dark media query missing`);
  const mediaBlock = cssBlockAt(css, mediaStart);
  for (const [selector, declaration] of [
    [`:root:not([data-theme="light"]) .${className}-moon`, "display: none"],
    [`:root:not([data-theme="light"]) .${className}-sun`, "display: block"]
  ]) {
    assert(
      mediaBlock.includes(selector),
      `${label} OS dark rule for ${selector} must live inside the media query`
    );
    assert(
      blockFor(mediaBlock, selector).includes(declaration),
      `${label} OS dark rule for ${selector} must set ${declaration}`
    );
  }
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

function mixHex(a, b, aWeight) {
  const A = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const B = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return (
    "#" +
    A.map((value, i) =>
      Math.round(value * aWeight + B[i] * (1 - aWeight))
        .toString(16)
        .padStart(2, "0")
    ).join("")
  );
}

function pngSize(rel) {
  const buffer = readFileSync(resolve(root, rel));
  assert(buffer.length > 24, `${rel} is too small to be a PNG`);
  assert(buffer.readUInt32BE(0) === 0x89504e47, `${rel} is not a PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

const WOFF2_KNOWN_TAGS = [
  "cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ",
  "fpgm", "glyf", "loca", "prep", "CFF ", "VORG", "EBDT", "EBLC", "gasp",
  "hdmx", "kern", "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF",
  "GPOS", "GSUB", "EBSC", "JSTF", "MATH", "CBDT", "CBLC", "COLR", "CPAL",
  "SVG ", "sbix", "acnt", "avar", "bdat", "bloc", "bsln", "cvar", "fdsc",
  "feat", "fmtx", "fvar", "gvar", "hsty", "just", "lcar", "mort", "morx",
  "opbd", "prop", "trak", "Zapf", "Silf", "Glat", "Gloc", "Feat", "Sill"
];

function readBase128(buffer, position) {
  let result = 0;
  let pos = position;
  for (let i = 0; i < 5; i += 1) {
    const byte = buffer[pos];
    pos += 1;
    if (i === 0 && byte === 0x80) throw new Error("leading zero in UIntBase128");
    if (result & 0xfe000000) throw new Error("UIntBase128 overflow");
    result = (result << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) return [result >>> 0, pos];
  }
  throw new Error("UIntBase128 too long");
}

function woff2Codepoints(rel) {
  const buffer = readFileSync(resolve(root, rel));
  assert(buffer.subarray(0, 4).toString("utf8") === "wOF2", `${rel} is not woff2`);
  const numTables = buffer.readUInt16BE(12);
  const totalCompressedSize = buffer.readUInt32BE(20);
  let pos = 48;
  const entries = [];

  for (let i = 0; i < numTables; i += 1) {
    const flags = buffer[pos];
    pos += 1;
    const tagIndex = flags & 0x3f;
    const transformVersion = flags >> 6;
    let tag;
    if (tagIndex === 0x3f) {
      tag = buffer.subarray(pos, pos + 4).toString("latin1");
      pos += 4;
    } else {
      tag = WOFF2_KNOWN_TAGS[tagIndex];
    }
    let origLength;
    [origLength, pos] = readBase128(buffer, pos);
    let length = origLength;
    const isGlyfLoca = tag === "glyf" || tag === "loca";
    if (isGlyfLoca) {
      if (transformVersion !== 3) {
        let transformLength;
        [transformLength, pos] = readBase128(buffer, pos);
        length = transformLength;
      }
    } else if (transformVersion !== 0) {
      let transformLength;
      [transformLength, pos] = readBase128(buffer, pos);
      length = transformLength;
    }
    entries.push({ tag, length, offset: 0 });
  }

  const compressed = buffer.subarray(pos, pos + totalCompressedSize);
  const decompressed = brotliDecompressSync(compressed);
  let offset = 0;
  for (const entry of entries) {
    entry.offset = offset;
    offset += entry.length;
  }
  assert(offset === decompressed.length, `${rel} decompressed length mismatch`);

  const cmapEntry = entries.find((entry) => entry.tag === "cmap");
  assert(cmapEntry, `${rel} has no cmap table`);
  const cmap = decompressed.subarray(cmapEntry.offset, cmapEntry.offset + cmapEntry.length);
  const subtableCount = cmap.readUInt16BE(2);
  const codepoints = new Set();
  const seenOffsets = new Set();

  for (let i = 0; i < subtableCount; i += 1) {
    const record = 4 + i * 8;
    const subtableOffset = cmap.readUInt32BE(record + 4);
    if (seenOffsets.has(subtableOffset)) continue;
    seenOffsets.add(subtableOffset);
    const format = cmap.readUInt16BE(subtableOffset);

    if (format === 4) {
      const segCount = cmap.readUInt16BE(subtableOffset + 6) / 2;
      const endBase = subtableOffset + 14;
      const startBase = endBase + segCount * 2 + 2;
      const deltaBase = startBase + segCount * 2;
      const rangeBase = deltaBase + segCount * 2;
      for (let seg = 0; seg < segCount; seg += 1) {
        const end = cmap.readUInt16BE(endBase + seg * 2);
        const start = cmap.readUInt16BE(startBase + seg * 2);
        const delta = cmap.readInt16BE(deltaBase + seg * 2);
        const rangeOffset = cmap.readUInt16BE(rangeBase + seg * 2);
        if (start > end) continue;
        for (let cp = start; cp <= end && cp < 0xffff; cp += 1) {
          let glyph;
          if (rangeOffset === 0) {
            glyph = (cp + delta) & 0xffff;
          } else {
            const address = rangeBase + seg * 2 + rangeOffset + (cp - start) * 2;
            if (address + 2 > cmap.length) continue;
            glyph = cmap.readUInt16BE(address);
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph !== 0) codepoints.add(cp);
        }
      }
    } else if (format === 12) {
      const groupCount = cmap.readUInt32BE(subtableOffset + 12);
      for (let group = 0; group < groupCount; group += 1) {
        const base = subtableOffset + 16 + group * 12;
        const start = cmap.readUInt32BE(base);
        const end = cmap.readUInt32BE(base + 4);
        const startGlyph = cmap.readUInt32BE(base + 8);
        for (let cp = start; cp <= end && cp - startGlyph < 0x10000; cp += 1) {
          if (startGlyph + (cp - start) !== 0) codepoints.add(cp);
        }
      }
    }
  }
  return codepoints;
}

function decodeEntities(text) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

const PILLAR_NAV_ITEMS = [
  { slug: "sleep", label: "Sleep", aria: "Sleep", tokens: ['id="pillar-nav-moon-mask"', 'mask="url(#pillar-nav-moon-mask)"', 'fill="currentColor"'] },
  { slug: "movement", label: "Movement", aria: "Movement", tokens: ["M3 13h4l3-7 4 12 3-5h4", 'fill="none"', 'stroke="currentColor"'] },
  { slug: "hydration", label: "Hydration", aria: "Hydration &amp; Electrolytes", tokens: ["M12 3.2c3.2 4 5.8 7.2 5.8 10.6", 'fill="none"', 'stroke="currentColor"'] },
  { slug: "foods", label: "Foods", aria: "Foods", tokens: ["M19 5c-6.5 0-12 4.5-12 12 7.5 0 12-5.5 12-12Z", "M5 19l7-7", 'fill="none"', 'stroke="currentColor"'] },
  { slug: "supplements", label: "Supplements", aria: "Supplements", tokens: ["M9.5 19.5a3.54 3.54 0 0 1-5-5l10-10a3.54 3.54 0 0 1 5 5Z", 'x1="9.5" y1="9.5" x2="14.5" y2="14.5"', 'fill="none"', 'stroke="currentColor"'] },
  { slug: "avoidants", label: "Avoidants", aria: "Avoidants", tokens: ['cx="12" cy="12" r="7.5"', 'x1="6.7" y1="6.7" x2="17.3" y2="17.3"', 'fill="none"', 'stroke="currentColor"'] }
];

function assertPillarNav(docHtml, { label, currentIndex = null, isHome = false }) {
  const headerMatch = docHtml.match(/<header class="site-header">([\s\S]*?)<\/header>/);
  assert(headerMatch, `${label} site header missing`);
  equal((headerMatch[1].match(/<a\b/g) ?? []).length, 7, `${label} header link count`);
  equal((headerMatch[1].match(/<button\b/g) ?? []).length, 1, `${label} header button count`);
  const navMatches = [...docHtml.matchAll(/<nav class="pillar-nav" aria-label="Pillars">([\s\S]*?)<\/nav>/g)];
  equal(navMatches.length, 1, `${label} shared pillar navigation count`);
  const navMarkup = navMatches[0][1];
  const navItems = [...navMarkup.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
  equal(navItems.length, 6, `${label} shared pillar navigation item count`);
  const attr = (attrs, name) => attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1] ?? null;
  navItems.forEach((match, index) => {
    const expected = PILLAR_NAV_ITEMS[index];
    const active = !isHome && index === currentIndex;
    const attrs = match[1];
    const inner = match[2];
    const href = isHome ? `${expected.slug}/` : active ? "./" : `../${expected.slug}/`;
    equal(attr(attrs, "href"), href, `${label} ${expected.label} nav href`);
    equal(attr(attrs, "class"), active ? "pillar-nav-item is-active" : "pillar-nav-item", `${label} ${expected.label} nav class`);
    equal(attr(attrs, "aria-current"), active ? "page" : null, `${label} ${expected.label} current state`);
    const aria = attr(attrs, "aria-label");
    if (isHome) equal(aria, expected.aria, `${label} ${expected.label} accessible name`);
    else if (expected.slug === "hydration") equal(aria, "Hydration &amp; Electrolytes", `${label} Hydration accessible name`);
    else equal(aria, null, `${label} ${expected.label} should not add a redundant aria-label`);
    assert(
      inner.includes('class="pillar-nav-icon"') && inner.includes('class="pillar-nav-label"') &&
        inner.includes(`<span class="pillar-nav-label">${expected.label}</span>`),
      `${label} ${expected.label} nav item needs an icon and visible label`
    );
    equal((inner.match(/<svg\b/g) ?? []).length, 1, `${label} ${expected.label} nav icon count`);
    assert(
      inner.includes('<svg class="pillar-nav-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">'),
      `${label} ${expected.label} nav icon must be 16px, decorative and inline`
    );
    equal(decodeEntities(inner.replace(/<[^>]+>/g, "")).trim(), expected.label, `${label} ${expected.label} nav label`);
    for (const token of expected.tokens) {
      assert(inner.includes(token), `${label} ${expected.label} nav item missing icon signature ${token}`);
    }
  });
  equal((navMarkup.match(/aria-current="page"/g) ?? []).length, isHome ? 0 : 1, `${label} current nav item count`);
  equal((navMarkup.match(/class="pillar-nav-item is-active"/g) ?? []).length, isHome ? 0 : 1, `${label} active nav class count`);
  assert(!/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i.test(navMarkup), `${label} shared nav must not use raw colors`);
}

const requiredFiles = [
  "index.html",
  "sleep/index.html",
  "movement/index.html",
  "hydration/index.html",
  "foods/index.html",
  "supplements/index.html",
  "avoidants/index.html",
  "manifest.json",
  "sw.js",
  "styles/tokens.css",
  "styles/app.css",
  "styles/pillar.css",
  "styles/sleep.css",
  "styles/movement.css",
  "styles/hydration.css",
  "styles/foods.css",
  "styles/supplements.css",
  "styles/avoidants.css",
  "js/app.js",
  "js/sleep.js",
  "js/vendor/d3-sleep.min.js",
  "js/vendor/LICENSE-d3.txt",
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
const mdMarker = "@media (min-width: 48rem)";
const wideMarker = "@media (min-width: 90rem)";
const bentoMarker = "@media (min-width: 90rem) and (min-height: 66rem)";
const mdIndex = tokensCss.indexOf(mdMarker);
const wideIndex = tokensCss.indexOf(wideMarker);
const bentoIndex = tokensCss.indexOf(bentoMarker);
let baseVars = {};
let mdVars = {};
let wideVars = {};
let bentoVars = {};
let allTokenVars = {};

check("tokens.css structure", () => {
  assert(mdIndex > 0, `tokens.css needs ${mdMarker}`);
  assert(wideIndex > mdIndex, `tokens.css needs ${wideMarker} after the md tier`);
  assert(bentoIndex > wideIndex, `tokens.css needs ${bentoMarker} after the wide tier`);
  baseVars = extractVars(tokensCss.slice(0, mdIndex));
  mdVars = extractVars(tokensCss.slice(mdIndex, wideIndex));
  wideVars = extractVars(tokensCss.slice(wideIndex, bentoIndex));
  bentoVars = extractVars(tokensCss.slice(bentoIndex));
  allTokenVars = extractVars(tokensCss);
  assert(baseVars["--color-bg"], "--color-bg missing");
  assert(tokensCss.includes("color-scheme: light dark"), "color-scheme default missing");
  assert(tokensCss.includes(':root[data-theme="light"]'), "light override missing");
  assert(tokensCss.includes(':root[data-theme="dark"]'), "dark override missing");
  assert(baseVars["--color-bg"].includes("light-dark("), "--color-bg must use light-dark()");
  assert(!tokensCss.includes("--font-mono"), "obsolete --font-mono present");
  assert(!/Archivo|Plex\s*Mono|plexmono/i.test(tokensCss), "legacy font reference in tokens.css");
  assert(tokensCss.includes('url("../assets/fonts/newsreader-latin.woff2")'), "Newsreader roman @font-face missing");
  assert(tokensCss.includes('url("../assets/fonts/newsreader-italic-latin.woff2")'), "Newsreader italic @font-face missing");
  assert(tokensCss.includes('url("../assets/fonts/publicsans-latin.woff2")'), "Public Sans @font-face missing");
  assert(tokensCss.includes("font-style: italic"), "Newsreader italic font-style missing");
});

check("colors match DESIGN.md frontmatter", () => {
  equal(Object.keys(frontmatter.colors).length, 34, "color count");
  for (const [name, value] of Object.entries(frontmatter.colors)) {
    equal(
      String(baseVars[`--${name}`]).toLowerCase(),
      String(value).toLowerCase(),
      `--${name}`
    );
    const lower = String(value).toLowerCase();
    assert(
      lower !== "#000000" && lower !== "#ffffff" && lower !== "#000" && lower !== "#fff",
      `${name} must not be pure black or white`
    );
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
    "--color-card-signal",
    "--color-card-ochre",
    "--color-card-oxide",
    "--color-card-indigo",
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
  const focusRoles = new Set(["lede", "card-note", "marker-desc"]);

  const checkRole = (role, spec, vars, tier) => {
    const familyVar = familyVars[spec.fontFamily];
    assert(familyVar, `role ${role} uses an unknown font family`);
    equal(baseVars[familyVar], spec.fontFamily, `${role} fontFamily`);
    for (const [prop, prefix] of Object.entries(propVars)) {
      assert(
        spec[prop] !== undefined,
        `${tier} typography role ${role} is missing ${prop}`
      );
      const cssVar = `--${prefix}-${role}`;
      equal(String(vars[cssVar]), String(spec[prop]), `${tier} ${role} ${prop} (${cssVar})`);
    }
    const rem = parseFloat(spec.fontSize);
    assert(rem >= 0.75, `${tier} ${role} font size ${spec.fontSize} is below the 0.75rem floor`);
    if (focusRoles.has(role)) {
      assert(
        rem >= 0.875,
        `${tier} ${role} font size ${spec.fontSize} is below the 0.875rem focus floor`
      );
    }
  };

  const baseRoles = [];
  for (const [role, spec] of Object.entries(frontmatter.typography)) {
    if (role === "md" || role === "bento" || role === "wide") continue;
    baseRoles.push(role);
    checkRole(role, spec, baseVars, "base");
  }
  assert(frontmatter.typography.md && Object.keys(frontmatter.typography.md).length > 0, "typography.md overrides missing");
  assert(frontmatter.typography.wide && Object.keys(frontmatter.typography.wide).length > 0, "typography.wide overrides missing");
  assert(frontmatter.typography.bento && Object.keys(frontmatter.typography.bento).length > 0, "typography.bento overrides missing");
  for (const [role, spec] of Object.entries(frontmatter.typography.md)) {
    assert(baseRoles.includes(role), `md override ${role} has no base role`);
    checkRole(role, spec, mdVars, "md");
  }
  for (const [role, spec] of Object.entries(frontmatter.typography.wide)) {
    assert(baseRoles.includes(role), `wide override ${role} has no base role`);
    checkRole(role, spec, wideVars, "wide");
  }
  for (const [role, spec] of Object.entries(frontmatter.typography.bento)) {
    assert(baseRoles.includes(role), `bento override ${role} has no base role`);
    checkRole(role, spec, bentoVars, "bento");
  }
  for (const role of baseRoles) {
    for (const [tier, vars, specs] of [
      ["md", mdVars, frontmatter.typography.md],
      ["wide", wideVars, frontmatter.typography.wide],
      ["bento", bentoVars, frontmatter.typography.bento]
    ]) {
      const hasCssOverride = Boolean(vars[`--text-${role}`]);
      const hasSpecOverride = Boolean(specs[role]);
      equal(
        hasCssOverride,
        hasSpecOverride,
        `${tier} override parity for ${role}`
      );
    }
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

const appCssRaw = read("styles/app.css");
const appCss = stripCssComments(appCssRaw);
const pillarCssRaw = read("styles/pillar.css");
const pillarCss = stripCssComments(pillarCssRaw);
const movementHtml = read("movement/index.html");
const movementCssRaw = read("styles/movement.css");
const movementCss = stripCssComments(movementCssRaw);
const hydrationHtml = read("hydration/index.html");
const hydrationCssRaw = read("styles/hydration.css");
const hydrationCss = stripCssComments(hydrationCssRaw);
const foodsHtml = read("foods/index.html");
const foodsCssRaw = read("styles/foods.css");
const foodsCss = stripCssComments(foodsCssRaw);
const supplementsHtml = read("supplements/index.html");
const supplementsCssRaw = read("styles/supplements.css");
const supplementsCss = stripCssComments(supplementsCssRaw);
const avoidantsHtml = read("avoidants/index.html");
const avoidantsCssRaw = read("styles/avoidants.css");
const avoidantsCss = stripCssComments(avoidantsCssRaw);
const sleepHtml = read("sleep/index.html");
const sleepCssRaw = read("styles/sleep.css");
const sleepCss = stripCssComments(sleepCssRaw);
const sleepJs = read("js/sleep.js");
const d3Vendor = read("js/vendor/d3-sleep.min.js");
const d3License = read("js/vendor/LICENSE-d3.txt");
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
    const rampLuminance = [];
    for (const step of meta.tonalRamp) {
      assert(/^#[0-9A-Fa-f]{6}$/.test(step), `${name} ramp step ${step} is not a hex color`);
      const lower = step.toLowerCase();
      assert(
        lower !== "#000000" && lower !== "#ffffff",
        `${name} ramp step must not be pure black or white`
      );
      rampLuminance.push(luminance(step));
    }
    for (let index = 1; index < rampLuminance.length; index += 1) {
      assert(
        rampLuminance[index] > rampLuminance[index - 1],
        `${name} tonalRamp must progress monotonically dark-to-light`
      );
    }
  }
});

check("typographyMeta aligns with frontmatter roles", () => {
  const metaKeys = Object.keys(extensions.typographyMeta ?? {}).sort();
  const roles = Object.keys(frontmatter.typography)
    .filter((key) => key !== "md" && key !== "wide" && key !== "bento")
    .sort();
  equal(metaKeys.join(","), roles.join(","), "typographyMeta keys");
  equal(roles.length, 15, "base typography role count");
  for (const [role, meta] of Object.entries(extensions.typographyMeta)) {
    assert(meta.displayName && meta.purpose, `${role} needs displayName and purpose`);
  }
});

check("motion and breakpoints align with CSS", () => {
  assert(baseVars["--motion-base"] === "200ms" && baseVars["--motion-reveal"] === "300ms", "motion-base and motion-reveal tokens missing");
  for (const item of extensions.motion) {
    equal(baseVars[`--${item.name}`], item.value, `motion token --${item.name}`);
  }
  for (const breakpoint of extensions.breakpoints) {
    assert(breakpoint.name && breakpoint.value, "breakpoint needs name and value");
    assert(
      typeof breakpoint.query === "string" && breakpoint.query.startsWith("@media "),
      `breakpoint ${breakpoint.name} needs a @media query`
    );
    assert(
      appCss.includes(breakpoint.query),
      `app.css is missing ${breakpoint.query}`
    );
    if (breakpoint.name === "md" || breakpoint.name === "bento") {
      assert(
        tokensCss.includes(breakpoint.query),
        `tokens.css is missing ${breakpoint.query}`
      );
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
    assert(!/<svg\b/i.test(component.css), `${component.name} CSS must not contain SVG`);
    if (component.name !== "Theme Toggle") {
      assert(!/<svg\b/i.test(component.html), `${component.name} must not contain SVG`);
    }
    assert(
      !/ds-icon|ds-group-dot|ds-group-desc|\.ds-panel-kicker::before/.test(component.html + component.css),
      `${component.name} keeps removed preview parts`
    );
    if (component.refersTo) {
      assert(componentKeys.has(component.refersTo), `${component.name} refersTo unknown ${component.refersTo}`);
    }
  }
  const toggle = sidecar.components.find((component) => component.name === "Theme Toggle");
  assert(toggle, "Theme Toggle preview missing");
  assert(toggle.html.includes('<span class="ds-theme-label">Dark</span>'), "Theme Toggle preview must keep the Dark label span");
  equal((toggle.html.match(/<svg\b/g) ?? []).length, 2, "Theme Toggle preview SVG count");
  equal((toggle.html.match(/aria-hidden="true"/g) ?? []).length, 2, "Theme Toggle icons aria-hidden count");
  equal((toggle.html.match(/focusable="false"/g) ?? []).length, 2, "Theme Toggle icons focusable count");
  assert(!/<path\b/i.test(toggle.html), "Theme Toggle icons must use primitives, not paths");
  assert(toggle.html.includes("ds-theme-icon-moon") && toggle.html.includes("ds-theme-icon-sun"), "Theme Toggle preview icon classes missing");
  assert(
    toggle.html.includes('id="ds-theme-moon-mask"') && toggle.html.includes('mask="url(#ds-theme-moon-mask)"'),
    "Theme Toggle preview moon mask missing"
  );
  assertIconMarkup(toggle.html, "Theme Toggle preview");
  for (const expected of ["min-width: 44px", "min-height: 44px", "gap: 0.375rem", ".ds-theme-icon {"]) {
    assert(toggle.css.includes(expected), `Theme Toggle preview CSS missing ${expected}`);
  }
  assertIconSwapCss(toggle.css, "ds-theme-icon", "Theme Toggle preview");
  const groupHeader = sidecar.components.find((component) => component.name === "Group Header");
  assert(
    groupHeader && /\.ds-group-title\s*\{[^}]*color:\s*var\(--color-accent\)/.test(groupHeader.css),
    "Group Header preview must color the title with the accent tone"
  );
  const biomarkerPanel = sidecar.components.find((component) => component.name === "Biomarker Panel");
  assert(
    biomarkerPanel && /\.ds-panel-kicker\s*\{[^}]*color:\s*var\(--color-indigo\)/.test(biomarkerPanel.css),
    "Biomarker Panel kicker preview must use indigo text"
  );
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
  const designOverview = designMd
    .slice(
      designMd.indexOf('**Creative North Star: "The Scorecard Bento"**'),
      designMd.indexOf("**Key Characteristics:**")
    )
    .trim();
  assert(designOverview === overview.trim(), "DESIGN.md overview must match sidecar.narrative.overview in both directions");
  const designCharacteristics = designMd
    .slice(designMd.indexOf("**Key Characteristics:**"), designMd.indexOf("\n\n**The "))
    .split("\n")
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2));
  equal(designCharacteristics.length, keyCharacteristics.length, "key characteristic count parity");
  for (const item of designCharacteristics) {
    assert(keyCharacteristics.includes(item), `key characteristic missing from sidecar: ${item}`);
  }
  const designRules = [...designMd.matchAll(/^\*\*(The [^*]+ Rule)\.\*\* (.+)$/gm)].map((match) => ({
    name: match[1],
    body: match[2].trim()
  }));
  equal(designRules.length, rules.length, "rule count parity");
  for (const rule of designRules) {
    assert(
      rules.some((entry) => entry.name === rule.name && entry.body === rule.body),
      `rule missing from sidecar: ${rule.name}`
    );
  }
  const designDosDonts = designMd
    .slice(designMd.indexOf("## Do's and Don'ts"))
    .split("\n")
    .filter((line) => line.startsWith("- Do ") || line.startsWith("- Don't "));
  equal(designDosDonts.length, dos.length + donts.length, "Do/Don't count parity");
  for (const item of designDosDonts) {
    assert([...dos, ...donts].includes(item.slice(2)), `do/don't missing from sidecar: ${item.slice(2)}`);
  }
});

check("palette contrast pairs meet WCAG AA", () => {
  const colors = frontmatter.colors;
  const lightChip = mixHex(colors["indigo-wash"], colors.paper, 0.62);
  const darkChip = mixHex(colors["night-indigo-wash"], colors.night, 0.62);
  const palette = {
    ...colors,
    "light-chip": lightChip,
    "dark-chip": darkChip
  };
  const pairs = [
    ["ink", "paper", 4.5],
    ["ink", "hairline", 4.5],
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
    ["ink", "card-signal", 4.5],
    ["ink-muted", "card-signal", 4.5],
    ["ink", "card-ochre", 4.5],
    ["ink-muted", "card-ochre", 4.5],
    ["ochre", "card-ochre", 4.5],
    ["ink", "card-oxide", 4.5],
    ["ink-muted", "card-oxide", 4.5],
    ["oxide", "card-oxide", 4.5],
    ["ink", "card-indigo", 4.5],
    ["ink-muted", "card-indigo", 4.5],
    ["indigo", "card-indigo", 4.5],
    ["indigo", "light-chip", 4.5],
    ["signal", "card-signal", 4.5],
    ["night-signal", "night-card-signal", 4.5],
    ["night-ink", "night", 4.5],
    ["night-ink", "night-hairline", 4.5],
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
    ["night-ink", "night-indigo-wash", 4.5],
    ["night-ink", "night-card-signal", 4.5],
    ["night-muted", "night-card-signal", 4.5],
    ["night-ink", "night-card-ochre", 4.5],
    ["night-muted", "night-card-ochre", 4.5],
    ["night-ochre", "night-card-ochre", 4.5],
    ["night-ink", "night-card-oxide", 4.5],
    ["night-muted", "night-card-oxide", 4.5],
    ["night-oxide", "night-card-oxide", 4.5],
    ["night-ink", "night-card-indigo", 4.5],
    ["night-muted", "night-card-indigo", 4.5],
    ["night-indigo", "night-card-indigo", 4.5],
    ["night-indigo", "dark-chip", 4.5]
  ];
  for (const [fg, bg, minimum] of pairs) {
    assert(palette[fg] && palette[bg], `unknown contrast pair ${fg} on ${bg}`);
    const ratio = contrast(palette[fg], palette[bg]);
    assert(ratio >= minimum, `${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs ${minimum}:1`);
  }
});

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
  const appVars = { ...allTokenVars, ...extractVars(appCss) };
  for (const match of appCss.matchAll(/var\((--[a-z0-9-]+)\)/g)) {
    assert(
      appVars[match[1]],
      `app.css references missing custom property ${match[1]}`
    );
  }
});

check("app.css respects type floors and bans decorative gradients", () => {
  assert(!/gradient\(/i.test(appCss), "app.css contains a gradient");
  assert(!/overflow-x\s*:\s*hidden/i.test(appCss), "do not mask overflow with overflow-x: hidden");
  assert(!/box-shadow|text-shadow/i.test(appCss), "app.css contains a shadow");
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
    ["styles/app.css", appCssRaw],
    ["styles/pillar.css", pillarCssRaw],
    ["styles/sleep.css", sleepCssRaw],
    ["styles/movement.css", movementCssRaw],
    ["styles/hydration.css", hydrationCssRaw],
    ["styles/foods.css", foodsCssRaw],
    ["styles/supplements.css", supplementsCssRaw],
    ["styles/avoidants.css", avoidantsCssRaw]
  ]) {
    const base = dirname(resolve(root, cssFile));
    for (const match of stripCssComments(cssText).matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      const target = match[1];
      if (target.startsWith("data:")) continue;
      if (target.startsWith("#")) continue;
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
const bannedSelectors = [
  "pillar-tags",
  "pillar-tabs",
  "pillar-tab",
  "pillar-header-wrap",
  "pillar-shell",
  "--pillar-rail-w",
  "pillar-index",
  "reading-key",
  "marker-track",
  "stat-ribbon",
  "pillar-row",
  "pillar-viz",
  "mini-visual",
  "schematic",
  "card-value-range",
  "card-value--range",
  "card-value--oxide",
  "card-metric--compact",
  "card-list-body",
  "marker-label",
  "marker-goal",
  "bio-focus",
  "bio-heading",
  "footer-bar",
  "horizon-desc",
  "group-desc"
];

check("index.html semantic structure", () => {
  equal((html.match(/<main\b/g) ?? []).length, 1, "main count");
  equal((html.match(/<h1\b/g) ?? []).length, 1, "h1 count");
  equal((html.match(/<h2\b/g) ?? []).length, 3, "group and panel h2 count");
  equal((html.match(/<article\b/g) ?? []).length, 7, "pillar article count");
  equal((html.match(/<h3\b/g) ?? []).length, 6, "scorecard h3 count");
  assert(html.includes('<html lang="en-SG">'), "html lang");
  assert(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'), "viewport meta missing or not viewport-fit=cover");
  assert(html.includes('rel="manifest"'), "manifest link missing");
  assert(html.includes('rel="icon"'), "favicon link missing");
  assert(html.includes('rel="apple-touch-icon"'), "apple touch icon missing");
  assert(html.includes("color-scheme") === false, "color-scheme belongs in CSS, not HTML");
  assert(!/<style[\s>]/i.test(html), "inline style block found");
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), "inline script found");
  assert(!/\sstyle="/i.test(html), "inline style attribute found");
  assert(html.indexOf("<h1") < html.indexOf("<h2"), "h2 appears before h1");
  assert(html.indexOf("<h2") < html.indexOf("<h3"), "h3 appears before h2");
  const sharedDocuments = {
    "index.html": html,
    "sleep/index.html": sleepHtml,
    "movement/index.html": movementHtml,
    "hydration/index.html": hydrationHtml,
    "foods/index.html": foodsHtml,
    "supplements/index.html": supplementsHtml,
    "avoidants/index.html": avoidantsHtml,
    "styles/app.css": appCss,
    "styles/pillar.css": pillarCss,
    "styles/sleep.css": sleepCss,
    "styles/movement.css": movementCss,
    "styles/hydration.css": hydrationCss,
    "styles/foods.css": foodsCss,
    "styles/supplements.css": supplementsCss,
    "styles/avoidants.css": avoidantsCss
  };
  for (const selector of bannedSelectors) {
    for (const [label, source] of Object.entries(sharedDocuments)) {
      assert(!source.includes(selector), `removed component selector ${selector} still in ${label}`);
    }
  }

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
    'class="horizon horizon-scoreboard bio"'
  ].map((marker) => html.indexOf(marker));
  for (const at of order) assert(at >= 0, "horizon marker missing");
  assert(order.every((at, i) => i === 0 || at > order[i - 1]), "DOM order must be Daily Rhythm, Inputs & Guardrails, Health Biomarkers");
});

check("index.html renders the icon and label theme toggle", () => {
  const buttonMatch = html.match(/<button[^>]*data-theme-toggle[^>]*>([\s\S]*?)<\/button>/);
  assert(buttonMatch, "theme toggle button missing");
  const opening = buttonMatch[0].slice(0, buttonMatch[0].indexOf(">") + 1);
  assert(/\bhidden\b/.test(opening), "theme toggle must start hidden");
  assert(/aria-label="Switch to (dark|light) theme"/.test(opening), "theme toggle needs an action aria-label");
  const inner = buttonMatch[1];
  equal((inner.match(/<svg\b/g) ?? []).length, 2, "theme toggle icon count");
  equal((html.match(/<svg\b/g) ?? []).length, 8, "index.html must contain only the two theme icons and six pillar navigation icons");
  assert(
    (html.match(/<nav class="pillar-nav"[\s\S]*?<\/nav>/)?.[0].match(/<svg\b/g) ?? []).length === 6,
    "pillar navigation must carry one inline icon per item"
  );
  assert(
    inner.includes('class="theme-icon theme-icon-moon"') && inner.includes('class="theme-icon theme-icon-sun"'),
    "moon and sun icons missing"
  );
  equal((inner.match(/aria-hidden="true"/g) ?? []).length, 2, "theme icons must be aria-hidden");
  equal((inner.match(/focusable="false"/g) ?? []).length, 2, "theme icons must set focusable false");
  assert(!/<path\b/i.test(inner), "theme icons must use simple primitives, not paths");
  assert(
    html.includes('<mask id="theme-moon-mask">') && inner.includes('mask="url(#theme-moon-mask)"'),
    "moon mask missing"
  );
  assertIconMarkup(inner, "theme toggle");
  assert(/<span class="theme-label">Dark<\/span>/.test(inner), "theme toggle must show the action word Dark initially");
  const innerText = inner.replace(/<[^>]+>/g, "").trim();
  equal(innerText, "Dark", "theme toggle rendered label");
  const jsSource = read("js/app.js");
  assert(
    jsSource.includes('button.querySelector(".theme-label")'),
    "JS must target the theme label span"
  );
  assert(
    jsSource.includes('label.textContent = next === "dark" ? "Dark" : "Light";'),
    "JS must update the visible theme label span"
  );
  assert(!jsSource.includes("button.textContent ="), "JS must not overwrite the button content and remove icons");
  assert(
    jsSource.includes('setAttribute("aria-label", "Switch to " + next + " theme")'),
    "JS must update the theme button aria-label"
  );
});

check("index.html carries the Scorecard Bento and biomarker panel", () => {
  const requiredStrings = [
    "7–8 h",
    "5–7k",
    "2–3 L",
    "25 g+",
    "nightly reference",
    "steps / day",
    "total water / day",
    "fibre daily",
    "Consistent wake anchor · cool, dark room · humidity",
    "Daily walk · squats · push-ups · wall sits · planks",
    "Long, hot sessions: sip to thirst; add salt",
    "Psyllium · chia · oats · milk for fibre and protein",
    "Omega-3",
    "Creatine",
    "Magnesium glycinate",
    "Vitamin D + K2",
    "Smoking",
    "Alcohol",
    "Ultra-processed foods",
    "Reheated oils",
    "Trans fats",
    "Health Biomarkers",
    "Sources &amp; notes",
    "&lt;120/80",
    "&lt;5.7",
    "&lt;1",
    "&lt;0.8",
    "&lt;2.6",
    "&gt;1.0 men",
    "&gt;1.3 women",
    "Blood pressure",
    "Long-term glucose",
    "Inflammation",
    "Atherogenic particles",
    "LDL cholesterol",
    "HDL cholesterol",
    "General information — not medical advice. Targets are common reference goals; individual goals vary.",
    "Singapore units: mmHg · mmol/L · g/L · % · mg/L"
  ];
  for (const text of requiredStrings) {
    assert(html.includes(text), `expected copy missing: ${text}`);
  }
  assert(
    /<h1 id="page-title">The <em>long-run<\/em> essentials\.<\/h1>/.test(html),
    "h1 must keep its exact wording and trailing full stop"
  );
  assert(
    html.includes(
      "A calm, evidence-based reference for the habits and markers that shape healthspan in Singapore — with the guideline anchors visible up front."
    ),
    "hero lede sentence must keep its exact wording and full stop"
  );
  for (const removed of [
    "RDA–UL",
    "safe range",
    "exposures to cut",
    "Reference targets · individual goals vary.",
    "Reference target",
    "card-metric--compact",
    "card-list-body",
    "marker-label",
    "marker-goal",
    "bio-focus",
    "GLINR",
    "thesvg",
    "creativecommons",
    "CC BY",
    'class="credit"',
    "horizon-desc",
    "What repeats every day.",
    "What goes in — and what stays out."
  ]) {
    assert(!html.includes(removed), `removed copy or markup still present: ${removed}`);
  }
  for (const banned of [
    "10k",
    "7–9 h",
    "25–30 g",
    "draft figures",
    "data poster sample",
    "schematic",
    "not to scale",
    "risk-stratified",
    "reading key",
    "gold standard",
    "gold-standard",
    "signal report"
  ]) {
    assert(!html.toLowerCase().includes(banned.toLowerCase()), `removed copy found: ${banned}`);
  }
  equal((html.match(/class="scorecard\b/g) ?? []).length, 6, "scorecard count");
  equal((html.match(/class="scorecard scorecard--daily(?: scorecard--live)?"/g) ?? []).length, 3, "daily scorecard count");
  equal((html.match(/scorecard--list/g) ?? []).length, 2, "list scorecard count");
  equal((html.match(/class="marker-card"/g) ?? []).length, 6, "marker card count");
  equal((html.match(/class="marker-unit"/g) ?? []).length, 6, "marker unit count");
  equal((html.match(/class="marker-desc"/g) ?? []).length, 6, "marker description count");
  equal((html.match(/class="marker-target/g) ?? []).length, 6, "marker target count");
  equal((html.match(/class="marker-label"/g) ?? []).length, 0, "marker label should be removed");
  for (const unit of ["mmHg", "%", "mg/L", "g/L", "mmol/L"]) {
    assert(html.includes(`>${unit}<`), `marker unit missing: ${unit}`);
  }
  assert(footerHtml.includes('<footer class="site-footer" id="sources">'), "landing footer must expose the #sources target");
  const detailsMatch = footerHtml.match(/<details class="footer-disclosure" id="sourcesDisclosure">([\s\S]*?)<\/details>/);
  assert(detailsMatch, "footer must use a native details disclosure");
  const detailsHtml = detailsMatch[0];
  assert(!/^<details[^>]*\sopen\b/.test(detailsHtml), "footer disclosure must be collapsed by default");
  assert(
    detailsHtml.includes('<summary class="footer-summary">Sources &amp; notes</summary>'),
    "footer summary label missing"
  );
  assert(
    !footerHtml.replace(detailsHtml, "").replace(/<\/?footer\b[^>]*>/g, "").trim(),
    "all footer notes and citations must live inside the disclosure"
  );
  const sourcesMatch = footerHtml.match(/<ol class="sources"[\s\S]*?<\/ol>/);
  assert(sourcesMatch, "footer sources list missing");
  equal((sourcesMatch[0].match(/<li>/g) ?? []).length, 8, "source entry count");
  const sourceEntries = [...sourcesMatch[0].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
  for (const entry of sourceEntries) {
    assert(entry.includes(" — "), `source entry must read "Label — Source": ${entry.slice(0, 40)}`);
    assert(entry.includes("<a "), `source entry needs a citation link: ${entry.slice(0, 40)}`);
    const entryText = decodeEntities(entry.replace(/<[^>]+>/g, "")).trim();
    assert(!/\.$/.test(entryText), `source entry should not end with a period: ${entry.slice(0, 40)}`);
  }
  for (const inner of [
    "General information — not medical advice.",
    "Singapore units: mmHg · mmol/L · g/L · % · mg/L",
    'class="sources"'
  ]) {
    assert(detailsHtml.includes(inner), `footer disclosure missing ${inner}`);
  }
  const requiredSources = [
    "GeroScience 2025",
    "2026 ACC Scientific Statement",
    "EFSA 2010",
    "HealthHub Singapore",
    "WHO 2023 carbohydrate guideline",
    "2025 AHA/ACC blood pressure guideline",
    "ADA 2026 Standards of Care",
    "AHA/CDC statement",
    "MOH/ACE lipid guidance",
    "NLA 2024 ApoB consensus",
    "https://link.springer.com/article/10.1007/s11357-025-01592-y",
    "https://www.acc.org/latest-in-cardiology/journal-scans/2026/10/14/09/58/acc-scientific-statement-calls-for-exercise-prescription",
    "https://efsa.onlinelibrary.wiley.com/doi/10.2903/j.efsa.2010.1459",
    "https://www.healthhub.sg/health-conditions/dehydration-adults",
    "https://www.ncbi.nlm.nih.gov/sites/books/NBK594788/",
    "https://www.ahajournals.org/doi/full/10.1161/HYP.0000000000000249",
    "https://diabetesjournals.org/care/article/49/Supplement_1/S27/163926/2-Diagnosis-and-Classification-of-Diabetes",
    "https://www.ahajournals.org/doi/full/10.1161/01.cir.0000052939.59093.45",
    "https://www.ace-hta.gov.sg/healthcare-professionals/acg/lipids-title-test/",
    "https://pmc.ncbi.nlm.nih.gov/articles/PMC11734832/"
  ];
  for (const source of requiredSources) {
    assert(footerHtml.includes(source), `footer source missing: ${source}`);
  }
});

check("bundled fonts cover every rendered glyph", () => {
  const fontFiles = [
    "assets/fonts/newsreader-latin.woff2",
    "assets/fonts/newsreader-italic-latin.woff2",
    "assets/fonts/publicsans-latin.woff2"
  ];
  const union = new Set();
  for (const file of fontFiles) {
    const cps = woff2Codepoints(file);
    assert(cps.size >= 150, `${file} has an unexpectedly small cmap (${cps.size})`);
    for (const cp of cps) union.add(cp);
  }
  for (const ch of ["<", ">", "–", "—", "·", "×", "+", "%"]) {
    assert(union.has(ch.codePointAt(0)), `bundled fonts do not cover ${ch}`);
  }
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  text = decodeEntities(text.replace(/<[^>]+>/g, ""));
  const missing = new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp > 32 && !union.has(cp)) {
      missing.add(`${ch} (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
    }
  }
  assert(
    missing.size === 0,
    `rendered text uses glyphs missing from the bundled fonts: ${[...missing].join(", ")}`
  );
  for (const bannedGlyph of ["\u2265", "\u2192", "\u2082"]) {
    assert(
      !html.includes(bannedGlyph),
      `unsupported glyph U+${bannedGlyph.codePointAt(0).toString(16).toUpperCase()} used in index.html`
    );
  }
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
    assert(!/^[a-z][a-z0-9+.-]*:/i.test(ref), `external URL only allowed for footer source citations: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "./" || path === "") {
      assert(exists("index.html"), "home link target missing");
    } else if (path.endsWith("/")) {
      assert(exists(`${path}index.html`), `missing local target: ${ref}`);
    } else {
      assert(exists(path), `missing local target: ${ref}`);
    }
  }
  equal(footerExternal, 11, "footer source citation link count");
});

const manifest = JSON.parse(read("manifest.json"));

check("manifest.json is valid and truthful", () => {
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

check("service worker precaches exactly the Phase 7 shell", () => {
  assert(sw.includes('const VERSION = "phase7-v7";'), "VERSION must be phase7-v7");
  const block = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
  assert(block, "PRECACHE array missing");
  const entries = [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  const expected = [
    "./index.html",
    "./sleep/index.html",
    "./movement/index.html",
    "./hydration/index.html",
    "./foods/index.html",
    "./supplements/index.html",
    "./avoidants/index.html",
    "./styles/tokens.css",
    "./styles/app.css",
    "./styles/pillar.css",
    "./styles/sleep.css",
    "./styles/movement.css",
    "./styles/hydration.css",
    "./styles/foods.css",
    "./styles/supplements.css",
    "./styles/avoidants.css",
    "./js/app.js",
    "./js/sleep.js",
    "./js/vendor/d3-sleep.min.js",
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
  assert(sw.includes('const SLEEP_SHELL = "./sleep/index.html";'), "SLEEP_SHELL constant missing");
  assert(sw.includes('const MOVEMENT_SHELL = "./movement/index.html";'), "MOVEMENT_SHELL constant missing");
  assert(sw.includes('const HYDRATION_SHELL = "./hydration/index.html";'), "HYDRATION_SHELL constant missing");
  assert(sw.includes('const FOODS_SHELL = "./foods/index.html";'), "FOODS_SHELL constant missing");
  assert(sw.includes('const SUPPLEMENTS_SHELL = "./supplements/index.html";'), "SUPPLEMENTS_SHELL constant missing");
  assert(sw.includes('const AVOIDANTS_SHELL = "./avoidants/index.html";'), "AVOIDANTS_SHELL constant missing");
  assert(sw.includes("function shellFor(url)"), "shellFor navigation helper missing");
  assert(sw.includes("caches.match(shellFor(url))"), "navigation fallback must use shellFor");
  assert(sw.includes("/(?:^|\\/)(sleep|movement|hydration|foods|supplements|avoidants)$/"), "service worker must match /sleep, /movement, /hydration, /foods, /supplements and /avoidants without a trailing slash");
  assert(sw.includes("Response.redirect("), "service worker must redirect /sleep, /movement, /hydration, /foods, /supplements and /avoidants to trailing slash");
  assert(sw.includes('request.mode === "navigate"'), "navigation handling missing");
  assert(!/^https?:/im.test(sw), "service worker references an external URL");
  assert(!/archivo|plexmono/i.test(sw), "legacy font in service worker precache");
});

check("responsive layout contract is present", () => {
  assert(appCss.includes("@media (min-width: 48rem)"), "48rem breakpoint missing");
  assert(appCss.includes("@media (min-width: 78rem)"), "78rem breakpoint missing");
  assert(appCss.includes("@media (min-width: 90rem) and (min-height: 66rem)"), "bento breakpoint missing");
  assert(appCss.includes("@media (prefers-reduced-motion: reduce)"), "reduced-motion rule missing");
  assert(appCss.includes("min-height: 44px"), "44px touch target rule missing");
  const toggleStart = appCss.indexOf(".theme-toggle {");
  assert(toggleStart !== -1, "theme toggle rule missing");
  const toggleBlock = cssBlockAt(appCss, toggleStart);
  assert(
    toggleBlock.includes("min-width: 44px") && toggleBlock.includes("min-height: 44px"),
    "text theme toggle must keep 44px minimum targets"
  );
  assert(
    !/^\s*(width|height)\s*:/m.test(toggleBlock),
    "text theme toggle must size from content, not a fixed width/height"
  );
  for (const expected of [
    "display: inline-flex",
    "align-items: center",
    "justify-content: center",
    "gap: 0.375rem",
    "font-family: var(--font-sans)",
    "font-size: var(--text-meta)",
    "font-weight: var(--weight-meta)",
    "line-height: var(--leading-meta)",
    "letter-spacing: var(--tracking-meta)",
    "border: 1px solid transparent",
    "border-radius: var(--radius-xs)"
  ]) {
    assert(toggleBlock.includes(expected), `text theme toggle must set ${expected}`);
  }
  const toggleHoverStart = appCss.indexOf(".theme-toggle:hover {");
  assert(toggleHoverStart !== -1, "theme toggle hover rule missing");
  const toggleHoverBlock = cssBlockAt(appCss, toggleHoverStart);
  assert(
    toggleHoverBlock.includes("background-color: var(--color-surface)") &&
      toggleHoverBlock.includes("border-color: var(--color-rule)"),
    "theme toggle hover must raise the surface and reveal the hairline border"
  );
  const toggleActiveStart = appCss.indexOf(".theme-toggle:active {");
  assert(toggleActiveStart !== -1, "theme toggle active rule missing");
  const toggleActiveBlock = cssBlockAt(appCss, toggleActiveStart);
  assert(
    toggleActiveBlock.includes("background-color: var(--color-rule)"),
    "theme toggle active must use the hairline tone"
  );
  assert(appCss.includes("outline: 2px solid var(--color-accent)"), "visible focus ring missing");
  assert(appCss.includes(":where(a, button, summary):focus-visible"), "disclosure summary needs a focus ring");
  assert(appCss.includes(".footer-disclosure"), "footer disclosure styles missing");
  assert(
    appCss.includes(".footer-disclosure[open] > .footer-summary::after"),
    "footer disclosure open state missing"
  );
  const summaryStart = appCss.indexOf(".footer-summary {");
  assert(summaryStart !== -1, ".footer-summary rule missing");
  const summaryBlock = cssBlockAt(appCss, summaryStart);
  assert(summaryBlock.includes("min-height: 44px"), "footer summary must keep a 44px target");
  const sourcesStart = appCss.indexOf(".sources {");
  assert(sourcesStart !== -1, ".sources rule missing");
  const sourcesBlock = cssBlockAt(appCss, sourcesStart);
  assert(
    sourcesBlock.includes("display: grid") &&
      sourcesBlock.includes("grid-template-columns: minmax(0, 1fr)") &&
      sourcesBlock.includes("counter-reset: source"),
    "source citations must stay a single-column numbered list"
  );
  assert(
    cssBlockAt(appCss, appCss.indexOf(".footer-notes p {")).includes("max-width: 72ch;") &&
      cssBlockAt(appCss, appCss.indexOf(".footer-note {")).includes("max-width: 72ch;") &&
      cssBlockAt(appCss, appCss.indexOf(".sources li {")).includes("max-width: 72ch;"),
    "footer notes and citations must keep a readable 72ch line measure"
  );
  const mdStart = appCss.indexOf("@media (min-width: 48rem)");
  const mdBlock = cssBlockAt(appCss, mdStart);
  assert(!mdBlock.includes(".sources"), "48rem must not override the single-column sources list");
  const wideStart = appCss.indexOf("@media (min-width: 78rem)");
  const wideBlock = cssBlockAt(appCss, wideStart);
  assert(!wideBlock.includes(".sources"), "78rem must not override the single-column sources list");
  const reducedStart = appCss.indexOf("@media (prefers-reduced-motion: reduce)");
  assert(reducedStart !== -1, "reduced-motion rule missing");
  const reducedBlock = cssBlockAt(appCss, reducedStart);
  assert(
    reducedBlock.includes(".pillar-nav-item") && reducedBlock.includes(".theme-toggle") && reducedBlock.includes(".footer-summary::after"),
    "reduced motion must cover the nav item, theme toggle and disclosure chevron"
  );
  assert(
    /:root\s*\{[^}]*--safe-top:\s*env\(safe-area-inset-top, 0px\)[^}]*--pillar-header-h:\s*3rem[^}]*--pillar-header-total-h:\s*calc\(var\(--pillar-header-h\) \+ var\(--safe-top\)\)[^}]*--pillar-bottom-nav-h:\s*3\.5rem/.test(appCss),
    "shared header and bottom-bar layout variables missing"
  );
  const skipLinkRule = cssBlockAt(appCss, appCss.indexOf(".skip-link {"));
  assert(
    skipLinkRule.includes("z-index: 60") &&
      skipLinkRule.includes("top: calc(var(--safe-top) + var(--space-2))") &&
      skipLinkRule.includes("left: max(var(--space-4), env(safe-area-inset-left, 0px))") &&
      skipLinkRule.includes("transform: translateY(calc(-100% - var(--safe-top) - var(--space-6)))"),
    "skip link must clear the top/left safe areas, stay hidden above them and sit above the sticky header"
  );
  const pageShellRule = cssBlockAt(appCss, appCss.indexOf(".page,\n.site-footer {"));
  assert(
    pageShellRule.includes("--safe-l: max(var(--gutter), env(safe-area-inset-left, 0px))") &&
      pageShellRule.includes("--safe-r: max(var(--gutter), env(safe-area-inset-right, 0px))") &&
      pageShellRule.includes("width: min(calc(100% - var(--safe-l) - var(--safe-r)), var(--layout-max))") &&
      pageShellRule.includes("margin-left: clamp(var(--safe-l), calc((100% - var(--layout-max)) / 2), calc(100% - var(--layout-max) - var(--safe-r)))") &&
      pageShellRule.includes("margin-right: auto") && !pageShellRule.includes("margin-inline: auto"),
    "landing page and footer must apply asymmetric horizontal safe-area insets to their own sides"
  );
  const headerWrapRule = cssBlockAt(appCss, appCss.indexOf(".site-header-wrap {"));
  assert(
    headerWrapRule.includes("position: sticky") && headerWrapRule.includes("top: 0") &&
      headerWrapRule.includes("z-index: 30") && headerWrapRule.includes("width: 100%") &&
      headerWrapRule.includes("padding-top: var(--safe-top)") &&
      headerWrapRule.includes("background-color: var(--color-bg)"),
    "shared sticky header wrapper must fill the top safe area"
  );
  const standaloneStart = appCss.indexOf("@media (display-mode: standalone)");
  assert(
    standaloneStart !== -1 &&
      cssBlockAt(appCss, standaloneStart).includes("overscroll-behavior-y: none"),
    "installed PWA must suppress vertical overscroll/pull-to-refresh"
  );
  const headerRule = cssBlockAt(appCss, appCss.indexOf(".site-header {"));
  assert(
    headerRule.includes("display: flex") && headerRule.includes("justify-content: space-between") &&
      headerRule.includes("min-height: var(--pillar-header-h)") &&
      headerRule.includes("padding-inline: max(var(--gutter), env(safe-area-inset-left, 0px)) max(var(--gutter), env(safe-area-inset-right, 0px))") &&
      headerRule.includes("overflow-x: auto") && headerRule.includes("overflow-y: hidden"),
    "shared header rhythm, safe-area gutter and horizontal overflow containment rule missing"
  );
  const headerFocusRule = cssBlockAt(appCss, appCss.indexOf(".site-header :where(a, button):focus-visible {"));
  assert(headerFocusRule.includes("outline-offset: -2px"), "header focus rings must sit inside the bar");
  assert(
    /#pillars\s*\{[^}]*scroll-margin-top:\s*calc\(var\(--pillar-header-total-h\) \+ var\(--space-2\)\)/.test(appCss),
    "#pillars scroll margin must clear the sticky header"
  );
  const navRule = cssBlockAt(appCss, appCss.indexOf(".pillar-nav {"));
  const navItemRule = cssBlockAt(appCss, appCss.indexOf(".pillar-nav-item {"));
  assert(
    navRule.includes("position: fixed") && navRule.includes("left: 0") && navRule.includes("right: 0") &&
      navRule.includes("bottom: 0") && navRule.includes("z-index: 25") && navRule.includes("width: 100%") &&
      navRule.includes("display: flex") && navRule.includes("justify-content: flex-start") &&
      navRule.includes("overflow-x: auto") && navRule.includes("overflow-y: hidden") &&
      navRule.includes("overscroll-behavior-x: contain") && !navRule.includes("scroll-snap-type") &&
      navRule.includes("scrollbar-width: none") && navRule.includes("-ms-overflow-style: none") &&
      navRule.includes("min-height: calc(var(--pillar-bottom-nav-h) + env(safe-area-inset-bottom, 0px))") &&
      navRule.includes("border-top: 1px solid var(--color-rule)") &&
      navRule.includes("background-color: var(--color-surface)"),
    "pillar navigation must be a fixed single-row horizontally scrollable surface-tone rail with safe-area height"
  );
  assert(
    cssBlockAt(appCss, appCss.indexOf(".pillar-nav::-webkit-scrollbar {")).includes("display: none"),
    "pillar navigation scrollbar must be visually hidden"
  );
  assert(
    navItemRule.includes("flex: 0 0 20%") && navItemRule.includes("min-width: max-content") &&
      navItemRule.includes("min-height: calc(var(--pillar-bottom-nav-h) - 1px)") &&
      navItemRule.includes("padding: 0 0.0625rem") && !navItemRule.includes("scroll-snap-align") &&
      cssBlockAt(appCss, appCss.indexOf(".pillar-nav-item:active {")).includes("background-color: var(--color-accent-soft)") &&
      cssBlockAt(appCss, appCss.indexOf('.pillar-nav-item[aria-current="page"] {')).includes("color: var(--color-accent)") &&
      cssBlockAt(appCss, appCss.indexOf('.pillar-nav-item[aria-current="page"]::before {')).includes("background-color: var(--color-accent)") &&
      cssBlockAt(appCss, appCss.indexOf(".pillar-nav-item:focus-visible {")).includes("outline: 2px solid var(--color-accent)") &&
      cssBlockAt(appCss, appCss.indexOf(".pillar-nav-item:focus-visible {")).includes("outline-offset: -2px") &&
      cssBlockAt(appCss, appCss.indexOf(".pillar-nav-label {")).includes("font-size: 0.75rem") &&
      cssBlockAt(appCss, appCss.indexOf(".pillar-nav-label {")).includes("font-weight: 500") &&
      cssBlockAt(appCss, appCss.indexOf(".pillar-nav-label {")).includes("letter-spacing: -0.06em") &&
      !cssBlockAt(appCss, appCss.indexOf(".pillar-nav-label {")).includes("text-transform: uppercase"),
    "rail items must show five per viewport, keep 44px+ targets and labels unclipped, and preserve active/focus cues"
  );
  assert(!appCss.includes("grid-template-columns: 22% 43% 35%") && !appCss.includes("--pillar-bottom-nav-h: 6rem"), "old two-row bottom bar rules must be gone");
  assert(!appCss.includes("@media (width < 48rem)") && !appCss.includes(".pillar-nav-item:nth-child(n + 4)"), "old row-2 active indicator and 48rem phone tier must be gone");
  const tabletStart = appCss.indexOf("@media (min-width: 48rem)");
  assert(tabletStart !== -1 && !cssBlockAt(appCss, tabletStart).includes(".pillar-nav"), "48rem must not create a second bottom-bar tier");
  assert(
    cssBlockAt(appCss, appCss.indexOf(".pillar-nav-item::before {")).includes("height: 2px") &&
      cssBlockAt(appCss, appCss.indexOf(".pillar-nav-icon {")).includes("width: 1rem") &&
      cssBlockAt(appCss, appCss.indexOf(".pillar-nav-icon {")).includes("height: 1rem") &&
      cssBlockAt(appCss, appCss.indexOf("@media (width < 24rem) {")).includes(".pillar-nav-item") &&
      cssBlockAt(appCss, appCss.indexOf("@media (width < 24rem) {")).includes("padding: 0 var(--space-1)"),
    "rail needs its top indicator, 16px icon and sub-24rem label separation padding"
  );
  const compactFooterStart = appCss.indexOf("@media (width < 75rem)");
  assert(compactFooterStart !== -1, "mobile bottom-bar clearance breakpoint missing");
  const compactFooterBlock = cssBlockAt(appCss, compactFooterStart);
  assert(
    compactFooterBlock.includes(".site-footer") &&
      compactFooterBlock.includes("padding-bottom: calc(var(--pillar-bottom-nav-h) + var(--space-4) + env(safe-area-inset-bottom, 0px))"),
    "landing footer must clear the fixed mobile bottom bar"
  );
  const desktopStart = appCss.indexOf("@media (min-width: 75rem)");
  assert(desktopStart !== -1, "desktop top navigation breakpoint missing");
  const desktopBlock = cssBlockAt(appCss, desktopStart);
  const desktopHeader = cssBlockAt(desktopBlock, desktopBlock.indexOf(".site-header {"));
  const desktopWordmark = cssBlockAt(desktopBlock, desktopBlock.indexOf(".wordmark {"));
  const desktopNav = cssBlockAt(desktopBlock, desktopBlock.indexOf(".pillar-nav {"));
  const desktopNavItem = cssBlockAt(desktopBlock, desktopBlock.indexOf(".pillar-nav-item {"));
  const desktopActive = cssBlockAt(desktopBlock, desktopBlock.indexOf('.pillar-nav-item[aria-current="page"] {'));
  const desktopBefore = cssBlockAt(desktopBlock, desktopBlock.indexOf(".pillar-nav-item::before {"));
  const desktopLabel = cssBlockAt(desktopBlock, desktopBlock.indexOf(".pillar-nav-label {"));
  const desktopToggle = cssBlockAt(desktopBlock, desktopBlock.indexOf(".theme-toggle {"));
  assert(
    desktopHeader.includes("grid-template-columns: minmax(max-content, 1fr) auto minmax(max-content, 1fr)") &&
      desktopHeader.includes("gap: var(--space-2)") && desktopHeader.includes("overflow-x: auto") &&
      desktopWordmark.includes("justify-self: start") &&
      desktopNav.includes("display: flex") && desktopNav.includes("grid-template-columns: none") &&
      desktopNav.includes("position: static") && desktopNav.includes("width: auto") && desktopNav.includes("justify-self: center") &&
      desktopNav.includes("justify-content: center") && desktopNav.includes("overflow: visible") &&
      desktopNav.includes("gap: 0") && desktopNav.includes("border-top: 0") &&
      desktopNav.includes("background-color: transparent") &&
      desktopNavItem.includes("flex: none") && desktopNavItem.includes("flex-direction: row") &&
      desktopNavItem.includes("gap: var(--space-1)") && desktopNavItem.includes("padding: 0 var(--space-1)") &&
      desktopNavItem.includes("min-height: 44px") && desktopNavItem.includes("margin-bottom: 0") &&
      desktopNavItem.includes("border-bottom: 2px solid transparent") &&
      desktopLabel.includes("font-weight: 600") && desktopLabel.includes("letter-spacing: 0.03em") && desktopLabel.includes("text-transform: uppercase") &&
      desktopToggle.includes("padding-inline: var(--space-1)") &&
      desktopActive.includes("border-bottom-color: var(--color-accent)") &&
      desktopBefore.includes("content: none"),
    "desktop pillar navigation must sit centered inline in the sticky header with tightened spacing and an underlined current item"
  );
  const compactCenterStart = appCss.indexOf("@media (min-width: 75rem) and (width < 86rem)");
  assert(compactCenterStart !== -1, "compact centered desktop header tier missing");
  const compactCenter = cssBlockAt(appCss, compactCenterStart);
  assert(
    compactCenter.includes(".wordmark {") && compactCenter.includes("font-size: 1.0625rem") &&
      compactCenter.includes(".pillar-nav-item {") && compactCenter.includes("gap: 0.125rem") &&
      compactCenter.includes("padding: 0 0.125rem") &&
      compactCenter.includes(".pillar-nav-label {") && compactCenter.includes("letter-spacing: 0"),
    "75rem-<86rem header must tighten wordmark and nav spacing so centered tabs stay separated and fit fallback fonts at 125%"
  );
  for (const [selector, tone] of [
    [".horizon-daily", "--color-accent"],
    [".horizon-inputs", "--color-ochre"],
    [".horizon-scoreboard", "--color-indigo"]
  ]) {
    const start = appCss.indexOf(`${selector} {`);
    assert(start !== -1, `${selector} rule missing`);
    const block = cssBlockAt(appCss, start);
    assert(block.includes(`--group-tone: var(${tone})`), `${selector} must define its group tone`);
  }
  for (const selector of [".horizon-title", ".bio-kicker"]) {
    const start = appCss.indexOf(`${selector} {`);
    assert(start !== -1, `${selector} rule missing`);
    const block = cssBlockAt(appCss, start);
    assert(block.includes("var(--group-tone"), `${selector} must use the group tone`);
    assert(!appCss.includes(`${selector}::before`), `${selector} must not draw a bullet dot`);
  }
  assert(!appCss.includes(".horizon-desc"), "group subtitle rule must be removed");
  const ledeBlocks = [...appCss.matchAll(/\.lede\s*\{/g)].map((match) => cssBlockAt(appCss, match.index));
  assert(ledeBlocks.length >= 1, ".lede rules missing");
  for (const block of ledeBlocks) {
    assert(!/max-width\s*:/.test(block), ".lede must not be width-capped");
  }
  const heroBlocks = [...appCss.matchAll(/\.hero\s*\{/g)].map((match) => cssBlockAt(appCss, match.index));
  assert(heroBlocks.length >= 3, "hero padding rules missing");
  for (const block of heroBlocks) {
    assert(/padding-block:\s*var\(--space-\d+\);/.test(block), "hero padding must use a symmetric single value");
    assert(!/padding-(top|bottom)\s*:/.test(block), "hero must not set asymmetric padding");
  }
  const pageBlocks = [...appCss.matchAll(/\.page\s*\{/g)].map((match) => cssBlockAt(appCss, match.index));
  assert(pageBlocks.length >= 3, "page padding rules missing");
  for (const block of pageBlocks) {
    assert(/padding-block:\s*0(?:\s|;)/.test(block), "page padding-top must be zero so hero gaps stay symmetric");
  }
  for (const tone of [
    "--color-ochre",
    "--color-oxide",
    "--color-indigo",
    "--color-indigo-soft",
    "--color-card-signal",
    "--color-card-ochre",
    "--color-card-oxide",
    "--color-card-indigo"
  ]) {
    assert(appCss.includes(`var(${tone})`), `app.css does not use ${tone}`);
  }
  for (const marker of [
    ".scorecard",
    ".card-list",
    ".card-grid",
    ".marker-grid",
    ".marker-card",
    ".bio",
    ".report-grid",
    ".pillars",
    "grid-template-rows: minmax(min-content, 0.94fr) minmax(min-content, 1.06fr)",
    "grid-template-columns: repeat(6, minmax(0, 1fr))",
    "margin-top: auto"
  ]) {
    assert(appCss.includes(marker), `report layout rules missing ${marker}`);
  }
  const narrowStart = appCss.indexOf("@media (max-width: 24rem)");
  assert(narrowStart !== -1, "narrow marker breakpoint missing");
  const narrowBlock = cssBlockAt(appCss, narrowStart);
  assert(narrowBlock.includes(".marker-grid"), "narrow breakpoint must target .marker-grid");
  assert(
    narrowBlock.includes("grid-template-columns: minmax(0, 1fr)"),
    "narrow breakpoint must collapse marker cards to one column"
  );
  const narrowWordmarkStart = appCss.indexOf("@media (max-width: 27rem)");
  assert(narrowWordmarkStart !== -1 && narrowWordmarkStart < narrowStart, "narrow wordmark breakpoint missing");
  assert(
    cssBlockAt(appCss, narrowWordmarkStart).includes(".wordmark") &&
      cssBlockAt(appCss, narrowWordmarkStart).includes("font-size: 1rem"),
    "narrow wordmark rule must shrink the wordmark to 1rem"
  );
  assert(
    narrowBlock.includes(".theme-toggle") && narrowBlock.includes("width: 44px") &&
      narrowBlock.includes("padding-inline: 0") && narrowBlock.includes(".theme-toggle .theme-label") &&
      narrowBlock.includes("display: none"),
    "narrow theme toggle must collapse to a 44px icon button with its label hidden"
  );
  const narrowTightStart = appCss.indexOf("@media (max-width: 21.5rem)");
  assert(narrowTightStart !== -1 && narrowTightStart > narrowStart, "tight narrow header breakpoint missing");
  const narrowTightBlock = cssBlockAt(appCss, narrowTightStart);
  assert(
    narrowTightBlock.includes(".site-header") && narrowTightBlock.includes(".wordmark") &&
      narrowTightBlock.includes("font-size: 0.9rem") && !narrowTightBlock.includes(".pillar-nav"),
    "tight narrow header must reduce gap and wordmark size without overriding bottom navigation"
  );
  assert(!appCss.includes("@media (max-width: 47.99rem)") && !appCss.includes("pillar-tab"), "old icon-only landing tab rules must be removed");
  const bentoStart = appCss.indexOf("@media (min-width: 90rem) and (min-height: 66rem)");
  const bentoBlock = appCss.slice(bentoStart);
  assert(!bentoBlock.includes(".sources"), "bento tier must not override the single-column sources list");
  assert(bentoBlock.includes("display: flex") && bentoBlock.includes("flex-direction: column"), "bento shell must be a flex column");
  assert(bentoBlock.includes(".site-header-wrap") && bentoBlock.includes("flex: none"), "bento shell must keep the sticky header unshrunk");
  assert(bentoBlock.includes("grid-template-rows: minmax(min-content, 0.94fr) minmax(min-content, 1.06fr)"), "bento report rows missing");
  const iconStart = appCss.indexOf(".theme-icon {");
  assert(iconStart !== -1, "theme icon sizing rule missing");
  const iconBlock = cssBlockAt(appCss, iconStart);
  for (const expected of ["display: block", "flex: none", "width: 0.875rem", "height: 0.875rem"]) {
    assert(iconBlock.includes(expected), `theme icon rule must set ${expected}`);
  }
  assertIconSwapCss(appCss, "theme-icon", "app.css");
  assert(!bentoBlock.includes(".theme-icon"), "theme icon rules must live outside the bento tier");
  assert(!appCss.includes(".credit"), "footer credit rules must be removed");
});

check("index.html unifies the six-item pill navigation and six live cards", () => {
  const header = html.match(/<div class="site-header-wrap">\s*<header class="site-header">([\s\S]*?)<\/header>\s*<\/div>/);
  assert(header, "landing sticky header wrapper missing");
  assertPillarNav(html, { label: "Landing", isHome: true });
  assert(!/>Scorecard</.test(html), "no Scorecard tab allowed");
  equal((html.match(/scorecard--live/g) ?? []).length, 6, "exactly six live scorecards");
  const liveSleep = html.match(/<article class="scorecard scorecard--daily scorecard--live" aria-labelledby="card-sleep"[\s\S]*?<\/article>/);
  assert(liveSleep, "live Sleep scorecard missing");
  assert(liveSleep[0].includes('<a class="card-link" href="sleep/">Sleep</a>'), "Sleep card needs a real link");
  assert(liveSleep[0].includes('aria-labelledby="card-sleep"'), "Sleep card label missing");
  const liveMovement = html.match(/<article class="scorecard scorecard--daily scorecard--live" aria-labelledby="card-movement"[\s\S]*?<\/article>/);
  assert(liveMovement, "live Movement scorecard missing");
  assert(liveMovement[0].includes('<a class="card-link" href="movement/">Movement</a>'), "Movement card needs a real link");
  assert(liveMovement[0].includes('aria-labelledby="card-movement"'), "Movement card label missing");
  const liveHydration = html.match(/<article class="scorecard scorecard--daily scorecard--live" aria-labelledby="card-hydration"[\s\S]*?<\/article>/);
  assert(liveHydration, "live Hydration scorecard missing");
  assert(liveHydration[0].includes('<a class="card-link" href="hydration/">Hydration &amp; Electrolytes</a>'), "Hydration card needs a real link");
  assert(liveHydration[0].includes('aria-labelledby="card-hydration"'), "Hydration card label missing");
  const liveFoods = html.match(/<article class="scorecard scorecard--ochre scorecard--live" aria-labelledby="card-foods"[\s\S]*?<\/article>/);
  assert(liveFoods, "live Foods scorecard missing");
  assert(liveFoods[0].includes('<a class="card-link" href="foods/">Foods</a>'), "Foods card needs a real link");
  assert(liveFoods[0].includes('aria-labelledby="card-foods"'), "Foods card label missing");
  assert(liveFoods[0].includes("25 g+") && liveFoods[0].includes("fibre daily") && liveFoods[0].includes("Psyllium · chia · oats · milk for fibre and protein"), "Foods card anchors changed");
  const liveSupplements = html.match(/<article class="scorecard scorecard--ochre scorecard--live scorecard--list" aria-labelledby="card-supplements"[\s\S]*?<\/article>/);
  assert(liveSupplements, "live Supplements scorecard missing");
  assert(liveSupplements[0].includes('<a class="card-link" href="supplements/">Supplements</a>'), "Supplements card needs a real link");
  assert(liveSupplements[0].includes('aria-labelledby="card-supplements"'), "Supplements card label missing");
  assert(liveSupplements[0].includes("Omega-3") && liveSupplements[0].includes("Creatine") && liveSupplements[0].includes("Magnesium glycinate") && liveSupplements[0].includes("Vitamin D + K2"), "Supplements card list changed");
  const liveAvoidants = html.match(/<article class="scorecard scorecard--oxide scorecard--live scorecard--list" aria-labelledby="card-avoidants"[\s\S]*?<\/article>/);
  assert(liveAvoidants, "live Avoidants scorecard missing");
  assert(liveAvoidants[0].includes('<a class="card-link" href="avoidants/">Avoidants</a>'), "Avoidants card needs a real link");
  assert(liveAvoidants[0].includes('aria-labelledby="card-avoidants"'), "Avoidants card label missing");
  assert(liveAvoidants[0].includes("Smoking") && liveAvoidants[0].includes("Alcohol") && liveAvoidants[0].includes("Ultra-processed foods") && liveAvoidants[0].includes("Reheated oils") && liveAvoidants[0].includes("Trans fats"), "Avoidants card list changed");
  assert(!html.includes("Supplementation") && !html.includes("Critical Avoidants"), "old landing card labels must be removed");
  const dailyCard = cssBlockAt(appCss, appCss.indexOf(".scorecard--daily {"));
  const liveCard = cssBlockAt(appCss, appCss.indexOf(".scorecard--live {"));
  const focusCard = cssBlockAt(appCss, appCss.indexOf(".scorecard--live:focus-within {"));
  const activeCard = cssBlockAt(appCss, appCss.indexOf(".scorecard--live:active {"));
  const focusLink = cssBlockAt(appCss, appCss.indexOf(".card-link:focus-visible::after {"));
  const ochreCard = cssBlockAt(appCss, appCss.indexOf(".scorecard--ochre {"));
  const oxideCard = cssBlockAt(appCss, appCss.indexOf(".scorecard--oxide {"));
  assert(
    dailyCard.includes("--card-tone: var(--color-accent)") &&
      liveCard.includes("touch-action: manipulation") && liveCard.includes("-webkit-tap-highlight-color: transparent") &&
      focusCard.includes("border-color: var(--card-tone, var(--color-accent))") &&
      activeCard.includes("background-color: color-mix(") &&
      focusLink.includes("outline: 2px solid var(--card-tone, var(--color-accent))") &&
      appCss.includes("@media (prefers-reduced-motion: no-preference)") && appCss.includes("transform: scale(0.992)"),
    "live scorecards must carry tone-matched focus-within, active and reduced-motion-safe press states"
  );
  assert(
    ochreCard.includes("--card-tone: var(--color-ochre)") &&
      ochreCard.includes("--card-bg: var(--color-card-ochre)") &&
      oxideCard.includes("--card-tone: var(--color-oxide)") &&
      oxideCard.includes("--card-bg: var(--color-card-oxide)") &&
      appCss.indexOf(".scorecard--ochre {") < appCss.indexOf(".scorecard--live {") &&
      appCss.indexOf(".scorecard--oxide {") < appCss.indexOf(".scorecard--live {") &&
      !appCss.includes(".scorecard--ochre.scorecard--live"),
    "live scorecards must derive border and underline tones from per-card variables and precede the live cascade"
  );
  assert(
    html.includes('<a class="provenance-link" href="#sources">Sources &amp; notes</a>') &&
      /<header class="bio-head">\s*<div>[\s\S]*?<\/div>\s*<a class="provenance-link" href="#sources">Sources &amp; notes<\/a>/.test(html),
    "biomarker panel needs a quiet panel-header Sources & notes link"
  );
  const cards = [...html.matchAll(/<article class="scorecard[\s\S]*?<\/article>/g)].map((match) => match[0]);
  equal(cards.length, 6, "scorecard article count");
  for (const card of cards) {
    if (
      card === liveSleep[0] ||
      card === liveMovement[0] ||
      card === liveHydration[0] ||
      card === liveFoods[0] ||
      card === liveSupplements[0] ||
      card === liveAvoidants[0]
    ) continue;
    assert(!/<a\b/.test(card), "inert scorecards must not contain links");
  }
  equal(cards.filter((card) => !/<a\b/.test(card)).length, 0, "no inert scorecards");
  assert(
    /<a class="wordmark" href="\.\/"[^>]*>Macro Longevity<\/a>/.test(html),
    "wordmark must return home"
  );
});

check("Sleep page keeps semantic structure, shared shell and three visible sections", () => {
  equal((sleepHtml.match(/<main\b/g) ?? []).length, 1, "main count");
  equal((sleepHtml.match(/<h1\b/g) ?? []).length, 1, "h1 count");
  equal((sleepHtml.match(/<h2\b/g) ?? []).length, 3, "section h2 count");
  equal((sleepHtml.match(/<h3\b/g) ?? []).length, 4, "subheading h3 count");
  equal((sleepHtml.match(/<h4\b/g) ?? []).length, 0, "supplement h4 count");
  assert(
    /<h1 class="sr-only" id="sleep-title" tabindex="-1">Sleep<\/h1>/.test(sleepHtml),
    "Sleep h1 missing or not programmatically focusable"
  );
  assert(sleepHtml.includes('<html lang="en-SG">'), "html lang");
  assert(sleepHtml.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'), "viewport meta missing or not viewport-fit=cover");
  assert(sleepHtml.includes('rel="manifest" href="../manifest.json"'), "manifest link missing");
  assert(sleepHtml.includes('rel="icon"'), "favicon link missing");
  assert(sleepHtml.includes('rel="apple-touch-icon"'), "apple touch icon missing");
  assert(!/<style[\s>]/i.test(sleepHtml), "inline style block found");
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(sleepHtml), "inline script found");
  assert(!/\sstyle="/i.test(sleepHtml), "inline style attribute found");
  assert(sleepHtml.indexOf("<h1") < sleepHtml.indexOf("<h2"), "h2 appears before h1");
  assert(sleepHtml.indexOf("<h2") < sleepHtml.indexOf("<h3"), "h3 appears before h2");
  assert(sleepHtml.includes('class="skip-link" href="#sleep-main"'), "skip link must target #sleep-main");
  assert(sleepHtml.includes('id="sleep-main"'), "#sleep-main target missing");
  const ids = [...sleepHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  equal(new Set(ids).size, ids.length, "duplicate ids");
  for (const match of sleepHtml.matchAll(/\saria-labelledby="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert(ids.includes(id), `aria-labelledby references missing id ${id}`);
    }
  }
  const chapters = [...sleepHtml.matchAll(/<section class="chapter[^"]*"[^>]*\bdata-chapter="([a-z]+)"/g)].map((match) => match[1]);
  equal(chapters.join(","), "night,room,helpers", "section order");
  equal((sleepHtml.match(/<section class="chapter[\s"]/g) ?? []).length, 3, "section count");
  assert(
    !/<section class="chapter[^"]*"[^>]*\bhidden\b/.test(sleepHtml),
    "every Sleep chapter must stay visible on the single page"
  );
  const headerMatch = sleepHtml.match(/<header class="site-header">([\s\S]*?)<\/header>/);
  assert(headerMatch, "Sleep site header missing");
  const headerMarkup = headerMatch[1];
  equal((headerMarkup.match(/<a\b/g) ?? []).length, 7, "Sleep header link count");
  equal((headerMarkup.match(/<button\b/g) ?? []).length, 1, "Sleep header button count");
  assert(
    headerMarkup.includes('<a class="wordmark" href="../" aria-label="Macro Longevity — home">Macro Longevity</a>') &&
      headerMarkup.includes('<nav class="pillar-nav" aria-label="Pillars">') &&
      headerMarkup.includes('class="theme-toggle"') && headerMarkup.includes("data-theme-toggle"),
    "Sleep header must carry the wordmark, unified pillar navigation and theme toggle"
  );
  assert(
    !/pillar-tab|chapter-nav|header-actions|menuToggle|header-util|data-motion-toggle|data-open-sources/.test(headerMarkup),
    "Sleep header must not carry chapter nav, utilities or pause controls"
  );
  equal((sleepHtml.match(/<nav\b/g) ?? []).length, 1, "Sleep page navigation count");
  assertPillarNav(sleepHtml, { label: "Sleep", currentIndex: 0 });
  const headerIndex = sleepHtml.indexOf('<header class="site-header">');
  const headerEndIndex = sleepHtml.indexOf("</header>", headerIndex);
  const sleepNavIndex = sleepHtml.indexOf('<nav class="pillar-nav"');
  const contentIndex = sleepHtml.indexOf('<div class="pillar-content">');
  assert(
    sleepHtml.includes('<div class="site-header-wrap">') && headerIndex !== -1 &&
      sleepNavIndex > headerIndex && sleepNavIndex < headerEndIndex && headerEndIndex < contentIndex,
    "Sleep navigation must sit inside the sticky header before the pillar content"
  );
  assert(
    !sleepHtml.includes("data-chapter-link") && !sleepHtml.includes("data-menu-link") &&
      !sleepHtml.includes("data-motion-toggle") && !sleepHtml.includes("data-open-sources") &&
      !sleepHtml.includes("data-back-top") && !sleepHtml.includes("chapterMenu") && !sleepHtml.includes("menuToggle"),
    "chapter links, contents menu and utility hooks must be removed"
  );
  assert(!/<p class="kicker"/.test(sleepHtml), "numbered chapter kickers must be removed");
  const chapterNumberProbe = sleepHtml
    .replace(/<footer[\s\S]*?<\/footer>/g, "")
    .replace(/<svg\b[\s\S]*?<\/svg>/g, "");
  assert(!/\b0[123]\b/.test(chapterNumberProbe), "01/02/03 chapter numbering must be removed outside footer citations and SVG markers");
  assert(!sleepHtml.includes('class="chap"') && !sleepHtml.includes('class="chap '), "old chapter switching controls must be removed");
  assert(!sleepHtml.includes("chapdock") && !sleepHtml.includes("chapnav"), "old chapter wrappers must be removed");
  assert(!sleepHtml.includes("data-chap="), "old chapter switching attributes must be removed");
  for (const banned of ["viewHome", "mockbar", "Phase 2 mockup", "homeBtn", 'id="approve"']) {
    assert(!sleepHtml.includes(banned), `mock-only markup still present: ${banned}`);
  }
});

check("sleep/index.html head metadata and theme toggle", () => {
  const title = sleepHtml.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const description = sleepHtml.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
  assert(title.length >= 20 && title.length <= 65, `title length ${title.length}`);
  assert(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert(title.includes("Sleep") && title.includes("Macro Longevity"), "Sleep title missing");
  assert(sleepHtml.includes('<meta name="theme-color" content="#F4F0E8">'), "initial theme-color");
  assert(!/<link[^>]+rel="canonical"/.test(sleepHtml), "canonical URL waits for a known deployment origin");
  for (const font of [
    "../assets/fonts/newsreader-latin.woff2",
    "../assets/fonts/newsreader-italic-latin.woff2",
    "../assets/fonts/publicsans-latin.woff2"
  ]) {
    assert(sleepHtml.includes(`<link rel="preload" href="${font}"`), `preload missing for ${font}`);
  }
  for (const href of ["../styles/tokens.css", "../styles/app.css", "../styles/pillar.css", "../styles/sleep.css"]) {
    assert(sleepHtml.includes(`<link rel="stylesheet" href="${href}">`), `stylesheet missing: ${href}`);
  }
  assert(
    sleepHtml.indexOf('../styles/pillar.css') > sleepHtml.indexOf('../styles/app.css') &&
      sleepHtml.indexOf('../styles/pillar.css') < sleepHtml.indexOf('../styles/sleep.css'),
    "shared pillar.css must load after app.css and before sleep.css"
  );
  assert(sleepHtml.includes('<script src="../js/app.js"></script>'), "shared app.js missing");
  assert(
    sleepHtml.indexOf('<script src="../js/vendor/d3-sleep.min.js" defer></script>') !== -1,
    "local D3 script missing"
  );
  assert(sleepHtml.indexOf('<script src="../js/sleep.js" defer></script>') !== -1, "sleep.js missing");
  assert(
    sleepHtml.indexOf("../js/vendor/d3-sleep.min.js") < sleepHtml.indexOf("../js/sleep.js"),
    "D3 must load before sleep.js"
  );
  const buttonMatch = sleepHtml.match(/<button[^>]*data-theme-toggle[^>]*>([\s\S]*?)<\/button>/);
  assert(buttonMatch, "theme toggle button missing");
  const opening = buttonMatch[0].slice(0, buttonMatch[0].indexOf(">") + 1);
  assert(/\bhidden\b/.test(opening), "theme toggle must start hidden");
  assert(/aria-label="Switch to (dark|light) theme"/.test(opening), "theme toggle needs an action aria-label");
  equal((sleepHtml.match(/<button[^>]*data-theme-toggle/g) ?? []).length, 1, "theme toggle count");
  const inner = buttonMatch[1];
  equal((inner.match(/<svg\b/g) ?? []).length, 2, "theme toggle icon count");
  equal((inner.match(/aria-hidden="true"/g) ?? []).length, 2, "theme icons must be aria-hidden");
  equal((inner.match(/focusable="false"/g) ?? []).length, 2, "theme icons must set focusable false");
  assert(!/<path\b/i.test(inner), "theme icons must use simple primitives, not paths");
  assert(inner.includes('class="theme-icon theme-icon-moon"') && inner.includes('class="theme-icon theme-icon-sun"'), "moon and sun icons missing");
  assert(inner.includes('<mask id="theme-moon-mask">') && inner.includes('mask="url(#theme-moon-mask)"'), "moon mask missing");
  assert(/<span class="theme-label">Dark<\/span>/.test(inner), "theme toggle must show the action word Dark initially");
});

check("sleep/index.html uses only existing relative URLs (https only in source citations)", () => {
  const footerStart = sleepHtml.indexOf("<footer");
  assert(footerStart !== -1, "footer missing");
  let external = 0;
  for (const match of sleepHtml.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const attr = match[1];
    const ref = match[2];
    const inFooter = match.index > footerStart;
    if (attr === "href" && ref.startsWith("https://")) {
      assert(inFooter, `external URL outside footer: ${ref}`);
      external += 1;
      continue;
    }
    if (ref.startsWith("#")) continue;
    assert(!ref.startsWith("/"), `root-relative URL not allowed: ${ref}`);
    assert(!/^[a-z][a-z0-9+.-]*:/i.test(ref), `external URL only allowed for footer sources: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "") continue;
    let target;
    if (path === "../") target = "index.html";
    else if (path === "./") target = "sleep/index.html";
    else if (path.startsWith("../")) target = path.slice(3);
    else target = `sleep/${path}`;
    if (target.endsWith("/")) target += "index.html";
    assert(exists(target), `missing local target: ${ref} -> ${target}`);
  }
  equal(external, 40, "sleep footer source link count");
});

check("Sleep inline SVG colours stay on tokens and classes", () => {
  const svgs = sleepHtml.match(/<svg\b[\s\S]*?<\/svg>/g) ?? [];
  assert(svgs.length >= 3, "expected inline SVGs on the Sleep page");
  for (const svg of svgs) {
    const withoutMasks = svg.replace(/<mask\b[\s\S]*?<\/mask>/g, "");
    assert(!/#[0-9a-f]{3,8}\b/i.test(withoutMasks), "inline SVG uses a raw hex colour outside a mask");
    assert(!/\brgba?\(|\bhsla?\(/i.test(withoutMasks), "inline SVG uses a raw rgb/hsl colour outside a mask");
    for (const match of withoutMasks.matchAll(/\b(fill|stroke)="([^"]*)"/g)) {
      const value = match[2];
      if (value === "none" || value === "currentColor" || value.startsWith("url(#")) continue;
      assert(false, `inline SVG ${match[1]} must use a token class or currentColor: ${value}`);
    }
  }
});

check("Sleep footer keeps notes and citations inside a collapsed disclosure", () => {
  const footerMatch = sleepHtml.match(/<footer\b[\s\S]*?<\/footer>/);
  assert(footerMatch, "footer missing");
  const footer = footerMatch[0];
  const details = footer.match(/<details class="footer-disclosure"\s+id="sourcesDisclosure">([\s\S]*?)<\/details>/);
  assert(details, "footer must use a native details disclosure");
  assert(!/^<details[^>]*\sopen\b/.test(details[0]), "footer disclosure must be collapsed by default");
  assert(details[0].includes('<summary class="footer-summary">Sources &amp; notes</summary>'), "footer summary label missing");
  assert(
    !footer.replace(details[0], "").replace(/<\/?footer\b[^>]*>/g, "").trim(),
    "all footer notes and citations must live inside the disclosure"
  );
  const ol = details[0].match(/<ol class="sources"[\s\S]*?<\/ol>/);
  assert(ol, "sources list missing");
  const entries = [...ol[0].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
  equal(entries.length, 17, "source entry count");
  for (const entry of entries) {
    assert(entry.includes(" — "), `source entry must read "Label — Source": ${entry.slice(0, 40)}`);
    assert(entry.includes('<a href="https://'), `source entry needs a citation link: ${entry.slice(0, 40)}`);
    const entryText = decodeEntities(entry.replace(/<[^>]+>/g, "")).trim();
    assert(!/\.$/.test(entryText), `source entry should not end with a period: ${entry.slice(0, 40)}`);
  }
  for (const copy of [
    "General information — not medical advice.",
    "Singapore units: °C · % RH · ppm · dB · mg · h",
    "Supplements are not US FDA-approved for sleep.",
    "US openFDA/DailyMed records were checked",
    "EU, UK, AU and CA regulators were not",
    "FAERS/CAERS reports are voluntary"
  ]) {
    assert(details[0].includes(copy), `footer caveat missing: ${copy}`);
  }
  assert(details[0].includes("H-1079-2026"), "Adndale recall citation H-1079-2026 missing");
  assert(details[0].includes("H-0218-2027"), "Ashwagandha recall citation H-0218-2027 missing");
});

check("Sleep page carries the approved copy, helpers and caveats", () => {
  const requiredHtml = [
    "7–8 h",
    "nightly reference",
    "One night, three moves.",
    "Fix the room first.",
    "Tap a number in the room — four settings do most of the work.",
    "Helpers, ranked by evidence.",
    "Rule out clinical causes first; for chronic insomnia, CBT-I is first-line. Then start with the free levers, and supplements and melatonin sized by the evidence.",
    "Everyday levers and supplements",
    "ACP 2016: cognitive behavioural therapy for insomnia is initial treatment — by self-help, web, phone or clinician.",
    "Low mood, anxiety or chronic insomnia — ask a clinician to check underlying causes.",
    "24–26 °C",
    "RH under 60%",
    "CO<sub>2</sub>",
    "Levers &amp; supplements",
    "Caffeine",
    "Alcohol",
    "Exercise",
    "Warm shower",
    "Supplements",
    "Rule out first",
    "Some sleep problems need a clinician, not a supplement.",
    "CBT-I",
    "Cool room · fixed wake ·",
    "0% baseline",
    "A marker, not a verdict.",
    "All-cause mortality vs the 7–8 h baseline · 79 observational cohorts",
    "Linked — not proven cause.",
    "People sleeping 9+ h had 34% higher all-cause mortality",
    "Example window: 23:00–07:00 sleep block (7–8 h). Dark, quiet, 24–26 °C and RH under 60%.",
    "21:00",
    "23:00–07:00",
    "07:00",
    "Practical example windows",
    "guidance, not a proven target",
    "General information — not medical advice."
  ];
  for (const text of requiredHtml) {
    assert(sleepHtml.includes(text), `expected Sleep copy missing: ${text}`);
  }
  for (const removed of [
    "only approved use in NZ",
    "age 55+",
    "self-help, web, phone, app",
    "CO₂",
    "Tap the room",
    "Tap anything",
    "Tap a group",
    "Supplements people ask about",
    "Also asked about",
    "Melatonin is a clock tool, not a sleeping pill.",
    "<dd>reference</dd>",
    "A marker, not a goal.",
    "Shift work",
    "Four settings do most of the work.",
    "Check first — levers &amp; supplements",
    "Start with the free levers, then supplements and melatonin sized by the evidence. Rule out clinical causes first; for chronic insomnia, CBT-I is first-line.",
    "room-chips",
    "rchip",
    "supp-bar",
    "supp-face",
    "AASM 2026",
    "If sleep breaks, fix the cause first.",
    "Sleep length is a signal, not a score. Regular nights are about timing.",
    "CBT-I helps; the cause matters too.",
    "All-cause mortality vs the 7–8 h goal · 79 observational cohorts",
    "<dd>Goal</dd>",
    "Regular night",
    "Time the light.",
    "Dim lights &amp; screens down",
    "id=\"longCard\"",
    "long-card",
    "care-long",
    "care-stack",
    "night-dial",
    "night-list",
    "data-chap=\"care\"",
    "data-chapter=\"care\"",
    "04 · Care"
  ]) {
    assert(!sleepHtml.includes(removed), `removed or wrong Sleep copy still present: ${removed}`);
  }
  assert(!/\bshift\b/i.test(sleepHtml + sleepJs + sleepCss), "shift-work wording must be removed from Sleep");
  const requiredJs = [
    "Magnesium glycinate",
    "Chamomile",
    "Kiwifruit",
    "Tart cherry",
    "L-theanine",
    "Weighted blanket",
    "Glycine",
    "Valerian",
    "Taurine",
    "Ashwagandha",
    "CBD",
    "Melatonin",
    "No human sleep trial of taurine alone.",
    "CO<sub>2</sub> under 800 ppm",
    "Dark · under 35 dB",
    "Steady sound can mask intermittent noise, but loud continuous noise still disrupts sleep.",
    "I² 88% and 9/10 studies at high bias risk.",
    "No — Singapore legal stop",
    "SG prohibited",
    "No clear benefit",
    "Safety flag",
    "A clock tool, not a sleeping pill.",
    "Circadin 2 mg prolonged-release",
    "Clock tool",
    "Cut-off ~9 h before bed",
    "No nightcap",
    "Aerobic first",
    "10 min, 1–2 h before bed",
    "Example window: 21:00 dim lights and screens (2 h before sleep)",
    "21:30 start wind-down (90 min before)",
    "Example window: 23:00–07:00 sleep block (7–8 h)",
    "Example window: 07:00 wake + bright light (within 30 min)",
    "keep the same wake time on weekends"
  ];
  for (const text of requiredJs) {
    assert(sleepJs.includes(text), `expected Sleep script copy missing: ${text}`);
  }
});

check("D3 vendor file is local, attributed, and loaded before sleep.js", () => {
  assert(d3Vendor.startsWith("/*! d3-sleep.min.js — local D3 v7.9.0 subset"), "D3 vendor banner missing");
  assert(d3Vendor.includes("d3-selection, d3-scale, d3-shape, d3-array, d3-ease"), "D3 module list missing from banner");
  assert(d3Vendor.includes("ISC license"), "D3 license note missing from banner");
  assert(d3Vendor.includes("var d3=(()=>") || d3Vendor.includes("var d3=(()"), "D3 global bundle missing");
  assert(d3Vendor.length > 40000, "D3 subset is unexpectedly small");
  assert(d3License.includes("Copyright 2010-2023 Mike Bostock"), "D3 license copyright missing");
  assert(d3License.includes("Permission to use, copy, modify"), "D3 license text missing");
  assert(sleepHtml.indexOf("../js/vendor/d3-sleep.min.js") < sleepHtml.indexOf("../js/sleep.js"), "D3 must precede sleep.js");
  assert(!/<script[^>]+src="https?:/i.test(sleepHtml), "sleep page must not load a remote script");
  assert(!/d3@|unpkg|jsdelivr|cdnjs/i.test(sleepHtml + sleepJs), "sleep page references a D3 CDN");
});

check("Sleep stylesheet and script stay on tokens and meet target and type floors", () => {
  assert(!/#[0-9a-f]{3,8}\b/i.test(sleepCss), "sleep.css contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(sleepCss), "sleep.css contains a raw rgb/hsl color");
  assert(!/gradient\(/i.test(sleepCss), "sleep.css contains a CSS gradient");
  assert(!/box-shadow|text-shadow/i.test(sleepCss), "sleep.css contains a shadow");
  assert(!/overflow-x\s*:\s*hidden/i.test(sleepCss), "sleep.css must not hide overflow");
  assert(!/#[0-9a-f]{3,8}\b/i.test(sleepJs), "sleep.js contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(sleepJs), "sleep.js contains a raw rgb/hsl color");
  for (const match of sleepCss.matchAll(/font-family\s*:\s*([^;]+);/g)) {
    assert(/^var\(--font-(serif|sans)\)$/.test(match[1].trim()), `sleep.css has a raw font-family: ${match[1].trim()}`);
  }
  const jsLocalVars = {};
  for (const match of sleepJs.matchAll(/setProperty\(\s*["'](--[a-z0-9-]+)["']/g)) {
    jsLocalVars[match[1]] = "runtime";
  }
  const sleepVars = { ...allTokenVars, ...extractVars(appCss), ...extractVars(pillarCss), ...extractVars(sleepCss), ...jsLocalVars };
  for (const match of sleepCss.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
    assert(sleepVars[match[1]], `sleep.css references missing custom property ${match[1]}`);
  }
  for (const match of sleepJs.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
    assert(sleepVars[match[1]], `sleep.js references missing custom property ${match[1]}`);
  }
  for (const match of sleepCss.matchAll(/font-size\s*:\s*([^;]+);/g)) {
    const value = match[1].trim();
    if (value.startsWith("clamp(")) {
      const min = value.match(/^clamp\(([\d.]+)rem/);
      assert(min && parseFloat(min[1]) >= 0.75, `sleep.css clamp font-size drops below 0.75rem: ${value}`);
    } else if (value.endsWith("rem")) {
      assert(parseFloat(value) >= 0.75, `sleep.css font-size below 0.75rem: ${value}`);
    } else if (value.endsWith("px")) {
      assert(parseFloat(value) >= 12, `sleep.css font-size below 12px: ${value}`);
    } else if (value.startsWith("var(--")) {
      assert(allTokenVars[value.slice(4, -1).trim()], `sleep.css font-size references missing token ${value}`);
    } else if (!value.endsWith("em")) {
      assert(false, `sleep.css uses an unapproved font-size value: ${value}`);
    }
  }
  const rule = (selector) => {
    const start = sleepCss.indexOf(`${selector} {`);
    assert(start !== -1, `sleep.css missing ${selector} rule`);
    return cssBlockAt(sleepCss, start);
  };
  assert(rule(".station").includes("min-height: 46px"), ".station must keep a 44px+ target");
  assert(rule(".duration-summary").includes("min-height: 44px"), "duration caveat summary must keep a 44px target");
  assert(rule(".node-text").includes("opacity: 1"), ".node-text must stay fully opaque for AA contrast");
  assert(rule(".node-back").includes("fill: var(--night)"), ".node-back must be an opaque night disc");
  assert(rule(".node-core").includes("opacity: 0.45"), ".node-core inactive opacity must stay 0.45");
  assert(
    /\.arc-node\.is-active \.node-core\s*\{[^}]*opacity:\s*1/.test(sleepCss),
    "active node core must be opaque"
  );
  const backIndex = sleepJs.indexOf('"node-back"');
  const coreIndex = sleepJs.indexOf('"node-core"');
  assert(backIndex !== -1 && coreIndex !== -1 && backIndex < coreIndex, "night node backing disc must precede the core");
  assert(
    /nodes\.append\("circle"\)\.attr\("r", 10\.5\)\.attr\("class", "node-back"\)/.test(sleepJs),
    "night node backing disc missing"
  );
  const colors = frontmatter.colors;
  for (const tone of ["night-signal", "night-indigo", "night-ochre"]) {
    const core = mixHex(colors[tone], colors.night, 0.45);
    const inactive = contrast(colors["night-ink"], core);
    assert(inactive >= 4.5, `inactive night node label on ${tone} is ${inactive.toFixed(2)}:1`);
    const active = contrast(colors.night, colors[tone]);
    assert(active >= 4.5, `active night node label on ${tone} is ${active.toFixed(2)}:1`);
  }
  for (const selector of [".cfchip"]) {
    assert(rule(selector).includes("min-height: 44px"), `${selector} must keep a 44px target`);
  }
  assert(!sleepCss.includes(".rchip") && !sleepCss.includes(".room-chips"), "removed Room chip styles still present");
  assert(rule(".supp-row").includes("min-height: 44px"), ".supp-row must keep a 44px+ target");
  assert(rule(".supp-close").includes("width: 44px") && rule(".supp-close").includes("height: 44px"), ".supp-close must keep a 44px target");
  assert(rule(".to-top").includes("min-width: 44px") && rule(".to-top").includes("min-height: 44px"), ".to-top must keep a 44px+ target");
  assert(rule(".rp-close").includes("width: 44px") && rule(".rp-close").includes("height: 44px"), ".rp-close must keep a 44px target");
  assert(rule(".hot").includes("width: 44px") && rule(".hot").includes("height: 44px"), ".hot must keep a 44px target");
  assert(
    rule(".read--dark").includes("border-color: var(--night-hairline)") &&
      rule(".read--dark").includes("background-color: var(--night-raised)") &&
      rule(".read--dark").includes("color: var(--night-muted)"),
    ".read--dark must restyle the Night read pill on night tokens"
  );
  for (const selector of [".duration-copy", ".cf-body", ".cf-note", ".sp-body", ".sp-note"]) {
    assert(rule(selector).includes("max-width: 68ch;"), `${selector} must keep a 68ch prose measure`);
  }
  const reducedStart = sleepCss.indexOf("@media (prefers-reduced-motion: reduce)");
  assert(reducedStart !== -1, "sleep.css reduced-motion rule missing");
  const reducedBlock = cssBlockAt(sleepCss, reducedStart);
  for (const selector of [".star", ".r-star", ".fan", ".air path", ".hot-dot::before", ".cbt-path", ".room-pop", ".room-pop.is-open", ".scene", ".supp-row", ".rp-close", ".moment-dot", ".to-top", ".duration-summary::after"]) {
    assert(reducedBlock.includes(selector), `reduced motion must cover ${selector}`);
  }
  assert(
    cssBlockAt(appCss, appCss.indexOf("@media (prefers-reduced-motion: reduce)")).includes(".footer-disclosure[open] .footer-panel") &&
      cssBlockAt(appCss, appCss.indexOf("@media (prefers-reduced-motion: reduce)")).includes(".pillar-nav-item"),
    "reduced motion must cover the pillar nav item and footer disclosure"
  );
  assert(
    pillarCss.includes(".pillar-body .pillar-main") && pillarCss.includes(".pillar-body .site-footer") &&
      /:root\s*\{[^}]*--safe-top:\s*env\(safe-area-inset-top, 0px\)[^}]*--pillar-header-h:\s*3rem[^}]*--pillar-header-total-h:\s*calc\(var\(--pillar-header-h\) \+ var\(--safe-top\)\)[^}]*--pillar-bottom-nav-h:\s*3\.5rem/.test(appCss) &&
      !sleepCss.includes("--sleep-") && !pillarCss.includes("--sleep-") && sleepCss.includes("@media (min-width: 75rem)"),
    "Sleep and the shared pillar shell must use shared shell vars, focal staging and footer"
  );
  assert(
    rule("html").includes("scrollbar-gutter: auto") &&
      cssBlockAt(appCss, appCss.indexOf("html {")).includes("scrollbar-gutter: stable") &&
      rule(".chapter").includes("padding-inline: max(var(--gutter), env(safe-area-inset-left, 0px))") &&
      cssBlockAt(appCss, appCss.indexOf(".site-header {")).includes("width: 100%") &&
      cssBlockAt(appCss, appCss.indexOf(".site-header {")).includes("max-width: none") &&
      !/--sleep-max\b/.test(sleepCss),
    "Sleep page and the shared top bar must span the full viewport width with safe gutters"
  );
  assert(
    !/\.chap(?![a-z-])/.test(sleepCss) && !sleepCss.includes("chapdock") && !sleepCss.includes("chapnav") &&
      !sleepCss.includes("chapter-nav") && !sleepCss.includes("chapter-menu") && !sleepCss.includes("chapter-link") &&
      !sleepCss.includes("menu-toggle") && !sleepCss.includes("header-actions") && !sleepCss.includes("header-util") &&
      !sleepCss.includes("is-motion-paused") && !sleepCss.includes("has-menu-open") && !/\.kicker\s*\{/.test(sleepCss),
    "old chapter navigation, contents menu, header utilities, kickers and pause styles must be removed"
  );
  assert(!sleepCss.includes("scroll-padding-top"), "chapter scroll padding must be removed");
  assert(!sleepCss.includes("@media (min-width: 62rem)") && !sleepCss.includes("60rem"), "old rail widening breakpoints must be removed");
  assert(!/@media \(min-width: 80rem\)/.test(sleepCss) && !/@media \(max-width: 26rem\)/.test(sleepCss), "obsolete header utility breakpoints must be removed");
  const desktopFullStart = sleepCss.indexOf("@media (min-width: 75rem)");
  const desktopFullBlock = desktopFullStart === -1 ? "" : cssBlockAt(sleepCss, desktopFullStart);
  assert(
    rule(".chapter").includes("padding-inline: max(var(--gutter), env(safe-area-inset-left, 0px))") &&
      rule(".chapter--night").includes("background-color: var(--night)") &&
      /\.chapter--room,\s*\.chapter--helpers\s*\{[^}]*min-height:\s*calc\(100svh - var\(--pillar-header-total-h\)\)/.test(desktopFullBlock) &&
      /\.night-focal\s*\{[^}]*min-height:\s*calc\(100svh - var\(--pillar-header-total-h\)\)/.test(desktopFullBlock),
    "full-height chapter acts must be scoped inside the desktop breakpoint"
  );
  const durationStart = sleepCss.indexOf(".duration-band {");
  assert(durationStart !== -1, "duration band rule missing");
  assert(
    cssBlockAt(sleepCss, durationStart).includes("border-top: 1px solid var(--night-hairline)"),
    "duration band must be separated inside the night card by a hairline"
  );
  const durationCompareRule = sleepCss.match(/^\.duration-compare \{[\s\S]*?^\}/m);
  assert(
    durationCompareRule && durationCompareRule[0].includes("grid-template-columns: repeat(3, minmax(0, 1fr))") &&
      rule(".duration-compare > .is-baseline").includes("var(--night-signal)") &&
      rule(".duration-compare .is-baseline dd").includes("color: var(--night-signal)"),
    "duration band must show a three-stop scale with a distinguished baseline"
  );
  assert(
    rule(".duration-summary:focus-visible").includes("outline: 2px solid var(--night-signal)") &&
      rule(".duration-caveat[open] .duration-summary::after").includes("rotate(-135deg)"),
    "duration caveat needs a visible focus ring and open state"
  );
  assert(rule(".arc-band").includes("stroke-opacity: 0.24"), "active station segment band must stay subtle");
  assert(
    sleepJs.includes("var bandPaths = SEGMENTS.map") &&
      sleepJs.includes("function morphBand(index)") &&
      sleepJs.includes('arc.band.attr("d", arc.bandPaths[index])') &&
      sleepJs.includes('arc.band.attr("d", arc.pathAt(arc.bandT0, arc.bandT1, 208, 32))') &&
      sleepJs.includes("morphBand(index)"),
    "station changes must morph and recolour the active arc segment along the curve"
  );
  assert(
    sleepJs.includes("function buildNight()") && sleepJs.includes("function buildRoom()") &&
      sleepJs.includes("function buildHelpers()"),
    "single-page boot must initialise night, room and helpers visuals"
  );
  for (const dead of [
    ".care-stack", ".night-card", ".night-dial", ".night-list", ".long-card", ".long-inner", ".long-face", ".long-toggle",
    ".room-chips", ".rchip", ".supp-bar", ".supp-bar-fill", ".supp-row-inner", ".supp-face", ".supp-name-wrap",
    ".supp-back-left", ".supp-back-right", ".supp-action", "perspective:", "rotateY"
  ]) {
    assert(!sleepCss.includes(dead), `old or removed Sleep style still present: ${dead}`);
  }
  assert(!sleepJs.includes("supp-bar") && !sleepJs.includes("supp-face") && !sleepJs.includes("supp-action") && !sleepJs.includes("rchip"), "removed supplement/Room script hooks still present");
  assert(
    /\.site-header-wrap\s*\{[^}]*position:\s*sticky[^}]*width:\s*100%/.test(appCss) &&
      /\.supp-detail\s*\{[^}]*position:\s*sticky/.test(sleepCss),
    "Sleep must anchor its full-width sticky header and wide supplement pane"
  );
  assert(
    cssBlockAt(pillarCss, pillarCss.indexOf(".pillar-body .site-footer {")).includes("calc(var(--pillar-bottom-nav-h) + 4rem + env(safe-area-inset-bottom, 0px))") &&
      /\.night-focal\s*\{[^}]*min-height:\s*calc\(100svh - var\(--pillar-header-total-h\) - var\(--pillar-bottom-nav-h\) - env\(safe-area-inset-bottom, 0px\)\)/.test(sleepCss) &&
      /@media \(width < 75rem\)\s*\{[\s\S]*?\.to-top\s*\{[^}]*bottom:\s*calc\(var\(--pillar-bottom-nav-h\) \+ var\(--space-3\) \+ env\(safe-area-inset-bottom, 0px\)\)/.test(sleepCss),
    "mobile bottom nav must clear the Night focal view, footer and Top shortcut"
  );
  const pillarDesktopStart = pillarCss.indexOf("@media (min-width: 75rem)");
  const pillarDesktop = pillarDesktopStart === -1 ? "" : cssBlockAt(pillarCss, pillarDesktopStart);
  assert(
    /\.pillar-body\s+\.site-footer\s*\{[^}]*padding-bottom:\s*max\(5rem,\s*calc\(4\.5rem \+ env\(safe-area-inset-bottom,\s*0px\)\)\)/.test(pillarDesktop),
    "desktop pillar footer must restore compact bottom padding"
  );
  const sleepDesktopStart = sleepCss.indexOf("@media (min-width: 75rem)");
  const sleepDesktopBreak = sleepDesktopStart === -1 ? "" : cssBlockAt(sleepCss, sleepDesktopStart);
  assert(
    /\.night-focal,\s*\.room-focal\s*\{[^}]*position:\s*sticky[^}]*top:\s*var\(--pillar-header-total-h\)/.test(sleepDesktopBreak),
    "desktop Night and Room focal stages must be sticky below the header"
  );
  assert(
    /\.night-focal\s*\{[^}]*z-index:\s*0/.test(sleepDesktopBreak) &&
      rule(".duration-band").includes("background-color: var(--night)") &&
      rule(".duration-band").includes("z-index: 1"),
    "duration sheet must paint opaquely above the sticky Night focal stage"
  );
  assert(
    !/\.nightcard\s*\{[^}]*overflow:\s*hidden/.test(sleepCss) &&
      /\.sky\s*\{[^}]*overflow:\s*clip/.test(sleepCss),
    "sticky focal ancestors must not clip with overflow hidden; sky uses clip"
  );
  assert(
    !/scroll-snap/.test(sleepCss) && !/(^|[;{\s])scroll-behavior\s*:/m.test(sleepCss),
    "Sleep must not use scroll-snap or CSS scroll-jacking"
  );
  const narrowStart = sleepCss.indexOf("@media (max-width: 35rem)");
  assert(narrowStart !== -1, "narrow phone breakpoint missing");
  const narrowBlock = cssBlockAt(sleepCss, narrowStart);
  assert(
    narrowBlock.includes(".room-pop {") &&
      narrowBlock.includes("width: min(17rem, calc(100% - 1.5rem));") &&
      narrowBlock.includes(".scene.has-pop {") &&
      narrowBlock.includes("min-height: 24rem;") &&
      !narrowBlock.includes(".rchip"),
    "narrow phone styles must widen the Room popup without chip rules"
  );
  const wideStart = sleepCss.indexOf("@media (min-width: 48rem)");
  assert(
    wideStart !== -1 &&
      cssBlockAt(sleepCss, wideStart).includes("grid-template-columns: minmax(0, 0.96fr) minmax(0, 1.04fr)") &&
      cssBlockAt(sleepCss, wideStart).includes(".supp-close {"),
    "wide view must split the supplement list and evidence pane in two columns"
  );
  for (const side of ["below", "above", "left", "right"]) {
    assert(
      rule(`.room-pop[data-side="${side}"]`).includes("--pop-x") && rule(`.room-pop[data-side="${side}"]`).includes("--pop-y"),
      `directional popup offset missing for ${side}`
    );
  }
  assert(sleepCss.includes(".to-top.is-visible") && sleepCss.includes("env(safe-area-inset-bottom"), "Top button visibility and safe-area rules missing");
  assert(sleepCss.includes("@media (width < 75rem)") && !sleepCss.includes("63.99rem") && sleepCss.includes(".to-top span"), "Top button must collapse to its 44px icon below 75rem");
  assert(rule(".takeaway").includes("background-color: var(--night-raised)") && rule(".takeaway").includes("border: 1px solid var(--night-hairline)"), "takeaway strip must keep a visible boundary in both themes");
  assert(sleepJs.includes("setSupp(state.supp, true);") && sleepJs.includes("if (id === \"supplements\")"), "Supplements chip must render the pane once with the panel reveal");
  assert(sleepCss.includes(".duration-caveat[open] .duration-caveat-body") && appCss.includes(".footer-disclosure[open] .footer-panel"), "Caveat and footer disclosure reveals missing");
  assert(appCss.includes("@keyframes panelReveal") && sleepCss.includes("@keyframes riseIn"), "Shared and Sleep micro-interaction keyframes missing");
  const sourcesStart = pillarCss.indexOf(".pillar-body .sources li {");
  assert(
    sourcesStart !== -1 && cssBlockAt(pillarCss, sourcesStart).includes("padding-left: 1.75rem"),
    "two-digit footer citation markers need extra clearance"
  );
  assert(sleepCss.includes(".hot[data-room=\"temp\"]"), "hotspot positions must be CSS-driven");
});

check("Sleep dossier shell, reduced motion and charts stay wired", () => {
  assert(sleepHtml.includes('<div class="site-header-wrap">'), "sticky header wrapper missing");
  assert(sleepHtml.includes('<div class="pillar-content">') && !sleepHtml.includes("pillar-shell"), "pillar content wrapper missing or old shell remains");
  const headerMatch = sleepHtml.match(/<header class="site-header">([\s\S]*?)<\/header>/);
  assert(headerMatch, "Sleep site header missing");
  const headerMarkup = headerMatch[1];
  equal((headerMarkup.match(/<a\b/g) ?? []).length, 7, "Sleep header link count");
  equal((headerMarkup.match(/<button\b/g) ?? []).length, 1, "Sleep header button count");
  assert(
    /<a class="wordmark" href="\.\.\/" aria-label="Macro Longevity — home">Macro Longevity<\/a>/.test(headerMarkup) &&
      headerMarkup.includes('<nav class="pillar-nav" aria-label="Pillars">') &&
      /<button class="theme-toggle"[^>]*data-theme-toggle[^>]*hidden/.test(headerMarkup),
    "Sleep header must carry the wordmark, unified pillar navigation and hidden theme toggle"
  );
  assert(
    !/pillar-tab|chapter-nav|header-actions|menuToggle|header-util|data-motion-toggle|data-open-sources/.test(headerMarkup),
    "Sleep header must not carry chapter nav, utilities or pause controls"
  );
  assertPillarNav(sleepHtml, { label: "Sleep", currentIndex: 0 });
  equal((sleepHtml.match(/<nav\b/g) ?? []).length, 1, "Sleep page navigation count");
  const headerIndex = sleepHtml.indexOf('<header class="site-header">');
  const headerEndIndex = sleepHtml.indexOf("</header>", headerIndex);
  const navStart = sleepHtml.indexOf('<nav class="pillar-nav"');
  const contentStart = sleepHtml.indexOf('<div class="pillar-content">');
  assert(
    headerIndex !== -1 && navStart > headerIndex && navStart < headerEndIndex && headerEndIndex < contentStart,
    "Sleep navigation must sit inside the sticky header before the pillar content"
  );
  assert(
    !sleepHtml.includes("data-chapter-link") && !sleepHtml.includes("data-menu-link") &&
      !sleepHtml.includes("data-motion-toggle") && !sleepHtml.includes("data-open-sources") &&
      !sleepHtml.includes("data-back-top") && !sleepHtml.includes("chapterMenu") && !sleepHtml.includes("menuToggle"),
    "chapter navigation, contents menu and utility hooks must be removed"
  );
  assert(!/<p class="kicker"/.test(sleepHtml) && !/\.kicker\s*\{/.test(sleepCss), "chapter kickers must be removed");
  const numberedProbe = sleepHtml
    .replace(/<footer[\s\S]*?<\/footer>/g, "")
    .replace(/<svg\b[\s\S]*?<\/svg>/g, "");
  assert(!/\b0[123]\b/.test(numberedProbe), "01/02/03 chapter numbering must be removed outside footer citations and SVG markers");
  assert(sleepHtml.includes('id="durationBand"') && sleepHtml.includes('id="durationChart"') === false, "duration chart host must be script-built beside the semantic list");
  assert(sleepHtml.includes('<dl class="duration-compare">'), "semantic duration list must remain in markup as the chart text equivalent");
  assert(sleepHtml.includes("data-reveal"), "progressive reveal hooks missing");

  for (const fn of [
    "function systemReduced()", "function bindReducedMotion()", "function snapStaticMotion()",
    "function finishActiveAnims()", "function buildDurationChart()", "function drawDurationChart(",
    "function drawCbtPath(", "function buildReveals()", "function buildTopButton()",
    "function scrollTopAndFocus()", "function buildHelpers()", "function buildNight()", "function buildRoom()"
  ]) {
    assert(sleepJs.includes(fn), `Sleep script missing ${fn}`);
  }
  for (const removed of [
    "motionPaused", "state.motionPaused", "is-motion-paused", "data-motion-toggle", "syncMotionUI",
    "setMotionPaused", "buildMotionToggle", "buildChapterNav", "buildChapterMenu", "openChapterMenu",
    "closeChapterMenu", "menuFocusables", "navQuery", "state.menuOpen", "has-menu-open",
    "data-chapter-link", "data-menu-link", "data-open-sources", "data-back-top", "Pause motion"
  ]) {
    assert(!sleepJs.includes(removed), `removed navigation or manual pause token still present: ${removed}`);
  }
  assert(
    sleepJs.includes("DURATION_DATA") && sleepJs.includes("d3.scaleLinear().domain([0, 40])") &&
      sleepJs.includes('label: "Under 7 h"') && sleepJs.includes('label: "7–8 h"') && sleepJs.includes('label: "9+ h"') &&
      sleepJs.includes('text: "0% baseline"') && sleepJs.includes('rows.className = "dc-rows"') &&
      sleepJs.includes('compare.insertAdjacentElement("afterend", chart)') &&
      sleepJs.includes('band.classList.add("has-chart")') && sleepJs.includes('chart.setAttribute("aria-hidden", "true")'),
    "D3 sleep-duration bar chart must keep the semantic list as its accessible equivalent"
  );
  assert(
    sleepJs.includes('document.documentElement.classList.add("has-sleep-motion")') &&
      sleepJs.includes("new IntersectionObserver") && sleepJs.includes("is-revealed") &&
      sleepJs.includes("finishActiveAnims()") && sleepJs.includes("snapStaticMotion()") &&
      sleepJs.includes("motionQuery.addEventListener") && sleepJs.includes("motionQuery.addListener"),
    "reveal staging and reduced-motion change handling missing"
  );
  assert(
    sleepJs.includes('window.scrollTo({ top: 0, left: 0, behavior: systemReduced() ? "auto" : "smooth" })') &&
      sleepJs.includes("title.focus({ preventScroll: true })") &&
      sleepJs.includes("if (systemReduced() || !ms)") && sleepJs.includes("if (systemReduced() || !el.animate)") &&
      sleepJs.includes('if (!("IntersectionObserver" in window) || systemReduced())'),
    "reduced-motion gating and Top focus behavior missing"
  );
  assert(
    appCss.includes(".site-header-wrap {") && appCss.includes(".pillar-nav {") && appCss.includes(".pillar-nav-item {") &&
      sleepCss.includes(":root.has-sleep-motion [data-reveal]") &&
      !sleepCss.includes(":root.is-motion-paused") && !sleepCss.includes(":root.has-sleep-motion:not(.is-motion-paused)") &&
      !sleepCss.includes(".chapter-menu {") && !sleepCss.includes("html.has-menu-open") &&
      sleepCss.includes(".duration-chart {") && sleepCss.includes(".dc-bar {") && sleepCss.includes(".dc-rows::before {"),
    "sticky header, responsive navigation, chart and reduced-motion reveal styles missing"
  );
  assert(
    cssBlockAt(appCss, appCss.indexOf("@media (prefers-reduced-motion: reduce)")).includes(".pillar-nav-item") &&
      cssBlockAt(appCss, appCss.indexOf("@media (prefers-reduced-motion: reduce)")).includes(".footer-disclosure[open] .footer-panel") &&
      !/\.to-top\s*\{[^}]*display:\s*none/.test(sleepCss),
    "reduced motion must cover the nav item and footer disclosure, and the Top shortcut must stay available"
  );
});

check("shared shell, room popup, sorted supplement rows and long-sleep card stay consistent", () => {
  assert(
    /\.site-header-wrap\s*\{[^}]*position:\s*sticky[^}]*width:\s*100%/.test(appCss) &&
      /\.site-header\s*\{[^}]*width:\s*100%[^}]*max-width:\s*none[^}]*padding-inline:/.test(appCss),
    "shared top bar must stretch edge-to-edge with safe-area gutters"
  );
  assert(!appCss.includes("min-height: 3.625rem"), "bento tier must not change the shared header height");
  const header = cssBlockAt(appCss, appCss.indexOf(".site-header {"));
  assert(header.includes("min-height: var(--pillar-header-h)"), "shared header must stay a 48px bar");
  const desktopTop = cssBlockAt(appCss, appCss.indexOf("@media (min-width: 75rem)"));
  assert(desktopTop.includes("grid-template-columns: minmax(max-content, 1fr) auto minmax(max-content, 1fr)"), "desktop header must center the nav between symmetric side tracks with max-content floors");
  assert(!header.includes("minmax(0, 1fr) auto auto"), "old header grid must be gone");
  const scene = sleepHtml.indexOf('id="scene"');
  const hot = sleepHtml.indexOf('class="hot"');
  const roomPop = sleepHtml.indexOf('id="roomPop"');
  assert(scene !== -1 && scene < hot && hot < roomPop, "room scene, hotspots and popup order");
  assert(
    !sleepHtml.includes("room-chips") && !sleepHtml.includes("rchip") &&
      !sleepCss.includes(".room-chips") && !sleepCss.includes(".rchip") && !sleepJs.includes("rchip"),
    "Room chip row must be removed in favour of numbered hotspots"
  );
  assert(sleepHtml.includes('aria-label="Temperature"') && sleepHtml.includes('aria-label="Humidity"') && sleepHtml.includes('aria-label="Fresh air"') && sleepHtml.includes('aria-label="Dark and quiet"'), "four numbered Room hotspots missing");
  assert(!sleepHtml.includes("roomDetail") && !sleepCss.includes("room-detail") && !sleepJs.includes("roomDetail"), "old room detail panel must be removed");
  assert(!sleepHtml.includes("room-stage") && !sleepCss.includes("room-stage"), "side-by-side room stage must be removed");
  assert(!sleepCss.includes(".pop-below") && !sleepCss.includes(".pop-left"), "old static popup placement classes must be gone");
  for (const side of ["below", "above", "left", "right"]) {
    assert(sleepCss.includes(`.room-pop[data-side="${side}"]::after`), `room popup arrow rule missing for ${side}`);
  }
  assert(sleepJs.includes("function placeRoom") && sleepJs.includes('setAttribute("data-side"'), "anchored room popup placement missing");
  assert(sleepJs.includes('addEventListener("resize"'), "room popup must re-place on resize");
  assert(
    sleepJs.includes("function renderRoom") && sleepJs.includes("function toggleRoom") &&
      sleepJs.includes("pop.inert = true") && sleepJs.includes("pop.inert = false") &&
      sleepJs.includes('scene.classList.toggle("has-pop", !!id)'),
    "room popup controls, inert closing state or scene expansion missing"
  );
  const sceneRuleStart = sleepCss.indexOf(".scene {");
  assert(
    sleepCss.includes(".scene.has-pop") && sceneRuleStart !== -1 && cssBlockAt(sleepCss, sceneRuleStart).includes("min-height: 0"),
    "Room scene must collapse when no popup is open"
  );
  assert(
    sleepJs.includes('event.target.closest("[data-room]")') && sleepJs.includes('event.target.closest("#roomPop")'),
    "outside-click close logic missing"
  );
  assert(sleepJs.includes('event.key !== "Escape"'), "room Escape close missing");
  assert(sleepHtml.includes('id="roomPop" role="region" aria-label="Room setting detail" aria-hidden="true" inert'), "Room popup must start inert and hidden");
  assert(sleepHtml.includes('id="roomLive" aria-live="polite"') && !/id="roomPop"[^>]*aria-live/.test(sleepHtml), "Room live region must exclude the interactive close button");
  assert(sleepJs.includes("pop.inert = true") && sleepJs.includes("pop.inert = false") && sleepJs.includes('scene.classList.toggle("has-pop", !!id)'), "Room popup inert state or scene expansion missing");
  assert(sleepJs.includes('if (state.room === id)') && /renderRoom\(null\);\s*if \(trigger && document\.body\.contains\(trigger\)\) trigger\.focus\(\);/.test(sleepJs), "active hotspot toggle must restore focus explicitly");
  const sleepRule = (selector) => {
    const start = sleepCss.indexOf(selector + " {");
    assert(start !== -1, `sleep.css missing ${selector} rule`);
    return cssBlockAt(sleepCss, start);
  };
  assert(sleepRule(".cf-chips").includes("margin-bottom: var(--space-3)"), ".cf-chips must keep 12px above the panel");
  assert(!sleepCss.includes(".mchips"), "removed .mchips rule still present");
  assert(sleepHtml.includes('data-first="supplements"'), "Supplements chip missing");
  assert(sleepHtml.includes('id="suppPanel" hidden'), "supplement panel must start hidden");
  assert(sleepJs.includes("panel.hidden = false") && sleepJs.includes("spot.hidden = true"), "Supplements chip must toggle panels");
  assert(sleepHtml.includes('class="supp-list"') && !sleepHtml.includes("hchart-head"), "merged supplement list missing");
  assert(!sleepHtml.includes("helperSpot") && !sleepHtml.includes("moreSpot"), "removed helper detail panels still present");
  for (const gone of ["Supplements people ask about", "Also asked about", 'class="melo"', "mchip", "more-title"]) {
    assert(!sleepHtml.includes(gone), `removed helper section still present: ${gone}`);
  }
  assert(!sleepCss.includes(".melo") && !sleepCss.includes(".hrow"), "removed helper styles still present");
  const suppStart = sleepJs.indexOf("var SUPPLEMENTS = [");
  const suppEnd = sleepJs.indexOf("function selectFirst", suppStart);
  assert(suppStart !== -1 && suppEnd > suppStart, "SUPPLEMENTS array missing");
  const suppBlock = sleepJs.slice(suppStart, suppEnd);
  equal((suppBlock.match(/\bid: "/g) ?? []).length, 12, "supplement row count");
  const suppOrder = [...suppBlock.matchAll(/\bid: "([^"]+)"/g)].map((match) => match[1]);
  equal(
    suppOrder.join(","),
    "mg,cham,kiwi,tartcherry,ltheanine,weighted,gly,valerian,taur,ashwagandha,cbd,mela",
    "supplement sort order"
  );
  assert(sleepJs.includes('supp: "mg"'), "supplements must default to Magnesium glycinate");
  assert(sleepJs.includes("state.supp === item.id") && sleepJs.includes("if (!isWide()) setSupp(null);"), "supplement rows must toggle closed on narrow screens and keep one selection on wide screens");
  assert(
    sleepJs.includes('classList.toggle("is-active", on)') &&
      sleepJs.includes('setAttribute("aria-expanded", on ? "true" : "false")'),
    "supplement active/expanded state missing"
  );
  assert(!sleepJs.includes('classList.toggle("is-open", on)') && !sleepJs.includes("rotateY"), "old supplement flip logic must be removed");
  assert(
    sleepHtml.includes('class="supp-split" id="suppGrid"') &&
      sleepHtml.includes('class="supp-list" id="suppList"') &&
      sleepHtml.includes('class="supp-detail" id="suppDetail" role="region" aria-label="Selected supplement evidence" aria-live="polite" hidden'),
    "supplement split-view markup missing"
  );
  assert(
    sleepJs.includes("function placeSuppDetail()") &&
      sleepJs.includes('insertAdjacentElement("afterend", detail)') &&
      sleepJs.includes('matchMedia("(min-width: 48rem)")') &&
      sleepJs.includes('split.appendChild(detail)'),
    "responsive split-view / inline-expand placement missing"
  );
  assert(
    sleepJs.includes("data-supp-close") && sleepJs.includes("function revealInline(el)") && sleepJs.includes("function reveal(el, opts)"),
    "supplement close control and reveal motion missing"
  );
  assert(
    sleepHtml.includes('data-supp-close') === false && sleepJs.includes('class="supp-close"') && sleepJs.includes('data-supp-close'),
    "supplement close button must be generated with the evidence pane"
  );
  assert(!/\bbar\s*:/.test(suppBlock) && !sleepHtml.includes("supp-bar") && !sleepCss.includes("supp-bar"), "inconsistent supplement bars must be removed");
  assert(!sleepJs.includes('row.setAttribute("aria-label"'), "supplement aria-label must not override evidence copy");
  const nightStart = sleepHtml.indexOf('data-chapter="night"');
  const roomStart = sleepHtml.indexOf('data-chapter="room"');
  const helpersStart = sleepHtml.indexOf('data-chapter="helpers"');
  const nightcardStart = sleepHtml.indexOf('<div class="nightcard">');
  const skyStart = sleepHtml.indexOf('<div class="sky">', nightcardStart);
  const stationsStart = sleepHtml.indexOf('<div class="stations"', skyStart);
  const momentStart = sleepHtml.indexOf('<p class="moment">', stationsStart);
  const arcNoteStart = sleepHtml.indexOf('<p class="arc-note">', momentStart);
  const durationStart = sleepHtml.indexOf('<section class="duration-band"', arcNoteStart);
  assert(
    nightStart !== -1 && nightStart < nightcardStart && nightcardStart < skyStart && skyStart < stationsStart &&
      stationsStart < momentStart && momentStart < arcNoteStart && arcNoteStart < durationStart && durationStart < roomStart,
    "night arc, stations, caption and duration band must share the one Night arc card"
  );
  const nightBlock = sleepHtml.slice(nightcardStart, roomStart);
  assert(nightBlock.includes('<details class="duration-caveat">'), "duration caveat must sit inside the Night arc card");
  assert(!sleepCss.includes(".care-stack"), "separate night care stack must be removed");
  assert(!sleepHtml.includes('id="longCard"') && !sleepHtml.includes("Regular night") && !sleepHtml.includes("Time the light."), "separate Regular night and long-sleep cards must be removed");
  assert(sleepHtml.includes('<details class="duration-caveat">'), "sleep-duration caveat must use a native details disclosure");
  assert(!/<details class="duration-caveat"[^>]*\sopen\b/.test(sleepHtml), "duration caveat must start collapsed");
  assert(sleepHtml.includes('<summary class="duration-summary">Caveat</summary>'), "duration caveat summary missing");
  assert(sleepHtml.includes('<div class="duration-caveat-body">'), "duration caveat body missing");
  assert(sleepHtml.includes("34% higher all-cause mortality") && sleepHtml.includes("not proof that extra sleep causes harm"), "duration association caveat missing");
  assert(sleepHtml.includes("If your sleep time is rising, or you still feel tired after 7–8 h, ask a clinician."), "duration caveat clinician line missing");
  assert(!sleepHtml.includes("longCard") && !sleepHtml.includes("long-toggle") && !sleepJs.includes("longCard"), "long-sleep flip controls must be removed");
  assert(sleepHtml.includes('<dl class="duration-compare">'), "duration comparison list missing");
  assert(sleepHtml.includes('<div class="is-baseline"><dt>7–8 h</dt><dd>0% baseline</dd></div>'), "7–8 h must be labelled 0% baseline");
  assert(
    sleepHtml.includes('<div><dt>Under 7 h</dt><dd>+14%</dd></div>') &&
      sleepHtml.includes('<div><dt>9+ h</dt><dd>+34%</dd></div>'),
    "duration comparison figures missing"
  );
  assert(sleepHtml.includes("All-cause mortality vs the 7–8 h baseline · 79 observational cohorts"), "duration baseline label missing");
  assert(!sleepHtml.includes("is-goal") && !sleepHtml.includes("<dd>Goal</dd>"), "duration baseline must not say Goal");
  assert(!sleepHtml.includes("<dd>reference</dd>"), "7–8 h must not be labelled reference");
  const cbtStart = sleepHtml.indexOf('<section class="care-card care-cbt"');
  const ruleoutStart = sleepHtml.indexOf('<aside class="ruleout"');
  const toolsStart = sleepHtml.indexOf('<section class="checkfirst"');
  const takeawayStart = sleepHtml.indexOf('<p class="takeaway"');
  const firstChipsStart = sleepHtml.indexOf('id="firstChips"');
  const firstSpotStart = sleepHtml.indexOf('id="firstSpot"');
  const suppPanelStart = sleepHtml.indexOf('id="suppPanel"');
  assert(
    helpersStart < ruleoutStart && ruleoutStart < cbtStart && cbtStart < toolsStart &&
      toolsStart < firstChipsStart && firstChipsStart < firstSpotStart && firstSpotStart < suppPanelStart &&
      suppPanelStart < takeawayStart,
    "Helpers must put Rule out first and CBT-I above the Levers & supplements panel and finish with the takeaway"
  );
  assert(
    sleepHtml.includes('<h3 class="subhead cf-title" id="checkfirst-title">Levers &amp; supplements</h3>'),
    "Helpers tool heading must read Levers & supplements"
  );
  assert(
    sleepHtml.includes('<h3 id="cbt-title">CBT-I, <em>not</em> a sleeping pill.</h3>'),
    "CBT-I heading needs the cbt-title label target"
  );
  assert(
    sleepHtml.includes('ACP 2016: cognitive behavioural therapy for insomnia is initial treatment — by self-help, web, phone or clinician.'),
    "CBT-I ACP 2016 copy missing"
  );
  assert(
    sleepHtml.includes('<svg id="cbtPath" viewBox="0 0 300 34" preserveAspectRatio="none" aria-hidden="true"></svg>') &&
      sleepHtml.includes('<div class="cbt-labels" aria-hidden="true">'),
    "CBT-I decorative path and labels must stay aria-hidden"
  );
  assert(
    toolsStart < sleepHtml.indexOf('id="firstSpot"') && sleepHtml.indexOf('id="firstSpot"') < suppPanelStart,
    "lever detail and supplement panel must sit inside the Levers & supplements block"
  );
  equal((sleepHtml.slice(helpersStart).match(/aria-live="polite"/g) ?? []).length, 2, "only #firstSpot and #suppDetail may be live inside Helpers");
  assert(
    sleepHtml.includes('<div class="cf-detail" id="firstSpot" aria-live="polite"></div>') &&
      sleepHtml.includes('id="suppDetail" role="region" aria-label="Selected supplement evidence" aria-live="polite"'),
    "live regions inside Helpers must stay limited to #firstSpot and #suppDetail"
  );
  const helpersFnStart = sleepJs.indexOf("function buildHelpers()");
  const setSuppStart = sleepJs.indexOf("function setSupp", helpersFnStart);
  const helpersFn = sleepJs.slice(helpersFnStart, setSuppStart);
  assert(
    helpersFnStart !== -1 && helpersFn.includes("if (built.helpers) return;") &&
      helpersFn.includes('var cbt = d3.select("#cbtPath")') &&
      helpersFn.includes("if (!cbt.empty())") &&
      helpersFn.includes("cbt-path") && helpersFn.includes("d3.curveBasis"),
    "CBT-I path must render once inside buildHelpers()"
  );
  assert(!sleepJs.includes("buildCare") && !sleepJs.includes('"care"'), "04 Care chapter logic must be removed");
  assert(
    !sleepHtml.includes("04 Care") && !sleepCssRaw.includes("04 Care") && !sleepJs.includes("04 Care") &&
      !sleepHtml.includes("04 · Care") && !sleepCssRaw.includes("04 · Care") && !sleepJs.includes("04 · Care"),
    "04 Care wording/comments must be removed from Sleep sources"
  );
  assert(
    !sleepJs.includes("showChapter") && !sleepJs.includes('$$(".chap")') &&
      !sleepJs.includes("chapdock") && !sleepCss.includes("chapdock") && !sleepCss.includes("chapnav") &&
      !sleepCss.includes("scroll-padding-top"),
    "chapter switching and chapter scroll padding must be removed"
  );
  const topButtonStart = sleepHtml.indexOf('<button class="to-top" id="toTop"');
  const mainEnd = sleepHtml.indexOf("</main>");
  const footerStartHtml = sleepHtml.indexOf("<footer");
  assert(
    topButtonStart !== -1 && topButtonStart < mainEnd && mainEnd < footerStartHtml,
    "Top button must sit inside main before the footer"
  );
  assert(
    sleepHtml.includes('aria-label="Back to top"') &&
      sleepHtml.includes('aria-hidden="true"') && sleepHtml.includes('tabindex="-1"') &&
      sleepHtml.includes('stroke="currentColor"') && sleepHtml.includes("<span>Top</span>"),
    "Top button markup, icon or label missing"
  );
  assert(
    sleepJs.includes("function buildTopButton()") &&
      sleepJs.includes("window.scrollY > window.innerHeight") &&
      sleepJs.includes("var show = window.scrollY > window.innerHeight;") &&
      !sleepJs.includes("railQuery") &&
      sleepJs.includes('behavior: systemReduced() ? "auto" : "smooth"') &&
      sleepJs.includes('title.focus({ preventScroll: true })') &&
      sleepJs.includes("buildTopButton();"),
    "Top button scroll threshold, reduced-motion and focus behavior missing"
  );
  assert(
    sleepJs.includes("/* ---------- boot ---------- */") &&
      sleepJs.includes("bindReducedMotion();") && sleepJs.includes("buildDurationChart();") &&
      sleepJs.includes("buildNight();") && sleepJs.includes("setStation(state.station, true);") &&
      sleepJs.includes("buildRoom();") && sleepJs.includes("renderRoom(state.room);") &&
      sleepJs.includes("buildHelpers();") && sleepJs.includes("selectFirst(state.first, true);") &&
      sleepJs.includes("setSupp(state.supp, true);") && sleepJs.includes("buildReveals();") &&
      sleepJs.includes("buildTopButton();"),
    "single-page boot must initialise every interactive section on load"
  );
  assert(
    sleepHtml.indexOf('<nav class="pillar-nav"') > sleepHtml.indexOf('<header class="site-header">') &&
      sleepHtml.indexOf('<nav class="pillar-nav"') < sleepHtml.indexOf("</header>") &&
      sleepHtml.indexOf("</header>") < sleepHtml.indexOf('<div class="pillar-content">') &&
      !sleepJs.includes("data-chapter-link") && !sleepJs.includes("data-menu-link") &&
      !sleepJs.includes("data-open-sources") && !sleepJs.includes("data-back-top"),
    "single static shared pillar navigation must replace chapter-link and menu scripting"
  );
  assert(!sleepJs.includes("longToggle") && !sleepJs.includes("is-flipped"), "long-sleep flip logic must be removed");
  assert(sleepHtml.includes("Practical example windows"), "example-window guidance missing");
  for (const time of ["21:00", "21:30", "23:00–07:00", "07:00"]) {
    assert(sleepJs.includes(time), `example-window time missing from Night arc captions: ${time}`);
  }
  assert(
    !sleepHtml.includes("care-shift") && !sleepCss.includes(".care-shift") && !sleepCss.includes("#shiftDial") && !sleepJs.includes("#shiftDial"),
    "removed shift card still present"
  );
  for (const dead of ["longChart", "long-chart", "lrow", "lfill", "ltrack"]) {
    assert(!sleepHtml.includes(dead) && !sleepCss.includes(dead) && !sleepJs.includes(dead), `removed long-sleep chart token still present: ${dead}`);
  }
});

check("bundled fonts cover every rendered glyph in Sleep", () => {
  const fontFiles = [
    "assets/fonts/newsreader-latin.woff2",
    "assets/fonts/newsreader-italic-latin.woff2",
    "assets/fonts/publicsans-latin.woff2"
  ];
  const union = new Set();
  for (const file of fontFiles) {
    for (const cp of woff2Codepoints(file)) union.add(cp);
  }
  let text = sleepHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  text = decodeEntities(text.replace(/<[^>]+>/g, ""));
  const missing = new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp > 32 && !union.has(cp)) missing.add(`${ch} (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
  }
  for (const ch of sleepJs) {
    const cp = ch.codePointAt(0);
    if (cp > 127 && !union.has(cp)) missing.add(`${ch} (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
  }
  assert(missing.size === 0, `Sleep uses glyphs missing from the bundled fonts: ${[...missing].join(", ")}`);
  for (const bannedGlyph of ["\u2265", "\u2192", "\u2082"]) {
    assert(!sleepHtml.includes(bannedGlyph) && !sleepJs.includes(bannedGlyph), `unsupported glyph U+${bannedGlyph.codePointAt(0).toString(16).toUpperCase()} used in Sleep`);
  }
});

check("js/app.js registers the root service worker from any depth", () => {
  const js = read("js/app.js");
  assert(js.includes("document.currentScript"), "app.js must capture its own script URL");
  assert(js.includes('new URL("../sw.js", scriptSrc)'), "app.js must resolve sw.js from the script location");
  assert(js.includes("navigator.serviceWorker.register(serviceWorkerUrl())"), "app.js must register the root service worker");
  assert(js.includes('button.querySelector(".theme-label")'), "theme label logic must stay in app.js");
  assert(
    js.includes("function revealCurrentNavItem()") &&
      js.includes('nav.querySelector(\'[aria-current="page"]\')') &&
      js.includes("nav.scrollLeft") && !js.includes("scrollIntoView") &&
      js.includes("paddingLeft") && js.includes("paddingRight") &&
      js.includes("function revealNavOnWidthChange()") && js.includes("lastNavWidth") &&
      js.includes('window.addEventListener("resize", revealNavOnWidthChange)') &&
      js.includes('window.addEventListener("orientationchange", revealCurrentNavItem)') &&
      js.includes("revealCurrentNavItem();") &&
      js.includes('window.addEventListener("load", revealCurrentNavItem)') &&
      js.includes("document.fonts.ready.then(revealCurrentNavItem)"),
    "app.js must auto-scroll the active rail item horizontally within safe padding without scrollIntoView and react to width changes"
  );
});

check("Sleep script parses cleanly", () => {
  new Function(sleepJs);
});

check("shared pillar shell stays responsive, token-only and accessible", () => {
  for (const [label, css] of [["pillar.css", pillarCss], ["movement.css", movementCss], ["hydration.css", hydrationCss], ["foods.css", foodsCss], ["supplements.css", supplementsCss], ["avoidants.css", avoidantsCss]]) {
    assert(!/#[0-9a-f]{3,8}\b/i.test(css), `${label} contains a raw hex color`);
    assert(!/\brgba?\(|\bhsla?\(/i.test(css), `${label} contains a raw rgb/hsl color`);
    assert(!/gradient\(/i.test(css), `${label} contains a CSS gradient`);
    assert(!/box-shadow|text-shadow/i.test(css), `${label} contains a shadow`);
    assert(!/overflow-x\s*:\s*hidden/i.test(css), `${label} must not hide overflow`);
    for (const match of css.matchAll(/font-family\s*:\s*([^;]+);/g)) {
      assert(/^var\(--font-(serif|sans)\)$/.test(match[1].trim()), `${label} has a raw font-family: ${match[1].trim()}`);
    }
    for (const match of css.matchAll(/font-size\s*:\s*([^;]+);/g)) {
      const value = match[1].trim();
      if (value.startsWith("clamp(")) {
        const min = value.match(/^clamp\(([\d.]+)rem/);
        assert(min && parseFloat(min[1]) >= 0.75, `${label} clamp font-size drops below 0.75rem: ${value}`);
      } else if (value.endsWith("rem")) {
        assert(parseFloat(value) >= 0.75, `${label} font-size below 0.75rem: ${value}`);
      } else if (value.endsWith("px")) {
        assert(parseFloat(value) >= 12, `${label} font-size below 12px: ${value}`);
      } else if (value.startsWith("var(--")) {
        assert(allTokenVars[value.slice(4, -1).trim()], `${label} font-size references missing token ${value}`);
      } else if (!value.endsWith("em")) {
        assert(false, `${label} uses an unapproved font-size value: ${value}`);
      }
    }
  }
  assert(!pillarCss.includes("sleep-") && !pillarCss.includes("--sleep-"), "pillar.css must not carry Sleep-specific shell names");
  const pillarVars = { ...allTokenVars, ...extractVars(appCss), ...extractVars(pillarCss) };
  for (const match of pillarCss.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
    assert(pillarVars[match[1]], `pillar.css references missing custom property ${match[1]}`);
  }
  const movementVars = { ...pillarVars, ...extractVars(movementCss) };
  for (const match of movementCss.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
    assert(movementVars[match[1]], `movement.css references missing custom property ${match[1]}`);
  }
  const hydrationVars = { ...pillarVars, ...extractVars(hydrationCss) };
  for (const match of hydrationCss.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
    assert(hydrationVars[match[1]], `hydration.css references missing custom property ${match[1]}`);
  }
  const foodsVars = { ...pillarVars, ...extractVars(foodsCss) };
  for (const match of foodsCss.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
    assert(foodsVars[match[1]], `foods.css references missing custom property ${match[1]}`);
  }
  const supplementsVars = { ...pillarVars, ...extractVars(supplementsCss) };
  for (const match of supplementsCss.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
    assert(supplementsVars[match[1]], `supplements.css references missing custom property ${match[1]}`);
  }
  const avoidantsVars = { ...pillarVars, ...extractVars(avoidantsCss) };
  for (const match of avoidantsCss.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
    assert(avoidantsVars[match[1]], `avoidants.css references missing custom property ${match[1]}`);
  }
  const navItemStart = appCss.indexOf(".pillar-nav-item {");
  assert(navItemStart !== -1, "app.css rail nav item rule missing");
  const navItemBlock = cssBlockAt(appCss, navItemStart);
  assert(
    navItemBlock.includes("flex: 0 0 20%") &&
      navItemBlock.includes("min-width: max-content") &&
      navItemBlock.includes("min-height: calc(var(--pillar-bottom-nav-h) - 1px)") &&
      navItemBlock.includes("padding: 0 0.0625rem") &&
      !navItemBlock.includes("scroll-snap-align"),
    "shared rail nav items must show five per viewport with unclipped labels and 44px+ targets"
  );
  for (const [name, css, body] of [
    ["movement", movementCss, "movement-body"],
    ["hydration", hydrationCss, "hydration-body"],
    ["foods", foodsCss, "foods-body"],
    ["supplements", supplementsCss, "supplements-body"],
    ["avoidants", avoidantsCss, "avoidants-body"]
  ]) {
    const block = cssBlockAt(css, css.indexOf(`.${body} .pillar-content {`));
    assert(block.includes("min-height: calc(100svh - var(--pillar-header-total-h))"), `${name} pillar content min-height must subtract the full safe-area header`);
  }
  assert(
    /:root\s*\{[^}]*--safe-top:\s*env\(safe-area-inset-top, 0px\)[^}]*--pillar-header-h:\s*3rem[^}]*--pillar-header-total-h:\s*calc\(var\(--pillar-header-h\) \+ var\(--safe-top\)\)[^}]*--pillar-bottom-nav-h:\s*3\.5rem/.test(appCss),
    "app.css must define the shared safe-area header and single-height bottom rail variables"
  );
  assert(
    /\.site-header-wrap\s*\{[^}]*position:\s*sticky[^}]*background-color:\s*var\(--color-bg\)/.test(appCss) &&
      /\.site-header :where\(a, button\):focus-visible\s*\{[^}]*outline-offset:\s*-2px/.test(appCss) &&
      pillarCss.includes(".pillar-body .pillar-main") &&
      /#sources\s*\{[^}]*scroll-margin-top:\s*calc\(var\(--pillar-header-total-h\) \+ 0\.5rem\)/.test(appCss),
    "shared sticky header, focus ring, main reset and #sources scroll margin missing"
  );
  assert(
    !/\.pillar-header-wrap\b|\.pillar-shell\b|\.pillar-nav\b|\.pillar-nav-item\b|--pillar-rail-w\b/.test(pillarCss),
    "pillar.css must hand header and navigation ownership to app.css"
  );
  const pillarDesktopStart = pillarCss.indexOf("@media (min-width: 75rem)");
  assert(pillarDesktopStart !== -1, "pillar.css desktop footer breakpoint missing");
  assert(cssBlockAt(pillarCss, pillarDesktopStart).includes(".pillar-body .site-footer"), "pillar.css desktop footer clearance missing");
});

check("movement/index.html keeps semantic structure, shared shell and reference-first content", () => {
  equal((movementHtml.match(/<main\b/g) ?? []).length, 1, "main count");
  equal((movementHtml.match(/<h1\b/g) ?? []).length, 1, "h1 count");
  equal((movementHtml.match(/<h2\b/g) ?? []).length, 2, "section h2 count");
  equal((movementHtml.match(/<h3\b/g) ?? []).length, 4, "lookup h3 count");
  equal((movementHtml.match(/<h4\b/g) ?? []).length, 0, "h4 count");
  assert(movementHtml.includes('<html lang="en-SG">'), "html lang");
  assert(movementHtml.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'), "viewport meta missing or not viewport-fit=cover");
  assert(movementHtml.includes('rel="manifest" href="../manifest.json"'), "manifest link missing");
  assert(movementHtml.includes('rel="icon"'), "favicon link missing");
  assert(movementHtml.includes('rel="apple-touch-icon"'), "apple touch icon missing");
  assert(!/<style[\s>]/i.test(movementHtml), "inline style block found");
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(movementHtml), "inline script found");
  assert(!/\sstyle="/i.test(movementHtml), "inline style attribute found");
  assert(movementHtml.indexOf("<h1") < movementHtml.indexOf("<h2"), "h2 appears before h1");
  assert(movementHtml.indexOf("<h2") < movementHtml.indexOf("<h3"), "h3 appears before h2");
  assert(movementHtml.includes('class="skip-link" href="#movement-main"'), "skip link must target #movement-main");
  assert(movementHtml.includes('id="movement-main"'), "#movement-main target missing");
  assert(movementHtml.includes('<body class="pillar-body movement-body">'), "Movement body needs the shared pillar shell class");
  const ids = [...movementHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  equal(new Set(ids).size, ids.length, "duplicate ids");
  for (const match of movementHtml.matchAll(/\saria-labelledby="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert(ids.includes(id), `aria-labelledby references missing id ${id}`);
    }
  }
  const h1 = movementHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  assert(h1, "Movement h1 missing");
  assert(/^Move daily\. <em>Stay strong<\/em>\.$/.test(h1[1].trim()), "Movement h1 must read Move daily. Stay strong. with italic emphasis");
  assert(movementHtml.includes("Daily Rhythm · Movement"), "Movement eyebrow missing");

  const headerMatch = movementHtml.match(/<header class="site-header">([\s\S]*?)<\/header>/);
  assert(headerMatch, "Movement site header missing");
  const headerMarkup = headerMatch[1];
  equal((headerMarkup.match(/<a\b/g) ?? []).length, 7, "Movement header link count");
  equal((headerMarkup.match(/<button\b/g) ?? []).length, 1, "Movement header button count");
  assert(
    /<a class="wordmark" href="\.\.\/" aria-label="Macro Longevity — home">Macro Longevity<\/a>/.test(headerMarkup) &&
      headerMarkup.includes('<nav class="pillar-nav" aria-label="Pillars">') &&
      /<button class="theme-toggle"[^>]*data-theme-toggle[^>]*hidden/.test(headerMarkup),
    "Movement header must carry the wordmark, unified pillar navigation and hidden theme toggle"
  );
  assert(
    !/pillar-tab|chapter-nav|header-actions|menuToggle|header-util|data-motion-toggle|data-open-sources/.test(headerMarkup),
    "Movement header must not carry extra chapter navigation or utilities"
  );
  assert(movementHtml.includes('<div class="site-header-wrap">'), "sticky header wrapper missing");
  assert(!movementHtml.includes("pillar-shell"), "old pillar shell wrapper must be removed");
  assert(movementHtml.includes('<div class="pillar-content">'), "pillar content wrapper missing");

  assertPillarNav(movementHtml, { label: "Movement", currentIndex: 1 });
  equal((movementHtml.match(/<nav\b/g) ?? []).length, 1, "Movement page navigation count");
  const headerIndex = movementHtml.indexOf('<header class="site-header">');
  const headerEndIndex = movementHtml.indexOf("</header>", headerIndex);
  const navStart = movementHtml.indexOf('<nav class="pillar-nav"');
  const contentStart = movementHtml.indexOf('<div class="pillar-content">');
  assert(
    headerIndex !== -1 && navStart > headerIndex && navStart < headerEndIndex && headerEndIndex < contentStart,
    "Movement navigation must sit inside the sticky header before the pillar content"
  );

  const lookupMatch = movementHtml.match(/<section class="mv-lookup"[\s\S]*?<\/section>/);
  assert(lookupMatch, "Movement lookup section missing");
  assert(lookupMatch[0].includes('<div class="mv-lookup-panel">'), "lookup panel wrapper missing");
  equal((lookupMatch[0].match(/<article class="mv-cell">/g) ?? []).length, 4, "lookup cell count");
  const cellTitles = [...lookupMatch[0].matchAll(/<h3 class="mv-cell-title">([^<]+)<\/h3>/g)].map((match) => match[1]);
  equal(cellTitles.join(","), "Steps,Aerobic,Strength,Effort", "lookup cell order");
  for (const text of ["5–7k", "steps / day", "150 / 75", "90–119", "min / week", "About 3 × 30–40 min. Build gradually.", "RPE", "perceived exertion", "A daily floor, not a 10,000 target.", "Moderate: you can talk, but not sing."]) {
    assert(lookupMatch[0].includes(text), `Movement lookup copy missing: ${text}`);
  }

  const detailsMatches = [...movementHtml.matchAll(/<details class="mv-expander">/g)];
  equal(detailsMatches.length, 4, "Movement expander count");
  assert(!/<details class="mv-expander"[^>]*\sopen\b/.test(movementHtml), "Movement expanders must start collapsed");
  const summaries = [...movementHtml.matchAll(/<summary>([^<]+)<\/summary>/g)].map((match) => match[1]);
  equal(
    summaries.join("|"),
    "Why steps are the base.|Strength that travels.|Fitting it into a Singapore day.|What counts as enough?",
    "Movement expander summaries"
  );
  equal((movementHtml.match(/<div class="mv-expander-body">/g) ?? []).length, 4, "Movement expander body count");
  for (const text of [
    "5,000–7,000 daily steps",
    "90–119 minutes a week",
    "13% lower all-cause mortality",
    "no extra benefit above 120 minutes a week",
    "87.3%",
    "37.6%",
    "2 or more days a week",
    "150 minutes a week of moderate",
    "75 minutes a week of vigorous",
    "4,137 adults",
    "11.6% lower all-cause",
    "16.1% lower cardiovascular",
    "14.0% lower cancer mortality",
    "followed for up to 30 years",
    "followed for 24 years",
    "3 cohorts",
    "observational",
    "Ask a clinician before starting vigorous exercise",
    "chest pain, dizziness or unusual breathlessness"
  ]) {
    assert(movementHtml.includes(text), `Movement evidence copy missing: ${text}`);
  }
  const singaporeExpander = movementHtml.match(/<summary>Fitting it into a Singapore day\.<\/summary>[\s\S]*?<\/details>/)?.[0] ?? "";
  assert(
    singaporeExpander.includes("walk to the MRT or bus stop") &&
      singaporeExpander.includes("bodyweight squats, push-ups, wall sits, planks or resistance bands") &&
      singaporeExpander.includes("on 2 or more days a week"),
    "Singapore expander must pair everyday movement tips with dedicated strength-building work"
  );
  assert(!/meta-analysis/i.test(movementHtml), "Movement must describe the BJSM study as a prospective cohort study, not a meta-analysis");
  assert(
    movementHtml.includes('<aside class="mv-safety" aria-label="Safety check">') &&
      movementHtml.includes('<p class="mv-safety-kicker">Safety check</p>'),
    "visible Movement safety check missing"
  );
  assertSafetySpans(movementHtml, "mv", 2, "Movement");
  assert(movementHtml.indexOf('class="mv-hero"') < movementHtml.indexOf('class="mv-lookup"') &&
    movementHtml.indexOf('class="mv-lookup"') < movementHtml.indexOf('class="mv-details"') &&
    movementHtml.indexOf('class="mv-details"') < movementHtml.indexOf('class="mv-safety"') &&
    movementHtml.indexOf('class="mv-safety"') < movementHtml.indexOf("<footer"), "Movement section order");
  assert(!/movement\.js|d3-sleep|data-reveal|id="toTop"|to-top/i.test(movementHtml), "Movement must not load page-specific JS, charts or a Top shortcut");
});

check("movement/index.html head metadata and single shared script", () => {
  const title = movementHtml.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const description = movementHtml.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
  assert(title.length >= 20 && title.length <= 65, `title length ${title.length}`);
  assert(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert(title.includes("Movement") && title.includes("Macro Longevity"), "Movement title missing");
  assert(movementHtml.includes('<meta name="theme-color" content="#F4F0E8">'), "initial theme-color");
  assert(!/<link[^>]+rel="canonical"/.test(movementHtml), "canonical URL waits for a known deployment origin");
  for (const font of [
    "../assets/fonts/newsreader-latin.woff2",
    "../assets/fonts/newsreader-italic-latin.woff2",
    "../assets/fonts/publicsans-latin.woff2"
  ]) {
    assert(movementHtml.includes(`<link rel="preload" href="${font}"`), `preload missing for ${font}`);
  }
  const order = ["../styles/tokens.css", "../styles/app.css", "../styles/pillar.css", "../styles/movement.css"];
  for (const href of order) {
    assert(movementHtml.includes(`<link rel="stylesheet" href="${href}">`), `stylesheet missing: ${href}`);
  }
  for (let i = 1; i < order.length; i += 1) {
    assert(movementHtml.indexOf(order[i - 1]) < movementHtml.indexOf(order[i]), "Movement stylesheet order must be tokens, app, pillar, movement");
  }
  assert(movementHtml.includes('<script src="../js/app.js"></script>'), "shared app.js missing");
  equal((movementHtml.match(/<script\b/g) ?? []).length, 1, "Movement script count");
  assert(!/<script[^>]+src="https?:/i.test(movementHtml), "Movement must not load a remote script");
  const buttonMatch = movementHtml.match(/<button[^>]*data-theme-toggle[^>]*>([\s\S]*?)<\/button>/);
  assert(buttonMatch, "theme toggle button missing");
  const opening = buttonMatch[0].slice(0, buttonMatch[0].indexOf(">") + 1);
  assert(/\bhidden\b/.test(opening), "theme toggle must start hidden");
  assert(/aria-label="Switch to (dark|light) theme"/.test(opening), "theme toggle needs an action aria-label");
  equal((movementHtml.match(/<button[^>]*data-theme-toggle/g) ?? []).length, 1, "theme toggle count");
  const inner = buttonMatch[1];
  equal((inner.match(/<svg\b/g) ?? []).length, 2, "theme toggle icon count");
  equal((inner.match(/aria-hidden="true"/g) ?? []).length, 2, "theme icons must be aria-hidden");
  equal((inner.match(/focusable="false"/g) ?? []).length, 2, "theme icons must set focusable false");
  assert(!/<path\b/i.test(inner), "theme icons must use simple primitives, not paths");
  assert(inner.includes('class="theme-icon theme-icon-moon"') && inner.includes('class="theme-icon theme-icon-sun"'), "moon and sun icons missing");
  assert(inner.includes('<mask id="theme-moon-mask">') && inner.includes('mask="url(#theme-moon-mask)"'), "moon mask missing");
  assert(/<span class="theme-label">Dark<\/span>/.test(inner), "theme toggle must show the action word Dark initially");
});

check("movement/index.html uses only existing relative URLs (https only in source citations)", () => {
  const footerStart = movementHtml.indexOf("<footer");
  assert(footerStart !== -1, "footer missing");
  let external = 0;
  for (const match of movementHtml.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const attr = match[1];
    const ref = match[2];
    const inFooter = match.index > footerStart;
    if (attr === "href" && ref.startsWith("https://")) {
      assert(inFooter, `external URL outside footer: ${ref}`);
      external += 1;
      continue;
    }
    if (ref.startsWith("#")) continue;
    assert(!ref.startsWith("/"), `root-relative URL not allowed: ${ref}`);
    assert(!/^[a-z][a-z0-9+.-]*:/i.test(ref), `external URL only allowed for footer sources: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "") continue;
    let target;
    if (path === "../") target = "index.html";
    else if (path === "./") target = "movement/index.html";
    else if (path.startsWith("../")) target = path.slice(3);
    else target = `movement/${path}`;
    if (target.endsWith("/")) target += "index.html";
    assert(exists(target), `missing local target: ${ref} -> ${target}`);
  }
  equal(external, 5, "movement footer source link count");
});

check("Movement footer keeps notes and citations inside a collapsed disclosure", () => {
  const footerMatch = movementHtml.match(/<footer\b[\s\S]*?<\/footer>/);
  assert(footerMatch, "footer missing");
  const footer = footerMatch[0];
  const details = footer.match(/<details class="footer-disclosure"\s+id="sourcesDisclosure">([\s\S]*?)<\/details>/);
  assert(details, "footer must use a native details disclosure");
  assert(!/^<details[^>]*\sopen\b/.test(details[0]), "footer disclosure must be collapsed by default");
  assert(details[0].includes('<summary class="footer-summary">Sources &amp; notes</summary>'), "footer summary label missing");
  assert(
    !footer.replace(details[0], "").replace(/<\/?footer\b[^>]*>/g, "").trim(),
    "all footer notes and citations must live inside the disclosure"
  );
  const ol = details[0].match(/<ol class="sources"[\s\S]*?<\/ol>/);
  assert(ol, "sources list missing");
  const entries = [...ol[0].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
  equal(entries.length, 4, "source entry count");
  assert(
    entries[0].includes("acc-scientific-statement-calls-for-exercise-prescription") &&
      entries[0].includes("oct-2026-acc-exerciseprescription-guideline-spotlight"),
    "ACC statement and its Guideline Central secondary summary must share citation 1"
  );
  assert(
    entries[3].includes("national-health-surveys-show-singaporeans") &&
      !entries[3].includes("guidelinecentral"),
    "Singapore NPHS citation must stay separate from the ACC secondary summary"
  );
  for (const entry of entries) {
    assert(entry.includes(" — "), `source entry must read "Label — Source": ${entry.slice(0, 40)}`);
    assert(entry.includes('<a href="https://'), `source entry needs a citation link: ${entry.slice(0, 40)}`);
    const entryText = decodeEntities(entry.replace(/<[^>]+>/g, "")).trim();
    assert(!/\.$/.test(entryText), `source entry should not end with a period: ${entry.slice(0, 40)}`);
  }
  for (const url of [
    "https://www.acc.org/latest-in-cardiology/journal-scans/2026/10/14/09/58/acc-scientific-statement-calls-for-exercise-prescription",
    "https://pubmed.ncbi.nlm.nih.gov/42230125/",
    "https://www.acc.org/latest-in-cardiology/articles/2025/07/02/15/19/the-relationship-between-exercise-and-longevity",
    "https://www.moh.gov.sg/newsroom/national-health-surveys-show-singaporeans-are-embracing-healthier-lifestyles--with-a-need-to-improve-our-diet-quality/",
    "https://www.guidelinecentral.com/insights/oct-2026-acc-exerciseprescription-guideline-spotlight"
  ]) {
    assert(details[0].includes(url), `Movement citation missing: ${url}`);
  }
  for (const copy of [
    "General information — not medical advice.",
    "Observational findings are associations, not proven cause",
    "Singapore units: steps/day · min/week · days/week · METs",
    "2026 ACC Scientific Statement",
    "ACC statement, not ACC/AHA",
    "not an ACC/AHA joint guideline",
    "observational associations, not causal targets",
    "Ask a clinician before vigorous exercise"
  ]) {
    assert(details[0].includes(copy), `Movement footer caveat missing: ${copy}`);
  }
  assert(!/ACC\/AHA Scientific Statement/i.test(movementHtml), "ACC statement must not be misattributed as ACC/AHA");
});

check("Movement stylesheet stays token-only, responsive and reduced-motion safe", () => {
  assert(!/#[0-9a-f]{3,8}\b/i.test(movementCss), "movement.css contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(movementCss), "movement.css contains a raw rgb/hsl color");
  assert(!/gradient\(/i.test(movementCss), "movement.css contains a CSS gradient");
  assert(!/box-shadow|text-shadow/i.test(movementCss), "movement.css contains a shadow");
  assert(!/overflow-x\s*:\s*hidden/i.test(movementCss), "movement.css must not hide overflow");
  for (const match of movementCss.matchAll(/font-family\s*:\s*([^;]+);/g)) {
    assert(/^var\(--font-(serif|sans)\)$/.test(match[1].trim()), `movement.css has a raw font-family: ${match[1].trim()}`);
  }
  const rule = (selector) => {
    const start = movementCss.indexOf(`${selector} {`);
    assert(start !== -1, `movement.css missing ${selector} rule`);
    return cssBlockAt(movementCss, start);
  };
  assert(rule(".mv-lookup-panel").includes("background-color: var(--color-card-signal)"), "lookup panel must use the signal card tint");
  assert(rule(".mv-safety-kicker").includes("color: var(--color-oxide)"), "safety kicker must use the oxide tone");
  assert(rule(".mv-expander summary").includes("min-height: 56px"), "expander summary must keep a 44px+ target");
  assert(rule(".mv-expander summary:focus-visible").includes("outline: 2px solid var(--color-accent)"), "expander summary needs a visible focus ring");
  assert(rule(".mv-expander summary::after").includes("border-right: 1.5px solid currentColor"), "expander chevron missing");
  assert(rule(".movement-body .pillar-content").includes("display: flex") && rule(".movement-body .site-footer").includes("margin-top: auto"), "Movement footer must dock with a flex column");
  assert(rule(".mv-grid").includes("grid-template-columns: minmax(0, 1fr)"), "lookup grid must start single-column");
  const mdStart = movementCss.indexOf("@media (min-width: 36rem)");
  assert(mdStart !== -1 && cssBlockAt(movementCss, mdStart).includes("repeat(2, minmax(0, 1fr))"), "lookup grid must use two columns from 36rem");
  const wideStart = movementCss.indexOf("@media (min-width: 64rem)");
  assert(wideStart !== -1 && cssBlockAt(movementCss, wideStart).includes("repeat(4, minmax(0, 1fr))"), "lookup grid must use four columns from 64rem");
  assert(rule(".mv-value").includes("font-size: clamp(2rem, 5vw, 2.75rem)") && cssBlockAt(movementCss, wideStart).includes("font-size: clamp(1.625rem, 2.6vw, 2.75rem);"), "Movement lookup values must scale with the sibling pillars from 64rem");
  assertReflowProse(movementCss, "mv", "movement.css");
  assert(/\.mv-expander\[open\] \.mv-expander-body\s*\{[^}]*animation:\s*panelReveal/.test(movementCss), "expander reveal animation missing");
  const reducedStart = movementCss.indexOf("@media (prefers-reduced-motion: reduce)");
  assert(reducedStart !== -1, "movement.css reduced-motion rule missing");
  const reduced = cssBlockAt(movementCss, reducedStart);
  assert(reduced.includes(".mv-expander summary::after") && reduced.includes("transition: none"), "reduced motion must stop the expander chevron transition");
  assert(reduced.includes(".mv-expander[open] .mv-expander-body") && reduced.includes("animation: none"), "reduced motion must stop the expander reveal animation");
});

check("bundled fonts cover every rendered glyph in Movement", () => {
  const fontFiles = [
    "assets/fonts/newsreader-latin.woff2",
    "assets/fonts/newsreader-italic-latin.woff2",
    "assets/fonts/publicsans-latin.woff2"
  ];
  const union = new Set();
  for (const file of fontFiles) {
    for (const cp of woff2Codepoints(file)) union.add(cp);
  }
  let text = movementHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  text = decodeEntities(text.replace(/<[^>]+>/g, ""));
  const missing = new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp > 32 && !union.has(cp)) missing.add(`${ch} (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
  }
  assert(missing.size === 0, `Movement uses glyphs missing from the bundled fonts: ${[...missing].join(", ")}`);
  for (const bannedGlyph of ["\u2265", "\u2192", "\u2082"]) {
    assert(!movementHtml.includes(bannedGlyph), `unsupported glyph U+${bannedGlyph.codePointAt(0).toString(16).toUpperCase()} used in Movement`);
  }
});

check("hydration/index.html keeps semantic structure, shared shell and reference-first content", () => {
  equal((hydrationHtml.match(/<main\b/g) ?? []).length, 1, "main count");
  equal((hydrationHtml.match(/<h1\b/g) ?? []).length, 1, "h1 count");
  equal((hydrationHtml.match(/<h2\b/g) ?? []).length, 2, "section h2 count");
  equal((hydrationHtml.match(/<h3\b/g) ?? []).length, 4, "lookup h3 count");
  equal((hydrationHtml.match(/<h4\b/g) ?? []).length, 0, "h4 count");
  assert(hydrationHtml.includes('<html lang="en-SG">'), "html lang");
  assert(hydrationHtml.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'), "viewport meta missing or not viewport-fit=cover");
  assert(hydrationHtml.includes('rel="manifest" href="../manifest.json"'), "manifest link missing");
  assert(hydrationHtml.includes('rel="icon"'), "favicon link missing");
  assert(hydrationHtml.includes('rel="apple-touch-icon"'), "apple touch icon missing");
  assert(!/<style[\s>]/i.test(hydrationHtml), "inline style block found");
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(hydrationHtml), "inline script found");
  assert(!/\sstyle="/i.test(hydrationHtml), "inline style attribute found");
  assert(hydrationHtml.indexOf("<h1") < hydrationHtml.indexOf("<h2"), "h2 appears before h1");
  assert(hydrationHtml.indexOf("<h2") < hydrationHtml.indexOf("<h3"), "h3 appears before h2");
  assert(hydrationHtml.includes('class="skip-link" href="#hydration-main"'), "skip link must target #hydration-main");
  assert(hydrationHtml.includes('id="hydration-main"'), "#hydration-main target missing");
  assert(hydrationHtml.includes('<body class="pillar-body hydration-body">'), "Hydration body needs the shared pillar shell class");
  const ids = [...hydrationHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  equal(new Set(ids).size, ids.length, "duplicate ids");
  for (const match of hydrationHtml.matchAll(/\saria-labelledby="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert(ids.includes(id), `aria-labelledby references missing id ${id}`);
    }
  }
  const h1 = hydrationHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  assert(h1, "Hydration h1 missing");
  assert(/^Water first\. <em>Salt when you sweat\.<\/em>$/.test(h1[1].trim()), "Hydration h1 must read Water first. Salt when you sweat. with italic emphasis");
  assert(hydrationHtml.includes("Daily Rhythm · Hydration &amp; Electrolytes"), "Hydration eyebrow missing");

  const headerMatch = hydrationHtml.match(/<header class="site-header">([\s\S]*?)<\/header>/);
  assert(headerMatch, "Hydration site header missing");
  const headerMarkup = headerMatch[1];
  equal((headerMarkup.match(/<a\b/g) ?? []).length, 7, "Hydration header link count");
  equal((headerMarkup.match(/<button\b/g) ?? []).length, 1, "Hydration header button count");
  assert(
    /<a class="wordmark" href="\.\.\/" aria-label="Macro Longevity — home">Macro Longevity<\/a>/.test(headerMarkup) &&
      headerMarkup.includes('<nav class="pillar-nav" aria-label="Pillars">') &&
      /<button class="theme-toggle"[^>]*data-theme-toggle[^>]*hidden/.test(headerMarkup),
    "Hydration header must carry the wordmark, unified pillar navigation and hidden theme toggle"
  );
  assert(
    !/pillar-tab|chapter-nav|header-actions|menuToggle|header-util|data-motion-toggle|data-open-sources/.test(headerMarkup),
    "Hydration header must not carry extra chapter navigation or utilities"
  );
  assert(hydrationHtml.includes('<div class="site-header-wrap">'), "sticky header wrapper missing");
  assert(!hydrationHtml.includes("pillar-shell"), "old pillar shell wrapper must be removed");
  assert(hydrationHtml.includes('<div class="pillar-content">'), "pillar content wrapper missing");

  assertPillarNav(hydrationHtml, { label: "Hydration", currentIndex: 2 });
  equal((hydrationHtml.match(/<nav\b/g) ?? []).length, 1, "Hydration page navigation count");
  const headerIndex = hydrationHtml.indexOf('<header class="site-header">');
  const headerEndIndex = hydrationHtml.indexOf("</header>", headerIndex);
  const navStart = hydrationHtml.indexOf('<nav class="pillar-nav"');
  const contentStart = hydrationHtml.indexOf('<div class="pillar-content">');
  assert(
    headerIndex !== -1 && navStart > headerIndex && navStart < headerEndIndex && headerEndIndex < contentStart,
    "Hydration navigation must sit inside the sticky header before the pillar content"
  );

  const lookupMatch = hydrationHtml.match(/<section class="hy-lookup"[\s\S]*?<\/section>/);
  assert(lookupMatch, "Hydration lookup section missing");
  assert(lookupMatch[0].includes('<div class="hy-lookup-panel">'), "lookup panel wrapper missing");
  equal((lookupMatch[0].match(/<article class="hy-cell">/g) ?? []).length, 4, "lookup cell count");
  const cellTitles = [...lookupMatch[0].matchAll(/<h3 class="hy-cell-title">([^<]+)<\/h3>/g)].map((match) => match[1]);
  equal(cellTitles.join(","), "Fluids,Sodium,Sweat days,Sick days", "lookup cell order");
  for (const text of ["2–3 L", "total water / day", "&lt;2,000 mg", "sodium / day", "Sip + salt", "long, hot sessions", "ORS", "diarrhoea or vomiting", "Upper limit, not a target", "Oral rehydration salts"]) {
    assert(lookupMatch[0].includes(text), `Hydration lookup copy missing: ${text}`);
  }

  const detailsMatches = [...hydrationHtml.matchAll(/<details class="hy-expander">/g)];
  equal(detailsMatches.length, 4, "Hydration expander count");
  assert(!/<details class="hy-expander"[^>]*\sopen\b/.test(hydrationHtml), "Hydration expanders must start collapsed");
  const summaries = [...hydrationHtml.matchAll(/<summary>([^<]+)<\/summary>/g)].map((match) => match[1]);
  equal(
    summaries.join("|"),
    "How much fluid do you really need?|What counts as fluid?|Electrolytes: sodium first.|Heat, exercise and sick days.",
    "Hydration expander summaries"
  );
  equal((hydrationHtml.match(/<div class="hy-expander-body">/g) ?? []).length, 4, "Hydration expander body count");
  for (const text of [
    "2.0 L a day for women",
    "2.5 L a day for men",
    "6–8 glasses, about 2 L of fluids a day",
    "pale, odourless urine",
    "Older adults may not feel thirsty",
    "fluid restriction",
    "less than 2,000 mg of sodium a day",
    "less than 5 g of salt",
    "95% of Singapore residents exceed 2,000 mg",
    "4,000 mg a day",
    "iodised salt",
    "drink according to thirst",
    "fluids (including sports drinks)",
    "sustained overdrinking",
    "modest sodium with fluids or food may help",
    "will not prevent hyponatraemia if you overdrink",
    "glucose 75 mmol/L, sodium 75 mmol/L and 245 mOsm/L",
    "Oral rehydration salts",
    "Seek medical care for confusion, fainting, very little or no urine"
  ]) {
    assert(hydrationHtml.includes(text), `Hydration evidence copy missing: ${text}`);
  }
  assert(!/dehydration is caused by|coffee.*dehydrat/i.test(hydrationHtml), "Hydration must not repeat the coffee diuretic myth");
  assert(
    hydrationHtml.includes('<aside class="hy-safety" aria-label="Safety check">') &&
      hydrationHtml.includes('<p class="hy-safety-kicker">Safety check</p>'),
    "visible Hydration safety check missing"
  );
  assertSafetySpans(hydrationHtml, "hy", 3, "Hydration");
  assert(hydrationHtml.includes("do not force fluids past thirst") && hydrationHtml.includes("dilute blood sodium"), "Hydration safety card must include overdrinking guidance");
  assert(hydrationHtml.indexOf('class="hy-hero"') < hydrationHtml.indexOf('class="hy-lookup"') &&
    hydrationHtml.indexOf('class="hy-lookup"') < hydrationHtml.indexOf('class="hy-details"') &&
    hydrationHtml.indexOf('class="hy-details"') < hydrationHtml.indexOf('class="hy-safety"') &&
    hydrationHtml.indexOf('class="hy-safety"') < hydrationHtml.indexOf("<footer"), "Hydration section order");
  assert(!/hydration\.js|d3-sleep|data-reveal|id="toTop"|to-top/i.test(hydrationHtml), "Hydration must not load page-specific JS, charts or a Top shortcut");
});

check("hydration/index.html head metadata and single shared script", () => {
  const title = hydrationHtml.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const description = hydrationHtml.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
  assert(title.length >= 20 && title.length <= 65, `title length ${title.length}`);
  assert(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert(title.includes("Hydration &amp; Electrolytes") && title.includes("Macro Longevity"), "Hydration title missing");
  assert(hydrationHtml.includes('<meta name="theme-color" content="#F4F0E8">'), "initial theme-color");
  assert(!/<link[^>]+rel="canonical"/.test(hydrationHtml), "canonical URL waits for a known deployment origin");
  for (const font of [
    "../assets/fonts/newsreader-latin.woff2",
    "../assets/fonts/newsreader-italic-latin.woff2",
    "../assets/fonts/publicsans-latin.woff2"
  ]) {
    assert(hydrationHtml.includes(`<link rel="preload" href="${font}"`), `preload missing for ${font}`);
  }
  const order = ["../styles/tokens.css", "../styles/app.css", "../styles/pillar.css", "../styles/hydration.css"];
  for (const href of order) {
    assert(hydrationHtml.includes(`<link rel="stylesheet" href="${href}">`), `stylesheet missing: ${href}`);
  }
  for (let i = 1; i < order.length; i += 1) {
    assert(hydrationHtml.indexOf(order[i - 1]) < hydrationHtml.indexOf(order[i]), "Hydration stylesheet order must be tokens, app, pillar, hydration");
  }
  assert(hydrationHtml.includes('<script src="../js/app.js"></script>'), "shared app.js missing");
  equal((hydrationHtml.match(/<script\b/g) ?? []).length, 1, "Hydration script count");
  assert(!/<script[^>]+src="https?:/i.test(hydrationHtml), "Hydration must not load a remote script");
  const buttonMatch = hydrationHtml.match(/<button[^>]*data-theme-toggle[^>]*>([\s\S]*?)<\/button>/);
  assert(buttonMatch, "theme toggle button missing");
  const opening = buttonMatch[0].slice(0, buttonMatch[0].indexOf(">") + 1);
  assert(/\bhidden\b/.test(opening), "theme toggle must start hidden");
  assert(/aria-label="Switch to (dark|light) theme"/.test(opening), "theme toggle needs an action aria-label");
  equal((hydrationHtml.match(/<button[^>]*data-theme-toggle/g) ?? []).length, 1, "theme toggle count");
  const inner = buttonMatch[1];
  equal((inner.match(/<svg\b/g) ?? []).length, 2, "theme toggle icon count");
  equal((inner.match(/aria-hidden="true"/g) ?? []).length, 2, "theme icons must be aria-hidden");
  equal((inner.match(/focusable="false"/g) ?? []).length, 2, "theme icons must set focusable false");
  assert(!/<path\b/i.test(inner), "theme icons must use simple primitives, not paths");
  assert(inner.includes('class="theme-icon theme-icon-moon"') && inner.includes('class="theme-icon theme-icon-sun"'), "moon and sun icons missing");
  assert(inner.includes('<mask id="theme-moon-mask">') && inner.includes('mask="url(#theme-moon-mask)"'), "moon mask missing");
  assert(/<span class="theme-label">Dark<\/span>/.test(inner), "theme toggle must show the action word Dark initially");
});

check("hydration/index.html uses only existing relative URLs (https only in source citations)", () => {
  const footerStart = hydrationHtml.indexOf("<footer");
  assert(footerStart !== -1, "footer missing");
  let external = 0;
  for (const match of hydrationHtml.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const attr = match[1];
    const ref = match[2];
    const inFooter = match.index > footerStart;
    if (attr === "href" && ref.startsWith("https://")) {
      assert(inFooter, `external URL outside footer: ${ref}`);
      external += 1;
      continue;
    }
    if (ref.startsWith("#")) continue;
    assert(!ref.startsWith("/"), `root-relative URL not allowed: ${ref}`);
    assert(!/^[a-z][a-z0-9+.-]*:/i.test(ref), `external URL only allowed for footer sources: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "") continue;
    let target;
    if (path === "../") target = "index.html";
    else if (path === "./") target = "hydration/index.html";
    else if (path.startsWith("../")) target = path.slice(3);
    else target = `hydration/${path}`;
    if (target.endsWith("/")) target += "index.html";
    assert(exists(target), `missing local target: ${ref} -> ${target}`);
  }
  equal(external, 6, "hydration footer source link count");
});

check("Hydration footer keeps notes and citations inside a collapsed disclosure", () => {
  const footerMatch = hydrationHtml.match(/<footer\b[\s\S]*?<\/footer>/);
  assert(footerMatch, "footer missing");
  const footer = footerMatch[0];
  const details = footer.match(/<details class="footer-disclosure"\s+id="sourcesDisclosure">([\s\S]*?)<\/details>/);
  assert(details, "footer must use a native details disclosure");
  assert(!/^<details[^>]*\sopen\b/.test(details[0]), "footer disclosure must be collapsed by default");
  assert(details[0].includes('<summary class="footer-summary">Sources &amp; notes</summary>'), "footer summary label missing");
  assert(
    !footer.replace(details[0], "").replace(/<\/?footer\b[^>]*>/g, "").trim(),
    "all footer notes and citations must live inside the disclosure"
  );
  const ol = details[0].match(/<ol class="sources"[\s\S]*?<\/ol>/);
  assert(ol, "sources list missing");
  const entries = [...ol[0].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
  equal(entries.length, 5, "source entry count");
  assert(
    entries[2].includes("who.int") && entries[2].includes("sodium-reduction") && entries[2].includes("eat-less"),
    "Sodium citation must carry WHO and HealthHub Eat Less"
  );
  for (const entry of entries) {
    assert(entry.includes(" — "), `source entry must read "Label — Source": ${entry.slice(0, 40)}`);
    assert(entry.includes('<a href="https://'), `source entry needs a citation link: ${entry.slice(0, 40)}`);
    const entryText = decodeEntities(entry.replace(/<[^>]+>/g, "")).trim();
    assert(!/\.$/.test(entryText), `source entry should not end with a period: ${entry.slice(0, 40)}`);
  }
  for (const url of [
    "https://efsa.onlinelibrary.wiley.com/doi/10.2903/j.efsa.2010.1459",
    "https://www.healthhub.sg/health-conditions/dehydration-adults",
    "https://www.who.int/news-room/fact-sheets/detail/sodium-reduction",
    "https://www.healthhub.sg/programmes/nutrition-hub/eat-less",
    "https://bjsm.bmj.com/content/49/22/1432",
    "https://www.who.int/publications/i/item/WHO-FCH-CAH-06.1"
  ]) {
    assert(details[0].includes(url), `Hydration citation missing: ${url}`);
  }
  assert(
    details[0].includes("modest sodium cannot offset overdrinking"),
    "Hydration citation 4 must qualify sodium against overdrinking"
  );
  for (const copy of [
    "General information — not medical advice.",
    "Singapore units: L/day · mg/day · mmol/L · mOsm/L",
    "Guidance attribution: EFSA adequate intakes apply to moderate temperatures and activity",
    "5 g of salt supplies 2,000 mg of sodium",
    "HealthHub Singapore advises 6–8 glasses"
  ]) {
    assert(details[0].includes(copy), `Hydration footer caveat missing: ${copy}`);
  }
});

check("Hydration stylesheet stays token-only, responsive and reduced-motion safe", () => {
  assert(!/#[0-9a-f]{3,8}\b/i.test(hydrationCss), "hydration.css contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(hydrationCss), "hydration.css contains a raw rgb/hsl color");
  assert(!/gradient\(/i.test(hydrationCss), "hydration.css contains a CSS gradient");
  assert(!/box-shadow|text-shadow/i.test(hydrationCss), "hydration.css contains a shadow");
  assert(!/overflow-x\s*:\s*hidden/i.test(hydrationCss), "hydration.css must not hide overflow");
  for (const match of hydrationCss.matchAll(/font-family\s*:\s*([^;]+);/g)) {
    assert(/^var\(--font-(serif|sans)\)$/.test(match[1].trim()), `hydration.css has a raw font-family: ${match[1].trim()}`);
  }
  const rule = (selector) => {
    const start = hydrationCss.indexOf(`${selector} {`);
    assert(start !== -1, `hydration.css missing ${selector} rule`);
    return cssBlockAt(hydrationCss, start);
  };
  assert(rule(".hy-lookup-panel").includes("background-color: var(--color-card-signal)"), "lookup panel must use the signal card tint");
  assert(rule(".hy-safety-kicker").includes("color: var(--color-oxide)"), "safety kicker must use the oxide tone");
  assert(rule(".hy-expander summary").includes("min-height: 56px"), "expander summary must keep a 44px+ target");
  assert(rule(".hy-expander summary:focus-visible").includes("outline: 2px solid var(--color-accent)"), "expander summary needs a visible focus ring");
  assert(rule(".hy-expander summary::after").includes("border-right: 1.5px solid currentColor"), "expander chevron missing");
  assert(rule(".hydration-body .pillar-content").includes("display: flex") && rule(".hydration-body .site-footer").includes("margin-top: auto"), "Hydration footer must dock with a flex column");
  assert(rule(".hy-grid").includes("grid-template-columns: minmax(0, 1fr)"), "lookup grid must start single-column");
  const mdStart = hydrationCss.indexOf("@media (min-width: 36rem)");
  assert(mdStart !== -1 && cssBlockAt(hydrationCss, mdStart).includes("repeat(2, minmax(0, 1fr))"), "lookup grid must use two columns from 36rem");
  const wideStart = hydrationCss.indexOf("@media (min-width: 64rem)");
  assert(wideStart !== -1 && cssBlockAt(hydrationCss, wideStart).includes("repeat(4, minmax(0, 1fr))"), "lookup grid must use four columns from 64rem");
  assertReflowProse(hydrationCss, "hy", "hydration.css", { safety80: true });
  assert(/\.hy-expander\[open\] \.hy-expander-body\s*\{[^}]*animation:\s*panelReveal/.test(hydrationCss), "expander reveal animation missing");
  const reducedStart = hydrationCss.indexOf("@media (prefers-reduced-motion: reduce)");
  assert(reducedStart !== -1, "hydration.css reduced-motion rule missing");
  const reduced = cssBlockAt(hydrationCss, reducedStart);
  assert(reduced.includes(".hy-expander summary::after") && reduced.includes("transition: none"), "reduced motion must stop the expander chevron transition");
  assert(reduced.includes(".hy-expander[open] .hy-expander-body") && reduced.includes("animation: none"), "reduced motion must stop the expander reveal animation");
});

check("bundled fonts cover every rendered glyph in Hydration", () => {
  const fontFiles = [
    "assets/fonts/newsreader-latin.woff2",
    "assets/fonts/newsreader-italic-latin.woff2",
    "assets/fonts/publicsans-latin.woff2"
  ];
  const union = new Set();
  for (const file of fontFiles) {
    for (const cp of woff2Codepoints(file)) union.add(cp);
  }
  let text = hydrationHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  text = decodeEntities(text.replace(/<[^>]+>/g, ""));
  const missing = new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp > 32 && !union.has(cp)) missing.add(`${ch} (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
  }
  assert(missing.size === 0, `Hydration uses glyphs missing from the bundled fonts: ${[...missing].join(", ")}`);
  for (const bannedGlyph of ["\u2265", "\u2192", "\u2082"]) {
    assert(!hydrationHtml.includes(bannedGlyph), `unsupported glyph U+${bannedGlyph.codePointAt(0).toString(16).toUpperCase()} used in Hydration`);
  }
});

check("foods/index.html keeps semantic structure, shared shell and reference-first content", () => {
  equal((foodsHtml.match(/<main\b/g) ?? []).length, 1, "main count");
  equal((foodsHtml.match(/<h1\b/g) ?? []).length, 1, "h1 count");
  equal((foodsHtml.match(/<h2\b/g) ?? []).length, 2, "section h2 count");
  equal((foodsHtml.match(/<h3\b/g) ?? []).length, 4, "lookup h3 count");
  equal((foodsHtml.match(/<h4\b/g) ?? []).length, 0, "h4 count");
  assert(foodsHtml.includes('<html lang="en-SG">'), "html lang");
  assert(foodsHtml.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'), "viewport meta missing or not viewport-fit=cover");
  assert(foodsHtml.includes('rel="manifest" href="../manifest.json"'), "manifest link missing");
  assert(foodsHtml.includes('rel="icon"'), "favicon link missing");
  assert(foodsHtml.includes('rel="apple-touch-icon"'), "apple touch icon missing");
  assert(!/<style[\s>]/i.test(foodsHtml), "inline style block found");
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(foodsHtml), "inline script found");
  assert(!/\sstyle="/i.test(foodsHtml), "inline style attribute found");
  assert(foodsHtml.indexOf("<h1") < foodsHtml.indexOf("<h2"), "h2 appears before h1");
  assert(foodsHtml.indexOf("<h2") < foodsHtml.indexOf("<h3"), "h3 appears before h2");
  assert(foodsHtml.includes('class="skip-link" href="#foods-main"'), "skip link must target #foods-main");
  assert(foodsHtml.includes('id="foods-main"'), "#foods-main target missing");
  assert(foodsHtml.includes('<body class="pillar-body foods-body">'), "Foods body needs the shared pillar shell class");
  const ids = [...foodsHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  equal(new Set(ids).size, ids.length, "duplicate ids");
  for (const match of foodsHtml.matchAll(/\saria-labelledby="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert(ids.includes(id), `aria-labelledby references missing id ${id}`);
    }
  }
  const h1 = foodsHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  assert(h1, "Foods h1 missing");
  assert(/^Fibre first\. <em>Build the plate\.<\/em>$/.test(h1[1].trim()), "Foods h1 must read Fibre first. Build the plate. with italic emphasis");
  assert(foodsHtml.includes("Inputs &amp; Guardrails · Foods"), "Foods eyebrow missing");

  const headerMatch = foodsHtml.match(/<header class="site-header">([\s\S]*?)<\/header>/);
  assert(headerMatch, "Foods site header missing");
  const headerMarkup = headerMatch[1];
  equal((headerMarkup.match(/<a\b/g) ?? []).length, 7, "Foods header link count");
  equal((headerMarkup.match(/<button\b/g) ?? []).length, 1, "Foods header button count");
  assert(
    /<a class="wordmark" href="\.\.\/" aria-label="Macro Longevity — home">Macro Longevity<\/a>/.test(headerMarkup) &&
      headerMarkup.includes('<nav class="pillar-nav" aria-label="Pillars">') &&
      /<button class="theme-toggle"[^>]*data-theme-toggle[^>]*hidden/.test(headerMarkup),
    "Foods header must carry the wordmark, unified pillar navigation and hidden theme toggle"
  );
  assert(
    !/pillar-tab|chapter-nav|header-actions|menuToggle|header-util|data-motion-toggle|data-open-sources/.test(headerMarkup),
    "Foods header must not carry extra chapter navigation or utilities"
  );
  assert(foodsHtml.includes('<div class="site-header-wrap">'), "sticky header wrapper missing");
  assert(!foodsHtml.includes("pillar-shell"), "old pillar shell wrapper must be removed");
  assert(foodsHtml.includes('<div class="pillar-content">'), "pillar content wrapper missing");

  assertPillarNav(foodsHtml, { label: "Foods", currentIndex: 3 });
  equal((foodsHtml.match(/<nav\b/g) ?? []).length, 1, "Foods page navigation count");
  const headerIndex = foodsHtml.indexOf('<header class="site-header">');
  const headerEndIndex = foodsHtml.indexOf("</header>", headerIndex);
  const navStart = foodsHtml.indexOf('<nav class="pillar-nav"');
  const contentStart = foodsHtml.indexOf('<div class="pillar-content">');
  assert(
    headerIndex !== -1 && navStart > headerIndex && navStart < headerEndIndex && headerEndIndex < contentStart,
    "Foods navigation must sit inside the sticky header before the pillar content"
  );

  const lookupMatch = foodsHtml.match(/<section class="fd-lookup"[\s\S]*?<\/section>/);
  assert(lookupMatch, "Foods lookup section missing");
  assert(lookupMatch[0].includes('<div class="fd-lookup-panel">'), "lookup panel wrapper missing");
  equal((lookupMatch[0].match(/<article class="fd-cell">/g) ?? []).length, 4, "lookup cell count");
  const cellTitles = [...lookupMatch[0].matchAll(/<h3 class="fd-cell-title">([^<]+)<\/h3>/g)].map((match) => match[1]);
  equal(cellTitles.join(","), "Fibre,Produce,Protein,Fermented", "lookup cell order");
  for (const text of ["25 g+", "fibre / day", "WHO adult floor", "400 g+", "veg &amp; fruit / day", "1.0–1.2", "g/kg / day, older adults", "Regularly", "if tolerated", "observational"]) {
    assert(lookupMatch[0].includes(text), `Foods lookup copy missing: ${text}`);
  }

  const detailsMatches = [...foodsHtml.matchAll(/<details class="fd-expander">/g)];
  equal(detailsMatches.length, 4, "Foods expander count");
  assert(!/<details class="fd-expander"[^>]*\sopen\b/.test(foodsHtml), "Foods expanders must start collapsed");
  const summaries = [...foodsHtml.matchAll(/<summary>([^<]+)<\/summary>/g)].map((match) => match[1]);
  equal(
    summaries.join("|"),
    "How much fibre do you need?|What are core foods for a Singapore plate?|Protein: how much is enough?|Do fermented foods help the gut?",
    "Foods expander summaries"
  );
  equal((foodsHtml.match(/<div class="fd-expander-body">/g) ?? []).length, 4, "Foods expander body count");
  for (const text of [
    "at least 25 g a day of naturally occurring dietary fibre as consumed in foods",
    "20 g a day for women and 26 g a day for men",
    "quarter plate of wholegrains plus two servings of fruit and two servings of vegetables",
    "33 meta-analyses",
    "17,155,277 people",
    "29 of 38 outcomes (76%)",
    "cardiovascular mortality, pancreatic cancer and diverticular disease",
    "at least 400 g of vegetables and fruit a day",
    "whole grains, vegetables, fruits and pulses",
    "half a bowl of brown rice",
    "10.2 g a day of psyllium",
    "0.33 mmol/L",
    "0.39 mmol/L",
    "0.05 g/L",
    "1.0–1.2 g of protein per kg",
    "1.2–1.5 g/kg",
    "60–84 g a day",
    "50 prospective cohorts with more than three million healthy adults",
    "fermented milks (including yogurt), cheese and chocolate",
    "fermented milk also showed lower cancer mortality",
    "miso and bread showed no significant association",
    "observational evidence"
  ]) {
    assert(foodsHtml.includes(text), `Foods evidence copy missing: ${text}`);
  }
  assert(
    foodsHtml.includes('<aside class="fd-safety" aria-label="Safety check">') &&
      foodsHtml.includes('<p class="fd-safety-kicker">Safety check</p>'),
    "visible Foods safety check missing"
  );
  assertSafetySpans(foodsHtml, "fd", 3, "Foods");
  for (const text of [
    "Increase fibre and fluids gradually",
    "bowel stricture, inflammatory bowel disease, IBS, chronic constipation, kidney disease",
    "warfarin or diabetes medicines",
    "black or bloody stools",
    "not a treatment for gut disease"
  ]) {
    assert(foodsHtml.includes(text), `Foods safety copy missing: ${text}`);
  }
  assert(foodsHtml.indexOf('class="fd-hero"') < foodsHtml.indexOf('class="fd-lookup"') &&
    foodsHtml.indexOf('class="fd-lookup"') < foodsHtml.indexOf('class="fd-details"') &&
    foodsHtml.indexOf('class="fd-details"') < foodsHtml.indexOf('class="fd-safety"') &&
    foodsHtml.indexOf('class="fd-safety"') < foodsHtml.indexOf("<footer"), "Foods section order");
  assert(!/foods\.js|d3-sleep|data-reveal|id="toTop"|to-top/i.test(foodsHtml), "Foods must not load page-specific JS, charts or a Top shortcut");
});

check("foods/index.html head metadata and single shared script", () => {
  const title = foodsHtml.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const description = foodsHtml.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
  assert(title.length >= 20 && title.length <= 65, `title length ${title.length}`);
  assert(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert(title.includes("Foods") && title.includes("Macro Longevity"), "Foods title missing");
  assert(foodsHtml.includes('<meta name="theme-color" content="#F4F0E8">'), "initial theme-color");
  assert(!/<link[^>]+rel="canonical"/.test(foodsHtml), "canonical URL waits for a known deployment origin");
  for (const font of [
    "../assets/fonts/newsreader-latin.woff2",
    "../assets/fonts/newsreader-italic-latin.woff2",
    "../assets/fonts/publicsans-latin.woff2"
  ]) {
    assert(foodsHtml.includes(`<link rel="preload" href="${font}"`), `preload missing for ${font}`);
  }
  const order = ["../styles/tokens.css", "../styles/app.css", "../styles/pillar.css", "../styles/foods.css"];
  for (const href of order) {
    assert(foodsHtml.includes(`<link rel="stylesheet" href="${href}">`), `stylesheet missing: ${href}`);
  }
  for (let i = 1; i < order.length; i += 1) {
    assert(foodsHtml.indexOf(order[i - 1]) < foodsHtml.indexOf(order[i]), "Foods stylesheet order must be tokens, app, pillar, foods");
  }
  assert(foodsHtml.includes('<script src="../js/app.js"></script>'), "shared app.js missing");
  equal((foodsHtml.match(/<script\b/g) ?? []).length, 1, "Foods script count");
  assert(!/<script[^>]+src="https?:/i.test(foodsHtml), "Foods must not load a remote script");
  const buttonMatch = foodsHtml.match(/<button[^>]*data-theme-toggle[^>]*>([\s\S]*?)<\/button>/);
  assert(buttonMatch, "theme toggle button missing");
  const opening = buttonMatch[0].slice(0, buttonMatch[0].indexOf(">") + 1);
  assert(/\bhidden\b/.test(opening), "theme toggle must start hidden");
  assert(/aria-label="Switch to (dark|light) theme"/.test(opening), "theme toggle needs an action aria-label");
  equal((foodsHtml.match(/<button[^>]*data-theme-toggle/g) ?? []).length, 1, "theme toggle count");
  const inner = buttonMatch[1];
  equal((inner.match(/<svg\b/g) ?? []).length, 2, "theme toggle icon count");
  equal((inner.match(/aria-hidden="true"/g) ?? []).length, 2, "theme icons must be aria-hidden");
  equal((inner.match(/focusable="false"/g) ?? []).length, 2, "theme icons must set focusable false");
  assert(!/<path\b/i.test(inner), "theme icons must use simple primitives, not paths");
  assert(inner.includes('class="theme-icon theme-icon-moon"') && inner.includes('class="theme-icon theme-icon-sun"'), "moon and sun icons missing");
  assert(inner.includes('<mask id="theme-moon-mask">') && inner.includes('mask="url(#theme-moon-mask)"'), "moon mask missing");
  assert(/<span class="theme-label">Dark<\/span>/.test(inner), "theme toggle must show the action word Dark initially");
});

check("foods/index.html uses only existing relative URLs (https only in source citations)", () => {
  const footerStart = foodsHtml.indexOf("<footer");
  assert(footerStart !== -1, "footer missing");
  let external = 0;
  for (const match of foodsHtml.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const attr = match[1];
    const ref = match[2];
    const inFooter = match.index > footerStart;
    if (attr === "href" && ref.startsWith("https://")) {
      assert(inFooter, `external URL outside footer: ${ref}`);
      external += 1;
      continue;
    }
    if (ref.startsWith("#")) continue;
    assert(!ref.startsWith("/"), `root-relative URL not allowed: ${ref}`);
    assert(!/^[a-z][a-z0-9+.-]*:/i.test(ref), `external URL only allowed for footer sources: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "") continue;
    let target;
    if (path === "../") target = "index.html";
    else if (path === "./") target = "foods/index.html";
    else if (path.startsWith("../")) target = path.slice(3);
    else target = `foods/${path}`;
    if (target.endsWith("/")) target += "index.html";
    assert(exists(target), `missing local target: ${ref} -> ${target}`);
  }
  equal(external, 6, "foods footer source link count");
});

check("Foods footer keeps notes and citations inside a collapsed disclosure", () => {
  const footerMatch = foodsHtml.match(/<footer\b[\s\S]*?<\/footer>/);
  assert(footerMatch, "footer missing");
  const footer = footerMatch[0];
  const details = footer.match(/<details class="footer-disclosure"\s+id="sourcesDisclosure">([\s\S]*?)<\/details>/);
  assert(details, "footer must use a native details disclosure");
  assert(!/^<details[^>]*\sopen\b/.test(details[0]), "footer disclosure must be collapsed by default");
  assert(details[0].includes('<summary class="footer-summary">Sources &amp; notes</summary>'), "footer summary label missing");
  assert(
    !footer.replace(details[0], "").replace(/<\/?footer\b[^>]*>/g, "").trim(),
    "all footer notes and citations must live inside the disclosure"
  );
  const ol = details[0].match(/<ol class="sources"[\s\S]*?<\/ol>/);
  assert(ol, "sources list missing");
  const entries = [...ol[0].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
  equal(entries.length, 6, "source entry count");
  for (const entry of entries) {
    assert(entry.includes(" — "), `source entry must read "Label — Source": ${entry.slice(0, 40)}`);
    assert(entry.includes('<a href="https://'), `source entry needs a citation link: ${entry.slice(0, 40)}`);
    const entryText = decodeEntities(entry.replace(/<[^>]+>/g, "")).trim();
    assert(!/\.$/.test(entryText), `source entry should not end with a period: ${entry.slice(0, 40)}`);
  }
  for (const url of [
    "https://www.ncbi.nlm.nih.gov/sites/books/NBK594788/",
    "https://www.healthhub.sg/well-being-and-lifestyle/food-diet-and-nutrition/more-fibre-for-a-fit-and-fabulous-you",
    "https://pubmed.ncbi.nlm.nih.gov/40651334/",
    "https://pubmed.ncbi.nlm.nih.gov/30239559/",
    "https://pubmed.ncbi.nlm.nih.gov/24814383/",
    "https://pubmed.ncbi.nlm.nih.gov/41835372/"
  ]) {
    assert(details[0].includes(url), `Foods citation missing: ${url}`);
  }
  assert(details[0].includes("reviewed 23 Dec 2026"), "Foods HealthHub citation must carry its review date");
  assert(details[0].includes("50 cohorts, more than 3 million adults"), "Foods fermented-foods citation must state the cohort count");
  for (const copy of [
    "General information — not medical advice.",
    "Singapore units: g/day · g/kg/day · g/L · mmol/L",
    "Guidance attribution: WHO 2023 sets the adult floor at 25 g/day fibre",
    "observational associations, not proven cause",
    "29 of 38 outcomes inverse",
    "kidney disease needs a clinician's allowance"
  ]) {
    assert(details[0].includes(copy), `Foods footer caveat missing: ${copy}`);
  }
});

check("Foods stylesheet stays token-only, responsive and reduced-motion safe", () => {
  assert(!/#[0-9a-f]{3,8}\b/i.test(foodsCss), "foods.css contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(foodsCss), "foods.css contains a raw rgb/hsl color");
  assert(!/gradient\(/i.test(foodsCss), "foods.css contains a CSS gradient");
  assert(!/box-shadow|text-shadow/i.test(foodsCss), "foods.css contains a shadow");
  assert(!/overflow-x\s*:\s*hidden/i.test(foodsCss), "foods.css must not hide overflow");
  for (const match of foodsCss.matchAll(/font-family\s*:\s*([^;]+);/g)) {
    assert(/^var\(--font-(serif|sans)\)$/.test(match[1].trim()), `foods.css has a raw font-family: ${match[1].trim()}`);
  }
  const rule = (selector) => {
    const start = foodsCss.indexOf(`${selector} {`);
    assert(start !== -1, `foods.css missing ${selector} rule`);
    return cssBlockAt(foodsCss, start);
  };
  assert(rule(".fd-lookup-panel").includes("background-color: var(--color-card-ochre)") && rule(".fd-kicker").includes("color: var(--color-ochre)") && rule(".fd-unit").includes("color: var(--color-ochre)"), "Foods lookup panel must use the ochre card tint");
  assert(rule(".fd-safety-kicker").includes("color: var(--color-oxide)"), "safety kicker must use the oxide tone");
  assert(rule(".fd-expander summary").includes("min-height: 56px"), "expander summary must keep a 44px+ target");
  assert(rule(".fd-expander summary:focus-visible").includes("outline: 2px solid var(--color-ochre)"), "expander summary needs a visible ochre focus ring");
  assert(rule(".fd-expander summary::after").includes("border-right: 1.5px solid currentColor"), "expander chevron missing");
  assert(rule(".foods-body .pillar-content").includes("display: flex") && rule(".foods-body .site-footer").includes("margin-top: auto"), "Foods footer must dock with a flex column");
  assert(rule(".fd-grid").includes("grid-template-columns: minmax(0, 1fr)"), "lookup grid must start single-column");
  const mdStart = foodsCss.indexOf("@media (min-width: 36rem)");
  assert(mdStart !== -1 && cssBlockAt(foodsCss, mdStart).includes("repeat(2, minmax(0, 1fr))"), "lookup grid must use two columns from 36rem");
  const wideStart = foodsCss.indexOf("@media (min-width: 64rem)");
  assert(wideStart !== -1 && cssBlockAt(foodsCss, wideStart).includes("repeat(4, minmax(0, 1fr))"), "lookup grid must use four columns from 64rem");
  assertReflowProse(foodsCss, "fd", "foods.css", { safety80: true });
  assert(/\.fd-expander\[open\] \.fd-expander-body\s*\{[^}]*animation:\s*panelReveal/.test(foodsCss), "expander reveal animation missing");
  const reducedStart = foodsCss.indexOf("@media (prefers-reduced-motion: reduce)");
  assert(reducedStart !== -1, "foods.css reduced-motion rule missing");
  const reduced = cssBlockAt(foodsCss, reducedStart);
  assert(reduced.includes(".fd-expander summary::after") && reduced.includes("transition: none"), "reduced motion must stop the expander chevron transition");
  assert(reduced.includes(".fd-expander[open] .fd-expander-body") && reduced.includes("animation: none"), "reduced motion must stop the expander reveal animation");
});

check("bundled fonts cover every rendered glyph in Foods", () => {
  const fontFiles = [
    "assets/fonts/newsreader-latin.woff2",
    "assets/fonts/newsreader-italic-latin.woff2",
    "assets/fonts/publicsans-latin.woff2"
  ];
  const union = new Set();
  for (const file of fontFiles) {
    for (const cp of woff2Codepoints(file)) union.add(cp);
  }
  let text = foodsHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  text = decodeEntities(text.replace(/<[^>]+>/g, ""));
  const missing = new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp > 32 && !union.has(cp)) missing.add(`${ch} (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
  }
  assert(missing.size === 0, `Foods uses glyphs missing from the bundled fonts: ${[...missing].join(", ")}`);
  for (const bannedGlyph of ["\u2265", "\u2192", "\u2082"]) {
    assert(!foodsHtml.includes(bannedGlyph), `unsupported glyph U+${bannedGlyph.codePointAt(0).toString(16).toUpperCase()} used in Foods`);
  }
});


check("supplements/index.html keeps semantic structure, shared shell and reference-first content", () => {
  equal((supplementsHtml.match(/<main\b/g) ?? []).length, 1, "main count");
  equal((supplementsHtml.match(/<h1\b/g) ?? []).length, 1, "h1 count");
  equal((supplementsHtml.match(/<h2\b/g) ?? []).length, 2, "section h2 count");
  equal((supplementsHtml.match(/<h3\b/g) ?? []).length, 4, "lookup h3 count");
  equal((supplementsHtml.match(/<h4\b/g) ?? []).length, 0, "h4 count");
  assert(supplementsHtml.includes('<html lang="en-SG">'), "html lang");
  assert(supplementsHtml.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'), "viewport meta missing or not viewport-fit=cover");
  assert(supplementsHtml.includes('rel="manifest" href="../manifest.json"'), "manifest link missing");
  assert(supplementsHtml.includes('rel="icon"'), "favicon link missing");
  assert(supplementsHtml.includes('rel="apple-touch-icon"'), "apple touch icon missing");
  assert(!/<style[\s>]/i.test(supplementsHtml), "inline style block found");
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(supplementsHtml), "inline script found");
  assert(!/\sstyle="/i.test(supplementsHtml), "inline style attribute found");
  assert(supplementsHtml.indexOf("<h1") < supplementsHtml.indexOf("<h2"), "h2 appears before h1");
  assert(supplementsHtml.indexOf("<h2") < supplementsHtml.indexOf("<h3"), "h3 appears before h2");
  assert(supplementsHtml.includes('class="skip-link" href="#supplements-main"'), "skip link must target #supplements-main");
  assert(supplementsHtml.includes('id="supplements-main"'), "#supplements-main target missing");
  assert(supplementsHtml.includes('<body class="pillar-body supplements-body">'), "Supplements body needs the shared pillar shell class");
  const ids = [...supplementsHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  equal(new Set(ids).size, ids.length, "duplicate ids");
  for (const match of supplementsHtml.matchAll(/\saria-labelledby="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert(ids.includes(id), `aria-labelledby references missing id ${id}`);
    }
  }
  const h1 = supplementsHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  assert(h1, "Supplements h1 missing");
  assert(/^Food first\. <em>Supplement with a reason\.<\/em>$/.test(h1[1].trim()), "Supplements h1 must read Food first. Supplement with a reason. with italic emphasis");
  assert(supplementsHtml.includes("Inputs &amp; Guardrails · Supplements"), "Supplements eyebrow missing");

  const headerMatch = supplementsHtml.match(/<header class="site-header">([\s\S]*?)<\/header>/);
  assert(headerMatch, "Supplements site header missing");
  const headerMarkup = headerMatch[1];
  equal((headerMarkup.match(/<a\b/g) ?? []).length, 7, "Supplements header link count");
  equal((headerMarkup.match(/<button\b/g) ?? []).length, 1, "Supplements header button count");
  assert(
    /<a class="wordmark" href="\.\.\/" aria-label="Macro Longevity — home">Macro Longevity<\/a>/.test(headerMarkup) &&
      headerMarkup.includes('<nav class="pillar-nav" aria-label="Pillars">') &&
      /<button class="theme-toggle"[^>]*data-theme-toggle[^>]*hidden/.test(headerMarkup),
    "Supplements header must carry the wordmark, unified pillar navigation and hidden theme toggle"
  );
  assert(
    !/pillar-tab|chapter-nav|header-actions|menuToggle|header-util|data-motion-toggle|data-open-sources/.test(headerMarkup),
    "Supplements header must not carry extra chapter navigation or utilities"
  );
  assert(supplementsHtml.includes('<div class="site-header-wrap">'), "sticky header wrapper missing");
  assert(!supplementsHtml.includes("pillar-shell"), "old pillar shell wrapper must be removed");
  assert(supplementsHtml.includes('<div class="pillar-content">'), "pillar content wrapper missing");

  assertPillarNav(supplementsHtml, { label: "Supplements", currentIndex: 4 });
  equal((supplementsHtml.match(/<nav\b/g) ?? []).length, 1, "Supplements page navigation count");
  const headerIndex = supplementsHtml.indexOf('<header class="site-header">');
  const headerEndIndex = supplementsHtml.indexOf("</header>", headerIndex);
  const navStart = supplementsHtml.indexOf('<nav class="pillar-nav"');
  const contentStart = supplementsHtml.indexOf('<div class="pillar-content">');
  assert(
    headerIndex !== -1 && navStart > headerIndex && navStart < headerEndIndex && headerEndIndex < contentStart,
    "Supplements navigation must sit inside the sticky header before the pillar content"
  );

  const lookupMatch = supplementsHtml.match(/<section class="sp-lookup"[\s\S]*?<\/section>/);
  assert(lookupMatch, "Supplements lookup section missing");
  assert(lookupMatch[0].includes('<div class="sp-lookup-panel">'), "lookup panel wrapper missing");
  equal((lookupMatch[0].match(/<article class="sp-cell">/g) ?? []).length, 4, "lookup cell count");
  const cellTitles = [...lookupMatch[0].matchAll(/<h3 class="sp-cell-title">([^<]+)<\/h3>/g)].map((match) => match[1]);
  equal(cellTitles.join(","), "Omega-3,Creatine,Vitamin D + K2,Magnesium glycinate", "lookup cell order");
  for (const text of [
    "Fish first", "EPA + DHA", "3–5 g", "monohydrate / day", "600–800 IU", "D3 / day", "250 mg", "elemental Mg / day",
    "Supplements have little or no effect on deaths or cardiovascular events", "K2 is not part of the guideline",
    "Not routine insomnia care"
  ]) {
    assert(lookupMatch[0].includes(text), `Supplements lookup copy missing: ${text}`);
  }

  const detailsMatches = [...supplementsHtml.matchAll(/<details class="sp-expander">/g)];
  equal(detailsMatches.length, 4, "Supplements expander count");
  assert(!/<details class="sp-expander"[^>]*\sopen\b/.test(supplementsHtml), "Supplements expanders must start collapsed");
  const summaries = [...supplementsHtml.matchAll(/<summary>([^<]+)<\/summary>/g)].map((match) => match[1]);
  equal(
    summaries.join("|"),
    "Omega-3: food first.|Creatine: strength, not longevity.|Vitamin D: the dose ceiling.|Magnesium and the skip list.",
    "Supplements expander summaries"
  );
  equal((supplementsHtml.match(/<div class="sp-expander-body">/g) ?? []).length, 4, "Supplements expander body count");
  for (const text of [
    "86 randomised trials with 162,796 people",
    "little or no effect on deaths or cardiovascular events",
    "Triglycerides fell by about",
    "15%",
    "0.5 g to more than 5 g",
    "prescription omega-3 medicines for very high triglycerides",
    "creatine monohydrate at 3–5 g a day",
    "30 g a day for 5 years",
    "raise blood creatinine",
    "hard lifespan, frailty and cognition outcomes remain unproven",
    "600 IU a day through age 70 and 800 IU a day over 70",
    "suggests against routine 25(OH)D testing",
    "75 and older",
    "K2 is not part of its recommendation",
    "155 adults with poor sleep",
    "250 mg elemental magnesium a day",
    "3.9 points versus 2.3",
    "p=0.049; effect size d=0.2",
    "12 RCTs",
    "low to very low",
    "390,124 healthy US adults",
    "HR 1.04 in the first half of follow-up",
    "95% CI 1.02–1.07",
    "HR 1.04 in the second half",
    "95% CI 0.99–1.08",
    "1,250 mg NMN a day for 24 weeks",
    "primary auditory endpoint and physical performance did not improve",
    "three human cohorts",
    "not a universal ageing biomarker"
  ]) {
    assert(supplementsHtml.includes(text), `Supplements evidence copy missing: ${text}`);
  }
  assert(
    supplementsHtml.includes('<aside class="sp-safety" aria-label="Safety check">') &&
      supplementsHtml.includes('<p class="sp-safety-kicker">Safety check</p>'),
    "visible Supplements safety check missing"
  );
  assertSafetySpans(supplementsHtml, "sp", 7, "Supplements");
  for (const text of [
    "not a substitute for prescribed treatment",
    "pregnancy or breastfeeding",
    "kidney or liver disease",
    "vitamin K2 can interact with warfarin",
    "Creatine raises blood creatinine",
    "Magnesium can cause loose stools",
    "High-dose vitamin D can push blood calcium too high",
    "documented low level"
  ]) {
    assert(supplementsHtml.includes(text), `Supplements safety copy missing: ${text}`);
  }
  assert(supplementsHtml.indexOf('class="sp-hero"') < supplementsHtml.indexOf('class="sp-lookup"') &&
    supplementsHtml.indexOf('class="sp-lookup"') < supplementsHtml.indexOf('class="sp-details"') &&
    supplementsHtml.indexOf('class="sp-details"') < supplementsHtml.indexOf('class="sp-safety"') &&
    supplementsHtml.indexOf('class="sp-safety"') < supplementsHtml.indexOf("<footer"), "Supplements section order");
  assert(!/supplements\.js|d3-sleep|data-reveal|id="toTop"|to-top/i.test(supplementsHtml), "Supplements must not load page-specific JS, charts or a Top shortcut");
});

check("supplements/index.html head metadata and single shared script", () => {
  const title = supplementsHtml.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const description = supplementsHtml.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
  assert(title.length >= 20 && title.length <= 65, `title length ${title.length}`);
  assert(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert(title.includes("Supplements") && title.includes("Macro Longevity"), "Supplements title missing");
  assert(supplementsHtml.includes('<meta name="theme-color" content="#F4F0E8">'), "initial theme-color");
  assert(!/<link[^>]+rel="canonical"/.test(supplementsHtml), "canonical URL waits for a known deployment origin");
  for (const font of [
    "../assets/fonts/newsreader-latin.woff2",
    "../assets/fonts/newsreader-italic-latin.woff2",
    "../assets/fonts/publicsans-latin.woff2"
  ]) {
    assert(supplementsHtml.includes(`<link rel="preload" href="${font}"`), `preload missing for ${font}`);
  }
  const order = ["../styles/tokens.css", "../styles/app.css", "../styles/pillar.css", "../styles/supplements.css"];
  for (const href of order) {
    assert(supplementsHtml.includes(`<link rel="stylesheet" href="${href}">`), `stylesheet missing: ${href}`);
  }
  for (let i = 1; i < order.length; i += 1) {
    assert(supplementsHtml.indexOf(order[i - 1]) < supplementsHtml.indexOf(order[i]), "Supplements stylesheet order must be tokens, app, pillar, supplements");
  }
  assert(supplementsHtml.includes('<script src="../js/app.js"></script>'), "shared app.js missing");
  equal((supplementsHtml.match(/<script\b/g) ?? []).length, 1, "Supplements script count");
  assert(!/<script[^>]+src="https?:/i.test(supplementsHtml), "Supplements must not load a remote script");
  const buttonMatch = supplementsHtml.match(/<button[^>]*data-theme-toggle[^>]*>([\s\S]*?)<\/button>/);
  assert(buttonMatch, "theme toggle button missing");
  const opening = buttonMatch[0].slice(0, buttonMatch[0].indexOf(">") + 1);
  assert(/\bhidden\b/.test(opening), "theme toggle must start hidden");
  assert(/aria-label="Switch to (dark|light) theme"/.test(opening), "theme toggle needs an action aria-label");
  equal((supplementsHtml.match(/<button[^>]*data-theme-toggle/g) ?? []).length, 1, "theme toggle count");
  const inner = buttonMatch[1];
  equal((inner.match(/<svg\b/g) ?? []).length, 2, "theme toggle icon count");
  equal((inner.match(/aria-hidden="true"/g) ?? []).length, 2, "theme icons must be aria-hidden");
  equal((inner.match(/focusable="false"/g) ?? []).length, 2, "theme icons must set focusable false");
  assert(!/<path\b/i.test(inner), "theme icons must use simple primitives, not paths");
  assert(inner.includes('class="theme-icon theme-icon-moon"') && inner.includes('class="theme-icon theme-icon-sun"'), "moon and sun icons missing");
  assert(inner.includes('<mask id="theme-moon-mask">') && inner.includes('mask="url(#theme-moon-mask)"'), "moon mask missing");
  assert(/<span class="theme-label">Dark<\/span>/.test(inner), "theme toggle must show the action word Dark initially");
});

check("supplements/index.html uses only existing relative URLs (https only in source citations)", () => {
  const footerStart = supplementsHtml.indexOf("<footer");
  assert(footerStart !== -1, "footer missing");
  let external = 0;
  for (const match of supplementsHtml.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const attr = match[1];
    const ref = match[2];
    const inFooter = match.index > footerStart;
    if (attr === "href" && ref.startsWith("https://")) {
      assert(inFooter, `external URL outside footer: ${ref}`);
      external += 1;
      continue;
    }
    if (ref.startsWith("#")) continue;
    assert(!ref.startsWith("/"), `root-relative URL not allowed: ${ref}`);
    assert(!/^[a-z][a-z0-9+.-]*:/i.test(ref), `external URL only allowed for footer sources: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "") continue;
    let target;
    if (path === "../") target = "index.html";
    else if (path === "./") target = "supplements/index.html";
    else if (path.startsWith("../")) target = path.slice(3);
    else target = `supplements/${path}`;
    if (target.endsWith("/")) target += "index.html";
    assert(exists(target), `missing local target: ${ref} -> ${target}`);
  }
  equal(external, 8, "supplements footer source link count");
});

check("Supplements footer keeps notes and citations inside a collapsed disclosure", () => {
  const footerMatch = supplementsHtml.match(/<footer\b[\s\S]*?<\/footer>/);
  assert(footerMatch, "footer missing");
  const footer = footerMatch[0];
  const details = footer.match(/<details class="footer-disclosure"\s+id="sourcesDisclosure">([\s\S]*?)<\/details>/);
  assert(details, "footer must use a native details disclosure");
  assert(!/^<details[^>]*\sopen\b/.test(details[0]), "footer disclosure must be collapsed by default");
  assert(details[0].includes('<summary class="footer-summary">Sources &amp; notes</summary>'), "footer summary label missing");
  assert(
    !footer.replace(details[0], "").replace(/<\/?footer\b[^>]*>/g, "").trim(),
    "all footer notes and citations must live inside the disclosure"
  );
  const ol = details[0].match(/<ol class="sources"[\s\S]*?<\/ol>/);
  assert(ol, "sources list missing");
  const entries = [...ol[0].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
  equal(entries.length, 7, "source entry count");
  for (const entry of entries) {
    assert(entry.includes(" — "), `source entry must read "Label — Source": ${entry.slice(0, 40)}`);
    assert(entry.includes('<a href="https://'), `source entry needs a citation link: ${entry.slice(0, 40)}`);
    const entryText = decodeEntities(entry.replace(/<[^>]+>/g, "")).trim();
    assert(!/\.$/.test(entryText), `source entry should not end with a period: ${entry.slice(0, 40)}`);
  }
  for (const url of [
    "https://www.cochrane.org/evidence/CD003177_omega-3-intake-cardiovascular-disease",
    "https://pubmed.ncbi.nlm.nih.gov/28615996/",
    "https://www.endocrine.org/news-and-advocacy/news-room/2024/endocrine-society-recommends-healthy-adults-take-the-recommended-daily-allowance-of-vitamin-d",
    "https://pmc.ncbi.nlm.nih.gov/articles/PMC12412596/",
    "https://pubmed.ncbi.nlm.nih.gov/42661485/",
    "https://dceg.cancer.gov/news-events/news/2024/multivitamins-risk-of-death",
    "https://www.nature.com/articles/s41514-026-00482-7",
    "https://pubmed.ncbi.nlm.nih.gov/40472098/"
  ]) {
    assert(details[0].includes(url), `Supplements citation missing: ${url}`);
  }
  for (const copy of [
    "86 RCTs, 162,796 people",
    "3–5 g/day maintenance",
    "suggests habitual low ingestion, e.g. 3 g/day, across the lifespan may support health",
    "healthy adults aged 19–74 without indications: suggests against exceeding reference intake",
    "600 IU/day through 70 and 800 IU/day over 70",
    "Insomnia Severity Index −3.9 vs −2.3",
    "390,124 healthy US adults",
    "1,250 mg/day for 24 weeks",
    "three human cohorts",
    "General information — not medical advice.",
    "Singapore units: IU/day · g/day · mg/day · mg elemental",
    "Cochrane 2020 covers general adult cardiovascular prevention",
    "magnesium evidence is low to very low certainty",
    "multivitamin finding is observational",
    "taurine human-ageing claim is not supported"
  ]) {
    assert(details[0].includes(copy), `Supplements footer caveat missing: ${copy}`);
  }
});

check("Supplements stylesheet stays token-only, responsive and reduced-motion safe", () => {
  assert(!/#[0-9a-f]{3,8}\b/i.test(supplementsCss), "supplements.css contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(supplementsCss), "supplements.css contains a raw rgb/hsl color");
  assert(!/gradient\(/i.test(supplementsCss), "supplements.css contains a CSS gradient");
  assert(!/box-shadow|text-shadow/i.test(supplementsCss), "supplements.css contains a shadow");
  assert(!/overflow-x\s*:\s*hidden/i.test(supplementsCss), "supplements.css must not hide overflow");
  for (const match of supplementsCss.matchAll(/font-family\s*:\s*([^;]+);/g)) {
    assert(/^var\(--font-(serif|sans)\)$/.test(match[1].trim()), `supplements.css has a raw font-family: ${match[1].trim()}`);
  }
  const rule = (selector) => {
    const start = supplementsCss.indexOf(`${selector} {`);
    assert(start !== -1, `supplements.css missing ${selector} rule`);
    return cssBlockAt(supplementsCss, start);
  };
  assert(rule(".sp-lookup-panel").includes("background-color: var(--color-card-ochre)") && rule(".sp-kicker").includes("color: var(--color-ochre)") && rule(".sp-unit").includes("color: var(--color-ochre)"), "Supplements lookup panel must use the ochre card tint");
  assert(rule(".sp-safety-kicker").includes("color: var(--color-oxide)"), "safety kicker must use the oxide tone");
  assert(rule(".sp-expander summary").includes("min-height: 56px"), "expander summary must keep a 44px+ target");
  assert(rule(".sp-expander summary:focus-visible").includes("outline: 2px solid var(--color-ochre)"), "expander summary needs a visible ochre focus ring");
  assert(rule(".sp-expander summary::after").includes("border-right: 1.5px solid currentColor"), "expander chevron missing");
  assert(rule(".supplements-body .pillar-content").includes("display: flex") && rule(".supplements-body .site-footer").includes("margin-top: auto"), "Supplements footer must dock with a flex column");
  assert(rule(".sp-grid").includes("grid-template-columns: minmax(0, 1fr)"), "lookup grid must start single-column");
  const mdStart = supplementsCss.indexOf("@media (min-width: 36rem)");
  assert(mdStart !== -1 && cssBlockAt(supplementsCss, mdStart).includes("repeat(2, minmax(0, 1fr))"), "lookup grid must use two columns from 36rem");
  const wideStart = supplementsCss.indexOf("@media (min-width: 64rem)");
  assert(wideStart !== -1 && cssBlockAt(supplementsCss, wideStart).includes("repeat(4, minmax(0, 1fr))"), "lookup grid must use four columns from 64rem");
  assertReflowProse(supplementsCss, "sp", "supplements.css", { safety80: true });
  assert(/\.sp-expander\[open\] \.sp-expander-body\s*\{[^}]*animation:\s*panelReveal/.test(supplementsCss), "expander reveal animation missing");
  const reducedStart = supplementsCss.indexOf("@media (prefers-reduced-motion: reduce)");
  assert(reducedStart !== -1, "supplements.css reduced-motion rule missing");
  const reduced = cssBlockAt(supplementsCss, reducedStart);
  assert(reduced.includes(".sp-expander summary::after") && reduced.includes("transition: none"), "reduced motion must stop the expander chevron transition");
  assert(reduced.includes(".sp-expander[open] .sp-expander-body") && reduced.includes("animation: none"), "reduced motion must stop the expander reveal animation");
});

check("bundled fonts cover every rendered glyph in Supplements", () => {
  const fontFiles = [
    "assets/fonts/newsreader-latin.woff2",
    "assets/fonts/newsreader-italic-latin.woff2",
    "assets/fonts/publicsans-latin.woff2"
  ];
  const union = new Set();
  for (const file of fontFiles) {
    for (const cp of woff2Codepoints(file)) union.add(cp);
  }
  let text = supplementsHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  text = decodeEntities(text.replace(/<[^>]+>/g, ""));
  const missing = new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp > 32 && !union.has(cp)) missing.add(`${ch} (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
  }
  assert(missing.size === 0, `Supplements uses glyphs missing from the bundled fonts: ${[...missing].join(", ")}`);
  for (const bannedGlyph of ["\u2264", "\u2265", "\u207A", "\u2192", "\u2082", "\u03BC"]) {
    assert(!supplementsHtml.includes(bannedGlyph), `unsupported glyph U+${bannedGlyph.codePointAt(0).toString(16).toUpperCase()} used in Supplements`);
  }
});

check("avoidants/index.html keeps semantic structure, shared shell and reference-first content", () => {
  equal((avoidantsHtml.match(/<main\b/g) ?? []).length, 1, "main count");
  equal((avoidantsHtml.match(/<h1\b/g) ?? []).length, 1, "h1 count");
  equal((avoidantsHtml.match(/<h2\b/g) ?? []).length, 2, "section h2 count");
  equal((avoidantsHtml.match(/<h3\b/g) ?? []).length, 4, "lookup h3 count");
  equal((avoidantsHtml.match(/<h4\b/g) ?? []).length, 0, "h4 count");
  assert(avoidantsHtml.includes('<html lang="en-SG">'), "html lang");
  assert(avoidantsHtml.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'), "viewport meta missing or not viewport-fit=cover");
  assert(avoidantsHtml.includes('rel="manifest" href="../manifest.json"'), "manifest link missing");
  assert(avoidantsHtml.includes('rel="icon"'), "favicon link missing");
  assert(avoidantsHtml.includes('rel="apple-touch-icon"'), "apple touch icon missing");
  assert(!/<style[\s>]/i.test(avoidantsHtml), "inline style block found");
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(avoidantsHtml), "inline script found");
  assert(!/\sstyle="/i.test(avoidantsHtml), "inline style attribute found");
  assert(avoidantsHtml.indexOf("<h1") < avoidantsHtml.indexOf("<h2"), "h2 appears before h1");
  assert(avoidantsHtml.indexOf("<h2") < avoidantsHtml.indexOf("<h3"), "h3 appears before h2");
  assert(avoidantsHtml.includes('class="skip-link" href="#avoidants-main"'), "skip link must target #avoidants-main");
  assert(avoidantsHtml.includes('id="avoidants-main"'), "#avoidants-main target missing");
  assert(avoidantsHtml.includes('<body class="pillar-body avoidants-body">'), "Avoidants body needs the shared pillar shell class");
  const ids = [...avoidantsHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  equal(new Set(ids).size, ids.length, "duplicate ids");
  for (const match of avoidantsHtml.matchAll(/\saria-labelledby="([^"]+)"/g)) {
    for (const id of match[1].split(/\s+/)) {
      assert(ids.includes(id), `aria-labelledby references missing id ${id}`);
    }
  }
  const h1 = avoidantsHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  assert(h1, "Avoidants h1 missing");
  assert(/^Skip the avoidable\. <em>Protect the years\.<\/em>$/.test(h1[1].trim()), "Avoidants h1 must read Skip the avoidable. Protect the years. with italic emphasis");
  assert(avoidantsHtml.includes("Inputs &amp; Guardrails · Avoidants"), "Avoidants eyebrow missing");

  const headerMatch = avoidantsHtml.match(/<header class="site-header">([\s\S]*?)<\/header>/);
  assert(headerMatch, "Avoidants site header missing");
  const headerMarkup = headerMatch[1];
  equal((headerMarkup.match(/<a\b/g) ?? []).length, 7, "Avoidants header link count");
  equal((headerMarkup.match(/<button\b/g) ?? []).length, 1, "Avoidants header button count");
  assert(
    /<a class="wordmark" href="\.\.\/" aria-label="Macro Longevity — home">Macro Longevity<\/a>/.test(headerMarkup) &&
      headerMarkup.includes('<nav class="pillar-nav" aria-label="Pillars">') &&
      /<button class="theme-toggle"[^>]*data-theme-toggle[^>]*hidden/.test(headerMarkup),
    "Avoidants header must carry the wordmark, unified pillar navigation and hidden theme toggle"
  );
  assert(
    !/pillar-tab|chapter-nav|header-actions|menuToggle|header-util|data-motion-toggle|data-open-sources/.test(headerMarkup),
    "Avoidants header must not carry extra chapter navigation or utilities"
  );
  assert(avoidantsHtml.includes('<div class="site-header-wrap">'), "sticky header wrapper missing");
  assert(!avoidantsHtml.includes("pillar-shell"), "old pillar shell wrapper must be removed");
  assert(avoidantsHtml.includes('<div class="pillar-content">'), "pillar content wrapper missing");

  assertPillarNav(avoidantsHtml, { label: "Avoidants", currentIndex: 5 });
  equal((avoidantsHtml.match(/<nav\b/g) ?? []).length, 1, "Avoidants page navigation count");
  const headerIndex = avoidantsHtml.indexOf('<header class="site-header">');
  const headerEndIndex = avoidantsHtml.indexOf("</header>", headerIndex);
  const navStart = avoidantsHtml.indexOf('<nav class="pillar-nav"');
  const contentStart = avoidantsHtml.indexOf('<div class="pillar-content">');
  assert(
    headerIndex !== -1 && navStart > headerIndex && navStart < headerEndIndex && headerEndIndex < contentStart,
    "Avoidants navigation must sit inside the sticky header before the pillar content"
  );

  const lookupMatch = avoidantsHtml.match(/<section class="av-lookup"[\s\S]*?<\/section>/);
  assert(lookupMatch, "Avoidants lookup section missing");
  assert(lookupMatch[0].includes('<div class="av-lookup-panel">'), "lookup panel wrapper missing");
  equal((lookupMatch[0].match(/<article class="av-cell">/g) ?? []).length, 4, "lookup cell count");
  const cellTitles = [...lookupMatch[0].matchAll(/<h3 class="av-cell-title">([^<]+)<\/h3>/g)].map((match) => match[1]);
  equal(cellTitles.join(","), "Tobacco,Alcohol,Ultra-processed,Fats &amp; oils", "lookup cell order");
  for (const text of [
    "Quit", "no safe level", "None", "safest amount", "Less", "whole foods first", "Fresh", "no PHO, no reuse",
    "more than 7 million people", "established carcinogen", "32 poor health outcomes", "PHOs are banned in Singapore",
    "2 standard drinks a day for men and 1 for women"
  ]) {
    assert(lookupMatch[0].includes(text), `Avoidants lookup copy missing: ${text}`);
  }

  const detailsMatches = [...avoidantsHtml.matchAll(/<details class="av-expander">/g)];
  equal(detailsMatches.length, 4, "Avoidants expander count");
  assert(!/<details class="av-expander"[^>]*\sopen\b/.test(avoidantsHtml), "Avoidants expanders must start collapsed");
  const summaries = [...avoidantsHtml.matchAll(/<summary>([^<]+)<\/summary>/g)].map((match) => match[1]);
  equal(
    summaries.join("|"),
    "Does tobacco have a safe dose?|Can any alcohol be healthy?|What counts as ultra-processed — and how strong is the link?|Trans fats and reheated oils: what should I actually avoid?",
    "Avoidants expander summaries"
  );
  equal((avoidantsHtml.match(/<div class="av-expander-body">/g) ?? []).length, 4, "Avoidants expander body count");
  for (const text of [
    "no safe level of exposure",
    "more than 7 million people a year",
    "over 1.6 million non-smokers",
    "more than 20 types or subtypes of cancer",
    "quitting at about 30 adds almost 10 years",
    "at 40 about 9 years",
    "at 50 about 6 years",
    "at 60 about 3 years",
    "nicotine-free for 28 days makes you five times more likely",
    "1800 438 2000",
    "e-cigarettes are illegal in Singapore",
    "no form of alcohol consumption that is risk-free",
    "more than 200 diseases and injuries",
    "breast, liver, head and neck, oesophageal and colorectal cancers",
    "4.4% of cancers diagnosed globally and 401,000 cancer deaths",
    "2.6 million total deaths",
    "one standard drink contains 10 g of alcohol",
    "no more than two standard drinks a day for men and one a day for women",
    "5 or more drinks for men or 4 or more for women",
    "alcohol allergy, asthma, liver disease, alcohol dependence, uncontrolled high blood pressure or stomach ulcers",
    "If you are breastfeeding, the safest choice is no alcohol",
    "Nova group 4 category",
    "45 pooled analyses covering",
    "9,888,373 people",
    "32 of 45 health parameters (71%)",
    "risk ratio 1.50, 95% CI 1.37–1.63; GRADE very low",
    "dose-response per 10% increment: risk ratio 1.12, 95% CI 1.11–1.13; moderate",
    "RR 1.21, 95% CI 1.15–1.27; low",
    "across all 45 pooled analyses, GRADE certainty was low for 22, very low for 19 and moderate for four",
    "18 prospective cohorts (1,148,387 participants, 173,107 deaths)",
    "HR 1.15, 95% CI 1.09–1.22",
    "HR 1.10, 95% CI 1.04–1.16",
    "20 weight-stable adults",
    "matched for presented calories, energy density, macronutrients, sugar, sodium and fibre, with participants told to eat as much or as little as they wanted",
    "508 kcal a day more",
    "gained 0.9 kg, versus losing 0.9 kg",
    "more than 278,000 deaths a year",
    "all-cause mortality by 34%",
    "coronary heart disease death by 28%",
    "coronary heart disease by 21%",
    "less than 1% of energy",
    "less than 2.2 g a day on a 2,000-calorie diet",
    "25–45% trans fat",
    "from June 2021",
    "from 2.1 g in 2010 to 1.0 g in 2018",
    "Repeated high-temperature frying degrades oil",
    "up to 2–3%",
    "use fresh oil"
  ]) {
    assert(avoidantsHtml.includes(text), `Avoidants evidence copy missing: ${text}`);
  }
  assert(
    avoidantsHtml.includes('<aside class="av-safety" aria-label="Safety check">') &&
      avoidantsHtml.includes('<p class="av-safety-kicker">Safety check</p>'),
    "visible Avoidants safety check missing"
  );
  assertSafetySpans(avoidantsHtml, "av", 5, "Avoidants");
  for (const text of [
    "boundaries, not a diet rulebook",
    "1800 438 2000",
    "do not stop heavy daily drinking abruptly without medical advice",
    "pregnancy, when planning pregnancy or breastfeeding",
    "liver disease, alcohol dependence, uncontrolled high blood pressure, stomach ulcers, alcohol allergy or asthma",
    "before driving or operating machinery",
    "diabetes, kidney disease, a food allergy or a history of disordered eating",
    "Persistent reflux, swallowing trouble or unexplained weight loss needs medical review"
  ]) {
    assert(avoidantsHtml.includes(text), `Avoidants safety copy missing: ${text}`);
  }
  assert(avoidantsHtml.indexOf('class="av-hero"') < avoidantsHtml.indexOf('class="av-lookup"') &&
    avoidantsHtml.indexOf('class="av-lookup"') < avoidantsHtml.indexOf('class="av-details"') &&
    avoidantsHtml.indexOf('class="av-details"') < avoidantsHtml.indexOf('class="av-safety"') &&
    avoidantsHtml.indexOf('class="av-safety"') < avoidantsHtml.indexOf("<footer"), "Avoidants section order");
  assert(!/avoidants\.js|d3-sleep|data-reveal|id="toTop"|to-top/i.test(avoidantsHtml), "Avoidants must not load page-specific JS, charts or a Top shortcut");
});

check("avoidants/index.html head metadata and single shared script", () => {
  const title = avoidantsHtml.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const description = avoidantsHtml.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
  assert(title.length >= 20 && title.length <= 65, `title length ${title.length}`);
  assert(description.length >= 70 && description.length <= 160, `description length ${description.length}`);
  assert(title.includes("Avoidants") && title.includes("Macro Longevity"), "Avoidants title missing");
  assert(avoidantsHtml.includes('<meta name="theme-color" content="#F4F0E8">'), "initial theme-color");
  assert(!/<link[^>]+rel="canonical"/.test(avoidantsHtml), "canonical URL waits for a known deployment origin");
  for (const font of [
    "../assets/fonts/newsreader-latin.woff2",
    "../assets/fonts/newsreader-italic-latin.woff2",
    "../assets/fonts/publicsans-latin.woff2"
  ]) {
    assert(avoidantsHtml.includes(`<link rel="preload" href="${font}"`), `preload missing for ${font}`);
  }
  const order = ["../styles/tokens.css", "../styles/app.css", "../styles/pillar.css", "../styles/avoidants.css"];
  for (const href of order) {
    assert(avoidantsHtml.includes(`<link rel="stylesheet" href="${href}">`), `stylesheet missing: ${href}`);
  }
  for (let i = 1; i < order.length; i += 1) {
    assert(avoidantsHtml.indexOf(order[i - 1]) < avoidantsHtml.indexOf(order[i]), "Avoidants stylesheet order must be tokens, app, pillar, avoidants");
  }
  assert(avoidantsHtml.includes('<script src="../js/app.js"></script>'), "shared app.js missing");
  equal((avoidantsHtml.match(/<script\b/g) ?? []).length, 1, "Avoidants script count");
  assert(!/<script[^>]+src="https?:/i.test(avoidantsHtml), "Avoidants must not load a remote script");
  const buttonMatch = avoidantsHtml.match(/<button[^>]*data-theme-toggle[^>]*>([\s\S]*?)<\/button>/);
  assert(buttonMatch, "theme toggle button missing");
  const opening = buttonMatch[0].slice(0, buttonMatch[0].indexOf(">") + 1);
  assert(/\bhidden\b/.test(opening), "theme toggle must start hidden");
  assert(/aria-label="Switch to (dark|light) theme"/.test(opening), "theme toggle needs an action aria-label");
  equal((avoidantsHtml.match(/<button[^>]*data-theme-toggle/g) ?? []).length, 1, "theme toggle count");
  const inner = buttonMatch[1];
  equal((inner.match(/<svg\b/g) ?? []).length, 2, "theme toggle icon count");
  equal((inner.match(/aria-hidden="true"/g) ?? []).length, 2, "theme icons must be aria-hidden");
  equal((inner.match(/focusable="false"/g) ?? []).length, 2, "theme icons must set focusable false");
  assert(!/<path\b/i.test(inner), "theme icons must use simple primitives, not paths");
  assert(inner.includes('class="theme-icon theme-icon-moon"') && inner.includes('class="theme-icon theme-icon-sun"'), "moon and sun icons missing");
  assert(inner.includes('<mask id="theme-moon-mask">') && inner.includes('mask="url(#theme-moon-mask)"'), "moon mask missing");
  assert(/<span class="theme-label">Dark<\/span>/.test(inner), "theme toggle must show the action word Dark initially");
});

check("avoidants/index.html uses only existing relative URLs (https only in source citations)", () => {
  const footerStart = avoidantsHtml.indexOf("<footer");
  assert(footerStart !== -1, "footer missing");
  let external = 0;
  for (const match of avoidantsHtml.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const attr = match[1];
    const ref = match[2];
    const inFooter = match.index > footerStart;
    if (attr === "href" && ref.startsWith("https://")) {
      assert(inFooter, `external URL outside footer: ${ref}`);
      external += 1;
      continue;
    }
    if (ref.startsWith("#")) continue;
    assert(!ref.startsWith("/"), `root-relative URL not allowed: ${ref}`);
    assert(!/^[a-z][a-z0-9+.-]*:/i.test(ref), `external URL only allowed for footer sources: ${ref}`);
    const path = ref.split(/[?#]/)[0];
    if (path === "") continue;
    let target;
    if (path === "../") target = "index.html";
    else if (path === "./") target = "avoidants/index.html";
    else if (path.startsWith("../")) target = path.slice(3);
    else target = `avoidants/${path}`;
    if (target.endsWith("/")) target += "index.html";
    assert(exists(target), `missing local target: ${ref} -> ${target}`);
  }
  equal(external, 11, "avoidants footer source link count");
});

check("Avoidants footer keeps notes and citations inside a collapsed disclosure", () => {
  const footerMatch = avoidantsHtml.match(/<footer\b[\s\S]*?<\/footer>/);
  assert(footerMatch, "footer missing");
  const footer = footerMatch[0];
  const details = footer.match(/<details class="footer-disclosure"\s+id="sourcesDisclosure">([\s\S]*?)<\/details>/);
  assert(details, "footer must use a native details disclosure");
  assert(!/^<details[^>]*\sopen\b/.test(details[0]), "footer disclosure must be collapsed by default");
  assert(details[0].includes('<summary class="footer-summary">Sources &amp; notes</summary>'), "footer summary label missing");
  assert(
    !footer.replace(details[0], "").replace(/<\/?footer\b[^>]*>/g, "").trim(),
    "all footer notes and citations must live inside the disclosure"
  );
  const ol = details[0].match(/<ol class="sources"[\s\S]*?<\/ol>/);
  assert(ol, "sources list missing");
  const entries = [...ol[0].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
  equal(entries.length, 11, "source entry count");
  for (const entry of entries) {
    assert(entry.includes(" — "), `source entry must read "Label — Source": ${entry.slice(0, 40)}`);
    assert(entry.includes('<a href="https://'), `source entry needs a citation link: ${entry.slice(0, 40)}`);
    equal((entry.match(/<a\b/g) ?? []).length, 1, "each source entry carries one citation link");
    const entryText = decodeEntities(entry.replace(/<[^>]+>/g, "")).trim();
    assert(!/\.$/.test(entryText), `source entry should not end with a period: ${entry.slice(0, 40)}`);
  }
  for (const url of [
    "https://www.who.int/news-room/fact-sheets/detail/tobacco",
    "https://www.who.int/news-room/questions-and-answers/item/tobacco-health-benefits-of-smoking-cessation",
    "https://www.healthhub.sg/programmes/iquit",
    "https://www.who.int/news-room/fact-sheets/detail/alcohol",
    "https://www.healthhub.sg/well-being-and-lifestyle/food-diet-and-nutrition/alcohol--hazards-and-benefits",
    "https://pubmed.ncbi.nlm.nih.gov/38418082/",
    "https://pubmed.ncbi.nlm.nih.gov/40033461/",
    "https://pubmed.ncbi.nlm.nih.gov/31105044/",
    "https://www.who.int/news-room/fact-sheets/detail/trans-fat",
    "https://www.moh.gov.sg/newsroom/ban-on-partially-hydrogenated-oil-in-all-fats-oils-and-pre-packaged-foods-sold-in-singapore/",
    "https://pubmed.ncbi.nlm.nih.gov/37877148/"
  ]) {
    assert(details[0].includes(url), `Avoidants citation missing: ${url}`);
  }
  for (const copy of [
    "26 June 2026",
    "25 February 2020",
    "28 days nicotine-free: 5 times more likely to quit for good",
    "28 June 2024",
    "reviewed 13 March 2026",
    "45 pooled analyses, 9,888,373 people",
    "type 2 diabetes dose-response per 10% increment RR 1.12 95% CI 1.11–1.13 moderate",
    "18 prospective cohorts, 1,148,387 participants, 173,107 deaths",
    "20 weight-stable adults; 2 weeks each diet, matched for presented calories and nutrients, ad libitum intake",
    "24 January 2024",
    "6 June 2019",
    "2024 narrative review",
    "General information — not medical advice.",
    "Singapore units: g alcohol · g/day · % energy",
    "Guidance attribution: WHO sets no safe level for tobacco, alcohol or trans fat",
    "observational associations, not proof of cause",
    "short-term (n=20)",
    "Reheated-oil evidence is mostly narrative and mechanistic"
  ]) {
    assert(details[0].includes(copy), `Avoidants footer caveat missing: ${copy}`);
  }
});

check("Avoidants stylesheet stays token-only, oxide-toned, responsive and reduced-motion safe", () => {
  assert(!/#[0-9a-f]{3,8}\b/i.test(avoidantsCss), "avoidants.css contains a raw hex color");
  assert(!/\brgba?\(|\bhsla?\(/i.test(avoidantsCss), "avoidants.css contains a raw rgb/hsl color");
  assert(!/gradient\(/i.test(avoidantsCss), "avoidants.css contains a CSS gradient");
  assert(!/box-shadow|text-shadow/i.test(avoidantsCss), "avoidants.css contains a shadow");
  assert(!/overflow-x\s*:\s*hidden/i.test(avoidantsCss), "avoidants.css must not hide overflow");
  for (const match of avoidantsCss.matchAll(/font-family\s*:\s*([^;]+);/g)) {
    assert(/^var\(--font-(serif|sans)\)$/.test(match[1].trim()), `avoidants.css has a raw font-family: ${match[1].trim()}`);
  }
  assert(!avoidantsCss.includes("--color-card-signal") && !avoidantsCss.includes("--color-accent"), "avoidants.css must use the oxide tone, not signal or accent");
  const rule = (selector) => {
    const start = avoidantsCss.indexOf(`${selector} {`);
    assert(start !== -1, `avoidants.css missing ${selector} rule`);
    return cssBlockAt(avoidantsCss, start);
  };
  const panel = rule(".av-lookup-panel");
  assert(panel.includes("background-color: var(--color-card-oxide)"), "lookup panel must use the oxide card tint");
  assert(panel.includes("border: 1px solid color-mix(in srgb, var(--color-oxide) 26%, var(--color-rule))"), "lookup panel border must use oxide mix");
  assert(rule(".av-kicker").includes("color: var(--color-oxide)"), "lookup kicker must use the oxide tone");
  assert(rule(".av-unit").includes("color: var(--color-oxide)"), "lookup unit must use the oxide tone");
  assert(rule(".av-expander[open]").includes("border-color: color-mix(in srgb, var(--color-oxide) 34%, var(--color-rule))"), "open expander border must use oxide mix");
  assert(rule(".av-expander summary:hover").includes("color: var(--color-oxide)"), "expander hover must use the oxide tone");
  assert(rule(".av-expander summary").includes("min-height: 56px"), "expander summary must keep a 44px+ target");
  assert(rule(".av-expander summary:focus-visible").includes("outline: 2px solid var(--color-oxide)"), "expander summary needs a visible oxide focus ring");
  assert(rule(".av-expander summary::after").includes("border-right: 1.5px solid currentColor"), "expander chevron missing");
  assert(rule(".av-safety-kicker").includes("color: var(--color-oxide)"), "safety kicker must use the oxide tone");
  assert(rule(".av-safety-card").includes("border: 1px solid color-mix(in srgb, var(--color-oxide) 34%, var(--color-rule))"), "safety card border must use oxide mix");
  assert(rule(".avoidants-body .pillar-content").includes("display: flex") && rule(".avoidants-body .site-footer").includes("margin-top: auto"), "Avoidants footer must dock with a flex column");
  assert(rule(".av-grid").includes("grid-template-columns: minmax(0, 1fr)"), "lookup grid must start single-column");
  const mdStart = avoidantsCss.indexOf("@media (min-width: 36rem)");
  assert(mdStart !== -1 && cssBlockAt(avoidantsCss, mdStart).includes("repeat(2, minmax(0, 1fr))"), "lookup grid must use two columns from 36rem");
  const wideStart = avoidantsCss.indexOf("@media (min-width: 64rem)");
  assert(wideStart !== -1 && cssBlockAt(avoidantsCss, wideStart).includes("repeat(4, minmax(0, 1fr))"), "lookup grid must use four columns from 64rem");
  assertReflowProse(avoidantsCss, "av", "avoidants.css", { safety80: true, expander96: true });
  assert(rule(".av-expander[open] .av-expander-body").includes("animation: panelReveal var(--motion-reveal) var(--ease-out) both"), "expander reveal animation must use the motion tokens");
  assert(!/cubic-bezier\(/.test(avoidantsCss), "avoidants.css must not hardcode an easing curve");
  const reducedStart = avoidantsCss.indexOf("@media (prefers-reduced-motion: reduce)");
  assert(reducedStart !== -1, "avoidants.css reduced-motion rule missing");
  const reduced = cssBlockAt(avoidantsCss, reducedStart);
  assert(reduced.includes(".av-expander summary::after") && reduced.includes("transition: none"), "reduced motion must stop the expander chevron transition");
  assert(reduced.includes(".av-expander[open] .av-expander-body") && reduced.includes("animation: none"), "reduced motion must stop the expander reveal animation");
});

check("bundled fonts cover every rendered glyph in Avoidants", () => {
  const fontFiles = [
    "assets/fonts/newsreader-latin.woff2",
    "assets/fonts/newsreader-italic-latin.woff2",
    "assets/fonts/publicsans-latin.woff2"
  ];
  const union = new Set();
  for (const file of fontFiles) {
    for (const cp of woff2Codepoints(file)) union.add(cp);
  }
  let text = avoidantsHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  text = decodeEntities(text.replace(/<[^>]+>/g, ""));
  const missing = new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp > 32 && !union.has(cp)) missing.add(`${ch} (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
  }
  assert(missing.size === 0, `Avoidants uses glyphs missing from the bundled fonts: ${[...missing].join(", ")}`);
  for (const bannedGlyph of ["\u2264", "\u2265", "\u207A", "\u2192", "\u2082", "\u03BC"]) {
    assert(!avoidantsHtml.includes(bannedGlyph), `unsupported glyph U+${bannedGlyph.codePointAt(0).toString(16).toUpperCase()} used in Avoidants`);
  }
});

check("removed wording and unsupported glyphs are absent from sources", () => {
  const sourceFiles = [
    "index.html",
    "sleep/index.html",
    "movement/index.html",
    "hydration/index.html",
    "foods/index.html",
    "supplements/index.html",
    "avoidants/index.html",
    "manifest.json",
    "sw.js",
    "styles/tokens.css",
    "styles/app.css",
    "styles/pillar.css",
    "styles/sleep.css",
    "styles/movement.css",
    "styles/hydration.css",
    "styles/foods.css",
    "styles/supplements.css",
    "styles/avoidants.css",
    "js/app.js",
    "js/sleep.js",
    "DESIGN.md",
    ".impeccable/design.json",
    "README.md",
    "AGENTS.md"
  ];
  const bannedWording = [
    /gold[- ]?standard/i,
    /reading[- ]?key/i,
    /signal report/i,
    /RDA–UL/i,
    /safe range/i,
    /exposures to cut/i,
    /Reference targets · individual goals vary/i,
    /card-value-range/i,
    /thesvg/i,
    /glinr/i,
    /creativecommons\.org/i,
    /\bCC BY\b/i,
    /What repeats every day\./i,
    /What goes in — and what stays out\./i,
    /group-desc/i,
    /horizon-desc/i,
    /icon credit/i,
    /\.credit\b/i
  ];
  for (const file of sourceFiles) {
    const text = read(file);
    for (const pattern of bannedWording) {
      assert(!pattern.test(text), `${file} contains removed wording matching ${pattern}`);
    }
    if (file === "AGENTS.md") continue;
    for (const glyph of ["\u2265", "\u2192", "\u2082"]) {
      assert(
        !text.includes(glyph),
        `${file} contains unsupported glyph U+${glyph.codePointAt(0).toString(16).toUpperCase()}`
      );
    }
  }
});

check("metric-card and microinteraction follow-up contracts hold", () => {
  for (const [name, css] of [
    ["app.css", appCss], ["pillar.css", pillarCss], ["movement.css", movementCss], ["hydration.css", hydrationCss],
    ["foods.css", foodsCss], ["supplements.css", supplementsCss], ["avoidants.css", avoidantsCss], ["sleep.css", sleepCss]
  ]) {
    assert(!css.includes("cubic-bezier("), `${name} must use --ease-out rather than a raw cubic-bezier`);
  }
  for (const [name, css] of [
    ["app.css", appCss], ["movement.css", movementCss], ["hydration.css", hydrationCss],
    ["foods.css", foodsCss], ["supplements.css", supplementsCss], ["avoidants.css", avoidantsCss], ["sleep.css", sleepCss]
  ]) {
    assert(css.includes("@media (hover: hover)"), `${name} must gate pointer hover rules`);
  }
  assert(
    appCss.includes("@keyframes panelReveal") &&
      appCss.includes(".footer-disclosure[open] .footer-panel") &&
      appCss.includes("animation: panelReveal var(--motion-reveal) var(--ease-out) both;") &&
      !pillarCss.includes("panelReveal") && !pillarCss.includes("#sources"),
    "shared footer reveal and #sources scroll margin must live in app.css"
  );
  const provenanceRule = cssBlockAt(appCss, appCss.indexOf(".provenance-link {"));
  const bioHeadRule = cssBlockAt(appCss, appCss.indexOf(".bio-head {"));
  assert(
    provenanceRule.includes("min-height: 44px") && provenanceRule.includes("color: var(--color-text-muted)") &&
      appCss.includes(".provenance-link:focus-visible") && bioHeadRule.includes("display: flex;") &&
      bioHeadRule.includes("flex-wrap: wrap;"),
    "provenance links need a 44px target, quiet styling and wrapping flex panel headers"
  );
  const cardListRule = cssBlockAt(appCss, appCss.indexOf(".card-list li {"));
  const markerTargetRule = cssBlockAt(appCss, appCss.indexOf(".marker-target {"));
  const h1Rule = cssBlockAt(appCss, appCss.indexOf("h1 {"));
  const horizonTitleRule = cssBlockAt(appCss, appCss.indexOf(".horizon-title {"));
  const bioTitleRule = cssBlockAt(appCss, appCss.indexOf(".bio-title {"));
  const cardTitleRule = cssBlockAt(appCss, appCss.indexOf(".card-title {"));
  assert(
    h1Rule.includes("overflow-wrap: anywhere;") && bioTitleRule.includes("overflow-wrap: anywhere;") &&
      cardTitleRule.includes("overflow-wrap: anywhere;") && horizonTitleRule.includes("overflow-wrap: anywhere;") &&
      !horizonTitleRule.includes("white-space: nowrap"),
    "display, panel, group and card titles must wrap under large text"
  );
  assert(
    !cardListRule.includes("white-space: nowrap") && cardListRule.includes("align-items: flex-start") &&
      cardListRule.includes("overflow-wrap: break-word") &&
      cssBlockAt(appCss, appCss.indexOf(".card-list li::before {")).includes("margin-top: 0.45em") &&
      !markerTargetRule.includes("white-space: nowrap") && markerTargetRule.includes("overflow-wrap: anywhere"),
    "card lists and marker targets must wrap safely under text zoom"
  );
  assert(!appCss.includes(".marker-card:hover") && !appCss.includes(".marker-card:active"), "static biomarker cards must not gain hover or active states");
  for (const [name, css, pre] of [
    ["movement", movementCss, "mv"], ["hydration", hydrationCss, "hy"], ["foods", foodsCss, "fd"],
    ["supplements", supplementsCss, "sp"], ["avoidants", avoidantsCss, "av"]
  ]) {
    assert(cssBlockAt(css, css.indexOf(`.${pre}-cell {`)).includes("overflow-wrap: anywhere"), `${name} lookup cells must wrap under large text`);
    assert(cssBlockAt(css, css.indexOf(`.${pre}-value {`)).includes("overflow-wrap: anywhere"), `${name} lookup values must wrap under large text`);
  }
  for (const [name, css, pre] of [
    ["movement", movementCss, "mv"], ["hydration", hydrationCss, "hy"], ["foods", foodsCss, "fd"],
    ["supplements", supplementsCss, "sp"], ["avoidants", avoidantsCss, "av"]
  ]) {
    assert(!css.includes(`.${pre}-cell:hover`) && !css.includes(`.${pre}-cell:active`), `${name} lookup readouts must stay static`);
    assert(cssBlockAt(css, css.indexOf(`.${pre}-lookup-head {`)).includes("flex-wrap: wrap;"), `${name} lookup head must wrap provenance links under large text`);
  }
  for (const [name, page, pre] of [
    ["movement", movementHtml, "mv"], ["hydration", hydrationHtml, "hy"], ["foods", foodsHtml, "fd"],
    ["supplements", supplementsHtml, "sp"], ["avoidants", avoidantsHtml, "av"]
  ]) {
    const lookup = page.match(new RegExp(`<section class="${pre}-lookup"[\\s\\S]*?</section>`));
    assert(lookup && lookup[0].includes('<a class="provenance-link" href="#sources">Sources &amp; notes</a>'), `${name} lookup needs a quiet provenance link`);
    assert(page.includes('<footer class="site-footer" id="sources">') && page.includes('id="sourcesDisclosure"'), `${name} footer needs #sources targets`);
  }
  assert(html.includes('<footer class="site-footer" id="sources">') && html.includes('id="sourcesDisclosure"'), "landing footer needs #sources targets");
  const appJsSource = read("js/app.js");
  assert(
    appJsSource.includes("openSourcesDisclosure") && appJsSource.includes('a[href="#sources"]') &&
      appJsSource.includes('window.location.hash === "#sources"'),
    "shared app.js must open the footer disclosure for #sources links"
  );
  assert(
    sleepJs.includes("function buildAmbientObserver()") && sleepJs.includes("buildAmbientObserver();") &&
      sleepJs.includes('"IntersectionObserver" in window') &&
      sleepCss.includes(".chapter--night.is-ambient-paused") && sleepCss.includes("animation-play-state: paused") &&
      !sleepCss.includes("@keyframes dash") && !sleepCss.includes("animation: dash"),
    "Sleep must pause offscreen ambient motion and leave the CBT line static"
  );
  assert(
    sleepJs.includes("best.overlap > 0") && sleepJs.includes("var step = 16;") &&
      sleepJs.includes("resizeFrame = requestAnimationFrame") &&
      !sleepJs.includes("live.innerHTML = markup") &&
      sleepHtml.includes('<div class="rp-live">') &&
      sleepHtml.includes('<p class="sr-only" id="roomLive" aria-live="polite"></p>'),
    "Room placement and live-region updates must avoid the old scan/flicker and keep a stable announcement node"
  );
  assert(
    sleepJs.includes("function selectFirst(") && !sleepCss.includes(".cf-detail .cf-main") &&
      sleepJs.includes('reveal(spot, { fromOpacity: 0.25, y: 6, duration: 260 })'),
    "helper chips must keep a single reveal path"
  );
  assert(
    sleepCss.includes(".station,\n.hot,\n.rp-close") && sleepCss.includes("touch-action: manipulation") &&
      sleepCss.includes(".supp-close:active") && sleepCss.includes(".rp-close:active"),
    "Sleep interactive controls need consistent touch hygiene and press feedback"
  );
});

if (failures.length > 0) {
  console.error(`Static checks failed (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Static checks passed (${passes}).`);
