// Static checks for the build and deploy pipeline. They need no browser, so
// they run before Playwright in CI and locally on any machine.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { publishSite, resolveStageTarget, verifySite } from "../../scripts/publish.mjs";
import { renderThresholds, validateBenchmarks } from "../../scripts/build-benchmarks.mjs";
import { pages } from "../../scripts/site-map.mjs";
import { BANDS, BP_BANDS } from "../../js/data/thresholds.js";
import { SG_MARKERS } from "../../js/data/screening.js";

const ledger = () =>
  structuredClone(JSON.parse(readFileSync("scripts/data/benchmarks.json", "utf8")));

test("the benchmark board and its numeric bands agree", () => {
  const benchmarks = ledger();
  assert.doesNotThrow(() => validateBenchmarks(benchmarks));

  benchmarks.markers.find(({ id }) => id === "apob").act = "≥1.4";
  assert.throws(() => validateBenchmarks(benchmarks), /does not match its bands/);
});

test("the generated tracker bands cover every marker unit", () => {
  for (const marker of SG_MARKERS) {
    if (marker.id === "bp") {
      assert.equal(BP_BANDS.systolic.length, 2);
      assert.equal(BP_BANDS.diastolic.length, 2);
      continue;
    }
    for (const unit of marker.units) {
      assert.equal(BANDS[marker.id]?.[unit]?.length, 2, `${marker.id} ${unit}`);
    }
  }
});

test("the committed thresholds match the ledger", () => {
  assert.equal(readFileSync("js/data/thresholds.js", "utf8"), renderThresholds(ledger()));
});

test("staging refuses the repository except _site", () => {
  assert.equal(resolveStageTarget("/repo", "_site"), "/repo/_site");
  assert.throws(() => resolveStageTarget("/repo", "js"), /only _site/);
  assert.throws(() => resolveStageTarget("/repo", ".."), /refusing/);
  assert.throws(() => resolveStageTarget("/repo", "."), /refusing/);
});

test("a staged site verifies, and a missing stub fails it", () => {
  const out = mkdtempSync(join(tmpdir(), "macro-longevity-site-"));
  try {
    const staged = publishSite(out);
    assert.equal(staged.stubsCopied, pages.length - 1);
    assert.ok(existsSync(join(out, "evidence/index.html")));
    assert.ok(existsSync(join(out, "guide/index.html")));
    assert.ok(!existsSync(join(out, "src")));
    assert.ok(!existsSync(join(out, "viz/render.sh")));

    unlinkSync(join(out, "evidence/index.html"));
    assert.throws(() => verifySite(out), /missing legacy stub/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
