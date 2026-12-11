import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { bookSections } from "../scripts/site-map.mjs";

const swVersion = readFileSync("sw.js", "utf8").match(/CACHE_PREFIX\}(v\d+(?:-[0-9a-f]+)?)/)?.[1];
expect(swVersion).toBeTruthy();

const titleFor = (page) =>
  page.section === "benchmarks"
    ? "Know what good looks like."
    : page.section === "guide"
      ? "Control what moves healthspan"
      : page.title;

test.use({ serviceWorkers: "allow" });

for (const scope of ["/", "/macro-longevity/"]) {
  test(`installed app serves the book offline at ${scope}`, async ({ page, context }) => {
    await page.goto(scope);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await expect(page.getByRole("button", { name: "Update app" })).toBeHidden();
    await context.setOffline(true);
    await page.reload();
    await expect(
      page.getByRole("heading", { level: 1, name: titleFor(bookSections[0]) }),
    ).toBeVisible();
    for (const section of bookSections) {
      await expect(page.locator(`#${section.section}`)).toHaveCount(1);
    }

    await page.goto(`${scope}#biomarkers-tracker`);
    await page.locator("[data-module-ready]").waitFor({ state: "attached" });
    await expect(page.getByRole("button", { name: "Save results" })).toBeEnabled();
    expect(
      await page
        .locator(".report-example img")
        .evaluate((img) => img.decode().then(() => img.naturalWidth)),
    ).toBeGreaterThan(0);
    await expect(page.getByLabel("Date on the report")).toBeVisible();

    await page.goto(`${scope}#nutrition-meals`);
    await expect(
      page.getByRole("heading", {
        name: "Shabu Sai and the Singapore hotpot playbook",
      }),
    ).toBeVisible();
    const food = page.locator(".food-image");
    await food.scrollIntoViewIfNeeded();
    expect(await food.evaluate((img) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(
      0,
    );

    await page.goto(`${scope}#supplements`);
    const scorecard = page.locator("#cholesterol-supplements .infographic-card img");
    await scorecard.scrollIntoViewIfNeeded();
    expect(
      await scorecard.evaluate((img) => img.decode().then(() => img.naturalWidth)),
    ).toBeGreaterThan(0);

    await page.goto(`${scope}#movement-strength`);
    await expect(page.locator(".tier-grid .tier-move")).toHaveCount(5);

    await page.goto(`${scope}#sleep-environment`);
    await expect(page.getByRole("heading", { name: /Night shifts/ })).toBeVisible();

    await page.goto(`${scope}#nutrition-labels`);
    await expect(page.getByRole("heading", { name: "Spot ultra-processed foods" })).toBeVisible();
    const scale = page.locator(".sugar-comparison img");
    await scale.scrollIntoViewIfNeeded();
    expect(
      await scale.evaluate((img) => img.decode().then(() => img.naturalWidth)),
    ).toBeGreaterThan(0);

    await page.goto(`${scope}#protection-skin`);
    await expect(
      page.getByRole("heading", { name: "Singapore cosmetic safety warnings" }),
    ).toBeVisible();

    // A legacy URL resolves to its section, not to the offline fallback.
    await page.goto(`${scope}pages/nutrition/meals.html`);
    await expect(page).toHaveURL(new RegExp(`#nutrition-meals$`));
    await expect(
      page.getByRole("heading", { level: 2, name: "Daily Meals & Eating Out" }),
    ).toBeVisible();

    await page.goto(`${scope}pages/missing.html`);
    await expect(
      page.getByRole("heading", { name: "This page is unavailable offline" }),
    ).toBeVisible();

    await page.goto(`${scope}pages/missing/`);
    await expect(
      page.getByRole("heading", { name: "This page is unavailable offline" }),
    ).toBeVisible();

    await page.goto(`${scope}pages/nutrition/index.html`);
    await expect(page).toHaveURL(new RegExp(`${scope.replaceAll("/", "\\/")}#nutrition$`));
  });

  test(`a direct landing on /guide/ registers the worker at ${scope}`, async ({ page }) => {
    await page.goto(`${scope}guide/`);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    expect(
      new URL(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).pathname,
    ).toBe(`${scope}sw.js`);
  });
}

test("an open app checks for releases without a reload", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    window.updateChecks = 0;
    const update = ServiceWorkerRegistration.prototype.update;
    ServiceWorkerRegistration.prototype.update = function () {
      window.updateChecks += 1;
      return update.call(this);
    };
  });
  await page.goto("/macro-longevity/");
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const initial = await page.evaluate(() => window.updateChecks);
  await page.clock.fastForward(121_000);
  await expect.poll(() => page.evaluate(() => window.updateChecks)).toBeGreaterThan(initial);
  await expect(page.getByRole("button", { name: "Update app" })).toBeHidden();
});

