// Builds js/data/search-index.json from the assembled book.
// Fetched only when the palette first opens, so it never counts against the
// document's first-load budget. Run after npm run book. npm run search-index

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { bySection } from "./site-map.mjs";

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
// Targets are in-document hashes: the section itself, or a section id inside it.
const SYNONYMS = [
  [
    ["Cholesterol", "LDL", "ApoB", "Statin", "Triglycerides"],
    ["#cholesterol-apob-title", "#cholesterol-supplements-title"],
  ],
  [["Blood sugar", "Glucose", "HbA1c", "A1c", "Diabetes", "Fasting"], "#biomarkers-glucose"],
  [["Blood pressure", "Hypertension"], "#biomarkers"],
  [["Walking", "Steps", "Running", "Zone 2", "Cardio"], "#movement-cardio"],
  [["Weights", "Gym", "Push-ups", "Calisthenics", "Strength"], "#movement-strength"],
  [["Bone density", "Osteoporosis", "Calcium"], "#movement-bones"],
  [["Sunscreen", "UV", "Sunburn", "Skin"], "#protection-skin"],
  [["Vaccine", "Flu", "Influenza", "Pneumococcal", "Hepatitis"], "#protection-illness"],
  [["Salt", "Sodium", "Hawker", "Cai fan", "Rice"], "#nutrition-meals"],
  [["Fibre", "Fiber", "Vegetables", "Whole grains"], "#nutrition-meals"],
  [["Sugar", "Sugary drinks", "Bubble tea", "Kopi"], "#nutrition-labels"],
  [["Alcohol", "Beer", "Wine"], "#nutrition-meals"],
  [["Fish oil", "Omega-3", "Creatine", "Magnesium", "Vitamin D"], "#nutrition-supplements"],
  [["Protein", "Tofu", "Eggs"], "#nutrition-supplements"],
  [["Heat", "Hydration", "Haze"], "#protection-safety"],
  [["Aircon", "Temperature", "Light", "Bedroom"], "#sleep-environment"],
  [["Snoring", "Sleep apnoea", "Insomnia"], "#sleep-foundations"],
];

export function buildIndex() {
  const html = readFileSync("index.html", "utf8");
  const parts = html.split(/(?=<section class="book-section[^"]*" id=")/u).slice(1);
  const sections = [];

  for (const part of parts) {
    const id = part.match(/<section class="book-section[^"]*" id="([^"]+)"/u)?.[1];
    if (!id) continue;
    const page = bySection.get(id);
    const entries = [];
    for (const match of part.matchAll(/<h([23])\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/gu)) {
      const text = headingText(match[3]);
      if (text) entries.push([`#${match[2]}`, text]);
    }
    // Graded claims are list items, not headings, so index their titles too.
    for (const claim of part.matchAll(
      /<li class="atlas-claim"[^>]*\bid="([^"]+)"[^>]*>[\s\S]{0,600}?<h3[^>]*>([\s\S]*?)<\/h3>/gu,
    )) {
      const text = headingText(claim[2]);
      if (text) entries.push([`#${claim[1]}`, text]);
    }
    sections.push({ u: `#${id}`, t: decode(page?.title ?? id), e: entries });
  }

  // A synonym may target a sub-heading inside a section, so index both the
  // section hash and every heading hash against the section that owns it.
  const byHash = new Map();
  for (const section of sections) {
    byHash.set(section.u, section);
    for (const [href] of section.e) byHash.set(href, section);
  }
  for (const [terms, hrefs] of SYNONYMS) {
    for (const href of [].concat(hrefs)) {
      const target = byHash.get(href);
      if (!target) throw new Error(`search synonym target missing: ${href}`);
      for (const term of terms) target.e.push([href, term]);
    }
  }

  return { v: 1, pages: sections };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const index = buildIndex();
  const source = JSON.stringify(index);
  writeFileSync("js/data/search-index.json", source);
  console.log(
    `Wrote js/data/search-index.json: ${index.pages.length} sections, ${source.length} bytes.`,
  );
}
