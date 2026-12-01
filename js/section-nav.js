const r = document.documentElement;
const l = [...document.querySelectorAll('.story-rail .section-links a[href^="#"]')]
  .map((link) => ({ link, target: document.getElementById(link.hash.slice(1)) }))
  .filter(({ target }) => target);
const b = document.querySelector('[data-current-beat]'), t = document.querySelectorAll('[data-chapters]');
let p = [], pad = 0, limit = 0, c, f, u, m;

function orderNav(){const c=document.querySelector('.story-rail .section-links');if(!c)return;const o=[...l].sort((a,z)=>a.target.getBoundingClientRect().top-z.target.getBoundingClientRect().top);if(o.some(({link},i)=>c.children[i]!==link))c.replaceChildren(...o.map(({link})=>link))}

orderNav();

function set(n) {
  if (n === c) return;
  c?.removeAttribute('aria-current');
  n?.setAttribute('aria-current', 'location');
  c = n;
  if (b && n) b.textContent = n.textContent.trim();
  if (n) {
    const box = n.parentElement, a = n.getBoundingClientRect(), z = box.getBoundingClientRect();
    if (a.left < z.left || a.right > z.right) box.scrollLeft += a.left - z.left - 8;
  }
}

function clear() {
  clearTimeout(m);
  u = m = undefined;
}

function dest(a) {
  const hit = p.find((x) => x.link === a);
  return hit ? Math.min(Math.max(0, hit.top - pad), limit) : null;
}

function update() {
  f = undefined;
  const y = scrollY, max = r.scrollHeight - r.clientHeight;
  r.style.setProperty('--read-progress', max > 0 ? Math.min(1, Math.max(0, y / max)) : 0);
  if (u) {
    const to = dest(u);
    if (to !== null && Math.abs(y - to) <= 4) clear();
    else return;
  }
  const line = y + Math.max(160, pad + 8);
  const hit = p.find(({ link, top }) => link.hash === location.hash && Math.abs(y - Math.min(Math.max(0, top - pad), limit)) <= 4);
  set((hit ?? (limit > 0 && y >= limit - 2 ? p.at(-1) : p.findLast(({ top }) => top <= line)))?.link);
}

const queue = () => (f ??= requestAnimationFrame(update));

function size() {
  orderNav();
  const y = scrollY;
  p = l.map(({ target, link }) => ({ link, top: target.getBoundingClientRect().top + y }))
    .sort((a, z) => a.top - z.top);
  pad = parseFloat(getComputedStyle(r).scrollPaddingTop) || 0;
  limit = r.scrollHeight - r.clientHeight;
  queue();
}

if (t.length) {
  const dialog = document.querySelector('#chapter-sheet');
  let loading;
  for (const trigger of t) trigger.addEventListener('click', async () => {
    if (!dialog) return;
    if (dialog.open) { dialog.close(); return; }
    loading ??= import('./chapter-sheet.js?v=2').then(({ initChapterSheet }) => initChapterSheet(dialog));
    try {
      await loading;
      if (!dialog.open) dialog.showModal();
    } catch {
      loading = undefined;
    }
  });
}

const ro = new ResizeObserver(size);
ro.observe(document.body);
for (const { link, target } of l) {
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  ro.observe(target.closest('section, article') ?? target);
  link.addEventListener('click', () => {
    clear();
    u = link;
    set(link);
    m = setTimeout(() => { clear(); queue(); }, 4000);
  });
}
const cancel = () => {
  clear();
  queue();
};
addEventListener('scrollend', cancel);
addEventListener('resize', size);
addEventListener('scroll', queue, { passive: true });
addEventListener('hashchange', queue);
