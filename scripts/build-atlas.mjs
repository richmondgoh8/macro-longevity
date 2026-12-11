// Renders the Evidence Atlas from the claim ledger.
//
// Every claim, score, source and changelog entry is static HTML generated from
// scripts/data/claims.json, so the Atlas reads with JavaScript off. js/atlas.js
// only filters and re-sorts the rendered rows.
//
// npm run atlas

import { readFileSync, writeFileSync } from "node:fs";
import {
  AXES,
  OUTCOMES,
  PILLARS,
  VERDICTS,
  esc,
  rank,
  validateClaims,
} from "./build-decisions.mjs";

export const START = "<!-- @atlas:start -->";
export const END = "<!-- /atlas:end -->";
const DATA = "scripts/data/claims.json";
const TARGET = "src/evidence/index.html";

const PILLAR_LABEL = {
  nutrition: "Nutrition",
  movement: "Movement",
  sleep: "Sleep",
  biomarkers: "Biomarkers",
  protection: "Protection",
};
const EVIDENCE_TEXT = { strong: "Strong", moderate: "Moderate", emerging: "Emerging" };
const EVIDENCE_CLASS = {
  strong: "verdict-strong",
  moderate: "verdict-moderate",
  emerging: "verdict-limited",
};
const VERDICT_CLASS = { yes: "verdict-yes", consider: "verdict-swap", skip: "verdict-skip" };
const TYPE_TEXT = {
  guideline: "Guideline",
  review: "Review",
  trial: "Trial",
  cohort: "Cohort study",
  agency: "Agency",
};
const pad = (n) => String(n).padStart(2, "0");

const matrixGeometry = { left: 52, top: 16, width: 300, height: 260, cell: 60, cellH: 52 };

// Cells hold at most four claims today; the ring fallback keeps the plot honest
// if the ledger grows. Offsets are deterministic so the SVG is reproducible.
function dotOffset(index, count) {
  if (count === 1) return [0, 0];
  if (count === 2)
    return [
      [-10, 0],
      [10, 0],
    ][index];
  if (count === 3)
    return [
      [-14, 0],
      [0, 0],
      [14, 0],
    ][index];
  if (count === 4)
    return [
      [-12, -8],
      [12, -8],
      [-12, 8],
      [12, 8],
    ][index];
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
  return [Math.cos(angle) * 16, Math.sin(angle) * 13];
}

