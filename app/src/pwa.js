import { registerSW } from 'virtual:pwa-register';

// Register the service worker. A new version waits until the app is in the
// background, then activates and reloads, so nobody loses their place.
export function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let pending = false;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      pending = true;
    },
    onRegisteredSW(_url, reg) {
      // Check for a new app version hourly while the app stays open.
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (pending && document.visibilityState === 'hidden') updateSW(true);
  });
}

// Download every story image in the background so the whole feed reads offline.
export function warmImages(stories) {
  const conn = navigator.connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType || '')) return;
  const urls = stories.map((s) => s.image).filter(Boolean);
  const run = () => {
    for (const url of urls) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      img.src = url;
    }
  };
  const schedule = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 4000 });
    else setTimeout(run, 2000);
  };
  // Only once the service worker controls the page, or the images skip its cache.
  const sw = navigator.serviceWorker;
  if (!sw) return;
  if (sw.controller) schedule();
  else sw.addEventListener('controllerchange', schedule, { once: true });
}
