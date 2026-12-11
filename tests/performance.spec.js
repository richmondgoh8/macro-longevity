import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";

// One document means one cold entry. The enforced budget is the compressed
// critical path: the document, its CSS and eager JS gzipped, plus the fonts and
// any eager image bytes (already compressed). The raw transfer number is
// reported, not enforced, because this test server does not gzip.
const gzipBytes = (file) => gzipSync(readFileSync(file.split("?")[0]), { level: 9 }).length;

function criticalPath() {
  const html = readFileSync("index.html", "utf8");
  const css = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/gu)].map(([, href]) => href);
  const js = [...html.matchAll(/<script[^>]+src="([^"]+)"/gu)].map(([, src]) => src);
  const fonts = [...html.matchAll(/<link[^>]+rel="preload"[^>]+href="([^"]+\.woff2)"/gu)].map(
    ([, href]) => href,
  );
  const eagerImages = [...html.matchAll(/<img\b[^>]*>/gu)]
    .map(([tag]) => tag)
    .filter((tag) => !/loading="lazy"/u.test(tag))
    .map((tag) => tag.match(/\bsrc="([^"]+)"/u)?.[1])
    .filter(Boolean);

  const text = [gzipBytes("index.html"), ...css.map(gzipBytes), ...js.map(gzipBytes)].reduce(
    (sum, bytes) => sum + bytes,
    0,
  );
  const binary = [...fonts, ...eagerImages].reduce(
    (sum, file) => sum + readFileSync(file.split("?")[0]).length,
    0,
  );
  return { text, binary, total: text + binary, css: css.length, js: js.length };
}

test("the book stays lean and avoids layout shift", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop Chromium payload budget");

  const path = criticalPath();
  expect(path.total, "compressed critical path").toBeLessThan(180_000);

  await page.addInitScript(() => {
    window.metrics = { cls: 0 };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if (!entry.hadRecentInput) window.metrics.cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });

  await page.goto("/", { waitUntil: "load" });
  await page.locator("#benchmark-board").first().waitFor({ state: "visible" });
  const metrics = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0];
    const resources = performance.getEntriesByType("resource");
    return {
      ...window.metrics,
      bytes:
        resources.reduce((sum, entry) => sum + entry.transferSize, 0) +
        (navigation?.transferSize ?? 0),
      scripts: resources
        .filter((entry) => new URL(entry.name).pathname.endsWith(".js"))
        .reduce((sum, entry) => sum + entry.decodedBodySize, 0),
    };
  });

  expect(metrics.cls, "cumulative layout shift").toBeLessThanOrEqual(0.1);
  // 24 KB ceiling: theme bootstrap, service-worker glue, section navigation
  // (the installed app's bar and the one-history-entry-per-sheet behaviour
  // live there too) and the search loader. The tracker, Atlas and filter
  // modules load with their section, so they cost nothing on entry.
  expect(metrics.scripts, "eager JavaScript").toBeLessThan(24_000);
  expect(metrics.bytes, "raw transfer (reported)").toBeLessThan(700_000);

  await testInfo.attach("book-metrics", {
    body: JSON.stringify({ ...path, ...metrics }, null, 2),
    contentType: "application/json",
  });
});
