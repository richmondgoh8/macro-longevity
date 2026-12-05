import { expect, test } from "@playwright/test";

/* Mechanical layout invariants that a reviewer's eye should never have to
   catch twice: text clipped by its own box, a pill printing over the next
   table column, and two hairlines a few pixels apart reading as one thick
   rule. Anything only an eye can judge belongs in review, not here. */

const routes = [
  "/",
  "/evidence/index.html",
  "/pages/nutrition/index.html",
  "/pages/nutrition/meals.html",
  "/pages/nutrition/labels.html",
  "/pages/nutrition/supplements.html",
  "/pages/movement/index.html",
  "/pages/movement/cardio.html",
  "/pages/movement/strength.html",
  "/pages/movement/bones.html",
  "/pages/sleep/index.html",
  "/pages/sleep/environment.html",
  "/pages/biomarkers/index.html",
  "/pages/biomarkers/lipids.html",
  "/pages/biomarkers/glucose.html",
  "/pages/biomarkers/tracker.html",
  "/pages/protection/index.html",
  "/pages/protection/skin.html",
  "/pages/protection/safety.html",
];

function inspect() {
  const problems = { clipped: [], pillOver: [], rulePair: [] };

  const hidden = (el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden") return true;
      if (n.tagName === "DETAILS" && !n.open && n !== el) return true;
    }
    return false;
  };
  const inScroller = (el) => {
    for (let n = el.parentElement; n; n = n.parentElement) {
      if (["auto", "scroll"].includes(getComputedStyle(n).overflowX)) return true;
    }
    return false;
  };
  const name = (el) =>
    el.tagName.toLowerCase() +
    (el.className ? "." + String(el.className).split(" ")[0] : "");

  document.querySelectorAll("main *").forEach((el) => {
    if (hidden(el) || el.classList.contains("visually-hidden")) return;
    const cs = getComputedStyle(el);
    if (!["hidden", "clip"].includes(cs.overflow)) return;
    if (inScroller(el) || !el.textContent.trim()) return;
    if (
      el.scrollWidth > el.clientWidth + 1 ||
      el.scrollHeight > el.clientHeight + 1
    ) {
      problems.clipped.push({
        el: name(el),
        text: el.textContent.trim().slice(0, 30),
      });
    }
  });

  document.querySelectorAll("th, td").forEach((cell) => {
    if (hidden(cell)) return;
    const box = cell.getBoundingClientRect();
    cell.querySelectorAll("span, a").forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width && rect.right > box.right + 1) {
        problems.pillOver.push({
          cell: cell.textContent.trim().slice(0, 24),
          over: Math.round(rect.right - box.right),
        });
      }
    });
  });

  const rules = [];
  document.querySelectorAll("main *").forEach((el) => {
    if (hidden(el)) return;
    const cs = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (box.width < 300 || box.height === 0) return;
    if ((parseFloat(cs.borderTopWidth) || 0) > 0)
      rules.push({ y: Math.round(box.top), el: name(el) });
    if ((parseFloat(cs.borderBottomWidth) || 0) > 0)
      rules.push({ y: Math.round(box.bottom), el: name(el) });
  });
  rules.sort((a, b) => a.y - b.y);
  for (let i = 1; i < rules.length; i += 1) {
    const gap = rules[i].y - rules[i - 1].y;
    if (gap > 0 && gap < 12 && rules[i].el !== rules[i - 1].el) {
      problems.rulePair.push({
        gap,
        a: rules[i - 1].el,
        b: rules[i].el,
      });
    }
  }

  return problems;
}

for (const route of routes) {
  test(`${route} keeps text inside its box and columns apart`, async ({
    page,
  }) => {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const problems = await page.evaluate(inspect);
    expect(problems.clipped, "text clipped by its own box").toEqual([]);
    expect(problems.pillOver, "pill printed over the next column").toEqual([]);
    expect(problems.rulePair, "two hairlines closer than 12px").toEqual([]);
  });
}
