const RELOADED_AT_KEY = 'sarajevogym-stale-chunk-reload';
const MIN_INTERVAL_MS = 10_000;

/**
 * After a deploy, file names change and a tab opened earlier can request chunks that no
 * longer exist (Cloudflare answers with index.html, so the import fails). Reload once to
 * load the new version; the interval guard prevents a reload loop if the failure persists.
 */
export function reloadOnStaleChunk(): void {
  window.addEventListener('vite:preloadError', (event) => {
    const lastReload = Number(window.sessionStorage.getItem(RELOADED_AT_KEY) ?? 0);
    if (Date.now() - lastReload < MIN_INTERVAL_MS) {
      return;
    }
    window.sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
    event.preventDefault();
    window.location.reload();
  });
}