test("Update app activates the waiting release and preserves saved results", async ({
  page,
  context,
}) => {
  const prefix = "/macro-longevity/";
  const worker = `${prefix}sw.js`;
  const tracker = `${prefix}#biomarkers-tracker`;
  await page.goto(`${prefix}offline.html`);
  await page.evaluate(async (worker) => {
    localStorage.setItem(
      "sg-health-baseline-v1",
      JSON.stringify({
        values: { ldl: "98" },
        units: { ldl: "mg/dL" },
      }),
    );
    await navigator.serviceWorker.register(`${worker}?legacy`);
  }, worker);
  await page.waitForFunction(() =>
    navigator.serviceWorker.controller?.scriptURL.endsWith("?legacy"),
  );
  await page.goto(tracker);
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Personal Tracker & SG Screening",
    }),
  ).toBeVisible();
  await page.locator("[data-module-ready]").waitFor({ state: "attached" });
  await expect
    .poll(() =>
      page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state),
    )
    .toBe("installed");

  const update = page.getByRole("button", { name: "Update app" });
  await expect(update).toBeVisible();
  const viewport = page.viewportSize();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    viewport.width,
  );
  await page.setViewportSize({ ...viewport, width: 768 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
  await page.setViewportSize(viewport);

  const otherTab = await context.newPage();
  await otherTab.goto(tracker);
  await expect(otherTab.getByRole("button", { name: "Update app" })).toBeVisible();
  await otherTab.locator("[data-module-ready]").waitFor({ state: "attached" });
  const otherReading = otherTab.getByLabel("LDL cholesterol", { exact: true });
  await otherReading.fill("100");
  const reading = page.getByLabel("LDL cholesterol", { exact: true });
  await reading.fill("101");

  // The waiting worker has already cached the release, so the update works offline.
  await context.setOffline(true);
  await Promise.all([
    page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.type()).toBe("beforeunload");
      await dialog.dismiss();
    }),
    update.click(),
  ]);
  await expect(reading).toHaveValue("101");
  await expect(update).toBeEnabled();
  await Promise.all([
    page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.type()).toBe("beforeunload");
      await dialog.accept();
    }),
    page.waitForEvent("framenavigated", (frame) => frame === page.mainFrame()),
    update.click(),
  ]);
  await page.waitForFunction(
    (worker) => navigator.serviceWorker.controller?.scriptURL.endsWith(worker),
    worker,
  );
  await expect(update).toBeHidden();
  await page.locator("[data-module-ready]").waitFor({ state: "attached" });
  await expect(page.getByLabel("LDL cholesterol", { exact: true })).toHaveValue("98");
  await expect(page.getByLabel("LDL cholesterol report unit")).toHaveValue("mg/dL");
  expect(await page.evaluate(() => caches.keys())).toEqual([
    `macro-longevity:/macro-longevity/:${swVersion}`,
  ]);
  expect(
    await page.evaluate(
      async () =>
        (await (await navigator.serviceWorker.getRegistration()).navigationPreload.getState())
          .enabled,
    ),
  ).toBe(false);

  // Applying the update in one tab leaves other open tabs and their drafts in place.
  await expect(otherReading).toHaveValue("100");
  const otherUpdate = otherTab.getByRole("button", { name: "Update app" });
  await Promise.all([
    otherTab.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.type()).toBe("beforeunload");
      await dialog.accept();
    }),
    otherTab.waitForEvent("framenavigated", (frame) => frame === otherTab.mainFrame()),
    otherUpdate.click(),
  ]);
  await expect(otherUpdate).toBeHidden();
  await otherTab.locator("[data-module-ready]").waitFor({ state: "attached" });
  await expect(otherReading).toHaveValue("98");
  await context.setOffline(false);
  for (const path of ["workout", "finance", "protocol", "avoid"]) {
    expect((await page.goto(`${prefix}pages/${path}.html`)).status()).toBe(404);
  }
});

test("a waiting release that ignores the update message still recovers", async ({ page }) => {
  const prefix = "/macro-longevity/";
  await page.goto(prefix);
  await page.waitForFunction(() => navigator.serviceWorker.controller);

  // Queue a release with no SKIP_WAITING handler, the state that used to
  // leave the reader staring at "Updating…" and then a dead retry button.
  await page.evaluate(
    (worker) => navigator.serviceWorker.register(worker),
    `${prefix}sw.js?legacy`,
  );
  await expect
    .poll(
      () =>
        page.evaluate(
          async () => (await navigator.serviceWorker.getRegistration())?.waiting?.scriptURL ?? "",
        ),
      { timeout: 15_000 },
    )
    .toContain("?legacy");

  const update = page.getByRole("button", { name: "Update app" });
  await expect(update).toBeVisible();
  await Promise.all([
    page.waitForEvent("framenavigated", (frame) => frame === page.mainFrame()),
    update.click(),
  ]);

  await page.waitForFunction(
    () => navigator.serviceWorker.controller?.scriptURL.endsWith("/sw.js"),
    null,
    { timeout: 15_000 },
  );
  await expect(update).toBeHidden();
  expect(
    await page.evaluate(
      async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state ?? null,
    ),
  ).toBeNull();
});
