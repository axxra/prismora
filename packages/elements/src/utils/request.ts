/** A request that a person waits for: a form that sends, a switch that saves, a list that loads. */
import { keepFocus } from './dom';

export interface RequestOptions {
  /** The button that was pressed: it turns (`loading`) until the request has ended. A press while it turns sends nothing. */
  button?: { loading: boolean } | undefined;
  /** The message that the request failed, in your words (a `<pm-alert live hidden>`): shown after a failure, hidden by the next try, and read out again when that fails too. */
  failed?: HTMLElement | undefined;
  /**
   * The part of the page that waits for the answer, with a `data-show` part for each state: its `data-state` is
   * `loading` meanwhile, then `ready`, or `error` after a failure. A newer request for the same region takes over: the
   * answer to the older one is dropped, whichever comes first.
   */
  region?: HTMLElement | undefined;
  /** Once it is aborted the page is gone: the request ends as not `ok`, and nothing is changed any more. */
  signal?: AbortSignal | undefined;
}

/** How a request ended: with an answer, or without one. `error` is what was thrown; it is missing when nothing was sent, a newer request took over or the page is gone. */
export type RequestResult<T> = { ok: true; value: T } | { ok: false; error?: unknown };

/** The newest request of each region. */
const newest = new WeakMap<HTMLElement, object>();
/** How long a message is away, in ms, before the next failure shows it again: a try without a connection fails at once, and a message that never went is neither seen nor read out as a new one. */
const AWAY = 250;
// The part that had the focus is hidden with its state ("Try again" in the error): the focus stays in the region.
const show = (region: HTMLElement, state: string) => keepFocus(() => { region.dataset['state'] = state; }, () => region);

/**
 * Run a request with its waiting state and its failure on the page. The button turns while it runs and works again
 * however it ends, and `failed` is shown when `run` throws: no connection, or an answer that you turned into an error
 * (`fetch` does not throw for a 500: check `response.ok`). It never throws itself. It waits as long as `run` does, so
 * give a request a time limit of its own: `fetch(url, { signal: AbortSignal.timeout(20_000) })`.
 */
export async function request<T>(run: () => Promise<T>, options: RequestOptions = {}): Promise<RequestResult<T>> {
  const { button, failed, region, signal } = options;
  if (button?.loading || signal?.aborted) return { ok: false };
  const mine = {};
  const away = (failed && !failed.hidden) || region?.dataset['state'] === 'error' ? new Promise((done) => setTimeout(done, AWAY)) : undefined;
  if (button) button.loading = true;
  if (failed) failed.hidden = true;
  if (region) { newest.set(region, mine); show(region, 'loading'); }
  let result: RequestResult<T>;
  try { result = { ok: true, value: await run() }; } catch (error) { await away; result = { ok: false, error }; }
  if (signal?.aborted) return { ok: false };
  if (button) button.loading = false;
  if (region && newest.get(region) !== mine) return { ok: false };
  if (failed) failed.hidden = result.ok;
  if (region) show(region, result.ok ? 'ready' : 'error');
  return result;
}
