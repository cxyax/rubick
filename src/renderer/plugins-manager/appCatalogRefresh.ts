const REFRESH_INTERVAL_MS = 60_000;

// Refresh on demand, keeping the last successful catalog until a new scan finishes.
export function createAppCatalogRefresher<T>(
  scan: () => T[] | Promise<T[]>,
  publish: (apps: T[]) => void,
  onError: (error: unknown) => void
): () => Promise<void> | undefined {
  let lastFinished = -Infinity;
  let pending: Promise<void> | undefined;

  return () => {
    if (pending) return pending;
    if (Date.now() - lastFinished < REFRESH_INTERVAL_MS) return;

    pending = Promise.resolve()
      .then(scan)
      .then(publish)
      .catch(onError)
      .finally(() => {
        lastFinished = Date.now();
        pending = undefined;
      });
    return pending;
  };
}
