// Reports CSS rules whose class selectors appear nowhere in the markup or JS.
// Conservative: a rule is dead only if every class it names is absent as a
// literal substring in any source file. Report only: review candidates by hand.
import { readFileSync, readdirSync } from "node:fs";

if (process.argv.includes("--write")) {
  throw new Error("css:dead is report-only; review candidates and remove them by hand");
}

const SKIP = new Set([
  "node_modules",
  ".git",
  ".opencode",
  "test-results",
  "playwright-report",
  "viz",
  "_site",
]);
const sources = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(path);
    else if (/\.(html|js|mjs)$/u.test(entry.name)) sources.push(readFileSync(path, "utf8"));
  }
};
walk(".");
const haystack = sources.join("\n");

const classOf = (selector) =>
  [...selector.matchAll(/\.([a-zA-Z][\w-]*)/gu)].map(([, name]) => name);
const isUsed = (token) => haystack.includes(token);

// Split top-level blocks, keeping @media bodies as one unit.
function blocksOf(css) {
  const blocks = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < css.length; index += 1) {
    const char = css[index];
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        blocks.push(css.slice(start, index + 1).trim());
        start = index + 1;
      }
    }
  }
  return blocks;
}

function analyze(css) {
  const blocks = blocksOf(css);
  const dead = [];
  let deadBytes = 0;

  for (const block of blocks) {
    if (block.startsWith("@")) {
      const inner = block.slice(block.indexOf("{") + 1, block.lastIndexOf("}"));
      const rules = inner
        .split("}")
        .map((rule) => rule.trim())
        .filter(Boolean);
      const deadInner = rules.filter((rule) => {
        const selector = rule.slice(0, rule.indexOf("{"));
        const classes = classOf(selector);
        return classes.length > 0 && classes.every((name) => !isUsed(name));
      });
      if (deadInner.length === rules.length && rules.length > 0) {
        dead.push({
          label: block.slice(0, 60).replace(/\s+/gu, " "),
          bytes: block.length,
        });
        deadBytes += block.length;
      } else if (deadInner.length) {
        dead.push({
          label: `partial: ${deadInner.length} dead rule(s) inside ${block.slice(0, 40).replace(/\s+/gu, " ")}`,
          bytes: 0,
          partial: deadInner,
        });
      }
      continue;
    }
    const selector = block.slice(0, block.indexOf("{")).trim();
    const classes = classOf(selector);
    if (!classes.length) continue; // element selectors: assume used
    if (classes.every((name) => !isUsed(name))) {
      dead.push({
        label: selector.replace(/\s+/gu, " ").slice(0, 70),
        bytes: block.length,
      });
      deadBytes += block.length;
    }
  }
  return { blocks, dead, deadBytes };
}

const files = readdirSync("css")
  .filter((name) => name.endsWith(".css"))
  .sort();
let totalDead = 0;
let totalBytes = 0;

for (const name of files) {
  const file = `css/${name}`;
  const css = readFileSync(file, "utf8");
  const { blocks, dead, deadBytes } = analyze(css);
  console.log(`${name} ${css.length} bytes, ${blocks.length} top-level blocks`);
  console.log(
    `dead: ${dead.filter((entry) => !entry.partial).length} blocks, ${deadBytes} bytes (${((deadBytes / css.length) * 100).toFixed(1)}%)`,
  );
  for (const entry of dead.slice(0, 40)) {
    console.log(`  ${String(entry.bytes).padStart(5)}B  ${entry.label}`);
  }
  console.log(`  partial-media rules: ${dead.filter((entry) => entry.partial).length}`);
  totalDead += dead.filter((entry) => !entry.partial).length;
  totalBytes += deadBytes;
}

console.log(`all CSS: ${totalDead} dead blocks, ${totalBytes} bytes`);
