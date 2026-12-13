/**
 * Server-side data for components that search or page through remote data (combobox, data table, command palette,
 * select). Two ways to connect an API:
 * - `src`: a URL template such as `/api/users?q={query}&page={page}`; the response is JSON, and `*-path` / `*-key`
 *   attributes say where the list is and which fields to use.
 * - `loader`: your own `async (query, { signal }) => data` for anything else (auth headers, GraphQL, custom shapes).
 * `RemoteRequest` adds debouncing, cancels superseded requests (AbortController) and ignores stale responses, and
 * tracks loading and error state for the host to render.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';

export interface LoadContext {
  /** Aborted when a newer request supersedes this one or the element is removed. Pass it to `fetch`. */
  signal: AbortSignal;
}
export type Loader<Q, T> = (query: Q, ctx: LoadContext) => Promise<T>;

/** Read a dotted path (`data.items`, `results.0.name`) from a response; an empty path returns the value itself. */
export function pick(value: unknown, path?: string | null): unknown {
  if (!path) return value;
  let cur: unknown = value;
  for (const key of path.split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

/** First defined field among `keys` (e.g. `['value', 'id']`). */
export function field(item: unknown, keys: readonly (string | undefined | null)[]): unknown {
  if (item == null || typeof item !== 'object') return item;
  for (const k of keys) {
    if (!k) continue;
    const v = pick(item, k);
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

type ParamValue = string | number | boolean | null | undefined | readonly (string | number)[];

/**
 * Fill `{name}` placeholders in a URL template (values URL-encoded; missing ones become empty). Parameters not used
 * by a placeholder are appended as query parameters when `append` is true (arrays repeat the key; empty values skipped).
 */
export function buildUrl(template: string, params: Record<string, ParamValue>, append = false): string {
  const used = new Set<string>();
  const enc = (v: ParamValue) => (Array.isArray(v) ? v.map((x) => encodeURIComponent(String(x))).join(',') : encodeURIComponent(v == null ? '' : String(v)));
  let url = template.replace(/\{(\w+)\}/g, (_, k: string) => { used.add(k); return enc(params[k]); });
  if (!append) return url;
  const extra: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (used.has(k) || v == null || v === '' || v === false) continue;
    for (const x of Array.isArray(v) ? v : [v]) extra.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(x))}`);
  }
  if (extra.length) url += (url.includes('?') ? (/[?&]$/.test(url) ? '' : '&') : '?') + extra.join('&');
  return url;
}

/** GET JSON (credentials follow the page's same-origin default). Throws on HTTP errors with the status in the message. */
export async function fetchJson(url: string, signal: AbortSignal, init: RequestInit = {}): Promise<unknown> {
  const res = await fetch(url, { ...init, signal, headers: { Accept: 'application/json', ...(init.headers ?? {}) } });
  if (!res.ok) throw new Error(`Request failed (${res.status}${res.statusText ? ` ${res.statusText}` : ''})`);
  return res.json();
}

export const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

export interface RemoteRequestOptions<Q, T> {
  run: Loader<Q, T>;
  /** Called with the result of the latest request only. */
  done: (result: T, query: Q) => void;
  /** Called when the latest request fails (not when it is aborted). */
  failed?: ((error: unknown, query: Q) => void) | undefined;
  /** Debounce in ms for `request(q)` (0 = immediate). */
  debounce?: (() => number) | undefined;
}

/** Debounced, cancellable, race-safe remote request bound to an element's lifecycle. */
export class RemoteRequest<Q, T> implements ReactiveController {
  /** A request is running, or the one that replaces it is waiting to start (so a loading bar does not blink between the two). */
  loading = false;
  /** A request is scheduled (debouncing) or running: show "loading" rather than "no results" for a stale list. */
  pending = false;
  error: unknown = undefined;
  #timer?: ReturnType<typeof setTimeout> | undefined;
  #ctrl?: AbortController | undefined;
  #seq = 0;
  #last?: Q | undefined;

  constructor(private readonly host: ReactiveControllerHost, private readonly opts: RemoteRequestOptions<Q, T>) {
    host.addController(this);
  }
  /** The query a disconnect cut off (waiting or running), asked again on reconnect: an element moved in the page
   * (into a dialog, a tab…) still loads. One that had already loaded is not asked again. */
  #resume?: Q | undefined;
  #queued?: Q | undefined;
  hostConnected() { const q = this.#resume; this.#resume = undefined; if (q !== undefined) this.request(q, true); }
  hostDisconnected() { if (this.pending || this.loading) this.#resume = this.#queued; this.cancel(); }

  /** Load `query` after the debounce (or now with `immediate`); any pending or running request is superseded. */
  request(query: Q, immediate = false): void {
    this.#queued = query;
    clearTimeout(this.#timer);
    // The request this one replaces is over now, not when the new one starts: its answer, or its failure, arriving
    // while the new query waits out its debounce is for a query nobody is asking any more.
    this.#seq++;
    this.#ctrl?.abort();
    this.#ctrl = undefined;
    if (!this.pending) { this.pending = true; this.host.requestUpdate(); }
    const wait = immediate ? 0 : (this.opts.debounce?.() ?? 0);
    if (wait > 0) this.#timer = setTimeout(() => void this.#run(query), wait);
    else void this.#run(query);
  }
  /** Run the last query again (e.g. a Retry button). */
  retry(): void { if (this.#last !== undefined) this.request(this.#last, true); }
  /** Stop waiting: cancel the debounce timer and abort the running request. */
  cancel(): void {
    clearTimeout(this.#timer);
    this.#ctrl?.abort();
    this.#ctrl = undefined;
    if (this.loading || this.pending) { this.loading = false; this.pending = false; this.host.requestUpdate(); }
  }

  async #run(query: Q) {
    this.#ctrl?.abort();
    const ctrl = (this.#ctrl = new AbortController());
    const seq = ++this.#seq;
    this.#last = query;
    this.loading = true;
    this.error = undefined;
    this.host.requestUpdate();
    try {
      const result = await this.opts.run(query, { signal: ctrl.signal });
      if (seq !== this.#seq || ctrl.signal.aborted) return;
      this.opts.done(result, query);
    } catch (e) {
      if (seq !== this.#seq || isAbort(e) || ctrl.signal.aborted) return;
      this.error = e;
      this.opts.failed?.(e, query);
    } finally {
      if (seq === this.#seq) { this.loading = false; this.pending = false; this.#ctrl = undefined; this.host.requestUpdate(); }
    }
  }
}
