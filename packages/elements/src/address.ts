/** How long after a press a router may take to write the address, in a browser that does not say when it does (ms). */
const PATIENCE = 10_000;
const EVERY = 100;

/**
 * Runs `fn` when the address changes and the page stays: a router of the app, Back and Forward, a `#part`. Returns
 * what ends it.
 */
export function onAddress(fn: () => void): () => void {
  const end = new AbortController();
  const { signal } = end;
  if ('navigation' in window) window.navigation.addEventListener('currententrychange', fn, { signal });
  else {
    // Safari before 26.2 and Firefox before 147 tell nobody that a script wrote the address. A router does it some time
    // after a press, once it has the next page, and again when that page leads on: the address is looked at for a while.
    let known = location.href;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => clearInterval(timer);
    const look = () => {
      if (location.href === known) return;
      known = location.href;
      fn();
    };
    const wait = () => {
      stop();
      const until = Date.now() + PATIENCE;
      timer = setInterval(() => { look(); if (Date.now() > until) stop(); }, EVERY);
    };
    addEventListener('popstate', look, { signal });
    addEventListener('click', wait, { signal, capture: true });
    signal.addEventListener('abort', stop);
  }
  return () => end.abort();
}
