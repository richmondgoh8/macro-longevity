// The book's navigation layer.
//
// One document, one sticky sub-tab row per section: the row of the section in
// view is the only one that can stick, because each row's containing block ends
// with its section. This module keeps those rows honest (current section,
// horizontal scroll on narrow screens), keeps the header tab in step, measures
// the sticky offset the anchors land under, and loads a section's module the
// first time it comes near the viewport.

const root = document.documentElement;
const header = document.querySelector(".site-header");
const sections = [...document.querySelectorAll("[data-book-section]")];
const topLinks = [...document.querySelectorAll('.site-nav a[href^="#"]')];
const railLinks = [...document.querySelectorAll('.contents-rail a[href^="#"]')];
const rail = railLinks[0]?.closest(".contents-rail");

// The tree is taller than the rail, so keep the current entry in its view.
// Instant, because it runs while the page itself is scrolling.
function revealInRail(link) {
  if (!rail || !link || !rail.clientHeight) return;
  const box = rail.getBoundingClientRect();
  const item = link.getBoundingClientRect();
  const pad = 12;
  if (item.top < box.top + pad) rail.scrollTop -= box.top + pad - item.top;
  else if (item.bottom > box.bottom - pad) rail.scrollTop += item.bottom - (box.bottom - pad);
}

const navs = sections
  .map((section) => ({
    section,
    nav: section.querySelector(":scope > .section-nav, :scope > .page-content > .section-nav"),
  }))
  .filter(({ nav }) => nav);

for (const entry of navs) {
  entry.links = [...entry.nav.querySelectorAll('.section-links a[href^="#"]')]
    .map((link) => ({ link, target: document.getElementById(link.hash.slice(1)) }))
    .filter(({ target }) => target);
  entry.links.sort(
    (a, b) => a.target.getBoundingClientRect().top - b.target.getBoundingClientRect().top,
  );
  const list = entry.nav.querySelector(".section-links");
  if (list && entry.links.length) list.replaceChildren(...entry.links.map(({ link }) => link));
  for (const { target } of entry.links) {
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  }
}

let pad = 0;
let frame;
let current = null;