function matrix(claims) {
  const { left, top, width, height, cell, cellH } = matrixGeometry;
  const groups = new Map();
  for (const claim of claims) {
    const key = `${claim.scores.effect}-${claim.scores.certainty}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(claim);
  }

  const dots = [];
  for (const group of groups.values()) {
    group.forEach((claim, index) => {
      const [dx, dy] = dotOffset(index, group.length);
      const x = left + (claim.scores.certainty - 0.5) * cell + dx;
      const y = top + (5 - claim.scores.effect + 0.5) * cellH + dy;
      dots.push(
        `<circle class="matrix-dot matrix-dot--${claim.verdict}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.6"><title>${esc(
          `${claim.title} — ${VERDICTS[claim.verdict]}, ${EVIDENCE_TEXT[claim.evidence]} evidence`,
        )}</title></circle>`,
      );
    });
  }

  const ticks = [1, 2, 3, 4, 5]
    .map((value) => {
      const x = left + (value - 0.5) * cell;
      const y = top + (5 - value + 0.5) * cellH;
      return `<text class="matrix-tick" x="${x}" y="${top + height + 14}" text-anchor="middle">${value}</text><text class="matrix-tick" x="${left - 12}" y="${y + 3.5}" text-anchor="end">${value}</text>`;
    })
    .join("");
  const verticals = Array.from(
    { length: 6 },
    (_, i) =>
      `<line x1="${left + i * cell}" y1="${top}" x2="${left + i * cell}" y2="${top + height}" />`,
  ).join("");
  const horizontals = Array.from(
    { length: 6 },
    (_, i) =>
      `<line x1="${left}" y1="${top + i * cellH}" x2="${left + width}" y2="${top + i * cellH}" />`,
  ).join("");
  // The high-effect, high-certainty quadrant gets one stronger rule.
  const divide = `<line class="matrix-divide" x1="${left + 3 * cell}" y1="${top}" x2="${left + 3 * cell}" y2="${top + height}" /><line class="matrix-divide" x1="${left}" y1="${top + 1.5 * cellH}" x2="${left + width}" y2="${top + 1.5 * cellH}" />`;

  return `<figure class="atlas-matrix">
          <svg viewBox="0 0 380 340" role="img" aria-labelledby="matrix-title matrix-desc">
            <g class="matrix-grid" aria-hidden="true">${verticals}${horizontals}</g>
            <g class="matrix-divide-group" aria-hidden="true">${divide}</g>
            <g class="matrix-ticks" aria-hidden="true">${ticks}</g>
            <g class="matrix-dots">${dots.join("")}</g>
            <g class="matrix-axis" aria-hidden="true">
              <text x="${left + width / 2}" y="326" text-anchor="middle">Certainty of evidence →</text>
              <text transform="translate(15 146) rotate(-90)" text-anchor="middle">Effect on a hard outcome →</text>
            </g>
          </svg>
          <figcaption id="matrix-desc">Each dot is one claim, placed by effect (vertical) and certainty (horizontal), from 1 to 5. Colour is the verdict. Hover or tap a dot for its name; the list below carries the same data with no hover required.</figcaption>
        </figure>`;
}

function sources(claim) {
  return claim.sources
    .map(
      (source) =>
        `<li><a class="text-link" href="${esc(source.url)}">${esc(source.label)}</a><span class="atlas-source-meta">${esc(TYPE_TEXT[source.type])} · ${source.year}</span></li>`,
    )
    .join("");
}

function claimRow(claim, index) {
  const kicker = [
    PILLAR_LABEL[claim.pillar],
    OUTCOMES[claim.outcome],
    claim.inDecisions ? "Shortlist" : "Atlas only",
  ].join(" · ");
  const scores = AXES.map(
    (axis) =>
      `${axis === "friction" ? "Ease" : axis === "cost" ? "Low cost" : axis[0].toUpperCase() + axis.slice(1)} ${claim.scores[axis]}`,
  ).join(" · ");
  return `<li class="atlas-claim" id="claim-${esc(claim.id)}" data-pillar="${esc(claim.pillar)}" data-verdict="${esc(claim.verdict)}" data-evidence="${esc(claim.evidence)}" data-rank="${index + 1}" data-effect="${claim.scores.effect}" data-certainty="${claim.scores.certainty}" data-cost="${claim.scores.cost}">
          <div class="atlas-claim-head">
            <span class="atlas-rank" aria-hidden="true">${pad(index + 1)}</span>
            <div class="atlas-claim-title">
              <p class="atlas-claim-kicker">${esc(kicker)}</p>
              <h3><a href="../${esc(claim.page)}">${esc(claim.title)}</a></h3>
            </div>
            <span class="atlas-verdicts"><span class="verdict-badge ${VERDICT_CLASS[claim.verdict]}">${VERDICTS[claim.verdict]}</span><span class="verdict-badge ${EVIDENCE_CLASS[claim.evidence]}">${EVIDENCE_TEXT[claim.evidence]}</span></span>
          </div>
          <p class="atlas-claim-advice">${esc(claim.advice)}</p>
          <p class="atlas-claim-scores">${esc(scores)}</p>
          <details>
            <summary>Why this claim is graded here</summary>
            <p>${esc(claim.why)}</p>
            <p class="atlas-sg"><b>Singapore:</b> ${esc(claim.sg)}</p>
            ${claim.caveat ? `<p class="atlas-caveat"><b>Caution:</b> ${esc(claim.caveat)}</p>` : ""}
            <ul class="atlas-sources" aria-label="Sources for ${esc(claim.title)}">${sources(claim)}</ul>
          </details>
        </li>`;
}

function changelog(data, byId) {
  return data.changelog
    .map((entry) => {
      const changes = entry.changes
        .map((change) => {
          const claim = byId.get(change.claimId);
          const link = claim
            ? `<a class="text-link" href="#claim-${esc(claim.id)}">${esc(claim.title)}</a>`
            : esc(change.claimId);
          return `<li>${link} — ${esc(change.text)}</li>`;
        })
        .join("");
      return `<li class="atlas-change">
          <p class="atlas-change-date"><time datetime="${esc(entry.date)}">${esc(entry.date)}</time></p>
          <h3>${esc(entry.title)}</h3>
          <p>${esc(entry.summary)}</p>
          <ul>${changes}</ul>
        </li>`;
    })
    .join("");
}

export function render(data) {
  validateClaims(data);
  const ranked = rank(data.claims);
  const byId = new Map(data.claims.map((claim) => [claim.id, claim]));
  const sourcesTotal = new Set(
    data.claims.flatMap((claim) => claim.sources.map((source) => source.url)),
  ).size;
  const decisions = data.claims.filter((claim) => claim.inDecisions).length;

  return `${START}
        <!-- Generated by scripts/build-atlas.mjs from scripts/data/claims.json. Do not hand-edit. -->
        <div class="atlas-stats">
          <div class="atlas-stat"><b>${data.claims.length}</b><span>claims</span></div>
          <div class="atlas-stat"><b>${sourcesTotal}</b><span>sources</span></div>
          <div class="atlas-stat"><b>${decisions}</b><span>on the shortlist</span></div>
          <div class="atlas-stat"><b><time datetime="${esc(data.checkedAt)}">${esc(data.checkedAt)}</time></b><span>last checked</span></div>
        </div>
        <p class="atlas-method">${esc(data.method)}</p>
        <h2 id="matrix-title">Effect against certainty</h2>
        ${matrix(ranked)}
        <h2 id="claims-title">Every claim</h2>
        <div class="atlas-controls" data-atlas-controls>
          <div class="atlas-search">
            <label for="atlas-q">Search claims</label>
            <input id="atlas-q" type="search" data-atlas-search autocomplete="off" placeholder="sodium, sleep, Lp(a)…" />
          </div>
          <div class="atlas-sort">
            <label for="atlas-sort">Sort</label>
            <select id="atlas-sort" data-atlas-sort>
              <option value="rank">Ranked</option>
              <option value="certainty">Most certain</option>
              <option value="effect">Largest effect</option>
              <option value="cost">Lowest cost</option>
            </select>
          </div>
          <div class="atlas-chips" role="group" aria-label="Filter by pillar">
            <button type="button" class="filter-pill" data-atlas-pillar="all" aria-pressed="true">All pillars</button>
            ${PILLARS.map((pillar) => `<button type="button" class="filter-pill" data-atlas-pillar="${pillar}" aria-pressed="false">${PILLAR_LABEL[pillar]}</button>`).join("\n            ")}
          </div>
          <div class="atlas-verdict-filter">
            <p class="atlas-chips-label" id="atlas-verdict-label">Verdict</p>
            <div class="atlas-chips atlas-chips--verdict" role="group" aria-labelledby="atlas-verdict-label">
              <button type="button" class="filter-pill" data-atlas-verdict="all" aria-pressed="true">All verdicts</button>
              ${Object.entries(VERDICTS)
                .map(
                  ([key, label]) =>
                    `<button type="button" class="filter-pill" data-atlas-verdict="${key}" aria-pressed="false">${label}</button>`,
                )
                .join("\n              ")}
            </div>
          </div>
          <p class="atlas-count" role="status" aria-live="polite" data-atlas-count>${data.claims.length} claims</p>
        </div>
        <noscript><p class="atlas-noscript">Filters and sorting need JavaScript. Every claim is listed below in rank order.</p></noscript>
        <ol class="atlas-list" data-atlas-list>
${ranked.map((claim, index) => claimRow(claim, index)).join("\n")}
        </ol>
        <p class="atlas-empty" data-atlas-empty hidden>
          No claim matches that combination.
          <button class="button" type="button" data-atlas-reset>Reset filters</button>
        </p>
        <h2 id="changelog-title">What changed, and why</h2>
        <p>Advice changes are logged here. A silent edit is a bug.</p>
        <ol class="atlas-changelog">
${changelog(data, byId)}
        </ol>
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
  console.log(`Rendered ${data.claims.length} claims into ${TARGET}.`);
}
