import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// One document: an axe run covers every section. Two states per theme are
// enough — the static book, and the tracker once its lazy module has wired the
// results form.
const states = [
  ["book", "/", "#benchmark-board"],
  ["tracker", "/#biomarkers-tracker", "#results-form"],
];

async function audit(page, url, ready) {
  await page.goto(url);
  await expect(page.locator(ready).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("html")).toHaveAttribute("data-theme-active", /light|dark/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  return results.violations;
}

test.describe("light", () => {
  for (const [name, url, ready] of states) {
    test(`${name} layout and accessibility`, async ({ page }) => {
      expect(await audit(page, url, ready)).toEqual([]);
    });
  }
});

test.describe("dark", () => {
  test.use({ colorScheme: "dark" });

  for (const [name, url, ready] of states) {
    test(`${name} layout and accessibility`, async ({ page }) => {
      expect(await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches)).toBe(
        true,
      );
      expect(await audit(page, url, ready)).toEqual([]);
      // Guard against a "dark" run that silently measured the light tokens.
      expect(
        await page.evaluate(() => ({
          theme: document.documentElement.dataset.themeActive,
          paper: getComputedStyle(document.body).backgroundColor,
        })),
      ).toEqual({ theme: "dark", paper: "rgb(11, 18, 16)" });
    });
  }
});
