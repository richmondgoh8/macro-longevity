// Assembles the 23 standalone source pages into the single shipped document.
//
// The site is one page with 23 sections: every internal link is a hash, the
// header carries the three top-level destinations, each section carries its
// own sticky sub-tab row, and the contents sheet lists the whole book. Sources
// stay per page under src/ so content is still editable in isolation; this
// script owns the chrome, the ids and the links.
//
// Legacy URLs are not broken: a redirect stub is written at every old route so
// bookmarks and search results land on the matching section.
//
// npm run book

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { bookSections, byRoute, navItems, pages, pillars } from "./site-map.mjs";

const pillarLabel = (id) => pillars.find((pillar) => pillar.id === id)?.label ?? "";

const SITE = "https://hazelah.me/macro-longevity/";
const read = (file) => readFileSync(file, "utf8");

const TITLE_ID = /<h[12]\b[^>]*\bid="([^"]+)"/;

// The guide reads in document order across the five pillars. Each page gets
// the previous and next page of that line, so a reader never dead-ends.
const readingOrder = pages.filter((page) => page.pillar);

const chapterPager = (page) => {
  const index = readingOrder.indexOf(page);
  if (index < 0) return "";
  const link = (target, direction) =>
    `<a class="pager-link pager-${direction}" href="#${target.section}">
          <span class="pager-label">${escapeAttr(target.title)}</span>
          <span class="pager-teaser">${escapeAttr(target.teaser)}</span>
        </a>`;
  const previous = readingOrder[index - 1];
  const next = readingOrder[index + 1];
  const parts = [previous ? link(previous, "prev") : "", next ? link(next, "next") : ""].filter(
    Boolean,
  );
  if (!parts.length) return "";
  const what = previous && next ? "previous and next page" : next ? "next page" : "previous page";
  return `
      <nav class="chapter-pager" aria-label="${escapeAttr(page.title)}: ${what}">
        ${parts.join("\n        ")}
      </nav>`;
};

// Chrome that used to be generated per page. The book owns it now.
const stripChrome = (html) =>
  html
    .replace(
      /[ \t]*<!-- @chrome:(?:crumb|subnav|sheet|footer) -->[\s\S]*?<!-- \/@chrome:(?:crumb|subnav|sheet|footer) -->\n?/g,
      "",
    )
    .replace(/[ \t]*<aside class="story-rail"[\s\S]*?<\/aside>\n?/g, "");

const mainInner = (html) => html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? "";
const mainClass = (html) =>
  (html.match(/<main\b[^>]*\bclass="([^"]*)"/u)?.[1] ?? "")
    .split(/\s+/u)
    .filter((name) => name && name !== "wrap")
    .join(" ");

const escapeAttr = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

// Relative references inside a page resolve against that page's old route, so
// the source keeps using ordinary relative paths and the book still gets
// root-relative asset URLs and hash links.
const routeFor = (pathname) => {
  let path = pathname.replace(/^\/+/u, "");
  if (path === "") return "index.html";
  if (path.endsWith("/")) path += "index.html";
  return path;
};

const rebase = (reference, base) => {
  const url = new URL(reference, base);
  return `${url.pathname.slice(1)}${url.search}`;
};

