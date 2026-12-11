// Captures the install-dialog screenshots declared in manifest.json.
// Serve the built book from a throwaway static server, then photograph four
// real screens at the sizes the manifest advertises.
//
// npm run build && npm run screenshots
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = fileURLToPath(new URL("../icons/screenshots/", import.meta.url));
await mkdir(output, { recursive: true });

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
  const file = join(root, path.endsWith("/") ? `${path}index.html` : path);
  try {
    const info = await stat(file);
    if (!info.isFile() || !file.startsWith(root)) throw new Error("missing");
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end("not found");
  }
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ channel: "chromium" });
try {
  for (const [name, viewport, hash] of [
    ["board-wide", { width: 1440, height: 900 }, "#benchmarks"],
    ["atlas-wide", { width: 1440, height: 900 }, "#evidence"],
    ["guide-narrow", { width: 390, height: 844 }, "#guide"],
    ["meals-narrow", { width: 390, height: 844 }, "#nutrition-meals"],
  ]) {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(origin + hash, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    // Let the lazy module for the section in view and the sticky row settle.
    await page.waitForTimeout(900);
    await page.screenshot({ path: join(output, `${name}.png`) });
    await context.close();
    console.log(`captured ${name} ${viewport.width}x${viewport.height}`);
  }
} finally {
  await browser.close();
  server.close();
}
