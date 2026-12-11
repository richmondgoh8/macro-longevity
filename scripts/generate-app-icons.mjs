// Reproduce the install assets from the brand SVG, without a new design dependency.
// Run `npm run icons` after changing favicon.svg, icons/mark.svg or icons/monochrome.svg.
import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const brand = await readFile(new URL("favicon.svg", root), "utf8");
const mark = await readFile(new URL("icons/mark.svg", root), "utf8");
const monochrome = await readFile(new URL("icons/monochrome.svg", root), "utf8");
const output = new URL("../icons/", import.meta.url);
await mkdir(output, { recursive: true });

const INK = "#0b1210";
const PAPER = "#f3f5f4";

const browser = await chromium.launch({ channel: "chromium" });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  // Every asset is the same renderer: a background fill, then the SVG centred
  // and scaled. `scale` shrinks the artwork without moving the ground, which is
  // how the maskable safe circle and the launch screens are produced.
  const render = async ({ svg, width, height = width, name, background, scale = 1 }) => {
    await page.setViewportSize({ width, height });
    await page.setContent(
      "<style>html,body{margin:0;background:transparent}canvas{display:block}</style><canvas></canvas>",
    );
    await page.evaluate(
      async ({ svg, width, height, background, scale }) => {
        const canvas = document.querySelector("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (background) {
          context.fillStyle = background;
          context.fillRect(0, 0, width, height);
        }
        const image = new Image();
        image.src = `data:image/svg+xml;base64,${btoa(svg)}`;
        await image.decode();
        const side = Math.min(width, height) * scale;
        context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side);
      },
      { svg, width, height, background, scale },
    );
    await page.locator("canvas").screenshot({
      path: new URL(name, output).pathname,
      omitBackground: !background,
    });
  };

  // Standard icons keep the ink tile.
  await render({ svg: brand, width: 192, background: INK, name: "app-192.png" });
  await render({ svg: brand, width: 512, background: INK, name: "app-512.png" });
  await render({ svg: brand, width: 180, background: INK, name: "apple-touch-icon.png" });

  // Maskable: full-bleed ink, mark pulled inside the 80% safe circle.
  await render({
    svg: brand,
    width: 192,
    background: INK,
    scale: 0.86,
    name: "app-192-maskable.png",
  });
  await render({
    svg: brand,
    width: 512,
    background: INK,
    scale: 0.86,
    name: "app-512-maskable.png",
  });

  // Monochrome badge: one colour, transparent ground.
  await render({ svg: monochrome, width: 192, name: "app-monochrome-192.png" });

  // iOS launch images: the mark alone on the app's paper, matching the theme.
  for (const [width, height, name] of [
    [1170, 2532, "splash-1170x2532.png"],
    [1290, 2796, "splash-1290x2796.png"],
  ]) {
    await render({ svg: mark, width, height, background: PAPER, scale: 0.4, name });
  }
} finally {
  await browser.close();
}
