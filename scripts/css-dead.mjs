// Reports CSS rules whose class selectors appear nowhere in the markup or JS.
// Conservative: a rule is dead only if every class it names is absent as a
// literal substring in any source file.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const css = readFileSync("css/style.css", "utf8");

const sources = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "test-results" || entry.name === "viz") continue;
    const p = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(p);
    else if (/\.(html|js|mjs)$/u.test(entry.name)) sources.push(readFileSync(p, "utf8"));
  }
};
walk(".");
const haystack = sources.join("\n");

// Split top-level blocks, keeping @media bodies as one unit.
const blocks = [];
let depth = 0;
let start = 0;
for (let i = 0; i < css.length; i++) {
  const ch = css[i];
  if (ch === "{") depth++;
  else if (ch === "}") {
    depth--;
    if (depth === 0) {
      blocks.push(css.slice(start, i + 1).trim());
      start = i + 1;
    }
  }
}

const classOf = (selector) => [...selector.matchAll(/\.([a-zA-Z][\w-]*)/gu)].map((m) => m[1]);
const isUsed = (token) => haystack.includes(token);

const dead = [];
let deadBytes = 0;
for (const block of blocks) {
  if (block.startsWith("@")) {
    // @media / @supports: evaluate the inner rules individually.
    const inner = block.slice(block.indexOf("{") + 1, block.lastIndexOf("}"));
    const rules = inner.split("}").map((r) => r.trim()).filter(Boolean);
    const deadInner = rules.filter((rule) => {
      const sel = rule.slice(0, rule.indexOf("{"));
      const classes = classOf(sel);
      return classes.length > 0 && classes.every((c) => !isUsed(c));
    });
    if (deadInner.length === rules.length && rules.length > 0) {
      dead.push({ label: block.slice(0, 60).replace(/\s+/gu, " "), bytes: block.length, raw: block });
      deadBytes += block.length;
    } else if (deadInner.length) {
      dead.push({ label: `partial: ${deadInner.length} dead rule(s) inside ${block.slice(0, 40).replace(/\s+/gu, " ")}`, bytes: 0, partial: deadInner });
    }
    continue;
  }
  const selector = block.slice(0, block.indexOf("{")).trim();
  const classes = classOf(selector);
  if (!classes.length) continue; // element selectors: assume used
  if (classes.every((c) => !isUsed(c))) {
    dead.push({ label: selector.replace(/\s+/gu, " ").slice(0, 70), bytes: block.length, raw: block });
    deadBytes += block.length;
  }
}

console.log(`style.css ${css.length} bytes, ${blocks.length} top-level blocks`);
console.log(`dead: ${dead.filter((d) => !d.partial).length} blocks, ${deadBytes} bytes (${((deadBytes / css.length) * 100).toFixed(1)}%)`);
for (const d of dead.slice(0, 40)) console.log(`  ${String(d.bytes).padStart(5)}B  ${d.label}`);
if (process.argv.includes("--write")) {
  let out = css;
  let removed = 0;
  for (const d of dead) {
    if (d.partial) continue;
    const idx = out.indexOf(d.raw);
    if (idx === -1) continue;
    out = out.slice(0, idx) + out.slice(idx + d.raw.length);
    removed += d.raw.length;
  }
  writeFileSync("css/style.css", out.replace(/\n{3,}/gu, "\n\n"));
  console.log(`removed ${removed} bytes; style.css is now ${out.replace(/\n{3,}/gu, "\n\n").length}`);
}
console.log(`  partial-media rules: ${dead.filter((d) => d.partial).length}`);
