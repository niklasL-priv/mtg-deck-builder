/** Preise älter als dies gelten als veraltet (und werden markiert). */
export const STALE_PRICE_MS = 7 * 24 * 60 * 60 * 1000;

export function isStale(fetchedAt: number, now = Date.now()): boolean {
  return fetchedAt > 0 && now - fetchedAt > STALE_PRICE_MS;
}

/** Registriert den Service Worker – nur in Produktions-Builds. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* Offline-Funktion optional */
    });
  });
}
