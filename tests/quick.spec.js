import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { pages, pillars } from "../scripts/site-map.mjs";

const headingFor = (page) =>
  page.route === "index.html" ? "Control what moves healthspan" : page.title;

const routes = pages.map((page) => ({
  label: page.pillar
    ? pillars.find(({ id }) => id === page.pillar).label
    : page.label,
  url: `/${page.route}`,
  heading: headingFor(page),
  // The Atlas is reached from the chapter sheet, not the five-slot pillar bar.
  currentNav: page.kind === "atlas" ? 0 : 1,
}));

test(`all ${routes.length} destinations render with keyboard and reduced motion`, async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  for (const { label, url, heading, currentNav } of routes) {
    await page.goto(url);
    await expect(
      page.getByRole("heading", { level: 1, name: heading }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "On this page" }),
    ).toBeVisible();
    await expect(page.locator('.site-nav a[aria-current="page"]')).toHaveCount(
      currentNav,
    );
    if (currentNav) {
      await expect(
        page.locator('.site-nav a[aria-current="page"] span'),
      ).toHaveText(label);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(page.viewportSize().width);
    await expect(
      page.locator(".page-content").getByRole("heading", { level: 2 }).first(),
    ).toBeVisible();
  }
});

test("the theme toggle cycles, persists and restores auto", async ({ page }) => {
  await page.goto("/pages/nutrition/labels.html");
  const toggle = page.locator("[data-theme-toggle]");
  const root = page.locator("html");
  await expect(toggle).toHaveAttribute("aria-label", /Theme: auto/);
  await toggle.click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await toggle.click();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await toggle.click();
  await expect(root).not.toHaveAttribute("data-theme");
  await expect(toggle).toHaveAttribute("aria-label", /Theme: auto/);
});

test("desktop shows every pillar and mobile keeps five clean slots", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link")).toHaveText([
    "Overview",
    "Nutrition",
    "Movement",
    "Sleep",
    "Biomarkers",
    "Protection",
  ]);
  await expect(
    page.locator(".site-header").getByRole("button", { name: /Chapters/ }),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const mobileNav = page.getByRole("navigation", { name: "Primary" });
  await expect(mobileNav.locator("a:visible")).toHaveText([
    "Nutrition",
    "Movement",
    "Sleep",
    "Biomarkers",
    "Protection",
  ]);
  await expect(mobileNav.locator("a.nav-overview")).toBeHidden();
  const sheetButton = page
    .locator(".site-header")
    .getByRole("button", { name: /Chapters/ });
  await expect(sheetButton).toBeVisible();
  await sheetButton.click();
  const sheet = page.locator("dialog.chapter-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".chapter-group")).toHaveCount(5);
  await expect(sheet.locator(".chapter-tree a")).toHaveCount(20);
  await shellCheck(page);
});

const shellCheck = async (page) => {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
};

test("the chapter sheet reaches every pillar and sub-pillar without overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const sheet = page.locator("dialog.chapter-sheet");

  await page
    .locator(".site-header")
    .getByRole("button", { name: /Chapters/ })
    .click();
  await expect(sheet).toBeVisible();
  await sheet.locator(".chapter-group-title", { hasText: "Nutrition" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nutrition" }),
  ).toBeVisible();
  await shellCheck(page);

  await page
    .locator(".site-header")
    .getByRole("button", { name: /Chapters/ })
    .click();
  await sheet.getByRole("link", { name: "Environment & Travel/Shift Recovery" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Environment & Travel/Shift Recovery",
    }),
  ).toBeVisible();
  await shellCheck(page);
});

test("the overview keeps the five pillar hubs and daily rhythm map", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Five things you can control today" }),
  ).toBeVisible();
  await expect(page.locator(".pillar-card")).toHaveCount(5);
  await expect(
    page.getByRole("heading", { name: "The Daily Rhythm & Synergy Map" }),
  ).toBeVisible();
  await expect(page.locator(".rhythm-map li")).toHaveCount(7);
  await expect(
    page.getByRole("heading", { name: "What we are not chasing" }),
  ).toBeVisible();
  await expect(page.getByText("Taurine, NMN and NAD+ boosters")).toBeVisible();
});