function buildSectionBody(page, body, idFor) {
  const base = `https://book.test/${page.route}`;

  // Page titles become section titles; the benchmark board keeps the single h1.
  if (page.section !== "benchmarks") {
    body = body.replace(/<h1\b/gu, "<h2").replace(/<\/h1>/gu, "</h2>");
  }

  body = body.replace(/\bid="([^"]+)"/gu, (_, id) => `id="${idFor(id)}"`);

  body = body.replace(
    /\b(aria-labelledby|aria-describedby|aria-controls|aria-owns|headers|for|list|form)="([^"]+)"/gu,
    (_, attr, value) =>
      `${attr}="${value
        .split(/\s+/u)
        .map((id) => idFor(id))
        .join(" ")}"`,
  );

  // Same-page anchors first: those ids belong to this section.
  body = body.replace(
    /\bhref="#([^"]+)"/gu,
    (_, id) => `href="#${page.ids.has(id) ? idFor(id) : id}"`,
  );

  // Everything else is either an external link, another section, or an asset.
  body = body.replace(/\bhref="([^"]+)"/gu, (whole, reference) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/iu.test(reference)) return whole;
    const url = new URL(reference, base);
    const target = byRoute.get(routeFor(url.pathname));
    if (!target) return `href="${rebase(reference, base)}"`;
    const fragment = url.hash.slice(1);
    if (!fragment) return `href="#${target.section}"`;
    const targetId = target.ids?.has(fragment) ? target.idFor(fragment) : fragment;
    return `href="#${targetId}"`;
  });

  // A citation leaves the book, so it opens beside it instead of replacing it.
  body = body.replace(/<a\b([^>]*\bhref="https?:\/\/[^"]+"[^>]*)>/gu, (whole, attrs) => {
    if (/\btarget=/u.test(attrs)) return whole;
    return `<a${attrs} target="_blank" rel="noopener">`;
  });

  body = body.replace(/\b(src|poster)="([^"]+)"/gu, (whole, attr, reference) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/iu.test(reference)) return whole;
    return `${attr}="${rebase(reference, base)}"`;
  });

  body = body.replace(/\bsrcset="([^"]+)"/gu, (_, value) => {
    const next = value
      .split(",")
      .map((entry) => {
        const [reference, ...descriptor] = entry.trim().split(/\s+/u);
        return [rebase(reference, base), ...descriptor].join(" ");
      })
      .join(", ");
    return `srcset="${next}"`;
  });

  // A pillar keeps its sibling index: the four pages are the pillar level of
  // the book, and the sticky row below is the page's own sections.
  if (page.pillar) {
    const pillar = pillars.find(({ id }) => id === page.pillar);
    const links = [
      { section: pillar.id, label: pillar.label },
      ...pillar.subs.map((sub) => ({
        section: `${pillar.id}-${sub.id}`,
        label: sub.label,
      })),
    ]
      .map(
        (item) =>
          `<a href="#${item.section}"${item.section === page.section ? ' aria-current="page"' : ""}>${item.label}</a>`,
      )
      .join("\n          ");
    body = body.replace(
      /\s*(<nav class="section-nav")/u,
      `
        <nav class="subpillar-nav" aria-label="${pillar.label} pages">
        <p class="subpillar-label">In this pillar</p>
        <div class="subpillar-links">
          ${links}
        </div>
    </nav>
        $1`,
    );
  }

  if (page.pillar) body += chapterPager(page);

  return body;
}

const topLevelNav = () =>
  navItems
    .map(
      ({ label, key }) => `<li>
          <a href="#${key}"${key === "benchmarks" ? ' aria-current="page"' : ""}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${
            {
              benchmarks: '<path d="M4 19V9m5 10V5m5 14v-7m5 7V3" />',
              evidence:
                '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 0 4 23Zm0 0V5.5M8 7h8M8 11h8" />',
              guide:
                '<path d="M4 5a2 2 0 0 1 2-2h5v18H6a2 2 0 0 1-2-2Zm16 0a2 2 0 0 0-2-2h-5v18h5a2 2 0 0 0 2-2Z" />',
            }[key]
          }</svg><span>${label}</span></a>
        </li>`,
    )
    .join("\n        ");

const contentsTree = () => {
  const top = navItems
    .map(({ label, key }) => `<a class="chapter-atlas" href="#${key}">${escapeAttr(label)}</a>`)
    .join("\n        ");

  const tree = pillars
    .map((pillar) => {
      const subs = pillar.subs
        .map((sub) => {
          const page = pages.find(({ section }) => section === `${pillar.id}-${sub.id}`);
          return `<li><a href="#${page.section}">${escapeAttr(page.title)}</a></li>`;
        })
        .join("\n            ");
      return `<section class="chapter-group">
          <a class="chapter-group-title" href="#${pillar.id}"><span class="chapter-num">${String(
            pillars.indexOf(pillar) + 1,
          ).padStart(2, "0")}</span>${escapeAttr(pillar.label)}</a>
          <ol class="chapter-sublist">
            ${subs}
          </ol>
        </section>`;
    })
    .join("\n        ");

  return `${top}
        <p class="book-chapters-title">Pillars</p>
        <div class="chapter-tree">
        ${tree}
        </div>`;
};

