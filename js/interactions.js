// Small, dependency-free pointer polish: magnetic primary actions and a
// spotlight that follows the cursor across benchmark cards.
// Only CSS custom properties are written, so the strict CSP stays intact.
// Touch and reduced-motion users get the plain interface.

const fine = matchMedia("(hover: hover) and (pointer: fine)");
const still = matchMedia("(prefers-reduced-motion: reduce)");

function magnetic(el) {
  let rect = null;
  let frame = 0;
  let x = 0;
  let y = 0;
  const move = (event) => {
    if (!rect) return;
    x = Math.max(-6, Math.min(6, ((event.clientX - rect.left) / rect.width - 0.5) * 12));
    y = Math.max(-6, Math.min(6, ((event.clientY - rect.top) / rect.height - 0.5) * 12));
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      el.style.setProperty("--mag-x", `${x.toFixed(2)}px`);
      el.style.setProperty("--mag-y", `${y.toFixed(2)}px`);
    });
  };
  const enter = () => {
    rect = el.getBoundingClientRect();
  };
  const leave = () => {
    rect = null;
    x = y = 0;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    el.style.removeProperty("--mag-x");
    el.style.removeProperty("--mag-y");
  };
  el.addEventListener("pointerenter", enter, { passive: true });
  el.addEventListener("pointermove", move, { passive: true });
  el.addEventListener("pointerleave", leave, { passive: true });
}

function spotlight(el) {
  let rect = null;
  let frame = 0;
  let x = 0;
  let y = 0;
  const move = (event) => {
    if (!rect) return;
    x = ((event.clientX - rect.left) / rect.width) * 100;
    y = ((event.clientY - rect.top) / rect.height) * 100;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      el.style.setProperty("--spot-x", `${x.toFixed(1)}%`);
      el.style.setProperty("--spot-y", `${y.toFixed(1)}%`);
    });
  };
  const enter = () => {
    rect = el.getBoundingClientRect();
    el.classList.add("is-lit");
  };
  const leave = () => {
    rect = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    el.classList.remove("is-lit");
    el.style.removeProperty("--spot-x");
    el.style.removeProperty("--spot-y");
  };
  el.addEventListener("pointerenter", enter, { passive: true });
  el.addEventListener("pointermove", move, { passive: true });
  el.addEventListener("pointerleave", leave, { passive: true });
}

if (fine.matches && !still.matches) {
  for (const el of document.querySelectorAll("[data-magnetic], .button.primary")) magnetic(el);
  for (const el of document.querySelectorAll("[data-spotlight]")) spotlight(el);
}
