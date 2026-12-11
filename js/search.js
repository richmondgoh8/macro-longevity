// Search loader: trigger + keyboard. Palette and index load on first use.

const isTyping = (el) =>
  el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);

let loading = null;
function openPalette() {
  if (!loading) {
    loading = Promise.all([
      import("./command-palette.js?v=2"),
      fetch(new URL("./data/search-index.json", import.meta.url)).then((r) => {
        if (!r.ok) throw new Error(`search index ${r.status}`);
        return r.json();
      }),
    ])
      .then(([module, index]) => {
        if (!Array.isArray(index?.pages)) throw new Error("search index malformed");
        return module.mount(index);
      })
      .catch(() => {
        loading = null;
      });
  }
  loading.then((api) => api?.open());
}

// The button is part of the static header so the layout never shifts when this
// module arrives; the loader only binds it.
const button = document.querySelector(".header-search");
if (button) button.addEventListener("click", openPalette);

document.addEventListener("keydown", (event) => {
  const command = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
  const slash =
    event.key === "/" &&
    !isTyping(event.target) &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey;
  if (!command && !slash) return;
  event.preventDefault();
  openPalette();
});