test("the five pillars link into their hub pages", async ({ page }) => {
  await page.goto("/");
  const grid = page.locator(".pillar-grid");
  await expect(grid.locator(".pillar-card")).toHaveCount(5);
  await grid
    .getByRole("link", { name: "Open the pillar" })
    .nth(1)
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Movement" }),
  ).toBeVisible();
  await expect(
    page.locator('.site-nav a[aria-current="page"] span'),
  ).toHaveText("Movement");
  await expect(page.locator(".subpillar-nav")).toHaveCount(0);
  await expect(page.locator(".pillar-hub-grid .pillar-card")).toHaveCount(3);

  await page
    .locator('.pillar-hub-grid a[href="cardio.html#walking"]')
    .click();
  const subnav = page.locator(".subpillar-nav");
  await expect(subnav).toBeVisible();
  await expect(subnav.getByRole("link")).toHaveCount(4);
  await expect(
    subnav.getByRole("link", { name: "← Movement overview" }),
  ).toHaveAttribute("href", "index.html");
  await expect(
    subnav.getByRole("link", { name: "Cardio", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("pillar sub-nav never repeats the global Overview label", async ({
  page,
}) => {
  await page.goto("/pages/biomarkers/index.html");
  await expect(page.locator(".subpillar-nav")).toHaveCount(0);

  await page.goto("/pages/biomarkers/lipids.html");
  const subnav = page.locator(".subpillar-nav");
  await expect(subnav).toBeVisible();
  await expect(subnav.getByText("Overview", { exact: true })).toHaveCount(0);
  await expect(subnav.getByRole("link")).toHaveCount(4);
  await expect(
    subnav.getByRole("link", { name: "← Biomarkers overview" }),
  ).toBeVisible();
  await expect(
    subnav.getByRole("link", { name: "Lipids", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("movement tiers, cardio and bone guidance render honestly", async ({
  page,
}) => {
  await page.goto("/pages/movement/strength.html#calisthenics");
  await expect(
    page.getByRole("heading", { name: "All-ages home calisthenics" }),
  ).toBeInViewport();
  await expect(page.locator(".tier-grid .tier-move")).toHaveCount(5);
  await expect(page.locator(".tier-grid .tier-cell")).toHaveCount(15);

  await page.goto("/pages/movement/cardio.html#vo2");
  await expect(
    page.getByRole("heading", { name: "Hitting VO₂ max honestly" }),
  ).toBeVisible();
  await expect(page.locator(".synergy-strip")).toHaveCount(0);

  await page.goto("/pages/movement/bones.html");
  await expect(
    page.getByRole("heading", { name: /Bone management/ }),
  ).toBeVisible();
  await expect(page.locator(".synergy-strip")).toHaveCount(1);
});

test("sleep evidence tiers and the environment playbook render", async ({
  page,
}) => {
  await page.goto("/pages/sleep/supplements.html#supplements");
  await expect(
    page.getByRole("heading", {
      name: "Sleep supplements: what the evidence says",
    }),
  ).toBeInViewport();
  await expect(page.getByText("Unproven / Skip").first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Taurine", exact: true }),
  ).toBeVisible();

  await page.goto("/pages/sleep/environment.html");
  await expect(
    page.getByRole("heading", {
      name: "Heat, light and noise: build the room first",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Jet lag/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Night shifts/ }),
  ).toBeVisible();
  await expect(page.locator(".synergy-strip")).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: /CDC Yellow Book 2026/ }).first(),
  ).toBeVisible();
});

test("the label audit keeps the worked example and yogurt picks", async ({
  page,
}) => {
  await page.goto("/pages/nutrition/labels.html");
  const label = page.getByRole("group", { name: "Example nutrition panel" });
  await expect(label.getByText("Total sugars")).toBeVisible();
  await expect(label.getByText("8 g", { exact: true })).toBeVisible();
  await expect(page.getByText("40 g sugar", { exact: true })).toBeVisible();
  await expect(page.getByText("Whole 500 mL bottle")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "The 10-second yogurt audit" }),
  ).toBeVisible();
  await expect(page.getByText("Emmi Swiss Premium Greek Style", { exact: false })).toBeVisible();
  const filter = page.getByLabel("Find a yogurt or product");
  await filter.fill("Chobani Greek Yogurt Plain");
  await expect(page.locator("[data-filter-status]")).toContainText(
    "Showing 1 of 6",
  );
  await filter.fill("zzzz");
  await expect(page.locator("[data-filter-status]")).toContainText(
    "No yogurt pick matches",
  );
});

test("illness recovery guidance renders ORS advice and red flags", async ({
  page,
}) => {
  await page.goto("/pages/protection/illness.html#illness-recovery");
  await expect(
    page.getByRole("heading", {
      name: "Illness prevention and sick-day recovery",
    }),
  ).toBeInViewport();
  const section = page.locator("#illness-recovery");
  await expect(
    section.getByText("Oral Rehydration Salts (ORS) are first-line."),
  ).toBeVisible();
  await expect(
    section.getByText("Sick-day hydration and stomach bugs"),
  ).toBeVisible();
  await expect(
    section.locator(".verdict-badge.verdict-unproven"),
  ).toHaveText("Unproven / Skip");
  const safety = page.getByRole("complementary", {
    name: "When to see a doctor",
  });
  await expect(safety).toBeVisible();
  await expect(
    safety.getByRole("heading", { name: "When to see a GP or A&E" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

test("food and packaging safety links to its next action", async ({ page }) => {
  await page.goto("/pages/protection/safety.html");
  await expect(
    page.getByRole("heading", { name: "Safe food handling at home" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      /Discard cooked food left at room temperature for more than two\s+hours/,
    ),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Choose a reheating container" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Match the container to the heat" }),
  ).toBeInViewport();
  await expect(
    page.getByRole("heading", { name: /Microplastics/ }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "On this page" })
    .getByRole("link", { name: "Allergens & packaging" })
    .click();
  await expect(
    page.getByText("Suspect a severe allergic reaction?"),
  ).toBeInViewport();
  await expect(
    page.getByRole("link", { name: "995", exact: true }),
  ).toHaveAttribute("href", "tel:995");
});

test("lipid and supplement beats render their content and infographics", async ({
  page,
}) => {
  await page.goto("/pages/biomarkers/lipids.html#cholesterol-apob");
  await expect(
    page.getByRole("heading", { name: "LDL-C first, ApoB to refine" }),
  ).toBeInViewport();
  const swapFigure = page
    .locator("#cholesterol-apob .infographic-card img")
    .first();
  await expect(swapFigure).toBeVisible();
  expect(
    await swapFigure.evaluate((img) =>
      img.decode().then(() => [img.naturalWidth, img.naturalHeight]),
    ),
  ).toEqual([680, 300]);

  await page.goto("/pages/nutrition/supplements.html#cholesterol-supplements");
  await expect(
    page.getByRole("heading", {
      name: "Cholesterol supplements: worth it vs. skip",
    }),
  ).toBeInViewport();
  const scorecard = page.locator(
    "#cholesterol-supplements .infographic-card img",
  );
  await expect(scorecard).toBeVisible();
  expect(
    await scorecard.evaluate((img) =>
      img.decode().then(() => [img.naturalWidth, img.naturalHeight]),
    ),
  ).toEqual([620, 372]);
  await expect(
    page.getByText("Safety and statins", { exact: true }),
  ).toBeVisible();
});

test("the storybook rail keeps the section shortcuts and the pager turns the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/pages/nutrition/meals.html");
  const rail = page.locator(".story-rail");
  await expect(
    rail.getByRole("navigation", { name: "On this page" }),
  ).toBeVisible();
  await expect(rail.locator(".chapter-list")).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link"),
  ).toHaveCount(6);
  await page.setViewportSize({ width: 1024, height: 768 });
  expect(
    await rail.evaluate(
      (element) => element.scrollHeight - element.clientHeight,
    ),
  ).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1440, height: 900 });
  const next = page.locator(".chapter-pager .pager-next");
  await expect(next).toContainText("04 · Supermarket & Label Audits");
  await next.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Supermarket & Label Audits" }),
  ).toBeVisible();
  await expect(
    page.locator('.site-nav a[aria-current="page"] span'),
  ).toHaveText("Nutrition");
});

test("results keep report units and allow download of retired records", async ({
  page,
}) => {
  await page.goto("/pages/biomarkers/tracker.html");
  await page.evaluate(() => {
    localStorage.setItem(
      "sg-health-baseline-v1",
      JSON.stringify({
        age: "32",
        values: { ldl: "102", lpa: "30", egfr: "89" },
        units: { ldl: "mg/dL", lpa: "mg/dL" },
      }),
    );
    localStorage.setItem("passiveIncome", '[{"amount":100}]');
    localStorage.setItem("ml-daily-current", "original contents");
    localStorage.setItem(
      "macro-longevity-checklist-v1",
      '{"completed":["oats"]}',
    );
    localStorage.setItem("unrelated", "leave this out");
  });
  await page.reload();
  const ldl = page.getByLabel("LDL cholesterol", { exact: true });
  const lpa = page.getByLabel("Lipoprotein(a) (Lp(a))", { exact: true });
  const lpaUnit = page.getByLabel("Lipoprotein(a) (Lp(a)) report unit");
  const bp = page.getByLabel("Blood pressure", { exact: true });
  const save = page.getByRole("button", { name: "Save results" });
  await expect(ldl).toHaveValue("102");
  await expect(page.getByLabel("LDL cholesterol report unit")).toHaveValue(
    "mg/dL",
  );
  await expect(lpaUnit).toHaveValue("mg/dL");
  await bp.fill("recheck");
  await save.click();
  await expect(bp).toBeFocused();
  await expect(bp).toHaveAttribute("aria-invalid", "true");
  await bp.fill("122/78");
  await page
    .getByLabel("Apolipoprotein B (ApoB)", { exact: true })
    .fill("<0.5");
  await lpaUnit.selectOption("nmol/L");
  await expect(lpa).toHaveValue("30");
  await save.click();
  await expect(page.getByText("Results saved on this device.")).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("sg-health-baseline-v1")).units.lpa,
    ),
  ).toBe("nmol/L");
  await page.reload();
  await expect(bp).toHaveValue("122/78");
  await expect(lpa).toHaveValue("30");
  await expect(lpaUnit).toHaveValue("nmol/L");

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download full archive" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("macro-longevity-data.json");
  const { records } = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(JSON.parse(records["sg-health-baseline-v1"])).toEqual({
    age: "32",
    values: { bp: "122/78", ldl: "102", lpa: "30", egfr: "89", apob: "<0.5" },
    units: { ldl: "mg/dL", lpa: "nmol/L", apob: "g/L" },
  });
  expect(records.passiveIncome).toBe('[{"amount":100}]');
  expect(records["ml-daily-current"]).toBe("original contents");
  expect(records["macro-longevity-checklist-v1"]).toBe(
    '{"completed":["oats"]}',
  );
  expect(records).not.toHaveProperty("unrelated");

  const [healthDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download health results" }).click(),
  ]);
  expect(healthDownload.suggestedFilename()).toBe(
    "macro-longevity-health-results.json",
  );
  const health = JSON.parse(
    await readFile(await healthDownload.path(), "utf8"),
  );
  expect(health.records).toEqual({
    "sg-health-baseline-v1": records["sg-health-baseline-v1"],
  });
});

