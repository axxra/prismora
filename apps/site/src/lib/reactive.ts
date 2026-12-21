/**
 * Small helpers over Fyrqo's signals for the site's interactive parts:
 * - `state(v)`: a writable value whose objects and arrays are reactive all the way down (assigning `x.value.a = 1`
 *   or pushing to an array updates whatever read it), for state that is changed in place;
 * - `deep(obj)`: the same for an object that is never replaced (module state shared by islands);
 * - `bindable` and `lens`: a value a parent component can hand down to be written, as a two-way binding;
 * - `watch(fn)`: an effect in the browser, once the island is on the page (`fn` may return its cleanup);
 * - `attach(fn)`: behaviour for an element once it is on the page, as a `ref` (`fn` may return its cleanup);
 * - `started()`: whether the island is on the page yet, for markup that depends on what only the browser knows.
 *
 * Lists: `each(list, fn)` draws a list that is drawn once, or all again when it changes. A list whose rows must stay
 * the same elements while what marks them changes (a menu: the current page, an open group) is Fyrqo's
 * `<For each={list}>{(item) => …}</For>`, with everything that changes read in an attribute or a child of the row,
 * never in the body of the function (which runs once per row).
 */
import { effect, onMount as mount, onCleanup, signal } from 'fyrqo'

const RAW = Symbol('raw')
const proxies = new WeakMap<object, object>()

const plain = (v: object) => {
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === Array.prototype || proto === null
}

/** An object or array whose reads are tracked and whose writes update what read it (one version per object). */
export function deep<T>(value: T): T {
  if (value === null || typeof value !== 'object' || !plain(value) || (value as { [RAW]?: object })[RAW]) return value
  const known = proxies.get(value)
  if (known) return known as T
  const version = signal(0)
  const bump = () => {
    version.value = version.peek() + 1
  }
  const proxy = new Proxy(value as object, {
    get(target, key, receiver) {
      if (key === RAW) return target
      version.value
      return deep(Reflect.get(target, key, receiver))
    },
    has(target, key) {
      version.value
      return Reflect.has(target, key)
    },
    ownKeys(target) {
      version.value
      return Reflect.ownKeys(target)
    },
    set(target, key, next) {
      const before = Reflect.get(target, key)
      const raw = unwrap(next)
      const done = Reflect.set(target, key, raw)
      if (before !== raw || Array.isArray(target)) bump()
      return done
    },
    deleteProperty(target, key) {
      const done = Reflect.deleteProperty(target, key)
      bump()
      return done
    },
  })
  proxies.set(value, proxy)
  return proxy as T
}

/** The object behind a `deep` proxy. */
function unwrap<T>(value: T): T {
  return value !== null && typeof value === 'object' ? ((value as { [RAW]?: T })[RAW] ?? value) : value
}

/**
 * A plain copy of reactive state (for storage, `postMessage` or comparison). It reads through the reactive objects, so
 * a snapshot taken in an effect or `computed` follows changes at every level, as Svelte's `$state.snapshot` does.
 */
export function snapshot<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (!plain(unwrap(value) as object)) return unwrap(value)
  if (Array.isArray(value)) return Array.from(value as unknown[], (x) => snapshot(x)) as T
  return Object.fromEntries(Object.entries(value).map(([k, x]) => [k, snapshot(x)])) as T
}

export interface Value<T> {
  value: T
  peek(): T
}

/** A writable value; objects and arrays put in it are reactive all the way down. */
export function state<T>(initial: T): Value<T>
export function state<T>(): Value<T | undefined>
export function state<T>(initial?: T): Value<T | undefined> {
  const s = signal<T | undefined>(deep(initial))
  return {
    get value() {
      return s.value
    },
    set value(next) {
      s.value = deep(next)
    },
    peek: () => s.peek(),
  }
}

const LENS = Symbol('lens')
type Lens<T> = Value<T> & { [LENS]: true }

/**
 * A two-way binding handed to a child component: the child reads and writes the parent's value through it. Typed
 * as the value, as the child's prop is; the child's `bindable` tells the two apart.
 */
export function lens<T>(get: () => T, set: (value: T) => void): T
export function lens<T>(get: () => T, set: (value: T) => void): unknown {
  const l: Lens<T> = {
    [LENS]: true,
    get value() {
      return get()
    },
    set value(next) {
      set(next)
    },
    peek: get,
  }
  return l
}

/** A two-way binding of a whole state value, for a child's bindable prop: `value={bindTo(fw)}`. */
export function bindTo<T>(source: Value<T>): T {
  return lens(() => source.value, (value: T) => {
    source.value = value
  })
}

/** A `ref` that keeps the element in a state value: `ref={refTo(frame)}` for `const frame = state<HTMLIFrameElement>()`. */
export function refTo<E extends Element>(target: { value: E | undefined }): (el: Element) => void {
  return (el) => {
    target.value = el as E
  }
}