function mark(list, active) {
  for (const { link } of list) {
    if (link === active) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

const still = matchMedia("(prefers-reduced-motion: reduce)");

// Sheets are places, not popups: one history entry per open dialog, so the
// system back gesture dismisses it before it leaves the page. The procedure is
// installed once and shared by the contents drawer, the palette and the
// install guide.
const sheets = [];
if (HTMLDialogElement.prototype.showModal) {
  const open = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () {
    open.call(this);
    sheets.push(this);
    history.pushState({ sheet: true }, "");
    this.addEventListener(
      "close",
      () => {
        const index = sheets.indexOf(this);
        if (index < 0) return;
        sheets.splice(index, 1);
        if (history.state?.sheet) history.back();
      },
      { once: true },
    );
  };
}

// The installed app's bar names the section in view and offers one step up.
function labelBar(section) {
  const bar = document.querySelector(".app-bar");
  if (!bar || !section) return;
  const eyebrow = section.dataset.appEyebrow ?? "";
  const up = section.dataset.appUp ?? "";
  bar.querySelector(".app-title").textContent = section.dataset.appTitle ?? "";
  const small = bar.querySelector(".app-eyebrow");
  small.textContent = eyebrow;
  small.hidden = !eyebrow;
  const back = bar.querySelector(".app-up");
  const brand = bar.querySelector(".app-brand");
  back.hidden = !up;
  brand.hidden = !!up;
  if (up) {
    back.href = up;
    back.setAttribute("aria-label", eyebrow ? `Back to ${eyebrow}` : "Back");
  }
}

function reveal(list, active) {
  if (!active) return;
  const box = active.parentElement;
  const a = active.getBoundingClientRect();
  const z = box.getBoundingClientRect();
  if (a.left >= z.left && a.right <= z.right) return;
  const left = box.scrollLeft + a.left - z.left - 8;
  if (still.matches) box.scrollLeft = left;
  else box.scrollTo({ left, behavior: "smooth" });
}

function update() {
  frame = undefined;
  const y = scrollY;
  const max = root.scrollHeight - root.clientHeight;
  root.style.setProperty("--read-progress", max > 0 ? Math.min(1, Math.max(0, y / max)) : 0);

  const sectionLine = y + pad + 24;

  for (const entry of navs) {
    // Only a tab whose target lives in this section can be "current" here.
    // The Guide's five pillars are jump links to sibling sections, not a
    // table of contents for the Guide itself.
    const local = entry.links.filter(({ target }) => entry.section.contains(target));
    if (!local.length) {
      mark(entry.links, null);
      continue;
    }
    // An in-section target lands below the sticky row, so the reading line
    // has to clear that row too.
    const line = sectionLine + (entry.navH ?? 0);
    const hit =
      local.findLast(({ target }) => target.getBoundingClientRect().top + y <= line) ?? local[0];
    if (entry.current !== hit.link) {
      entry.current = hit.link;
      reveal(entry.links, hit.link);
    }
    mark(entry.links, hit.link);
  }

  // Before the reader has scrolled, the first section starts just below the
  // reading line; it is still the section in view.
  const section =
    sections.findLast((candidate) => candidate.getBoundingClientRect().top + y <= sectionLine) ??
    sections[0];
  // The header marks the top-level destination (data-nav), while the rail
  // marks the exact section, so the two use different keys.
  const active = section?.id;
  const navKey = section?.dataset.nav;
  if (active && active !== current) {
    current = active;
    labelBar(section);
    for (const link of topLinks) {
      if (link.hash === `#${navKey}`) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    let here = null;
    for (const link of railLinks) {
      if (link.hash === `#${active}`) {
        link.setAttribute("aria-current", "location");
        here = link;
      } else link.removeAttribute("aria-current");
    }
    revealInRail(here);
    measure();
  }
}

// The pointer effects are decoration; load them on the first real pointer
// movement instead of on first paint.
addEventListener("pointermove", () => import("./interactions.js?v=2"), {
  once: true,
  passive: true,
});

const queue = () => (frame ??= requestAnimationFrame(update));

function measure() {
  const headerH =
    header && getComputedStyle(header).position === "sticky" ? header.offsetHeight : 0;
  const sticky = navs
    .map(({ nav }) => nav)
    .find((nav) => {
      if (getComputedStyle(nav).position !== "sticky") return false;
      const box = nav.getBoundingClientRect();
      return box.bottom > headerH && box.top < innerHeight;
    });
  root.style.setProperty("--header-h", `${headerH}px`);
  // A section lands just under the header. Anchors inside a section land
  // below that section's own sticky tab row, which only sticks once the
  // reader is past the section's intro.
  root.style.setProperty("--sticky-top", `${headerH + 12}px`);
  for (const entry of navs) {
    entry.navH = getComputedStyle(entry.nav).position === "sticky" ? entry.nav.offsetHeight : 0;
    entry.section.style.setProperty("--section-nav-h", `${entry.navH}px`);
  }
  pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
  queue();
}

function align() {
  const id = location.hash.slice(1);
  if (!id) return;
  const target = document.getElementById(id);
  if (!target) return;
  // A deep link must not smooth-scroll through 18,000 pixels of book, and it
  // must land instantly so the settle pass below can correct it.
  root.style.scrollBehavior = "auto";
  target.scrollIntoView({ block: "start", behavior: "instant" });
  root.style.scrollBehavior = "";
}

if (sections.length) {
  measure();
  queue();
  align();

  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", measure);
  addEventListener("hashchange", queue);

  // Fonts and lazy images move the target after the first scroll. Re-align
  // until the reader takes over, then leave them alone.
  let taken = false;
  const stop = () => {
    taken = true;
  };
  for (const type of ["wheel", "touchstart", "keydown"])
    addEventListener(type, stop, { passive: true, once: true });
  const settle = new ResizeObserver(() => {
    if (!taken) align();
  });
  settle.observe(document.body);
  document.fonts?.ready.then(() => {
    if (!taken) align();
  });
  addEventListener("load", () => {
    measure();
    if (!taken) align();
  });
  setTimeout(() => settle.disconnect(), 4000);

  const watch = new ResizeObserver(measure);
  if (header) watch.observe(header);
  for (const { nav } of navs) watch.observe(nav);

  // A section's own module (the tracker's log, for example) is precached but
  // only parsed when the reader actually reaches that part of the book.
  for (const el of document.querySelectorAll("[data-module]")) {
    const load = () =>
      import(new URL(el.dataset.module, document.baseURI))
        .then(() => el.setAttribute("data-module-ready", ""))
        .catch(() => {});
    if (!("IntersectionObserver" in window)) {
      load();
      continue;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        io.disconnect();
        load();
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
  }
}

// Every in-page jump glides. The browser's own smooth scroll has no notion of
// this document's length, so the duration is ours: it grows with distance and
// stops at about a second, which keeps a hop to another pillar readable instead
// of a single frame of blur.
let scrollToken = 0;

function scrollOffset(target) {
  const headerH =
    header && getComputedStyle(header).position === "sticky" ? header.offsetHeight : 0;
  if (target.classList.contains("book-section")) return headerH + 12;
  const nav = target.closest("[data-book-section]")?.querySelector(".section-nav");
  const navH = nav && getComputedStyle(nav).position === "sticky" ? nav.offsetHeight : 0;
  return headerH + 12 + navH;
}

function jump(top) {
  // The document sets scroll-behavior: smooth, which would stretch this jump
  // into the same long animation the glide is meant to avoid.
  root.style.scrollBehavior = "auto";
  scrollTo(0, top);
  root.style.scrollBehavior = "";
}

function glideTo(id, { instant = false } = {}) {
  const target = document.getElementById(id);
  if (!target) return;
  // A jump to another chapter is a change of place, not a scroll. Sweeping the
  // whole book for a second to get there is what makes repeated navigation
  // dizzying, so those land at once; only an anchor inside the page the reader
  // is already on still glides.
  const section = target.closest("[data-book-section]");
  instant ||= !section || section.id !== current;
  const top = Math.max(0, target.getBoundingClientRect().top + scrollY - scrollOffset(target));
  const token = ++scrollToken;
  const start = scrollY;
  const delta = top - start;

  if (instant || Math.abs(delta) < 2 || still.matches) {
    jump(top);
  } else {
    const began = performance.now();
    const duration = Math.min(1100, Math.max(220, Math.abs(delta) * 0.12));
    // Lazy modules above the target move it mid-flight, so follow it live.
    const landing = () =>
      Math.max(0, target.getBoundingClientRect().top + scrollY - scrollOffset(target));
    const step = (now) => {
      if (token !== scrollToken) return;
      const t = Math.min(1, (now - began) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      scrollTo(0, start + (landing() - start) * eased);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  if (location.hash !== `#${id}`) history.pushState(null, "", `#${id}`);
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}

// A wheel, touch or key during the glide means the reader has taken over.
for (const type of ["wheel", "touchstart", "keydown"]) {
  addEventListener(type, () => scrollToken++, { passive: true });
}

addEventListener("popstate", () => {
  const sheet = sheets.pop();
  if (sheet) {
    sheet.close();
    return;
  }
  if (location.hash) glideTo(location.hash.slice(1));
});

// The command palette is a dialog of buttons, not links, so it hands its
// destination here instead of setting location.href and snapping the page.
document.addEventListener("book:glide", (event) => {
  if (event.detail) glideTo(event.detail);
});

document.addEventListener("click", (event) => {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const link = event.target.closest?.('a[href^="#"]');
  if (!link || link.classList.contains("skip-link")) return;
  const id = link.hash.slice(1);
  if (!id || !document.getElementById(id)) return;
  event.preventDefault();
  glideTo(id);
});

// The contents sheet still opens from the header control.
const triggers = document.querySelectorAll("[data-chapters]");
if (triggers.length) {
  const dialog = document.querySelector("#chapter-sheet");
  let loading;
  for (const trigger of triggers) {
    trigger.addEventListener("click", async () => {
      if (!dialog) return;
      if (dialog.open) {
        dialog.close();
        return;
      }
      loading ??= import("./chapter-sheet.js?v=8");
      try {
        const { initChapterSheet, openChapterSheet } = await loading;
        initChapterSheet(dialog);
        if (dialog.open) dialog.close();
        else openChapterSheet(dialog);
      } catch {
        loading = undefined;
      }
    });
  }
}
