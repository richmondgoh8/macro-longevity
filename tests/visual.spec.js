import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const routes = [
  ["overview", "/", "#pillars-title"],
  ["nutrition-hub", "/pages/nutrition/index.html", ".pillar-hub-grid"],
  ["movement-hub", "/pages/movement/index.html", ".pillar-hub-grid"],
  ["sleep-hub", "/pages/sleep/index.html", ".pillar-hub-grid"],
  ["biomarkers-hub", "/pages/biomarkers/index.html", ".pillar-hub-grid"],
  ["protection-hub", "/pages/protection/index.html", ".pillar-hub-grid"],
  ["sleep-environment", "/pages/sleep/environment.html", "#bedroom"],
  ["biomarker-tracker", "/pages/biomarkers/tracker.html", "#results-form"],
  ["nutrition-labels", "/pages/nutrition/labels.html", "#quick-title"],
  ["protection-illness", "/pages/protection/illness.html", "#illness-recovery"],
  ["nutrition-meals", "/pages/nutrition/meals.html", "#oats"],
  ["nutrition-supplements", "/pages/nutrition/supplements.html", "#timing-matrix"],
  ["movement-cardio", "/pages/movement/cardio.html", "#walking"],
  ["movement-strength", "/pages/movement/strength.html", "#calisthenics"],
  ["movement-bones", "/pages/movement/bones.html", "#bones"],
  ["sleep-foundations", "/pages/sleep/foundations.html", "#behaviours"],
  ["sleep-supplements", "/pages/sleep/supplements.html", "#supplements"],
  ["biomarker-lipids", "/pages/biomarkers/lipids.html", "#cholesterol-apob"],
  ["biomarker-glucose", "/pages/biomarkers/glucose.html", "#glucose-title"],
  ["protection-skin", "/pages/protection/skin.html", "#routine-title"],
  ["protection-safety", "/pages/protection/safety.html", "#food-safety"],
];

async function audit(page, url, ready) {
  await page.goto(url);
  await expect(page.locator(ready).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The palette is a token map, so contrast has to be measured in the theme
  // the reader actually chose, not inferred from the light values.
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme-active",
    /light|dark/,
  );
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  return results.violations;
}

test.describe("light", () => {
  for (const [name, url, ready] of routes) {
    test(`${name} layout and accessibility`, async ({ page }) => {
      expect(await audit(page, url, ready)).toEqual([]);
    });
  }
});

test.describe("dark", () => {
  test.use({ colorScheme: "dark" });

  for (const [name, url, ready] of routes) {
    test(`${name} layout and accessibility`, async ({ page }) => {
      expect(
        await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches),
      ).toBe(true);
      expect(await audit(page, url, ready)).toEqual([]);
      // Guard against a "dark" run that silently measured the light tokens.
      expect(
        await page.evaluate(() => ({
          theme: document.documentElement.dataset.themeActive,
          paper: getComputedStyle(document.body).backgroundColor,
        })),
      ).toEqual({ theme: "dark", paper: "rgb(15, 21, 19)" });
    });
  }
});
