// Lightweight, dependency-free list filter for long supermarket and supplement
// sections. Strict CSP safe: all behaviour lives here, none in the HTML.
const singular = (root) => root.dataset.filterKind || "result";

function initFilter(root) {
  const input = root.querySelector("[data-filter-input]");
  const status = root.querySelector("[data-filter-status]");
  const pills = [...root.querySelectorAll("[data-filter-pill]")];
  const scope = root.dataset.filterItems ? document.querySelector(root.dataset.filterItems) : root;
  const items = [...(scope?.querySelectorAll("[data-filter-item]") ?? [])];
  if (!input || !status || !items.length) return;

  const apply = () => {
    const query = input.value.trim().toLowerCase();
    const active =
      pills.find((pill) => pill.getAttribute("aria-pressed") === "true")?.dataset.filterValue ??
      "all";
    let shown = 0;
    for (const item of items) {
      const verdict = item.dataset.verdict ?? "";
      const timing = (item.dataset.timing ?? "").split(/\s+/);
      const matchesPill = active === "all" || verdict === active || timing.includes(active);
      const matchesQuery = !query || item.textContent.toLowerCase().includes(query);
      const visible = matchesPill && matchesQuery;
      item.hidden = !visible;
      if (visible) shown += 1;
    }
    status.textContent = shown
      ? `Showing ${shown} of ${items.length} ${singular(root)}${items.length === 1 ? "" : "s"}.`
      : `No ${singular(root)} matches. Try another word or filter.`;
  };

  input.addEventListener("input", apply);
  for (const pill of pills) {
    pill.addEventListener("click", () => {
      for (const other of pills) other.setAttribute("aria-pressed", String(other === pill));
      apply();
    });
  }
  apply();
}

document.querySelectorAll("[data-filter]").forEach(initFilter);
