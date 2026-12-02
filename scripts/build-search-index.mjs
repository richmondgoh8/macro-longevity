// Builds js/data/search-index.json from the rendered pages.
// Fetched only when the palette first opens, so it never counts against a
// route's first-load budget. npm run search-index

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { routes, byRoute } from "./site-map.mjs";

const decode = (s) =>
  s
    .replace(/&amp;/gu, "&")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&#39;/gu, "'")
    .replace(/&nbsp;/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

const headingText = (html) => decode(html.replace(/<[^>]+>/gu, " "));

// Hand-curated synonyms, so "cholesterol" reaches ApoB and "salt" reaches meals.
// Appended as extra entries on their target page; no palette logic needed.
const SYNONYMS = [
  [["Cholesterol", "LDL", "ApoB", "Statin", "Triglycerides"], "pages/biomarkers/lipids.html#cholesterol-apob"],
  [["Blood sugar", "Glucose", "HbA1c", "A1c", "Diabetes", "Fasting"], "pages/biomarkers/glucose.html"],
  [["Blood pressure", "Hypertension"], "pages/biomarkers/index.html"],
  [["Walking", "Steps", "Running", "Zone 2", "Cardio"], "pages/movement/cardio.html"],
  [["Weights", "Gym", "Push-ups", "Calisthenics", "Strength"], "pages/movement/strength.html"],
  [["Bone density", "Osteoporosis", "Calcium"], "pages/movement/bones.html"],
  [["Sunscreen", "UV", "Sunburn", "Skin"], "pages/protection/skin.html"],
  [["Vaccine", "Flu", "Influenza", "Pneumococcal", "Hepatitis"], "pages/protection/illness.html"],
  [["Salt", "Sodium", "Hawker", "Cai fan", "Rice"], "pages/nutrition/meals.html"],
  [["Fibre", "Fiber", "Vegetables", "Whole grains"], "pages/nutrition/meals.html"],
  [["Sugar", "Sugary drinks", "Bubble tea", "Kopi"], "pages/nutrition/labels.html"],
  [["Alcohol", "Beer", "Wine"], "pages/nutrition/meals.html"],
  [["Fish oil", "Omega-3", "Creatine", "Magnesium", "Vitamin D"], "pages/nutrition/supplements.html"],
  [["Protein", "Tofu", "Eggs"], "pages/nutrition/supplements.html"],
  [["Heat", "Hydration", "Haze"], "pages/protection/safety.html"],
  [["Aircon", "Temperature", "Light", "Bedroom"], "pages/sleep/environment.html"],
  [["Snoring", "Sleep apnoea", "Insomnia"], "pages/sleep/foundations.html"],
];

export function buildIndex() {
  const pages = [];
  for (const route of routes) {
    const html = readFileSync(route, "utf8");
    // Root-relative, no leading slash: the palette resolves these against the
    // site root, so a project-path deployment (/repo/) still works.
    const url = route === "index.html" ? "" : route;
    const page = byRoute.get(route);
    const title = page ? page.title : /<title>([^<]+)</u.exec(html)?.[1] ?? route;
    const entries = [];
    for (const match of html.matchAll(/<h([23])\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/gu)) {
      const text = headingText(match[3]);
      if (text) entries.push([`${url}#${match[2]}`, text]);
    }
    pages.push({ u: url, t: decode(title), e: entries });
  }
  // Attach synonyms to their target page, so they rank and display like a
  // heading without extra palette logic.
  const byPath = new Map(pages.map((page) => [page.u, page]));
  for (const [terms, href] of SYNONYMS) {
    const target = byPath.get(href.split("#")[0]);
    if (!target) continue;
    for (const term of terms) {
      target.e.push([href, term]);
    }
  }

  return { v: 1, pages };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const index = buildIndex();
  const source = JSON.stringify(index);
  writeFileSync("js/data/search-index.json", source);
  console.log(`Wrote js/data/search-index.json: ${index.pages.length} pages, ${source.length} bytes.`);
}
