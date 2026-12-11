import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { bookSections, navItems } from "../scripts/site-map.mjs";

// Counts come from the ledger, not from this file: adding a claim must not
// require editing a test, but the rendered surfaces must still match it.
const ledger = JSON.parse(
  await readFile(new URL("../scripts/data/claims.json", import.meta.url), "utf8"),
);
const CLAIMS = ledger.claims.length;
const DECISIONS = ledger.claims.filter(({ inDecisions }) => inDecisions).length;

// The site is one document: every test below works on a section of it. A
// section is addressed by its hash, and the header tab that owns it is the
// primary nav label for its navKey.
const titleFor = (page) =>
  page.section === "benchmarks"
    ? "Know what good looks like."
    : page.section === "guide"
      ? "Control what moves healthspan"
      : page.title;

const levelFor = (page) => (page.section === "benchmarks" ? 1 : 2);

const section = (page, id) => page.locator(`#${id}`);

// These tests wait for the tracker's module; the other sections now load their
// own modules too, so scope the wait to the section being tested.
const ready = async (page) => {
  await page.locator("#biomarkers-tracker[data-module-ready]").waitFor({ state: "attached" });
};

test(`all ${bookSections.length} sections render with keyboard and reduced motion`, async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  for (const pageInfo of bookSections) {
    await page.goto(`/#${pageInfo.section}`);
    const region = section(page, pageInfo.section);
    await expect(
      region
        .getByRole("heading", {
          level: levelFor(pageInfo),
          name: titleFor(pageInfo),
        })
        .first(),
    ).toBeVisible();
    await expect(region.locator(".section-nav")).toBeVisible();
    const label = navItems.find(({ key }) => key === pageInfo.navKey)?.label;
    await expect(page.locator('.site-nav a[aria-current="page"] span')).toHaveText(label);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize().width,
    );
  }
});

test("the homepage is a static benchmark board, not an input form", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Know what good looks like." }),
  ).toBeVisible();
  await expect(page.locator(".benchmark-card")).toHaveCount(8);
  await expect(page.locator(".benchmark-card .range-gold")).toHaveCount(8);
  await expect(page.locator(".benchmark-card .range-watch")).toHaveCount(8);
  await expect(page.locator(".benchmark-card .range-act")).toHaveCount(8);
  await expect(
    page.locator("#benchmarks form, #benchmarks input, #benchmarks select, #benchmarks textarea"),
  ).toHaveCount(0);
  const sources = page.locator(".benchmark-card .benchmark-source");
  await expect(sources).toHaveCount(8);
  for (const source of await sources.all()) {
    expect(await source.getAttribute("href")).toMatch(/^https:\/\//);
  }
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("the theme toggle flips visibly, persists and follows the OS until chosen", async ({
  page,
}) => {
  await page.goto("/#nutrition-labels");
  const toggle = page.locator("[data-theme-toggle]");
  const root = page.locator("html");
  await expect(toggle).toHaveAttribute("aria-label", /Theme: auto/);

  // The first click must change the rendered theme. It used to set "light" on
  // a light OS, so nothing moved and the control looked broken.
  const before = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await toggle.click();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-label", /Theme: dark/);
  const after = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(after).not.toBe(before);

  await toggle.click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "light");
  await toggle.click();
  await expect(root).toHaveAttribute("data-theme", "dark");
});

test("the header keeps three destinations and the Guide owns its pillar tabs", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link")).toHaveText(["Benchmarks", "Evidence", "Guide"]);
  await expect(nav.locator('a[href="#benchmarks"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".story-rail")).toHaveCount(0);
  const rail = page.getByRole("navigation", { name: "Contents" });
  await expect(rail).toBeVisible();
  await expect(rail.locator('a[href="#benchmarks"]')).toHaveAttribute("aria-current", "location");
  await expect(page.locator(".contents-toggle")).toBeHidden();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole("navigation", { name: "Primary" }).locator("a:visible")).toHaveText([
    "Benchmarks",
    "Evidence",
    "Guide",
  ]);
  await expect(page.locator(".contents-rail")).toBeHidden();
  await expect(page.getByRole("button", { name: /Contents/ })).toBeVisible();

  await page.goto("/#guide");
  const guideNav = page.locator("#guide .section-nav");
  await expect(guideNav.getByRole("link")).toHaveText([
    "Nutrition",
    "Movement",
    "Sleep",
    "Biomarkers",
    "Protection",
  ]);
  for (const pillar of ["nutrition", "movement", "sleep", "biomarkers", "protection"]) {
    await expect(guideNav.locator(`a[href="#${pillar}"]`)).toHaveCount(1);
  }

  // Keyboard order follows the visual left-to-right order (WCAG 2.4.3).
  await page.goto("/");
  const trail = [];
  for (let i = 0; i < 7; i += 1) {
    await page.keyboard.press("Tab");
    trail.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        return el?.getAttribute("href") || el?.className || el?.tagName;
      }),
    );
  }
  expect(trail.indexOf("#benchmarks")).toBeLessThan(trail.indexOf("header-search"));
});