test("a stale tab cannot overwrite a newer reading and keeps its draft", async ({
  page,
  context,
}) => {
  const url = "/pages/biomarkers/tracker.html";
  await page.goto(url);
  const reading = page.getByLabel("HbA1c", { exact: true });
  const save = page.getByRole("button", { name: "Save results" });
  await reading.fill("5.7");
  await save.click();
  await expect(page.getByText("Results saved on this device.")).toBeVisible();
  const newer = await context.newPage();
  await newer.goto(url);
  await reading.fill("5.8");
  await newer.getByLabel("HbA1c", { exact: true }).fill("6.1");
  await newer.getByRole("button", { name: "Save results" }).click();
  await expect(newer.getByText("Results saved on this device.")).toBeVisible();
  await save.click();
  await expect(page.getByText(/A result changed in another tab/)).toBeVisible();
  await expect(reading).toHaveValue("5.8");
  await newer.reload();
  await expect(newer.getByLabel("HbA1c", { exact: true })).toHaveValue("6.1");
});

test("dated HbA1c entries retain dates and report units across reloads", async ({
  page,
}) => {
  await page.goto("/pages/biomarkers/tracker.html#hba1c-history");
  const log = page.locator('section[aria-labelledby="hba1c-history"]');
  const charts = log.getByText("Recorded HbA1c over time");
  await expect(page.getByLabel("Date on the report")).toBeVisible();
  await expect(charts).toBeHidden();
  for (const [date, value, unit] of [
    ["2026-11-10", "42", "mmol/mol"],
    ["2026-08-10", "5.7", "%"],
    ["2026-09-01", "5,8", "%"],
    ["2026-08-01", "6.0", "%"],
    ["2026-08-01", "42", "mmol/mol"],
  ]) {
    await page.getByLabel("Date on the report").fill(date);
    await page.getByLabel("HbA1c result on the report").fill(value);
    await page
      .getByLabel("Unit on the report", { exact: true })
      .selectOption(unit);
    await page.getByRole("button", { name: "Save dated HbA1c result" }).click();
    await expect(log.getByText("Dated HbA1c result saved.")).toBeVisible();
  }
  await page.reload();
  await expect(log.getByRole("listitem")).toHaveText([
    "2026-11-10 · 42 mmol/mol",
    "2026-09-01 · 5,8 %",
    "2026-08-10 · 5.7 %",
    "2026-08-01 · 6.0 %",
    "2026-08-01 · 42 mmol/mol",
  ]);
  await expect(charts).toBeVisible();
  const figures = log.locator(".history-chart");
  await expect(figures.locator("figcaption")).toHaveText([
    "HbA1c (mmol/mol)",
    "HbA1c (%)",
  ]);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download health results" }).click(),
  ]);
  const { records } = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(JSON.parse(records["macro-longevity-a1c-history-v1"])).toHaveLength(5);
});

