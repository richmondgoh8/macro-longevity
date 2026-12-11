export function initChapterSheet(dialog) {
  if (dialog.dataset.ready) return;
  dialog.dataset.ready = "true";

  const triggers = document.querySelectorAll("[data-chapters]");
  const template = document.querySelector("#chapter-sheet-chapters");

  dialog.setAttribute("aria-labelledby", "chapter-sheet-title");
  dialog.innerHTML =
    '<button class="sheet-close" type="button" aria-label="Close contents">×</button><h2 id="chapter-sheet-title">Contents</h2>';
  if (template) dialog.append(template.content.cloneNode(true));

  dialog.addEventListener("click", (event) => {
    if (
      event.target === dialog ||
      event.target.closest(".sheet-close") ||
      event.target.closest("a")
    )
      dialog.close();
  });

  dialog.addEventListener("close", () => {
    for (const trigger of triggers) trigger.setAttribute("aria-expanded", "false");
  });
}

/* <dialog> has no "show" event, so opening has to do the work itself: mark
   the triggers expanded and wire the install prompt once the sheet exists. */
// The drawer scrolls its list, not the dialog, so the title and close control
// stay put. Bring the current entry into view without scrolling the page.
function revealCurrent(dialog) {
  const list = dialog.querySelector(".book-chapters");
  const link = list?.querySelector("a[aria-current]");
  if (!list || !link) return;
  const box = list.getBoundingClientRect();
  const item = link.getBoundingClientRect();
  if (item.top >= box.top && item.bottom <= box.bottom) return;
  list.scrollTop += item.top - box.top - 16;
}

export function openChapterSheet(dialog) {
  for (const trigger of document.querySelectorAll("[data-chapters]")) {
    trigger.setAttribute("aria-expanded", "true");
  }
  // The sheet is generated once, so mark where the reader is each time it
  // opens. An in-section anchor counts as its parent section; with no anchor
  // at all, fall back to the section the viewport is actually in.
  const target = location.hash ? document.getElementById(location.hash.slice(1)) : null;
  const header = document.querySelector(".site-header");
  const line =
    (header && getComputedStyle(header).position === "sticky" ? header.offsetHeight : 0) + 12;
  const sections = [...document.querySelectorAll("[data-book-section]")];
  const inView =
    sections.findLast((section) => section.getBoundingClientRect().top <= line) ?? sections[0];
  const here = target?.closest("[data-book-section]")?.id ?? inView?.id;
  for (const link of dialog.querySelectorAll('.book-chapters a[href^="#"]')) {
    if (link.hash === `#${here}`) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  if (!dialog.open) dialog.showModal();
  revealCurrent(dialog);
  import("./install-app.js?v=2")
    .then(({ initInstall }) => {
      initInstall(dialog);
      // Install content can be inserted above the list, moving the target.
      revealCurrent(dialog);
    })
    .catch(() => {});
}
