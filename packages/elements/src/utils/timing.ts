/** Rate limiters for handlers that fire often: typing, scrolling, resizing. */

export interface Limited<A extends unknown[]> {
  (...args: A): void;
  /** Drop a call that is waiting. */
  cancel(): void;
  /** Run a waiting call now. */
  flush(): void;
}

/** Run `fn` once the calls have stopped for `wait` ms (search as you type, autosave). */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, wait = 250): Limited<A> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: A | undefined;
  const run = () => { const args = pending; timer = undefined; pending = undefined; if (args) fn(...args); };
  const call = (...args: A) => { pending = args; clearTimeout(timer); timer = setTimeout(run, wait); };
  return Object.assign(call, {
    cancel: () => { clearTimeout(timer); timer = undefined; pending = undefined; },
    flush: () => { if (timer !== undefined) { clearTimeout(timer); run(); } },
  });
}

/** Run `fn` at most once every `wait` ms: at once on the first call, and once more at the end with the last arguments. */
export function throttle<A extends unknown[]>(fn: (...args: A) => void, wait = 100): Limited<A> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: A | undefined;
  let last = -Infinity;
  const run = () => { timer = undefined; if (pending) { const args = pending; pending = undefined; last = Date.now(); fn(...args); } };
  const call = (...args: A) => {
    const left = wait - (Date.now() - last);
    if (left <= 0 && timer === undefined) { last = Date.now(); fn(...args); return; }
    pending = args;
    timer ??= setTimeout(run, Math.max(0, left));
  };
  return Object.assign(call, {
    cancel: () => { clearTimeout(timer); timer = undefined; pending = undefined; },
    flush: () => { if (timer !== undefined) { clearTimeout(timer); run(); } },
  });
}

/** A promise that resolves after `ms` (rejects with the signal's reason when aborted). */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    if (!signal) { setTimeout(resolve, ms); return; }
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}
