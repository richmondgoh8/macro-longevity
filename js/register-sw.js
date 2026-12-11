// Resolve from this script's URL: page-relative sends /guide/ to /guide/sw.js.
const scriptSrc = document.currentScript?.src;
const serviceWorkerUrl = scriptSrc
  ? new URL("../sw.js", scriptSrc)
  : new URL("sw.js", document.baseURI);
const updateButton = document.querySelector("[data-update-app]");
const updateStatus = document.querySelector("[data-update-status]");
const workers = navigator.serviceWorker;

addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  window.installPrompt = event;
});

const off = document.createElement("p");
off.className = "offline-pill";
off.setAttribute("data-offline-pill", "");
off.setAttribute("role", "status");
off.textContent = "Offline · saved pages still work";
const net = () => (off.hidden = navigator.onLine);
net();
addEventListener("online", net);
addEventListener("offline", net);
document.body.append(off);

if (workers && updateButton && updateStatus) {
  setupUpdates();
}

function setupUpdates() {
  const checkInterval = 120_000;
  let controller = workers.controller;
  let registration;
  let lastCheck = 0;
  let activationTimeout;
  let stuckTimeout;

  function clearTimers() {
    clearTimeout(activationTimeout);
    clearTimeout(stuckTimeout);
    activationTimeout = undefined;
    stuckTimeout = undefined;
  }

  function revealUpdate() {
    if (!updateButton.hidden) return;
    updateButton.hidden = false;
    updateStatus.textContent = "An update is ready.";
  }

  function controllerChanged() {
    const next = workers.controller;
    if (!next || controller === next) return;
    const replacing = Boolean(controller);
    controller = next;

    if (activationTimeout || stuckTimeout) {
      clearTimers();
      updateButton.disabled = false;
      updateButton.textContent = "Update app";
      window.location.reload();
    } else if (replacing) {
      revealUpdate();
    }
  }

  /* A waiting release that ignores the message will never activate on its
     own. Drop the registration so the next load installs the current
     release instead of leaving the reader on a dead end. */
  function forceReinstall() {
    clearTimers();
    updateButton.textContent = "Reloading…";
    const done = () => window.location.reload();
    const reg = registration;
    if (!reg) {
      done();
      return;
    }
    reg.unregister().then(done, done);
  }

  workers.addEventListener("controllerchange", controllerChanged);
  updateButton.addEventListener("click", () => {
    const waiting = registration?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }

    updateButton.disabled = true;
    updateButton.textContent = "Updating…";
    updateStatus.textContent = "Installing the update.";
    // Still queued after three seconds means the release never acted on the
    // message; a slow but healthy activation clears the queue immediately.
    stuckTimeout = setTimeout(() => {
      if (registration?.waiting) forceReinstall();
    }, 3_000);
    activationTimeout = setTimeout(forceReinstall, 8_000);
    try {
      waiting.postMessage({ type: "SKIP_WAITING" });
    } catch {
      forceReinstall();
    }
  });

  function showWaiting() {
    if (registration.waiting && (workers.controller || registration.active)) revealUpdate();
  }

  function watchInstallation() {
    registration.installing?.addEventListener("statechange", showWaiting);
  }

  function checkForUpdate(force = false) {
    if (document.hidden) return;
    controllerChanged();
    showWaiting();
    const now = Date.now();
    if (
      !navigator.onLine ||
      registration.waiting ||
      registration.installing ||
      (force !== true && now - lastCheck < checkInterval)
    )
      return;
    lastCheck = now;
    registration
      .update()
      .then(showWaiting)
      .catch(() => {});
  }

  workers
    .register(serviceWorkerUrl, { updateViaCache: "none" })
    .then((registered) => {
      registration = registered;
      registration.addEventListener("updatefound", watchInstallation);
      watchInstallation();
      checkForUpdate();

      document.addEventListener("visibilitychange", checkForUpdate);
      window.addEventListener("focus", checkForUpdate);
      window.setInterval(checkForUpdate, checkInterval);
      window.addEventListener("online", () => checkForUpdate(true));
      window.addEventListener("pageshow", (event) => {
        if (event.persisted) checkForUpdate();
      });
    })
    .catch(() => {});
}
