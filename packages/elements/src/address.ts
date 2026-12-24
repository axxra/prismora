/** How long after a press a router may take to write the address, in a browser that does not say when it does (ms). */
export const PATIENCE = 10_000;
const EVERY = 100;

/**
 * Runs `fn` when the address changes and the page stays: a router of the app, Back and Forward, a `#part`. It is told
 * whether that was a step through the history, by the reader or by a script. Returns what ends it.
 */
export function onAddress(fn: (step: boolean) => void): () => void {
  const end = new AbortController();
  const { signal } = end;
  if ('navigation' in window) window.navigation.addEventListener('currententrychange', (e) => fn(e.navigationType === 'traverse'), { signal });
  else {
    // Safari before 26.2 and Firefox before 147 tell nobody that a script wrote the address. A router does it some time
    // after a press, once it has the next page, and again when that page leads on: the address is looked at for a while,
    // from now on too (the press that brought us here), and before each press, which has nothing to do with it yet.
    let known = location.href;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => clearInterval(timer);
    const look = (step: boolean) => {
      if (location.href === known) return;
      known = location.href;
      fn(step);
    };
    const wait = () => {
      look(false);
      stop();
      const until = Date.now() + PATIENCE;
      timer = setInterval(() => { look(false); if (Date.now() > until) stop(); }, EVERY);
    };
    wait();
    addEventListener('popstate', () => look(true), { signal });
    addEventListener('click', wait, { signal, capture: true });
    signal.addEventListener('abort', stop);
  }
  return () => end.abort();
}
