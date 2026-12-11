// Command palette. Loaded on demand by js/search.js with a prebuilt index.
//
// ARIA combobox pattern: the input owns the active descendant, results are
// options in a listbox, and Enter follows the highlighted destination.

const MAX = 10;

// The module lives in js/, so one level up is the site root. Resolving against
// this instead of the document keeps search working on nested pages and under
// a project-path deployment.
const ROOT = new URL("../", import.meta.url);

let api = null;

export function mount(index) {
  if (api) return api;

  const entries = [];
  for (const page of index.pages) {
    entries.push({ href: page.u, page: page.t, text: page.t, kind: "page" });
    for (const [href, text] of page.e) entries.push({ href, page: page.t, text, kind: "section" });
  }

  const dialog = document.createElement("dialog");
  dialog.className = "palette";
  dialog.setAttribute("aria-label", "Search");

  const input = document.createElement("input");
  input.type = "search";
  input.className = "palette-input";
  input.placeholder = "Search pages and sections";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-controls", "palette-list");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");

  const list = document.createElement("ol");
  list.id = "palette-list";
  list.className = "palette-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Results");

  const empty = document.createElement("p");
  empty.className = "palette-empty";
  empty.hidden = true;
  empty.setAttribute("role", "status");
  empty.textContent = "No matches. Try a word from a heading.";

  dialog.append(input, list, empty);
  document.body.append(dialog);

  let results = [];
  let active = 0;

  // Word-boundary matches beat mid-word ones: without this, "apo" ranks
  // "Singapore" above "ApoB".
  const score = (entry, query) => {
    const text = entry.text.toLowerCase();
    const page = entry.page.toLowerCase();
    if (text.startsWith(query) || text.includes(` ${query}`)) return 0;
    if (page.startsWith(query) || page.includes(` ${query}`)) return 1;
    if (text.includes(query)) return 2;
    if (page.includes(query)) return 3;
    return -1;
  };

  function render() {
    const query = input.value.trim().toLowerCase();
    results = query
      ? entries
          .map((entry) => ({ entry, s: score(entry, query) }))
          .filter(({ s }) => s >= 0)
          .sort((a, b) => a.s - b.s)
          .slice(0, MAX)
          .map(({ entry }) => entry)
      : entries.filter((e) => e.kind === "page").slice(0, MAX);

    active = 0;
    list.replaceChildren();
    empty.hidden = results.length > 0;

    for (const [i, entry] of results.entries()) {
      const item = document.createElement("li");
      item.id = `palette-option-${i}`;
      item.className = "palette-option";
      item.setAttribute("role", "option");
      item.dataset.href = entry.href;

      // textContent, never innerHTML: heading text can contain angle brackets.
      if (entry.kind === "section") {
        const page = document.createElement("span");
        page.className = "palette-page";
        page.textContent = entry.page;
        item.append(page);
      }
      const text = document.createElement("span");
      text.className = "palette-text";
      text.textContent = entry.text;
      item.append(text);

      item.addEventListener("mousedown", (event) => {
        event.preventDefault();
        go(entry.href);
      });
      list.append(item);
    }

    input.setAttribute("aria-expanded", String(results.length > 0));
    updateActive();
  }

  function updateActive() {
    if (!results.length) {
      input.removeAttribute("aria-activedescendant");
      return;
    }
    for (const [i, item] of [...list.children].entries()) {
      item.setAttribute("aria-selected", String(i === active));
    }
    input.setAttribute("aria-activedescendant", list.children[active].id);
  }

  function go(href) {
    dialog.close();
    const url = new URL(href, ROOT);
    const sameDocument =
      url.origin === location.origin &&
      url.hash &&
      (url.pathname === location.pathname || url.pathname === ROOT.pathname);
    if (sameDocument) {
      // Hand the jump to the book so it animates like every other hash link.
      document.dispatchEvent(new CustomEvent("book:glide", { detail: url.hash.slice(1) }));
      return;
    }
    location.href = url.href;
  }

  input.addEventListener("input", render);
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!results.length) return;
      active = (active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      updateActive();
      list.children[active]?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      const pick = results[active];
      if (pick) go(pick.href);
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  // A type="search" input consumes Escape to clear itself, which would leave the
  // dialog open. Close explicitly.
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
    }
  });

  render();

  api = {
    open() {
      if (!dialog.open) dialog.showModal();
      input.value = "";
      render();
      input.focus();
    },
  };
  return api;
}