test("a unit mismatch gets a non-blocking one-tap switch", async ({
  page,
}) => {
  await page.goto("/pages/biomarkers/tracker.html");
  const ldl = page.getByLabel("LDL cholesterol", { exact: true });
  const unit = page.getByLabel("LDL cholesterol report unit");
  await ldl.fill("130");
  const warning = page.locator(".unit-warning:not([hidden])");
  await expect(warning).toContainText("looks like mg/dL rather than mmol/L");
  await warning.getByRole("button", { name: "Switch to mg/dL" }).click();
  await expect(unit).toHaveValue("mg/dL");
  await expect(page.locator(".unit-warning:not([hidden])")).toHaveCount(0);
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByText("Results saved on this device.")).toBeVisible();
  await expect(page.locator(".status-pill:not([hidden])")).toContainText("Borderline");
  await expect(
    page.getByRole("checkbox", { name: /confirmed this unit/ }),
  ).toHaveCount(0);

  await page.reload();
  await expect(ldl).toHaveValue("130");
  await expect(unit).toHaveValue("mg/dL");
});

test("blocked storage leaves result edits usable", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await page.goto("/pages/biomarkers/tracker.html");
  const waist = page.getByLabel("Waist circumference", { exact: true });
  await waist.fill("82");
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByText(/Could not save results/)).toBeVisible();
  await expect(waist).toHaveValue("82");
  await page.getByRole("button", { name: "Download full archive" }).click();
  await expect(page.getByText(/Could not download your data/)).toBeVisible();
});