const contentsTemplate = () => `<template id="chapter-sheet-chapters">
      <div class="book-chapters" role="navigation" aria-label="Contents">
        ${contentsTree()}
      </div>
    </template>`;

const contentsRail = () => `<nav class="contents-rail" aria-label="Contents">
      <p class="rail-title">Contents</p>
      <div class="book-chapters">
        ${contentsTree()}
      </div>
    </nav>`;

const HEAD = `<!doctype html>
<html lang="en-SG">
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, viewport-fit=cover"
    />
    <meta name="text-scale" content="scale" />
    <meta
      name="description"
      content="A Singapore guide to high-impact habits, preventive care and the health numbers that matter. Benchmarks, the evidence behind every claim, and five pillars of daily action."
    />
    <meta name="theme-color" content="#f3f5f4" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="Macro Longevity" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'self'; form-action 'none'"
    />
    <link rel="canonical" href="${SITE}" />
    <script src="js/theme.js?v=4"></script>
    <link rel="icon" href="favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="icons/apple-touch-icon.png" />
    <link
      rel="apple-touch-startup-image"
      href="icons/splash-1170x2532.png"
      media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
    />
    <link
      rel="apple-touch-startup-image"
      href="icons/splash-1290x2796.png"
      media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
    />
    <link rel="manifest" href="manifest.json" />
    <link
      rel="preload"
      href="fonts/archivo-latin.woff2"
      as="font"
      type="font/woff2"
      crossorigin
    />
    <link
      rel="preload"
      href="fonts/plexmono-400-latin.woff2"
      as="font"
      type="font/woff2"
      crossorigin
    />
    <link rel="stylesheet" href="css/variables.css?v=19" />
    <link rel="stylesheet" href="css/style.css?v=55" />
    <link rel="stylesheet" href="css/guide.css?v=7" />
    <link rel="stylesheet" href="css/atlas.css?v=4" />
    <link rel="stylesheet" href="css/book.css?v=11" />
    <title>Macro Longevity · Singapore preventive health</title>
  </head>`;

const SHELL = (sections, contents, rail) => `${HEAD}
  <body id="top">
    <div class="reading-progress" aria-hidden="true"><span></span></div>
    <a class="skip-link" href="#main">Skip to main content</a>
    <header class="site-header">
      <div class="wrap header-inner">
        <div class="app-bar">
          <a class="app-brand" href="#top" aria-label="Macro Longevity home"
            ><img src="favicon.svg" width="30" height="30" alt=""
          /></a>
          <a class="app-up" href="#guide" hidden aria-label="Up">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5 8 12l7 7" /></svg>
          </a>
          <span class="app-titles">
            <span class="app-eyebrow" hidden></span>
            <span class="app-title">Benchmarks</span>
          </span>
        </div>
        <a class="wordmark" href="#top"
          ><img src="favicon.svg" width="34" height="34" alt="" /><span
            >Macro Longevity</span
          ></a
        >
        <nav class="site-nav" aria-label="Primary">
      <ul>
        ${topLevelNav()}
      </ul>
    </nav>
        <div class="header-tools">
          <button class="header-search" type="button" aria-label="Search">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="11" cy="11" r="6" /><path d="m20 20-4-4" /></svg>
          </button>
          <button
            class="contents-toggle"
            type="button"
            data-chapters
            aria-label="Contents"
            aria-expanded="false"
            aria-controls="chapter-sheet"
          >
            <svg class="contents-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
            <span class="contents-label">Contents</span>
            <span class="contents-chevron" aria-hidden="true">▾</span>
          </button>
          <button
            class="theme-toggle"
            type="button"
            data-theme-toggle
            aria-label="Theme: auto"
          >
            <svg class="theme-icon theme-icon-sun" aria-hidden="true" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" />
            </svg>
            <svg class="theme-icon theme-icon-moon" aria-hidden="true" viewBox="0 0 24 24">
              <path d="M20 15a8 8 0 1 1-11-11 9 9 0 0 0 11 11Z" />
            </svg>
          </button>
        </div>
        <button class="button primary" type="button" data-update-app hidden>Update app</button>
        <span class="visually-hidden" data-update-status role="status"></span>
      </div>
    </header>
    <div class="book-shell wrap">
      ${rail}
      <main id="main" tabindex="-1">
${sections}
      </main>
    </div>
    <dialog class="chapter-sheet" id="chapter-sheet"></dialog>
    ${contents}
    <script src="js/register-sw.js?v=11" defer></script>
    <script type="module" src="js/search.js?v=3"></script>
    <script type="module" src="js/section-nav.js?v=30"></script>
  </body>
</html>
`;

