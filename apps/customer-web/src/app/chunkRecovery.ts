import { lazy, type ComponentType } from 'react';

const RELOAD_KEY = 'gyami.chunk-reload-at';

/**
 * After a new deploy, a phone that still has the previous page open (or a
 * cached copy of it) asks for code files that no longer exist. Reload once
 * so the browser fetches the current page and its new files. A timestamp
 * guard stops a reload loop if the files really are missing.
 */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 30_000) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage can be blocked (private mode); reloading is still the best fix.
  }
  window.location.reload();
  return true;
}

export function lazyWithReload<T extends ComponentType<object>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((error: unknown) => {
      if (reloadForNewVersion()) return new Promise<{ default: T }>(() => undefined);
      throw error;
    }),
  );
}

export function installChunkRecovery(): void {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    reloadForNewVersion();
  });
}

/** Clears this site's saved data (cart, sign-in, demo data) and reloads. */
export function resetSiteData(): void {
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      store.clear();
    } catch {
      // Ignore storage that cannot be accessed.
    }
  }
  window.location.replace('/');
}
