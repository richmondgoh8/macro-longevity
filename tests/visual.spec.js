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
];

for (const [name, url, ready] of routes) {
  test(`${name} layout and accessibility`, async ({ page }) => {
    await page.goto(url);
    await expect(page.locator(ready).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });
}
