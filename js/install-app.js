let button;

function showSteps() {
  const sheet = document.createElement('dialog');
  sheet.className = 'install-sheet';
  sheet.innerHTML =
    '<h2>Install Macro Longevity</h2><ol><li>Tap the Share button in Safari.</li><li>Choose <strong>Add to Home Screen</strong>.</li></ol><form method="dialog"><button class="button primary">Got it</button></form>';
  document.body.append(sheet);
  sheet.addEventListener('close', () => sheet.remove());
  sheet.showModal();
}

export function initInstall(host) {
  if (matchMedia('(display-mode: standalone)').matches) return;
  if (button) {
    if (!host.contains(button)) host.prepend(button);
    return;
  }
  button = document.createElement('button');
  button.type = 'button';
  button.className = 'button primary install-action';
  button.textContent = 'Install app';
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  button.hidden = !window.installPrompt && !ios;
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    window.installPrompt = event;
    button.hidden = false;
  });
  button.addEventListener('click', async () => {
    const prompt = window.installPrompt;
    if (prompt) {
      prompt.prompt();
      await prompt.userChoice;
      window.installPrompt = undefined;
      button.hidden = true;
    } else {
      showSteps();
    }
  });
  host.prepend(button);
}