test("the contents rail marks the current section and snaps between them", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const rail = page.getByRole("navigation", { name: "Contents" });
  await expect(rail.locator("a")).toHaveCount(bookSections.length);
  await expect(rail.locator('a[aria-current="location"]')).toHaveCount(1);
  // The rail is a map, not a list: three destinations, five pillars, and the
  // pages of the pillar you are in. Nothing is cut off by a second scrollbar.
  await expect(rail.locator("a:visible")).toHaveCount(8);
  await expect(rail.locator(".chapter-sublist:visible")).toHaveCount(0);
  // On a wide screen the rail owns the sibling row, so the page does not
  // repeat the same four links 100px lower.
  await expect(page.locator("#benchmarks .subpillar-nav")).toBeHidden();

  const before = await page.evaluate(() => scrollY);
  await rail.locator('a[href="#evidence"]').click();
  // Another chapter is a change of place, so it lands in the same frame.
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(before);
  await expect(page).toHaveURL(/#evidence$/);
  await expect(page.locator("#evidence")).toBeInViewport();
  await expect(rail.locator('a[aria-current="location"]')).toHaveAttribute("href", "#evidence");

  // Deeper in a pillar: its three pages are open, the other four stay shut.
  await page.goto("/#biomarkers-lipids");
  await expect(rail.locator("a:visible")).toHaveCount(11);
  await expect(rail.locator(".chapter-sublist:visible")).toHaveCount(1);
  await expect(rail.locator('a[href="#biomarkers-lipids"]')).toHaveAttribute(
    "aria-current",
    "location",
  );
  const rows = await rail.evaluate((element) =>
    [...element.querySelectorAll("a[href^='#']")]
      .filter((a) => a.getBoundingClientRect().height > 0)
      .map((a) => Math.round(a.getBoundingClientRect().height)),
  );
  expect(Math.min(...rows)).toBeGreaterThanOrEqual(44);
  const current = await rail.evaluate((element) => {
    const link = element.querySelector('a[aria-current="location"]');
    const box = element.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    return {
      inside: item.top >= box.top && item.bottom <= box.bottom,
      scrolls: element.scrollHeight > element.clientHeight,
    };
  });
  expect(current.inside).toBe(true);
  expect(current.scrolls).toBe(false);
});

test("the destinations stay in the header at tablet width", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto("/");
  const nav = page.locator(".site-nav");
  await expect(nav).toBeVisible();
  expect(await nav.evaluate((el) => getComputedStyle(el).position)).not.toBe("fixed");
  const box = await nav.boundingBox();
  expect(box.y).toBeLessThan(200);
  await expect(page.locator(".contents-rail")).toBeHidden();
  await expect(page.getByRole("button", { name: /Contents/ })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  expect(await nav.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
});

test("a chapter change snaps while an in-page jump still glides", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#protection-safety");
  await expect(page.locator("#protection-safety")).toBeInViewport();
  // Sample in the page: a wall-clock round trip can outlast a snap and make a
  // regression look identical to the fixed behaviour.
  const snap = await page.evaluate(async () => {
    const before = scrollY;
    document.querySelector(".wordmark").click();
    const frames = [];
    for (let i = 0; i < 4; i += 1) {
      await new Promise(requestAnimationFrame);
      frames.push(Math.round(scrollY));
    }
    return { before, frames };
  });
  expect(snap.before).toBeGreaterThan(0);
  // Another chapter is a place, not a scroll: the first frame is already home.
  expect(snap.frames[0]).toBe(0);
  await expect(page).toHaveURL(/#top$/);

  // The board lives in the section already on screen, so that one animates.
  // Sample frames in the page: Playwright's click round-trip is longer than
  // this short glide, so a wall-clock sample would only ever see the end.
  await page.goto("/#benchmarks");
  // Wait for the scrollspy to mark this section, so the click below is
  // treated as an in-page jump rather than a chapter change.
  await expect(
    page.locator('.contents-rail a[aria-current="location"][href="#benchmarks"]'),
  ).toHaveCount(1);
  const glide = await page.evaluate(async () => {
    const link = document.querySelector('.benchmark-actions a[href="#benchmark-board"]');
    const start = scrollY;
    link.click();
    const frames = [];
    for (let i = 0; i < 20; i += 1) {
      await new Promise(requestAnimationFrame);
      frames.push(Math.round(scrollY));
    }
    return { start, frames };
  });
  const settled = glide.frames.at(-1);
  expect(settled).toBeGreaterThan(glide.start);
  expect(glide.frames.some((y) => y > glide.start && y < settled)).toBe(true);
});

test("a search result lands on its chapter at once", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.locator(".header-search").click();
  await page.locator(".palette-input").fill("packaging");
  const result = page.locator('[data-href="#protection-safety"]').first();
  await expect(result).toBeVisible();
  await result.click();
  // A different chapter: it is already there when the click returns.
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await expect(page).toHaveURL(/#protection-safety$/);
  await expect(page.locator("#protection-safety")).toBeInViewport();
});

test("the contents drawer opens on the current page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#protection-safety");
  await page.getByRole("button", { name: /Contents/ }).click();
  const sheet = page.locator("dialog.chapter-sheet");
  await expect(sheet).toBeVisible();
  const state = await sheet.evaluate((dialog) => {
    const list = dialog.querySelector(".book-chapters");
    const link = list.querySelector('a[aria-current="location"]');
    const box = list.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    const close = dialog.querySelector(".sheet-close").getBoundingClientRect();
    return {
      href: link.getAttribute("href"),
      inside: item.top >= box.top && item.bottom <= box.bottom,
      close: close.top >= 0 && close.bottom <= innerHeight,
      dialogScrolls: dialog.scrollHeight > dialog.clientHeight,
    };
  });
  expect(state.href).toBe("#protection-safety");
  expect(state.inside).toBe(true);
  expect(state.close).toBe(true);
  expect(state.dialogScrolls).toBe(false);
});