const isLens = (v: unknown): v is Lens<unknown> => typeof v === 'object' && v !== null && LENS in v

/**
 * A prop the parent may bind: written through to the parent when it handed a `lens`, otherwise held here (starting
 * from the value it was given, or `fallback`).
 */
export function bindable<T>(prop: () => T, fallback?: NonNullable<T>): Value<T> {
  const given = prop()
  const own = state<T>((isLens(given) ? undefined : given) ?? (fallback as T))
  return {
    get value() {
      const p = prop()
      if (isLens(p)) return (p.value ?? fallback) as T
      return own.value
    },
    set value(next) {
      const p = prop()
      if (isLens(p)) p.value = next
      else own.value = next
    },
    peek: () => {
      const p = prop()
      return (isLens(p) ? p.peek() : own.peek()) as T
    },
  }
}

/** An effect that runs in the browser once the island is on the page, again when what it read changes. */
export function watch(fn: () => void | (() => void)): void {
  onMount(() =>
    effect(() => {
      const cleanup = fn()
      if (typeof cleanup === 'function') onCleanup(cleanup)
    }),
  )
}

/**
 * Behaviour for an element once it is on the page, as a `ref`: `ref={attach(scrollable)}` (Svelte's `{@attach}`).
 * It runs again when state it read changes, after the cleanup it returned.
 */
export function attach<E extends Element>(...fns: ((el: E) => void | (() => void))[]): (el: Element) => void {
  return (el) => {
    onMount(() =>
      effect(() => {
        for (const fn of fns) {
          const cleanup = fn(el as E)
          if (typeof cleanup === 'function') onCleanup(cleanup)
        }
      }),
    )
  }
}

/**
 * Whether the island is on the page: false while it is first drawn (on the server, and in the browser while it takes
 * over the markup the server sent), true from then on. The server draws for a wide screen, no saved choice and an
 * address without a #hash; markup that differs by any of them asks this first (`on() && !chrome.toc`), so the first
 * render in the browser is the server's and the island is not thrown away and drawn again (`fyrqo:mismatch`). What
 * the browser knows is applied right after, before the next paint. Attributes may read it at once: an attribute that
 * differs is written, not a mismatch.
 */
export function started(): () => boolean {
  const on = signal(false)
  mount(() => {
    on.value = true
    return undefined
  })
  return () => on.value
}

/** The next microtask, after effects caused by the writes before it have run. */
export const tick = (): Promise<void> => Promise.resolve()

/** Listens for `type` on `target`; returns the function that stops listening (Svelte's `on`). */
export function on<E extends Event = Event>(target: EventTarget, type: string, fn: (event: E) => void, options?: AddEventListenerOptions): () => void {
  target.addEventListener(type, fn as EventListener, options);
  return () => target.removeEventListener(type, fn as EventListener, options);
}

/** Load panel code on demand. Reopening shares the import and retries a failed download. */
export function lazyPanel<T>(load: () => Promise<T>) {
  const panel = signal<T | 'idle' | 'loading' | 'failed'>('idle')
  let disposed = false
  onMount(() => () => { disposed = true })
  const open = () => {
    const current = panel.peek()
    if (current !== 'idle' && current !== 'failed') return
    panel.value = 'loading'
    void load().then(
      (component) => { if (!disposed) panel.value = component },
      () => { if (!disposed) panel.value = 'failed' },
    )
  }
  return { panel, open }
}

/** Each item of a list (an array, any iterable, an array-like, or nothing) drawn by `fn` (Svelte's `{#each}`). */
export function each<T, R>(list: Iterable<T> | ArrayLike<T> | null | undefined, fn: (item: T, index: number) => R): R[] {
  return Array.from(list ?? [], fn);
}

/**
 * Runs `fn` once the island is on the page (Svelte's `onMount`): it may be async, and the function it returns (not a
 * promise of one) cleans up when the island goes.
 */
export function onMount(fn: () => unknown): void {
  mount(() => {
    const result = fn()
    return typeof result === 'function' ? (result as () => void) : undefined
  })
}

/**
 * An element's size as it changes (Svelte's `bind:clientWidth` and the like), for `attach`:
 * `ref={attach(boxSize('clientWidth', (w) => (width.value = w)))}`.
 */
export function boxSize(
  key: 'clientWidth' | 'clientHeight' | 'offsetWidth' | 'offsetHeight',
  set: (value: number) => void,
): (el: Element) => () => void {
  return (el) => {
    const read = () => set((el as HTMLElement)[key])
    const seen = new ResizeObserver(read)
    seen.observe(el)
    read()
    return () => seen.disconnect()
  }
}
