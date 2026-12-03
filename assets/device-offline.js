const status = document.querySelector('[data-offline-status]');
if (status && 'serviceWorker' in navigator) {
  async function prepare() {
    const registration = await navigator.serviceWorker.register('./sw.js');
    if (registration.active) {
      status.textContent = 'Ready to reopen offline on this browser.';
      return;
    }
    const installing = registration.installing || registration.waiting;
    if (!installing) return;
    function report() {
      if (installing.state === 'activated') status.textContent = 'Ready to reopen offline on this browser.';
      if (installing.state === 'redundant') status.textContent = 'Offline setup was interrupted. Reopen this page while online to retry.';
    }
    installing.addEventListener('statechange', report);
    report();
  }
  status.textContent = 'Preparing offline access…';
  prepare().catch(() => {
    status.textContent = 'Offline access is unavailable in this browser session.';
  });
}