test("the back gesture dismisses a sheet instead of leaving the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#nutrition-meals");
  const button = page.getByRole("button", { name: /Contents/ });
  const sheet = page.locator("dialog.chapter-sheet");
  await button.click();
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(/#nutrition-meals$/);
});

test("an installed window names the section and offers one step up", async ({ page }) => {
  // Home-screen launches report display-mode: standalone; nothing else in the
  // test browser does, so the query is answered for the app's own bootstrap.
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      query.includes("display-mode: standalone")
        ? { matches: true, media: query, addEventListener() {}, removeEventListener() {} }
        : real(query);
  });
  await page.goto("/#nutrition-meals");
  const bar = page.locator(".app-bar");
  await expect(bar).toBeVisible();
  await expect(page.locator(".wordmark")).toBeHidden();
  await expect(bar.locator(".app-title")).toHaveText("Daily Meals");
  await expect(bar.locator(".app-eyebrow")).toHaveText("Nutrition");
  await expect(bar.locator(".app-up")).toHaveAttribute("href", "#nutrition");
  await expect(bar.locator(".app-up")).toHaveAttribute("aria-label", "Back to Nutrition");

  // A destination has no level above it, so the brand replaces the arrow.
  await page.goto("/#benchmarks");
  await expect(bar.locator(".app-title")).toHaveText("Benchmarks");
  await expect(bar.locator(".app-up")).toBeHidden();
  await expect(bar.locator(".app-brand")).toBeVisible();
});

test("wall sits carry the isometric protocol, sources and a ledger claim", async ({ page }) => {
  await page.goto("/#isometric");
  const section = page.locator("#movement-strength #isometric");
  await expect(section.getByRole("heading", { name: /Wall sits/ })).toBeVisible();
  await expect(section.locator(".panel.guide h3")).toHaveText(["The protocol", "Do it safely"]);
  await expect(section).toContainText("never hold your breath");
  await expect(section.locator(".priority-links a")).toHaveCount(2);

  // The claim and the ranked action point at the section.
  await expect(page.locator("#claim-isometric")).toHaveAttribute("data-verdict", "yes");
  await expect(page.locator('.decision-row a[href="#isometric-title"]')).toHaveCount(1);
});

test("every guide page links to the page before and after it", async ({ page }) => {
  await page.goto("/#nutrition");
  await expect(page.locator("#nutrition .pager-prev")).toHaveCount(0);
  await expect(page.locator("#nutrition .pager-next")).toHaveAttribute("href", "#nutrition-meals");
  await expect(page.locator("#nutrition .pager-next")).toContainText("Daily Meals & Eating Out");

  await page.goto("/#nutrition-meals");
  await expect(page.locator("#nutrition-meals .pager-prev")).toHaveAttribute("href", "#nutrition");
  await expect(page.locator("#nutrition-meals .pager-next")).toHaveAttribute(
    "href",
    "#nutrition-labels",
  );

  await page.goto("/#protection-safety");
  await expect(page.locator("#protection-safety .pager-prev")).toHaveAttribute(
    "href",
    "#protection-skin",
  );
  await expect(page.locator("#protection-safety .pager-next")).toHaveCount(0);
  await expect(page.locator(".chapter-pager")).toHaveCount(20);
});

