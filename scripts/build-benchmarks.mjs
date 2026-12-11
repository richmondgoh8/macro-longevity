// Renders the static benchmark reference into the homepage between markers and
// derives the tracker's status bands from the same numbers.
// One source of truth: scripts/data/benchmarks.json.
// npm run benchmarks

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const DATA = "scripts/data/benchmarks.json";
const TARGET = "src/index.html";
const START = "<!-- @benchmarks:start -->";
const END = "<!-- /@benchmarks:end -->";
export const THRESHOLDS_TARGET = "js/data/thresholds.js";

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const range = (label, value, tone) =>
  `<div class="range range-${tone}"><span>${label}</span><b>${esc(value)}</b></div>`;

const card = (marker) => {
  const note = marker.note ? `<p class="benchmark-note">${esc(marker.note)}</p>` : "";
  return `<article class="benchmark-card" data-spotlight>
  <div class="benchmark-marker">
    <h3 id="marker-${esc(marker.id)}">${esc(marker.name)}</h3>
    <span>${esc(marker.unit)}</span>
  </div>
  <div class="benchmark-ranges">
    ${range("Gold", marker.gold, "gold")}
    ${range("Watch", marker.watch, "watch")}
    ${range("Act", marker.act, "act")}
  </div>
  <div class="benchmark-fix">
    <p>${esc(marker.firstFix)}</p>
    ${note}
    <a class="text-link" href="${esc(marker.link)}">${esc(marker.linkLabel)} →</a>
    <a class="benchmark-source" href="${esc(marker.source.url)}">${esc(marker.source.label)}</a>
  </div>
</article>`;
};

const trackerKey = (marker) => marker.trackerId ?? marker.id;

const numbers = (text) =>
  [...String(text).matchAll(/\d+(?:\.\d+)?/gu)].map(([value]) => Number(value));

function pair(value, where) {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new Error(`${where} must be a [low, high] pair`);
  }
  const [low, high] = value;
  if (!Number.isFinite(low) || !Number.isFinite(high) || low <= 0 || low >= high) {
    throw new Error(`${where} must satisfy 0 < low < high`);
  }
  return value;
}

const expectNumbers = (label, text, wanted, where) => {
  const actual = numbers(text);
  if (actual.length !== wanted.length || actual.some((value, index) => value !== wanted[index])) {
    throw new Error(`${where} ${label} "${text}" does not match its bands (${wanted.join(", ")})`);
  }
};

// The board and the tracker read the same numbers, so a display string and a
// numeric band cannot drift apart. A miss here fails the build, not the page.
export function validateBenchmarks(data) {
  if (!Array.isArray(data?.markers) || data.markers.length !== 8) {
    throw new Error("benchmarks.json must contain exactly 8 markers");
  }
  for (const required of ["bp", "waist"]) {
    if (!data.markers.some((marker) => marker.id === required)) {
      throw new Error(`benchmarks.json must include ${required}`);
    }
  }
  const ids = new Set();
  const trackerKeys = new Set();
  for (const marker of data.markers) {
    for (const key of [
      "id",
      "name",
      "unit",
      "gold",
      "watch",
      "act",
      "firstFix",
      "link",
      "linkLabel",
    ]) {
      if (!marker[key]) throw new Error(`benchmark ${marker.id ?? "?"}: missing ${key}`);
    }
    if (!marker.source?.label || !/^https:\/\//.test(marker.source.url ?? "")) {
      throw new Error(`benchmark ${marker.id}: source must be an https URL`);
    }
    if (ids.has(marker.id)) throw new Error(`duplicate benchmark id: ${marker.id}`);
    ids.add(marker.id);
    if (trackerKeys.has(trackerKey(marker))) {
      throw new Error(`duplicate tracker id: ${trackerKey(marker)}`);
    }
    trackerKeys.add(trackerKey(marker));

    const bands = marker.bands;
    const where = `benchmark ${marker.id}`;
    if (!bands || typeof bands !== "object" || Array.isArray(bands)) {
      throw new Error(`${where}: missing bands`);
    }
    if (!bands[marker.unit])
      throw new Error(`${where}: bands are missing the display unit ${marker.unit}`);
    for (const [unit, value] of Object.entries(bands)) {
      if (marker.id === "bp" || marker.id === "waist") continue;
      pair(value, `${where} ${unit}`);
    }

    if (marker.id === "bp") {
      const { systolic, diastolic } = bands[marker.unit] ?? {};
      pair(systolic, `${where} systolic`);
      pair(diastolic, `${where} diastolic`);
      expectNumbers("gold", marker.gold, [systolic[0], diastolic[0]], where);
      expectNumbers("act", marker.act, [systolic[1], diastolic[1]], where);
      const watch = numbers(marker.watch);
      if (
        watch.length !== 4 ||
        watch[0] !== systolic[0] ||
        !(watch[1] < systolic[1] && watch[1] >= systolic[0]) ||
        watch[2] !== diastolic[0] ||
        !(watch[3] < diastolic[1] && watch[3] >= diastolic[0])
      ) {
        throw new Error(`${where} watch range "${marker.watch}" is outside its bands`);
      }
      continue;
    }

    if (marker.id === "waist") {
      const { men, women } = bands[marker.unit] ?? {};
      pair(men, `${where} men`);
      pair(women, `${where} women`);
      expectNumbers("gold", marker.gold, [men[0], women[0]], where);
      expectNumbers("act", marker.act, [men[1], women[1]], where);
      const watch = numbers(marker.watch);
      if (
        watch.length !== 4 ||
        watch[0] !== men[0] ||
        !(watch[1] < men[1] && watch[1] >= men[0]) ||
        watch[2] !== women[0] ||
        !(watch[3] < women[1] && watch[3] >= women[0])
      ) {
        throw new Error(`${where} watch range "${marker.watch}" is outside its bands`);
      }
      continue;
    }

    const [low, high] = pair(bands[marker.unit], `${where} ${marker.unit}`);
    expectNumbers("gold", marker.gold, [low], where);
    expectNumbers("act", marker.act, [high], where);
    const watch = numbers(marker.watch);
    if (!(watch.length === 2 && watch[0] === low && watch[1] >= low && watch[1] < high)) {
      throw new Error(`${where} watch range "${marker.watch}" is outside its bands`);
    }
  }
}

