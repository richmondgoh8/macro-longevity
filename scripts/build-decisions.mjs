// Derives the ranked decisions from the claim ledger and renders them into
// guide/index.html between markers.
//
// The ledger (scripts/data/claims.json) is the single source of truth for both
// the Overview decisions and the Evidence Atlas, so a claim cannot drift
// between the two surfaces. Idempotent: the rendered list is static HTML, so it
// works without JavaScript, survives crawlers and contributes no layout shift.
//
// npm run decisions

import { readFileSync, writeFileSync } from "node:fs";

export const START = "<!-- @decisions:start -->";
export const END = "<!-- /decisions:end -->";
const DATA = "scripts/data/claims.json";
const TARGET = "src/guide/index.html";
export const PILLARS = ["nutrition", "movement", "sleep", "biomarkers", "protection"];
export const AXES = ["effect", "certainty", "cost", "friction"];
export const VERDICTS = { yes: "Yes", consider: "Consider", skip: "Skip" };
export const OUTCOMES = { hard: "Hard outcome", surrogate: "Surrogate marker", mixed: "Mixed" };
const EVIDENCE_TYPES = ["guideline", "review", "trial", "cohort", "agency"];

const evidenceClass = {
  strong: "verdict-strong",
  moderate: "verdict-moderate",
  emerging: "verdict-limited",
};
const evidenceText = { strong: "Strong", moderate: "Moderate", emerging: "Emerging" };
const pad = (n) => String(n).padStart(2, "0");

export const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

const href = (claim) => {
  // The rendered block lives on /guide/, one level below the claims' root-
  // relative routes. Source URLs are absolute and never links.
  if (!claim.page || /^javascript:/iu.test(claim.page)) return "";
  return `../${claim.page}`;
};

export function validateClaims(data) {
  if (!Array.isArray(data.claims)) throw new Error(`${DATA}: claims must be an array`);
  if (!data.checkedAt) throw new Error(`${DATA}: checkedAt is required`);
  const ids = new Set();
  for (const [index, claim] of data.claims.entries()) {
    const where = `${DATA}: claims[${index}] (${claim.id ?? "no id"})`;
    if (!claim.id) throw new Error(`${where} needs an id`);
    if (ids.has(claim.id)) throw new Error(`${where} duplicates an id`);
    ids.add(claim.id);
    if (!PILLARS.includes(claim.pillar)) throw new Error(`${where} has an unknown pillar`);
    if (!claim.title || !claim.advice || !claim.why)
      throw new Error(`${where} needs title, advice and why`);
    if (!Object.hasOwn(VERDICTS, claim.verdict)) throw new Error(`${where} has an invalid verdict`);
    if (!Object.hasOwn(OUTCOMES, claim.outcome)) throw new Error(`${where} has an invalid outcome`);
    if (!["strong", "moderate", "emerging"].includes(claim.evidence))
      throw new Error(`${where} has an invalid evidence grade`);
    for (const axis of AXES) {
      const value = claim.scores?.[axis];
      if (!Number.isInteger(value) || value < 1 || value > 5)
        throw new Error(`${where} score ${axis} must be an integer 1-5`);
    }
    if (!href(claim)) throw new Error(`${where} needs a safe page link`);
    if (!Array.isArray(claim.sources) || claim.sources.length === 0)
      throw new Error(`${where} needs at least one source`);
    for (const source of claim.sources) {
      if (!/^https:\/\//u.test(source.url ?? ""))
        throw new Error(`${where} has a non-https source url`);
      if (!source.label) throw new Error(`${where} has a source without a label`);
      if (!EVIDENCE_TYPES.includes(source.type))
        throw new Error(`${where} has an unknown source type`);
      if (!Number.isInteger(source.year)) throw new Error(`${where} has a source without a year`);
    }
  }
}

// One claim shape, so the Atlas renderer and the Overview renderer cannot
// disagree about which number belongs to which row.
export const toDecision = (claim) => ({
  ...claim,
  link: { href: href(claim) },
  contraindications: claim.caveat ?? "",
});

export const decisionClaims = (data) =>
  data.claims.filter((claim) => claim.inDecisions).map(toDecision);

// Geometric mean, unrounded: rounding before sorting invents ties.
export const rank = (items) =>
  items
    .map((item) => ({
      ...item,
      raw: Math.pow(
        AXES.reduce((acc, axis) => acc * item.scores[axis], 1),
        1 / AXES.length,
      ),
    }))
    .sort(
      (a, b) =>
        b.raw - a.raw ||
        b.scores.certainty - a.scores.certainty ||
        b.scores.effect - a.scores.effect ||
        a.id.localeCompare(b.id),
    );

const row = (item, index) => {
  // Labels state direction, since every axis reads 1 (worst) to 5 (best).
  const meta = `${pad(index + 1)} · Effect ${item.scores.effect} · Certainty ${item.scores.certainty} · Low cost ${item.scores.cost} · Ease ${item.scores.friction}`;
  const sources = item.sources
    .map((s) => `<a class="text-link" href="${esc(s.url)}">${esc(s.label)}</a>`)
    .join(" · ");
  return `<li class="decision-row" data-pillar="${esc(item.pillar)}" data-evidence="${esc(item.evidence)}"><b><a href="${esc(item.link.href)}">${esc(item.title)}</a> <span class="verdict-badge ${evidenceClass[item.evidence]}">${evidenceText[item.evidence]}</span></b><span>${esc(item.advice)}</span><span class="decision-meta">${esc(meta)}</span><details><summary>Why this ranks here</summary><p>${esc(item.why)}</p>${
    item.sg ? `<p>${esc(item.sg)}</p>` : ""
  }${item.contraindications ? `<p class="decision-caution"><b>Caution:</b> ${esc(item.contraindications)}</p>` : ""}<p class="decision-sources">Sources: ${sources}</p></details></li>`;
};

export function render(data) {
  validateClaims(data);
  const ranked = rank(decisionClaims(data));
  const visible = ranked.slice(0, 5);
  const rest = ranked.slice(5);

  const start = ranked
    .slice(0, 3)
    .map((item) => `<a class="text-link" href="${esc(item.link.href)}">${esc(item.title)}</a>`)
    .join(" · ");

  return `${START}
        <!-- Generated by scripts/build-decisions.mjs from scripts/data/claims.json. Do not hand-edit. -->
        <p class="decision-start"><b>Start here:</b> ${start}</p>
        <p class="decision-method">${esc(data.method)}</p>
        <ol class="priority-list decision-list decision-list-top" aria-label="Top ranked decisions">
${visible.map((item, index) => row(item, index)).join("\n")}
        </ol>
        <details class="decision-more">
          <summary>All ${ranked.length} ranked actions</summary>
          <ol class="priority-list decision-list decision-list-rest" aria-label="All ranked decisions">
${rest.map((item, index) => row(item, index + visible.length)).join("\n")}
          </ol>
        </details>
        ${END}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = JSON.parse(readFileSync(DATA, "utf8"));
  const block = render(data);
  const html = readFileSync(TARGET, "utf8");
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start === -1 || end === -1)
    throw new Error(`${TARGET} is missing the ${START} … ${END} markers`);
  if (end < start) throw new Error(`${TARGET} markers are out of order`);

  writeFileSync(TARGET, html.slice(0, start) + block + html.slice(end + END.length));
  console.log(`Rendered ${decisionClaims(data).length} decisions into ${TARGET}.`);
}