test("the contents sheet reaches every section without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#nutrition-meals");
  const sheet = page.locator("dialog.chapter-sheet");
  const button = page.getByRole("button", { name: /Contents/ });

  await button.click();
  await expect(sheet).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(sheet.locator(".book-chapters a")).toHaveCount(bookSections.length);
  await expect(sheet.locator('.book-chapters a[aria-current="location"]')).toHaveCount(1);
  await expect(sheet.locator('a[href="#nutrition-meals"]')).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");

  // With no hash at all, the sheet marks the section in view rather than none.
  await page.goto("/");
  await button.click();
  await expect(sheet.locator('.book-chapters a[aria-current="location"]')).toHaveCount(1);
  await expect(sheet.locator('a[href="#benchmarks"]')).toHaveAttribute("aria-current", "location");
  await page.keyboard.press("Escape");

  await button.click();
  await sheet.locator(".chapter-group-title", { hasText: "Nutrition" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    section(page, "nutrition").getByRole("heading", {
      level: 2,
      name: "Nutrition",
    }),
  ).toBeVisible();

  await button.click();
  await sheet.getByRole("link", { name: "Environment & Travel/Shift Recovery" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    section(page, "sleep-environment").getByRole("heading", {
      level: 2,
      name: "Environment & Travel/Shift Recovery",
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

test("the guide keeps the five pillar hubs and daily rhythm map", async ({ page }) => {
  await page.goto("/#guide");
  await expect(
    page.getByRole("heading", { name: "Five things you can control today" }),
  ).toBeVisible();
  await expect(page.locator("#guide .pillar-card")).toHaveCount(5);
  await expect(page.getByRole("heading", { name: "The Daily Rhythm & Synergy Map" })).toBeVisible();
  await expect(page.locator("#guide .rhythm-map li")).toHaveCount(7);
  await expect(page.locator("#guide .rhythm-part")).toHaveCount(3);
  await expect(page.locator("#rhythm-morning")).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we are not chasing" })).toBeVisible();
  await expect(page.getByText("Taurine, NMN and NAD+ boosters")).toBeVisible();
});

test("the five pillars link into their sections and the pillar index follows", async ({ page }) => {
  // Below the rail breakpoint the in-pillar row is the sibling switcher.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#guide");
  const grid = page.locator("#guide .pillar-grid");
  await expect(grid.locator(".pillar-card")).toHaveCount(5);
  await grid.getByRole("link", { name: "Open the pillar" }).nth(1).click();
  await expect(
    section(page, "movement").getByRole("heading", {
      level: 2,
      name: "Movement",
    }),
  ).toBeVisible();
  await expect(page.locator('.site-nav a[aria-current="page"] span')).toHaveText("Guide");

  const hubIndex = page.locator("#movement .subpillar-nav");
  await expect(hubIndex.getByRole("link")).toHaveCount(4);
  await expect(hubIndex.getByRole("link", { name: "Movement", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator("#movement .pillar-hub-grid .pillar-card")).toHaveCount(3);

  await hubIndex.getByRole("link", { name: "Cardio", exact: true }).click();
  await expect(
    section(page, "movement-cardio").getByRole("heading", {
      level: 2,
      name: "Walking & Cardio Fitness",
    }),
  ).toBeVisible();
  const subIndex = page.locator("#movement-cardio .subpillar-nav");
  await expect(subIndex.getByRole("link")).toHaveCount(4);
  await expect(subIndex.getByRole("link", { name: "Cardio", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(subIndex.getByRole("link", { name: "Movement", exact: true })).toHaveAttribute(
    "href",
    "#movement",
  );
});

test("pillar index never repeats the global Overview label", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#biomarkers");
  const hubIndex = page.locator("#biomarkers .subpillar-nav");
  await expect(hubIndex).toBeVisible();
  await expect(hubIndex.getByText("Overview", { exact: true })).toHaveCount(0);
  await expect(hubIndex.getByRole("link")).toHaveCount(4);
  await expect(hubIndex.getByRole("link", { name: "Biomarkers", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.goto("/#biomarkers-lipids");
  const subIndex = page.locator("#biomarkers-lipids .subpillar-nav");
  await expect(subIndex.getByText("In this pillar")).toBeVisible();
  await expect(subIndex.getByRole("link")).toHaveCount(4);
  await expect(subIndex.getByRole("link", { name: "Biomarkers", exact: true })).toHaveAttribute(
    "href",
    "#biomarkers",
  );
  await expect(subIndex.getByRole("link", { name: "Lipids", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("movement tiers, cardio and bone guidance render honestly", async ({ page }) => {
  await page.goto("/#calisthenics");
  await expect(page.getByRole("heading", { name: "All-ages home calisthenics" })).toBeInViewport();
  await expect(page.locator(".tier-grid .tier-move")).toHaveCount(5);
  await expect(page.locator(".tier-grid .tier-cell")).toHaveCount(15);

  await page.goto("/#vo2");
  await expect(page.getByRole("heading", { name: "Hitting VO₂ max honestly" })).toBeVisible();
  await expect(page.locator("#movement-cardio .synergy-strip")).toHaveCount(0);

  await page.goto("/#movement-bones");
  await expect(page.getByRole("heading", { name: /Bone management/ })).toBeVisible();
  await expect(page.locator("#movement-bones .synergy-strip")).toHaveCount(1);
});

test("sleep evidence tiers and the environment playbook render", async ({ page }) => {
  await page.goto("/#supplements");
  await expect(
    page.getByRole("heading", {
      name: "Sleep supplements: what the evidence says",
    }),
  ).toBeInViewport();
  await expect(page.getByText("Unproven / Skip").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Taurine", exact: true })).toBeVisible();

  await page.goto("/#sleep-environment");
  await expect(
    page.getByRole("heading", {
      name: "Heat, light and noise: build the room first",
    }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /Jet lag/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Night shifts/ })).toBeVisible();
  await expect(page.locator("#sleep-environment .synergy-strip")).toHaveCount(1);
  await expect(page.getByRole("link", { name: /CDC Yellow Book 2026/ }).first()).toBeVisible();
});

test("the label audit keeps the worked example and yogurt picks", async ({ page }) => {
  await page.goto("/#nutrition-labels");
  const label = page.getByRole("group", { name: "Example nutrition panel" });
  await expect(label.getByText("Total sugars")).toBeVisible();
  await expect(label.getByText("8 g", { exact: true })).toBeVisible();
  await expect(page.getByText("40 g sugar", { exact: true })).toBeVisible();
  await expect(page.getByText("Whole 500 mL bottle")).toBeVisible();
  await expect(page.getByRole("heading", { name: "The 10-second yogurt audit" })).toBeVisible();
  await expect(page.getByText("Emmi Swiss Premium Greek Style", { exact: false })).toBeVisible();
  const filter = page.getByLabel("Find a yogurt or product");
  await page.locator("#nutrition-labels[data-module-ready]").waitFor({ state: "attached" });
  await filter.fill("Chobani Greek Yogurt Plain");
  await expect(page.locator("#nutrition-labels [data-filter-status]")).toContainText(
    "Showing 1 of 6",
  );
  await filter.fill("zzzz");
  await expect(page.locator("#nutrition-labels [data-filter-status]")).toContainText(
    "No yogurt pick matches",
  );
});

test("the supplement timing filter loads with its own section", async ({ page }) => {
  await page.goto("/#nutrition-supplements");
  await page.locator("#nutrition-supplements[data-module-ready]").waitFor({ state: "attached" });
  const filter = page.getByLabel("Find a supplement");
  await filter.fill("creatine");
  await expect(page.locator("#nutrition-supplements [data-filter-status]")).toContainText(
    "Showing",
  );
  await filter.fill("zzzz");
  await expect(page.locator("#nutrition-supplements [data-filter-status]")).toContainText(
    "No supplement matches",
  );
});

test("illness recovery guidance renders ORS advice and red flags", async ({ page }) => {
  await page.goto("/#illness-recovery");
  await expect(
    page.getByRole("heading", {
      name: "Illness prevention and sick-day recovery",
    }),
  ).toBeInViewport();
  const section = page.locator("#illness-recovery");
  await expect(section.getByText("Oral Rehydration Salts (ORS) are first-line.")).toBeVisible();
  await expect(section.getByText("Sick-day hydration and stomach bugs")).toBeVisible();
  await expect(section.locator(".verdict-badge.verdict-unproven")).toHaveText("Unproven / Skip");
  const safety = page.getByRole("complementary", {
    name: "When to see a doctor",
  });
  await expect(safety).toBeVisible();
  await expect(safety.getByRole("heading", { name: "When to see a GP or A&E" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

test("food and packaging safety links to its next action", async ({ page }) => {
  await page.goto("/#protection-safety");
  await expect(page.getByRole("heading", { name: "Safe food handling at home" })).toBeVisible();
  await expect(
    page.getByText(/Discard cooked food left at room temperature for more than two\s+hours/),
  ).toBeVisible();
  await page.getByRole("link", { name: "Choose a reheating container" }).click();
  await expect(
    page.getByRole("heading", { name: "Match the container to the heat" }),
  ).toBeInViewport();
  await expect(page.getByRole("heading", { name: /Microplastics/ })).toBeVisible();
  await page
    .locator("#protection-safety")
    .getByRole("navigation", { name: "On this page" })
    .getByRole("link", { name: "Allergens & packaging" })
    .click();
  await expect(page.getByText("Suspect a severe allergic reaction?")).toBeInViewport();
  await expect(
    page.locator("#protection-safety").getByRole("link", { name: "995", exact: true }),
  ).toHaveAttribute("href", "tel:995");
});

test("lipid and supplement beats render their content and infographics", async ({ page }) => {
  await page.goto("/#cholesterol-apob");
  await expect(page.getByRole("heading", { name: "LDL-C first, ApoB to refine" })).toBeInViewport();
  const swapFigure = page.locator("#cholesterol-apob .infographic-card img").first();
  await expect(swapFigure).toBeVisible();
  expect(
    await swapFigure.evaluate((img) =>
      img.decode().then(() => [img.naturalWidth, img.naturalHeight]),
    ),
  ).toEqual([680, 300]);

  await page.goto("/#cholesterol-supplements");
  await expect(
    page.getByRole("heading", {
      name: "Cholesterol supplements: worth it vs. skip",
    }),
  ).toBeInViewport();
  const scorecard = page.locator("#cholesterol-supplements .infographic-card img");
  await expect(scorecard).toBeVisible();
  expect(
    await scorecard.evaluate((img) =>
      img.decode().then(() => [img.naturalWidth, img.naturalHeight]),
    ),
  ).toEqual([620, 372]);
  await expect(page.getByText("Safety and statins", { exact: true })).toBeVisible();
});

test("the book is one document with hash-only internal links", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("[data-book-section]")).toHaveCount(bookSections.length);
  await expect(page.locator(".story-rail")).toHaveCount(0);
  // One pager per guide page, in document order.
  expect(await page.locator(".chapter-pager").count()).toBe(20);
  const internal = await page.evaluate(() =>
    [...document.querySelectorAll("a[href]")]
      .map((a) => a.getAttribute("href"))
      .filter((href) => !/^(?:https?:|tel:|mailto:|#)/.test(href)),
  );
  expect(internal).toEqual([]);
  const anchors = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="#"]')]
      .map((a) => a.getAttribute("href").slice(1))
      .filter(Boolean),
  );
  // One round trip for every anchor: a check per id made this test the
  // slowest in the file and widened its window for a stray layout change.
  const missing = await page.evaluate(
    (ids) => ids.filter((id) => !document.getElementById(id)),
    anchors,
  );
  expect(missing).toEqual([]);

  const external = await page.evaluate(
    () =>
      [...document.querySelectorAll('a[href^="http"]')].filter((a) => a.target !== "_blank").length,
  );
  expect(external).toBe(0);

  // A deep link that is not one of the sticky tabs still lands below the row.
  await page.goto("/#cholesterol-apob-title");
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const target = document.getElementById("cholesterol-apob-title");
          const nav = target.closest(".book-section").querySelector(".section-nav");
          return Math.round(
            target.getBoundingClientRect().top - nav.getBoundingClientRect().bottom,
          );
        }),
      { timeout: 5_000 },
    )
    .toBeGreaterThanOrEqual(0);
});

test("results keep report units and allow download of retired records", async ({ page }) => {
  await page.goto("/#biomarkers-tracker");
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
    localStorage.setItem("macro-longevity-checklist-v1", '{"completed":["oats"]}');
    localStorage.setItem("unrelated", "leave this out");
  });
  await page.reload();
  await ready(page);
  const ldl = page.getByLabel("LDL cholesterol", { exact: true });
  const lpa = page.getByLabel("Lipoprotein(a) (Lp(a))", { exact: true });
  const lpaUnit = page.getByLabel("Lipoprotein(a) (Lp(a)) report unit");
  const bp = page.getByLabel("Blood pressure", { exact: true });
  const save = page.getByRole("button", { name: "Save results" });
  await expect(ldl).toHaveValue("102");
  await expect(page.getByLabel("LDL cholesterol report unit")).toHaveValue("mg/dL");
  await expect(lpaUnit).toHaveValue("mg/dL");
  await bp.fill("recheck");
  await save.click();
  await expect(bp).toBeFocused();
  await expect(bp).toHaveAttribute("aria-invalid", "true");
  await bp.fill("122/78");
  await page.getByLabel("Apolipoprotein B (ApoB)", { exact: true }).fill("<0.5");
  await lpaUnit.selectOption("nmol/L");
  await expect(lpa).toHaveValue("30");
  await save.click();
  await expect(page.getByText("Results saved on this device.")).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("sg-health-baseline-v1")).units.lpa),
  ).toBe("nmol/L");
  await page.reload();
  await ready(page);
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
  expect(records["macro-longevity-checklist-v1"]).toBe('{"completed":["oats"]}');
  expect(records).not.toHaveProperty("unrelated");

  const [healthDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download health results" }).click(),
  ]);
  expect(healthDownload.suggestedFilename()).toBe("macro-longevity-health-results.json");
  const health = JSON.parse(await readFile(await healthDownload.path(), "utf8"));
  expect(health.records).toEqual({
    "sg-health-baseline-v1": records["sg-health-baseline-v1"],
  });
});

test("a stale tab cannot overwrite a newer reading and keeps its draft", async ({
  page,
  context,
}) => {
  const url = "/#biomarkers-tracker";
  await page.goto(url);
  await ready(page);
  const reading = page.getByLabel("HbA1c", { exact: true });
  const save = page.getByRole("button", { name: "Save results" });
  await reading.fill("5.7");
  await save.click();
  await expect(page.getByText("Results saved on this device.")).toBeVisible();
  const newer = await context.newPage();
  await newer.goto(url);
  await ready(newer);
  await reading.fill("5.8");
  await newer.getByLabel("HbA1c", { exact: true }).fill("6.1");
  await newer.getByRole("button", { name: "Save results" }).click();
  await expect(newer.getByText("Results saved on this device.")).toBeVisible();
  await save.click();
  await expect(page.getByText(/A result changed in another tab/)).toBeVisible();
  await expect(reading).toHaveValue("5.8");
  await newer.reload();
  await ready(newer);
  await expect(newer.getByLabel("HbA1c", { exact: true })).toHaveValue("6.1");
});

test("clearing saved data starts on the safe choice and can be undone", async ({ page }) => {
  await page.goto("/#biomarkers-tracker");
  await page.evaluate(() =>
    localStorage.setItem(
      "sg-health-baseline-v1",
      JSON.stringify({ values: { glucose: "5.2" }, units: { glucose: "mmol/L" } }),
    ),
  );
  await page.reload();
  await ready(page);

  const glucose = page.locator("#result-glucose");
  await expect(glucose).toHaveValue("5.2");

  await page.getByRole("button", { name: "Clear saved data" }).click();
  await expect(page.getByRole("button", { name: "Keep my data" })).toBeFocused();
  await page.getByRole("button", { name: "Yes, clear my data" }).click();

  const undo = page.getByRole("button", { name: "Undo clear" });
  await expect(undo).toBeVisible();
  await expect(glucose).toHaveValue("");

  await undo.click();
  await expect(page.locator("#result-glucose")).toHaveValue("5.2");
});

test("dated HbA1c entries retain dates and report units across reloads", async ({ page }) => {
  await page.goto("/#hba1c-history");
  await ready(page);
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
    await page.getByLabel("Unit on the report", { exact: true }).selectOption(unit);
    await page.getByRole("button", { name: "Save dated HbA1c result" }).click();
    await expect(log.getByText("Dated HbA1c result saved.")).toBeVisible();
  }
  await page.reload();
  await ready(page);
  await expect(log.getByRole("listitem")).toHaveText([
    "2026-11-10 · 42 mmol/mol",
    "2026-09-01 · 5,8 %",
    "2026-08-10 · 5.7 %",
    "2026-08-01 · 6.0 %",
    "2026-08-01 · 42 mmol/mol",
  ]);
  await expect(charts).toBeVisible();
  const figures = log.locator(".history-chart");
  await expect(figures.locator("figcaption")).toHaveText(["HbA1c (mmol/mol)", "HbA1c (%)"]);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download health results" }).click(),
  ]);
  const { records } = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(JSON.parse(records["macro-longevity-a1c-history-v1"])).toHaveLength(5);
});

test("a unit mismatch gets a non-blocking one-tap switch", async ({ page }) => {
  await page.goto("/#biomarkers-tracker");
  await ready(page);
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
  await expect(page.getByRole("checkbox", { name: /confirmed this unit/ })).toHaveCount(0);

  await page.reload();
  await ready(page);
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
  await page.goto("/#biomarkers-tracker");
  await ready(page);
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
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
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

test("the sticky section tabs clear a wrapped header on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/#nutrition-meals");
  await page.evaluate(async () => {
    document.documentElement.style.fontSize = "200%";
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#nutrition-meals");
  await page.evaluate(async () => {
    document.documentElement.style.fontSize = "200%";
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.evaluate(() => {
    // Scroll past the row's natural position so it is genuinely stuck, not
    // merely sitting at the top of its containing block.
    const nav = document.querySelector("#nutrition-meals .section-nav");
    window.scrollTo(0, nav.getBoundingClientRect().top + scrollY + 200);
  });
  const settled = () =>
    page.evaluate(() => {
      const nav = document.querySelector("#nutrition-meals .section-nav");
      return {
        navTop: nav.getBoundingClientRect().top,
        headerBottom: document.querySelector(".site-header").getBoundingClientRect().bottom,
        navPosition: getComputedStyle(nav).position,
      };
    });
  await expect.poll(async () => (await settled()).navPosition, { timeout: 5_000 }).toBe("sticky");
  const { navTop, headerBottom, navPosition } = await settled();
  expect(navPosition).toBe("sticky");
  expect(navTop).toBeGreaterThanOrEqual(headerBottom - 0.5);
  expect(navTop).toBeLessThanOrEqual(headerBottom + 1);
});

test("ranked decisions are scored, graded and explained", async ({ page }) => {
  await page.goto("/#guide");
  const rows = page.locator(".decision-row");
  await expect(rows).toHaveCount(DECISIONS);
  await expect(page.locator(".decision-method")).toBeVisible();

  const first = rows.first();
  await expect(first.locator(".verdict-badge")).toBeVisible();
  await expect(first.locator(".decision-meta")).toContainText("Effect");
  expect(await first.locator(".decision-sources a").count()).toBeGreaterThan(0);

  await first.locator("summary").click();
  await expect(first.locator("details")).toHaveAttribute("open", "");
});

test("the Evidence Atlas filters, sorts and opens its sources", async ({ page }) => {
  await page.goto("/#evidence");
  const rows = page.locator(".atlas-claim");
  await expect(rows).toHaveCount(CLAIMS);
  await page.locator("#evidence[data-module-ready]").waitFor({ state: "attached" });
  await expect(page.locator(".atlas-matrix svg")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Every claim" })).toBeVisible();

  await page.getByRole("button", { name: "Sleep", exact: true }).click();
  await expect(page.locator(".atlas-claim:visible")).toHaveCount(2);
  await expect(page.locator("[data-atlas-count]")).toHaveText(`2 of ${CLAIMS} claims`);

  await page.locator("[data-atlas-search]").fill("insomnia");
  await expect(page.locator(".atlas-claim:visible")).toHaveCount(1);
  await expect(page.locator(".atlas-claim:visible")).toContainText("CBT-I");

  await page.getByRole("button", { name: "All pillars" }).click();
  await page.locator("[data-atlas-search]").fill("");
  await expect(page.locator(".atlas-claim:visible")).toHaveCount(CLAIMS);

  await page.locator("[data-atlas-sort]").selectOption("certainty");
  const first = page.locator(".atlas-claim:visible").first();
  expect(await first.getAttribute("data-certainty")).toBe("5");
  await first.locator("summary").click();
  await expect(first.locator(".atlas-sources a").first()).toBeVisible();
  await expect(page).toHaveURL(/sort=certainty/);

  await page.locator("[data-atlas-search]").fill("xyznomatch");
  await expect(page.locator("[data-atlas-empty]")).toBeVisible();
  await page.locator("[data-atlas-reset]").click();
  await expect(page.locator("[data-atlas-empty]")).toBeHidden();
  await expect(page.locator("[data-atlas-count]")).toHaveText(`${CLAIMS} claims`);
  await expect(page).not.toHaveURL(/q=/);
});

test("the Evidence Atlas is readable without JavaScript", async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: testInfo.project.use.baseURL,
  });
  const page = await context.newPage();
  await page.goto("/#evidence");
  await expect(page.locator(".atlas-claim")).toHaveCount(CLAIMS);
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

  await input.fill("blood pressure");
  await expect(
    page
      .locator(".palette-option", {
        hasText: "Know your blood pressure",
      })
      .first(),
  ).toBeVisible();

  await input.fill("zzzzzz");
  await expect(page.locator(".palette-empty")).toBeVisible();
  await expect(input).toHaveAttribute("aria-expanded", "false");
  expect(await input.getAttribute("aria-activedescendant")).toBeNull();

  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.palette")).not.toBeVisible();
});
