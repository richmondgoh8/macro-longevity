// Zero-dependency chrome synchroniser.
// Replaces the marked blocks in every page with navigation, sub-navigation,
// the chapter sheet and the pager, using paths relative to each page.
// Deployed output stays plain static HTML.

import { readFileSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
import { navItems, pages, pillars, standalonePages } from "./site-map.mjs";

const ICONS = {
  overview:
    '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Zm6 11v-7h6v7" />',
  nutrition:
    '<path d="M3 13h18a9 9 0 0 1-18 0Zm4-3c0-3 3-3 4-6m1 6c0-3 3-3 4-6m-7 18h6" />',
  movement: '<path d="M2 12h5l3-7 4 14 3-7h5" />',
  sleep:
    '<path d="M20 15a8 8 0 1 1-11-11 9 9 0 0 0 11 11Zm-3-11v4m-2-2h4" />',
  biomarkers:
    '<path d="M20.8 8.8c0 5.4-8.8 11-8.8 11S3.2 14.2 3.2 8.8A4.6 4.6 0 0 1 12 6.2a4.6 4.6 0 0 1 8.8 2.6Z" />',
  protection:
    '<path d="m12 3 7 3v5c0 4-3 7-7 10-4-3-7-6-7-10V6Zm-3 9 2 2 4-4" />',
  chapters: '<path d="M4 6h16M4 12h16M4 18h16" />',
};

const rootDir = (route) => posix.dirname(route);
const depth = (route) => (rootDir(route) === "." ? 0 : rootDir(route).split("/").length);
const prefixFor = (route) => "../".repeat(depth(route));
const hrefFrom = (route, target) => posix.relative(rootDir(route), target) || target;
const esc = (value) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function nav(route, page) {
  const chaptersActive = page.pillar && ["sleep", "protection"].includes(page.pillar);
  const items = navItems
    .map(({ label, route: target, key }) => {
      const current =
        page.kind !== "atlas" && key === (page.pillar ?? "overview")
          ? ' aria-current="page"'
          : "";
      const klass = key === "overview" ? ' class="nav-overview"' : "";
      return `        <li${klass}>
          <a href="${hrefFrom(route, target)}"${current}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[key]}</svg><span>${label}</span></a>
        </li>`;
    })
    .join("\n");
  return `<nav class="site-nav" aria-label="Primary">
      <ul>
${items}
        <li class="nav-chapters${chaptersActive ? " is-active" : ""}">
          <button type="button" data-chapters aria-expanded="false" aria-controls="chapter-sheet">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS.chapters}</svg><span>Chapters</span>
          </button>
        </li>
      </ul>
    </nav>`;
}

function subnav(page) {
  if (!page.pillar || !page.sub) return "";
  const pillar = pillars.find(({ id }) => id === page.pillar);
  const items = pillar.subs
    .map(
      (sub) =>
        `        <a href="${sub.id}.html"${page.sub === sub.id ? ' aria-current="page"' : ""}>${sub.label}</a>`,
    )
    .join("\n");
  return `<nav class="subpillar-nav" aria-label="${pillar.label} pages">
        <a class="subpillar-back" href="index.html">← ${pillar.label} overview</a>
${items}
    </nav>`;
}

function sheet(route) {
  const groups = pillars
    .map((pillar, index) => {
      const hub = `pages/${pillar.id}/index.html`;
      const hubCurrent = route === hub ? ' aria-current="location"' : "";
      const subs = pillar.subs
        .map((sub) => {
          const target = `pages/${pillar.id}/${sub.id}.html`;
          const current = route === target ? ' aria-current="location"' : "";
          return `            <li><a href="${hrefFrom(route, target)}"${current}>${esc(sub.title)}</a></li>`;
        })
        .join("\n");
      return `        <section class="chapter-group">
          <a class="chapter-group-title" href="${hrefFrom(route, hub)}"${hubCurrent}><span class="chapter-num">${String(index + 1).padStart(2, "0")}</span>${esc(pillar.label)}</a>
          <ol class="chapter-sublist">
${subs}
          </ol>
        </section>`;
    })
    .join("\n");
  const atlas = standalonePages[0];
  const atlasCurrent = route === atlas.route ? ' aria-current="location"' : "";
  return `<template id="chapter-sheet-chapters">
      <div class="book-chapters" role="navigation" aria-label="Pillars and evidence">
        <a class="chapter-atlas" href="${hrefFrom(route, atlas.route)}"${atlasCurrent}><span class="chapter-num">Atlas</span>${esc(atlas.title)}</a>
        <p class="book-chapters-title">Pillars</p>
        <div class="chapter-tree">
${groups}
        </div>
      </div>
    </template>`;
}

function pager(route) {
  const index = pages.findIndex((page) => page.route === route);
  const previous = pages[index - 1];
  const next = pages[index + 1];
  // Reference pages sit in the reading order but not in the numbered sequence,
  // so adding the Atlas never renumbers the five pillars.
  const numbered = pages.filter((page) => page.kind !== "atlas");
  const link = (page, direction) => {
    if (!page) return "";
    const label =
      page.kind === "atlas"
        ? page.title
        : `${String(numbered.indexOf(page) + 1).padStart(2, "0")} · ${page.title}`;
    const arrow = direction === "prev" ? "←" : "";
    const arrowEnd = direction === "next" ? "→" : "";
    return `        <a class="pager-link pager-${direction}" rel="${direction}" href="${hrefFrom(route, page.route)}">
          <span class="pager-label">${arrow}${arrow ? " " : ""}${esc(label)}${arrowEnd ? ` ${arrowEnd}` : ""}</span>
          <span class="pager-teaser">${esc(page.teaser)}</span>
        </a>`;
  };
  return `<footer class="chapter-pager">
${[link(previous, "prev"), link(next, "next")].filter(Boolean).join("\n")}
      </footer>`;
}

const blocks = {
  nav,
  subnav: (route, page) => subnav(page),
  sheet: (route) => sheet(route),
  footer: (route) => pager(route),
};

let changed = 0;
for (const page of pages) {
  const file = page.route;
  let html = readFileSync(file, "utf8");
  for (const [name, build] of Object.entries(blocks)) {
    const pattern = new RegExp(
      `<!-- @chrome:${name} -->[\\s\\S]*?<!-- /@chrome:${name} -->`,
    );
    if (!pattern.test(html)) {
      throw new Error(`${file}: missing @chrome:${name} marker`);
    }
    const replacement = `<!-- @chrome:${name} -->\n${build(file, page)}\n    <!-- /@chrome:${name} -->`;
    html = html.replace(pattern, replacement);
  }
  const previous = readFileSync(file, "utf8");
  if (html !== previous) {
    writeFileSync(file, html);
    changed += 1;
  }
}

console.log(`Chrome synchronised across ${pages.length} pages (${changed} updated).`);
