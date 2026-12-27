/**
 * `setInterval` that skips ticks while the tab is hidden and runs `task` once
 * as soon as the tab becomes visible again if a tick was missed. A tick is also
 * skipped while the previous async run is still pending, so a slow server does
 * not accumulate overlapping requests. Returns a cleanup function.
 */
export function pollWhileVisible(task: () => unknown, intervalMs: number): () => void {
  let missed = false;
  let running = false;

  const run = () => {
    if (running) return;
    let result: unknown;
    try {
      result = task();
    } catch (error) {
      console.error('Polling task failed:', error);
      return;
    }
    if (!(result instanceof Promise)) return;
    running = true;
    result
      .catch((error) => console.error('Polling task failed:', error))
      .finally(() => {
        running = false;
      });
  };

  const tick = () => {
    if (document.visibilityState === 'hidden') {
      missed = true;
      return;
    }
    run();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState !== 'hidden' && missed) {
      missed = false;
      run();
    }
  };

  const intervalId = setInterval(tick, intervalMs);
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    clearInterval(intervalId);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