test("all visible navigation destinations reflow on a narrow screen with large text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  for (const link of await nav.locator("a:visible").all()) {
    const name = (await link.textContent()).trim();
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
    });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
    for (const item of await nav.locator("a:visible").all()) {
      const bounds = await item.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    }
    expect(name.length).toBeGreaterThan(0);
  }
});

test("ranked decisions are scored, graded and explained", async ({ page }) => {
  await page.goto("/");
  const rows = page.locator(".decision-row");
  await expect(rows).toHaveCount(14);
  await expect(page.locator(".decision-method")).toBeVisible();

  const first = rows.first();
  await expect(first.locator(".verdict-badge")).toBeVisible();
  await expect(first.locator(".decision-meta")).toContainText("Effect");
  expect(await first.locator(".decision-sources a").count()).toBeGreaterThan(0);

  await first.locator("summary").click();
  await expect(first.locator("details")).toHaveAttribute("open", "");
});

test("the Evidence Atlas filters, sorts and opens its sources", async ({
  page,
}) => {
  await page.goto("/evidence/");
  const rows = page.locator(".atlas-claim");
  await expect(rows).toHaveCount(20);
  await expect(page.locator(".atlas-matrix svg")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Every claim" })).toBeVisible();

  await page.getByRole("button", { name: "Sleep", exact: true }).click();
  await expect(page.locator(".atlas-claim:visible")).toHaveCount(2);
  await expect(page.locator("[data-atlas-count]")).toHaveText("2 of 20 claims");

  await page.locator("[data-atlas-search]").fill("insomnia");
  await expect(page.locator(".atlas-claim:visible")).toHaveCount(1);
  await expect(page.locator(".atlas-claim:visible")).toContainText("CBT-I");

  await page.getByRole("button", { name: "All pillars" }).click();
  await page.locator("[data-atlas-search]").fill("");
  await expect(page.locator(".atlas-claim:visible")).toHaveCount(20);

  await page.locator("[data-atlas-sort]").selectOption("certainty");
  const first = page.locator(".atlas-claim:visible").first();
  expect(await first.getAttribute("data-certainty")).toBe("5");
  await first.locator("summary").click();
  await expect(first.locator(".atlas-sources a").first()).toBeVisible();
  await expect(page).toHaveURL(/sort=certainty/);
});

test("the Evidence Atlas is readable without JavaScript", async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: testInfo.project.use.baseURL,
  });
  const page = await context.newPage();
  await page.goto("/evidence/");
  await expect(page.locator(".atlas-claim")).toHaveCount(20);
  await expect(page.locator(".atlas-noscript")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Every claim" })).toBeVisible();
  await context.close();
});

test("command palette finds a section and reports an empty result", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");

  const input = page.locator(".palette-input");
  await expect(input).toBeVisible();

  await input.fill("apob");
  await expect(page.locator(".palette-option").first()).toContainText("ApoB");
  await expect(input).toHaveAttribute("aria-expanded", "true");

  await input.fill("zzzzzz");
  await expect(page.locator(".palette-empty")).toBeVisible();
  await expect(input).toHaveAttribute("aria-expanded", "false");
  expect(await input.getAttribute("aria-activedescendant")).toBeNull();

  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.palette")).not.toBeVisible();
});
