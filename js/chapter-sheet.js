export function initChapterSheet(dialog) {
  if (dialog.dataset.ready) return;
  dialog.dataset.ready = 'true';

  const triggers = document.querySelectorAll('[data-chapters]');
  const nav = document.querySelector('.story-rail .section-nav');
  const template = document.querySelector('#chapter-sheet-chapters');

  dialog.setAttribute('aria-labelledby', 'chapter-sheet-title');
  dialog.innerHTML = '<button class="sheet-close" type="button" aria-label="Close chapters">×</button><h2 id="chapter-sheet-title">The Longevity Book</h2>';
  if (nav) dialog.append(nav.cloneNode(true));
  if (template) dialog.append(template.content.cloneNode(true));

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('.sheet-close') || event.target.closest('a')) dialog.close();
  });

  dialog.addEventListener('show', () => {
    const currentNav = document.querySelector('.story-rail .section-nav');
    const clonedNav = dialog.querySelector('.section-nav');
    if (currentNav && clonedNav) clonedNav.replaceWith(currentNav.cloneNode(true));
    for (const trigger of triggers) trigger.setAttribute('aria-expanded', 'true');
    import('./install-app.js?v=2').then(({ initInstall }) => initInstall(dialog)).catch(() => {});
  });

  dialog.addEventListener('close', () => {
    for (const trigger of triggers) trigger.setAttribute('aria-expanded', 'false');
  });
}