const stub = (page) => {
  const depth = page.route.split("/").length - 1;
  const target = `${"../".repeat(depth)}#${page.section}`;
  return `<!doctype html>
<html lang="en-SG">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Moved · ${escapeAttr(page.title)}</title>
    <link rel="canonical" href="${SITE}#${page.section}" />
    <meta name="robots" content="noindex" />
    <meta http-equiv="refresh" content="0; url=${target}" />
  </head>
  <body>
    <p>${escapeAttr(page.title)} is now part of <a href="${target}">Macro Longevity</a>.</p>
  </body>
</html>
`;
};

export function buildBook() {
  const sources = new Map();
  const classes = new Map();
  const idsBySection = new Map();
  // Shell and section ids are already spoken for; an inner id that matches one
  // is a collision even though it lives in a different page.
  const counts = new Map(
    ["top", "main", "chapter-sheet", "chapter-sheet-title", "chapter-sheet-chapters"]
      .concat(bookSections.map(({ section }) => section))
      .map((id) => [id, 2]),
  );

  for (const page of bookSections) {
    const source = read(page.source);
    const body = stripChrome(mainInner(source));
    sources.set(page.section, body);
    classes.set(page.section, mainClass(source));
    const ids = new Set([...body.matchAll(/\bid="([^"]+)"/gu)].map(([, id]) => id));
    idsBySection.set(page.section, ids);
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const duplicates = new Set([...counts].filter(([, count]) => count > 1).map(([id]) => id));

  for (const page of bookSections) {
    page.ids = idsBySection.get(page.section);
    page.idFor = (id) => (duplicates.has(id) ? `${page.section}--${id}` : id);
  }

  const sections = bookSections.map((page) => {
    const body = buildSectionBody(page, sources.get(page.section), page.idFor);
    const titleId = body.match(TITLE_ID)?.[1];
    const label = titleId
      ? ` aria-labelledby="${titleId}"`
      : ` aria-label="${escapeAttr(page.title)}"`;
    // A section whose behaviour lives in its own module declares it here; the
    // navigation layer imports it when the reader gets close, so first paint
    // carries only the shell.
    const module = {
      "biomarkers-tracker": "js/health-dashboard.js?v=12",
      evidence: "js/atlas.js?v=5",
      "nutrition-labels": "js/filter-list.js?v=3",
      "nutrition-supplements": "js/filter-list.js?v=3",
    }[page.section];
    const modules = module ? ` data-module="${module}"` : "";
    const extra = classes.get(page.section);
    // The installed app's bar shows where the reader is and what one level up
    // means. A pillar index answers to the Guide, a page to its pillar.
    const appUp = page.pillar ? (page.sub ? `#${page.pillar}` : "#guide") : "";
    const appEyebrow = page.pillar ? (page.sub ? pillarLabel(page.pillar) : "Guide") : "";
    const app =
      ` data-app-title="${escapeAttr(page.label)}"` +
      ` data-app-eyebrow="${escapeAttr(appEyebrow)}"` +
      (appUp ? ` data-app-up="${appUp}"` : "");
    return `<section class="book-section${extra ? ` ${extra}` : ""}" id="${page.section}" data-book-section data-nav="${page.navKey}"${modules}${app}${label} tabindex="-1">
${body.trim()}
    </section>`;
  });

  const index = SHELL(sections.join("\n"), contentsTemplate(), contentsRail());
  const stubs = new Map(
    pages.filter(({ route }) => route !== "index.html").map((page) => [page.route, stub(page)]),
  );

  return { index, stubs };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { index, stubs } = buildBook();
  writeFileSync("index.html", index);
  for (const [route, html] of stubs) {
    mkdirSync(dirname(route), { recursive: true });
    writeFileSync(route, html);
  }
  console.log(
    `Wrote index.html (${(index.length / 1024).toFixed(0)} KB, ${bookSections.length} sections) and ${stubs.size} redirect stubs.`,
  );
}
