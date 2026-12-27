/**
 * A value that survives a reload: kept in `localStorage` (or `sessionStorage`), shared between tabs, and
 * observable, so it plugs into any framework's state. Works without storage too (private mode, a server): the value
 * then lives in memory.
 */
export interface Persisted<T> {
  /** The current value. */
  get(): T;
  /** Store a value, or a function of the old one. */
  set(value: T | ((old: T) => T)): void;
  /** Go back to the initial value and remove the stored one. */
  clear(): void;
  /** Call `fn` now and after every change, in this tab or another. Returns the function that stops it. */
  subscribe(fn: (value: T) => void): () => void;
}
export interface PersistedOptions<T> {
  /** `local` (default) lasts until cleared; `session` lasts until the tab closes. */
  storage?: 'local' | 'session' | undefined;
  /** Follow changes made in other tabs (default true; `local` only). */
  sync?: boolean | undefined;
  /** Check a stored value before using it (after you changed its shape). Return false to fall back to the initial value. */
  validate?: ((value: unknown) => value is T) | undefined;
}

export function persisted<T>(key: string, initial: T, options: PersistedOptions<T> = {}): Persisted<T> {
  const area = (): Storage | undefined => {
    try { return typeof window === 'undefined' ? undefined : options.storage === 'session' ? window.sessionStorage : window.localStorage; } catch { return undefined; }
  };
  const isChange = (next: T | ((old: T) => T)): next is (old: T) => T => typeof next === 'function';
  const parse = (raw: string | null | undefined): T => {
    if (raw === null || raw === undefined) return initial;
    // Without `validate` the app says itself that what it stored has this shape.
    try { const v: unknown = JSON.parse(raw); return !options.validate || options.validate(v) ? v as T : initial; } catch { return initial; }
  };
  let value = initial;
  let loaded = false;
  const load = () => { if (!loaded) { loaded = true; try { value = parse(area()?.getItem(key)); } catch { value = initial; } } };
  const subs = new Set<(value: T) => void>();
  const tell = () => { for (const fn of subs) fn(value); };
  // localStorage.clear() in another tab sends one event with a null key for the entire area.
  const onStorage = (e: StorageEvent) => { if ((e.key === key || e.key === null) && e.storageArea === area()) { value = parse(e.newValue); tell(); } };
  return {
    get() { load(); return value; },
    set(next) {
      load();
      value = isChange(next) ? next(value) : next;
      try { area()?.setItem(key, JSON.stringify(value)); } catch { /* full or blocked: the value still holds for this page */ }
      tell();
    },
    clear() {
      loaded = true; value = initial;
      try { area()?.removeItem(key); } catch { /* blocked */ }
      tell();
    },
    subscribe(fn) {
      load();
      if (subs.size === 0 && options.sync !== false && options.storage !== 'session' && typeof window !== 'undefined') window.addEventListener('storage', onStorage);
      subs.add(fn);
      fn(value);
      return () => {
        subs.delete(fn);
        if (subs.size === 0 && typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
      };
    },
  };
}
