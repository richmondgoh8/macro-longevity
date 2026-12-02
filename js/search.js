// Search loader: trigger + keyboard. Palette and index load on first use.

const tools = document.querySelector(".header-tools");
const isTyping = (el) => el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);

let loading = null;
function openPalette() {
  if (!loading) {
    loading = Promise.all([
      import("./command-palette.js"),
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

if (tools) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "header-search";
  button.setAttribute("aria-label", "Search");
  button.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="11" cy="11" r="6" /><path d="m20 20-4-4" /></svg>';
  button.addEventListener("click", openPalette);
  tools.prepend(button);
}

document.addEventListener("keydown", (event) => {
  const command = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
  const slash = event.key === "/" && !isTyping(event.target) && !event.metaKey && !event.ctrlKey && !event.altKey;
  if (!command && !slash) return;
  event.preventDefault();
  openPalette();
});
