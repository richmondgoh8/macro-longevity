// Evidence Atlas progressive enhancement.
//
// The claim list is rendered as static HTML. This module only filters and
// re-sorts those rows, so the Atlas still reads with JavaScript off. State is
// mirrored into the query string with replaceState, which makes a filtered view
// shareable without adding history entries.

const list = document.querySelector("[data-atlas-list]");
if (list) {
  const controls = document.querySelector("[data-atlas-controls]");
  const search = controls.querySelector("[data-atlas-search]");
  const sort = controls.querySelector("[data-atlas-sort]");
  const count = controls.querySelector("[data-atlas-count]");
  const empty = document.querySelector("[data-atlas-empty]");
  const reset = document.querySelector("[data-atlas-reset]");
  const pillarButtons = [...controls.querySelectorAll("[data-atlas-pillar]")];
  const verdictButtons = [...controls.querySelectorAll("[data-atlas-verdict]")];
  const items = [...list.children];
  const text = new Map(items.map((item) => [item, item.textContent.toLowerCase()]));
  const inEvidence = () => {
    const target = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    return Boolean(target && target.closest("#evidence"));
  };
  // Params belong to Evidence; a link into another section must not seed a
  // hidden filter that appears the next time the reader returns.
  const params = inEvidence() ? new URLSearchParams(location.search) : new URLSearchParams();

  let pillar = pillarButtons.some((button) => button.dataset.atlasPillar === params.get("pillar"))
    ? params.get("pillar")
    : "all";
  let verdict = verdictButtons.some(
    (button) => button.dataset.atlasVerdict === params.get("verdict"),
  )
    ? params.get("verdict")
    : "all";
  let query = (params.get("q") ?? "").trim().toLowerCase();
  let order = [...sort.options].some((option) => option.value === params.get("sort"))
    ? params.get("sort")
    : "rank";

  const comparators = {
    rank: (a, b) => Number(a.dataset.rank) - Number(b.dataset.rank),
    certainty: (a, b) =>
      Number(b.dataset.certainty) - Number(a.dataset.certainty) ||
      Number(a.dataset.rank) - Number(b.dataset.rank),
    effect: (a, b) =>
      Number(b.dataset.effect) - Number(a.dataset.effect) ||
      Number(a.dataset.rank) - Number(b.dataset.rank),
    cost: (a, b) =>
      Number(b.dataset.cost) - Number(a.dataset.cost) ||
      Number(a.dataset.rank) - Number(b.dataset.rank),
  };

  const sync = () => {
    // The Atlas owns its query string only while the reader is in Evidence.
    if (!inEvidence()) return;
    const url = new URL(location.href);
    const next = new URLSearchParams();
    if (pillar !== "all") next.set("pillar", pillar);
    if (verdict !== "all") next.set("verdict", verdict);
    if (query) next.set("q", query);
    if (order !== "rank") next.set("sort", order);
    url.search = next.toString();
    history.replaceState(null, "", url);
  };

  const apply = () => {
    let shown = 0;
    for (const item of items) {
      const visible =
        (pillar === "all" || item.dataset.pillar === pillar) &&
        (verdict === "all" || item.dataset.verdict === verdict) &&
        (!query || text.get(item).includes(query));
      item.hidden = !visible;
      if (visible) shown += 1;
    }

    items.sort(comparators[order]).forEach((item) => list.append(item));

    for (const button of pillarButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.atlasPillar === pillar));
    }
    for (const button of verdictButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.atlasVerdict === verdict));
    }

    search.value = query;
    sort.value = order;
    count.textContent =
      shown === items.length ? `${shown} claims` : `${shown} of ${items.length} claims`;
    empty.hidden = shown !== 0;
    sync();
  };

  reset?.addEventListener("click", () => {
    pillar = "all";
    verdict = "all";
    query = "";
    order = "rank";
    apply();
    search.focus();
  });

  // Filter params describe this section only; leaving it must not leave a
  // stale query on the next section's URL.
  const dropParams = () => {
    const target = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    if (target && target.closest("#evidence")) return;
    if (!location.search) return;
    const url = new URL(location.href);
    for (const key of ["q", "pillar", "verdict", "sort"]) url.searchParams.delete(key);
    history.replaceState(null, "", url);
  };
  addEventListener("hashchange", dropParams);
  dropParams();

  search.addEventListener("input", () => {
    query = search.value.trim().toLowerCase();
    apply();
  });

  sort.addEventListener("change", () => {
    order = sort.value;
    apply();
  });

  controls.addEventListener("click", (event) => {
    const button = event.target.closest("[data-atlas-pillar], [data-atlas-verdict]");
    if (!button) return;
    if (button.dataset.atlasPillar) pillar = button.dataset.atlasPillar;
    else verdict = button.dataset.atlasVerdict;
    apply();
  });

  apply();
}