export function render(data) {
  validateBenchmarks(data);
  const cards = data.markers.map(card).join("\n");
  return `${START}
        <!-- Generated by scripts/build-benchmarks.mjs from scripts/data/benchmarks.json. Do not hand-edit. -->
        <div class="benchmark-board">
          <div class="benchmark-head" aria-hidden="true">
            <span>Marker</span><span>Gold</span><span>Watch</span><span>Act</span><span>First fix</span>
          </div>
${cards}
        </div>
        ${END}`;
}

const key = (name) => (/^[A-Za-z_$][\w$]*$/u.test(name) ? name : JSON.stringify(name));
const entries = (bands) =>
  Object.entries(bands)
    .map(([unit, value]) => `${key(unit)}: [${pair(value, unit).join(", ")}]`)
    .join(", ");

// The tracker is a module, not a fetch: the bands ship with the book and work
// offline. A single waist input cannot ask sex, so it uses the stricter
// women's cut-off rather than clearing every man at 85 cm as optimal.
export function renderThresholds(data) {
  validateBenchmarks(data);
  const byKey = new Map(data.markers.map((marker) => [trackerKey(marker), marker]));
  const bpMarker = byKey.get("bp");
  const bp = bpMarker.bands[bpMarker.unit];
  const waistMarker = byKey.get("waist");
  const waist = waistMarker.bands[waistMarker.unit];
  const bands = data.markers
    .filter((marker) => marker.id !== "bp")
    .map((marker) => {
      if (marker.id === "waist") {
        const low = Math.min(waist.men[0], waist.women[0]);
        const high = Math.min(waist.men[1], waist.women[1]);
        return `  ${key(trackerKey(marker))}: { ${key(marker.unit)}: [${low}, ${high}] }`;
      }
      return `  ${key(trackerKey(marker))}: { ${entries(marker.bands)} }`;
    })
    .join(",\n");

  return `// Generated by scripts/build-benchmarks.mjs from scripts/data/benchmarks.json. Do not hand-edit.
// The tracker renders an orientation band, not a diagnosis.

export const BP_BANDS = {
  systolic: [${bp.systolic.join(", ")}],
  diastolic: [${bp.diastolic.join(", ")}],
};

// A single waist input cannot ask sex, so the stricter women's cut-off applies.
export const BANDS = {
${bands},
};
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = JSON.parse(readFileSync(DATA, "utf8"));
  const html = readFileSync(TARGET, "utf8");
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start < 0 || end < 0) throw new Error(`${TARGET}: missing benchmark markers`);
  const block = render(data);
  writeFileSync(TARGET, html.slice(0, start) + block + html.slice(end + END.length));
  writeFileSync(THRESHOLDS_TARGET, renderThresholds(data));
  console.log(
    `Rendered ${data.markers.length} benchmarks into ${TARGET} and ${THRESHOLDS_TARGET}.`,
  );
}
