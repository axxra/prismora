/**
 * Browser helpers that every app ends up writing: keyboard shortcuts, copying, media queries, visibility,
 * scroll locking, focus trapping and touch gestures. Each returns a function that undoes it, so they fit any
 * framework's cleanup hook. Nothing runs on import, and each is a no-op where there is no document.
 */
import { focused } from '../focused';
import { sectionOf } from '../id-ref';
import { isMac } from '../is-mac';
import { parentScope } from '../locale';
import { beforePaint } from '../look';
import { reducedMotion } from '../reduced-motion';
import { shortcutKey } from '../shortcut-key';

const hasDom = () => typeof document !== 'undefined';
const noop = () => {};

// ---- Keyboard shortcuts ----
export interface HotkeyOptions {
  /** Where to listen (default: the document). */
  target?: Document | HTMLElement | undefined;
  /** Also fire while the reader types in a field (default false; shortcuts with Ctrl, Cmd or Alt, and Escape, always fire). */
  inFields?: boolean | undefined;
  /** Call `preventDefault()` on a match (default true). */
  preventDefault?: boolean | undefined;
}
const typing = (e: Event) => {
  const el = e.composedPath()[0] as HTMLElement | undefined;
  return !!el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName ?? ''));
};

/**
 * Run `handler` on a shortcut: `'mod+k'` (Cmd on Apple devices, Ctrl elsewhere), `'shift+?'`, `'escape'`, or a
 * sequence like `'g o'` (g, then o within a second). Several shortcuts: separate them with commas.
 */
export function hotkey(keys: string, handler: (e: KeyboardEvent) => void, options: HotkeyOptions = {}): () => void {
  if (!hasDom()) return noop;
  const target = options.target ?? document;
  const combos = keys.split(',').map((combo) => combo.trim().toLowerCase().split(/\s+/).map((step) => {
    const parts = step.split('+').map((p) => p.trim());
    const key = parts.pop() ?? '';
    return { key: key === 'space' ? ' ' : key === 'esc' ? 'escape' : key, mod: parts.includes('mod'), ctrl: parts.includes('ctrl'), meta: parts.includes('meta') || parts.includes('cmd'), alt: parts.includes('alt') || parts.includes('option'), shift: parts.includes('shift') };
  }));
  const progress = combos.map(() => 0);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onKey = (ev: Event) => {
    const e = ev as KeyboardEvent;
    if (e.key === undefined) return;   // autofill dispatches keydown without a key
    const key = shortcutKey(e);
    if (['shift', 'control', 'alt', 'meta'].includes(key)) return;
    combos.forEach((steps, i) => {
      const step = steps[progress[i]!]!;
      const ctrl = step.ctrl || (step.mod && !isMac());
      const meta = step.meta || (step.mod && isMac());
      // A symbol typed with Shift ("?") matches without naming shift.
      const shiftOk = step.shift ? e.shiftKey : (!e.shiftKey || !/^[a-z0-9]$/.test(key) && key.length === 1);
      const hit = key === step.key && e.ctrlKey === ctrl && e.metaKey === meta && e.altKey === step.alt && shiftOk;
      const plain = !ctrl && !meta && !step.alt && key !== 'escape';
      if (!hit || (plain && !options.inFields && typing(e))) { progress[i] = hit ? progress[i]! : 0; return; }
      if (progress[i]! < steps.length - 1) {
        progress[i] = progress[i]! + 1;
        clearTimeout(timer);
        timer = setTimeout(() => progress.fill(0), 1000);
        return;
      }
      progress[i] = 0;
      if (options.preventDefault !== false) e.preventDefault();
      handler(e);
    });
  };
  target.addEventListener('keydown', onKey);
  return () => { target.removeEventListener('keydown', onKey); clearTimeout(timer); };
}

/** The shortcut as the reader's keyboard shows it: `'mod+k'` → "⌘K" on Apple devices, "Ctrl+K" elsewhere. */
export function hotkeyLabel(keys: string): string {
  const mac = isMac();
  const names: Record<string, string> = mac
    ? { mod: '⌘', cmd: '⌘', meta: '⌘', ctrl: '⌃', alt: '⌥', option: '⌥', shift: '⇧', enter: '↵', escape: 'Esc', esc: 'Esc', space: 'Space' }
    : { mod: 'Ctrl', cmd: 'Win', meta: 'Win', ctrl: 'Ctrl', alt: 'Alt', option: 'Alt', shift: 'Shift', enter: 'Enter', escape: 'Esc', esc: 'Esc', space: 'Space' };
  return keys.split(',')[0]!.trim().split(/\s+/).map((step) => step.split('+').map((p) => names[p.toLowerCase()] ?? (p.length === 1 ? p.toUpperCase() : p[0]!.toUpperCase() + p.slice(1))).join(mac ? '' : '+')).join(' ');
}

// ---- Clipboard ----
/** Copy text. Resolves to false when the browser refuses (no permission, insecure page without a fallback). */
export async function copyText(text: string): Promise<boolean> {
  if (!hasDom()) return false;
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through to the selection method */ }
  const area = Object.assign(document.createElement('textarea'), { value: text });
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;inset:0 auto auto 0;opacity:0';
  document.body.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  area.remove();
  return ok;
}

// ---- Media queries and breakpoints ----
/** Call `fn` now and whenever a media query starts or stops matching. */
export function watchMedia(query: string, fn: (matches: boolean) => void): () => void {
  if (typeof matchMedia !== 'function') return noop;
  const mq = matchMedia(query);
  const on = () => fn(mq.matches);
  on();
  mq.addEventListener('change', on);
  return () => mq.removeEventListener('change', on);
}
export type Breakpoint = 'phone' | 'tablet' | 'desktop';
/** The size class the components use: phone under 40rem, tablet up to 64rem, desktop from there. */
export function breakpoint(): Breakpoint {
  if (typeof matchMedia !== 'function') return 'desktop';
  return matchMedia('(width < 40rem)').matches ? 'phone' : matchMedia('(width < 64rem)').matches ? 'tablet' : 'desktop';
}
/** Call `fn` now and whenever the size class changes. */
export function watchBreakpoint(fn: (bp: Breakpoint) => void): () => void {
  let last: Breakpoint | undefined;
  const check = () => { const bp = breakpoint(); if (bp !== last) { last = bp; fn(bp); } };
  const offs = [watchMedia('(width < 40rem)', check), watchMedia('(width < 64rem)', check)];
  return () => offs.forEach((off) => off());
}
/** True when the reader asked for less motion: what the theme set on the page (`data-motion`), else the system setting. */
export const prefersReducedMotion = (): boolean => reducedMotion();

// ---- Visibility ----
export interface InViewOptions { /** Stop after the first time it is seen. */ once?: boolean | undefined; /** Grow or shrink the area that counts, e.g. `'200px'` to load early. */ margin?: string | undefined; /** Part that must be visible, 0 to 1. */ threshold?: number | undefined }
/** Call `fn(true)` when the element scrolls into view and `fn(false)` when it leaves (lazy loading, "seen" tracking, starting animations). */
export function inView(el: Element, fn: (visible: boolean, entry: IntersectionObserverEntry) => void, options: InViewOptions = {}): () => void {
  if (typeof IntersectionObserver !== 'function') return noop;
  // Only what was given: an IntersectionObserverInit property may be left out but not set to undefined.
  const init: IntersectionObserverInit = {};
  if (options.margin !== undefined) init.rootMargin = options.margin;
  if (options.threshold !== undefined) init.threshold = options.threshold;
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      fn(entry.isIntersecting, entry);
      if (entry.isIntersecting && options.once) io.disconnect();
    }
  }, init);
  io.observe(el);
  return () => io.disconnect();
}

// ---- Parts of markup ----
/**
 * The element `selector` finds in `scope`, for markup that must have it (a template's parts): one that is missing
 * throws, naming the selector, instead of failing later on `null`. A tag name types it (`part(row, 'pm-progress')`);
 * for another selector `T` names what it is (`part<PmInput>(form, '[name="email"]')`).
 */
export function part<K extends keyof HTMLElementTagNameMap>(scope: ParentNode, selector: K): HTMLElementTagNameMap[K];
export function part<T extends Element = HTMLElement>(scope: ParentNode, selector: string): T;
export function part(scope: ParentNode, selector: string): Element {
  const el = scope.querySelector(selector);
  if (!el) throw new Error(`Nothing matches ${selector} in this markup`);
  return el;
}
/** The element an event came from, or its nearest ancestor that matches `selector`: what a delegated listener acts on. */
export function closestTarget<T extends Element = HTMLElement>(e: Event, selector: string): T | null {
  return e.target instanceof Element ? e.target.closest<T>(selector) : null;
}
/** `part` by `data-ref` (or another attribute): `const ref = refs(root)`, then `ref('total')` or `ref<PmInput>('email')`. */
export const refs = (root: ParentNode, attribute = 'data-ref') =>
  <T extends Element = HTMLElement>(name: string): T => part<T>(root, `[${attribute}="${name}"]`);

// ---- Table of contents ----
export interface FollowHeadingsOptions {
  /** More room at the top, in pixels, on top of each heading's own `scroll-margin-top` (where a link to it lands). */
  offset?: number | undefined;
  /**
   * Called with the id of the section being read each time it changes. Given, the links are left as they are: draw
   * the mark yourself (a framework that renders `aria-current` from state).
   */
  onChange?: ((id: string) => void) | undefined;
}
/**
 * Mark the link of a table of contents (`.pm-toc`) whose section is being read: `aria-current="location"` on the
 * link (`#id`, or the page's own address with it) of the last heading scrolled up to where a link to it lands (the
 * page's `scroll-padding-top` plus the heading's `scroll-margin-top`), the first one before that, and the last one the
 * page can show once it can scroll no further. Links to ids the page lacks are left alone until it has them: an article
 * may come later, or give way to the next one. It follows the page and any scrolling container the page sits in. The
 * first mark comes with the next frame, before it is painted.
 */
export function followHeadings(toc: ParentNode, options: FollowHeadingsOptions = {}): () => void {
  if (!hasDom()) return noop;
  const pairs = [...toc.querySelectorAll('a[href*="#"]')].map((link): { link: Element; target?: HTMLElement | null; margin: number } => ({ link, margin: 0 }));
  const [first] = pairs;
  if (!first) return noop;
  // Firefox warns about a search for no id at all (a link to the top of the page).
  const heading = (p: { link: Element }) => { const id = sectionOf(p.link); return id ? document.getElementById(id) : null; };
  /** There is a heading for a link that has none, or one that is gone. */
  const came = () => pairs.some((p) => !p.target?.isConnected && heading(p));
  // A link lands its heading below the page's scroll-padding-top (a sticky header's room) plus the heading's own
  // scroll-margin-top: a heading scrolled there is the one being read.
  const measure = () => {
    const padding = Number.parseFloat(getComputedStyle(document.scrollingElement ?? document.documentElement).scrollPaddingTop) || 0;
    for (const p of pairs) {
      if (p.target && !p.target.isConnected) seen.unobserve(p.target);
      p.target = heading(p);
      if (!p.target) continue;
      seen.observe(p.target);
      p.margin = padding + (Number.parseFloat(getComputedStyle(p.target).scrollMarginTop) || 0) + (options.offset ?? 0);
    }
  };
  const reading = () => {
    if (came()) measure();
    const root = document.scrollingElement ?? document.documentElement;
    const end = root.scrollTop + innerHeight >= root.scrollHeight - 2;
    let current: typeof first | undefined;
    for (const p of pairs) {
      // In a view that is not shown nothing is read.
      if (!p.target?.getClientRects().length) continue;
      const top = p.target.getBoundingClientRect().top;
      // One pixel of slack: a link scrolls its heading to a fraction of a pixel below the margin.
      if (!current || top <= p.margin + 1 || (end && root.scrollTop > 0 && top < innerHeight)) current = p;
    }
    return current;
  };
  let shown: Element | undefined;
  const mark = (current = reading()) => {
    if (!current?.target || current.link === shown) return;
    shown = current.link;
    if (options.onChange) { options.onChange(current.target.id); return; }
    for (const p of pairs) {
      if (p === current) p.link.setAttribute('aria-current', 'location');
      else p.link.removeAttribute('aria-current');
    }
  };
  let frame = 0;
  const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; mark(); }); };
  const resized = () => { measure(); later(); };
  /** The view they are in is shown. */
  const seen = new ResizeObserver(later);
  const arrivals = new MutationObserver(() => { if (came()) later(); });
  arrivals.observe(document, { childList: true, subtree: true, attributeFilter: ['id'] });
  let following = true;
  beforePaint(first.link, () => {
    if (!following) return;
    measure();
    const current = reading();
    return () => mark(current);
  });
  // In the capture phase: a scroll of the page reaches the document, and so does one of a container it sits in.
  document.addEventListener('scroll', later, { passive: true, capture: true });
  addEventListener('resize', resized, { passive: true });
  addEventListener('hashchange', later);
  return () => {
    following = false;
    cancelAnimationFrame(frame);
    seen.disconnect();
    arrivals.disconnect();
    document.removeEventListener('scroll', later, { capture: true });
    removeEventListener('resize', resized);
    removeEventListener('hashchange', later);
  };
}

// ---- Scroll lock ----
let locks = 0;
let restore = noop;
/** Stop the page behind an overlay from scrolling, without the content jumping sideways. Locks stack: the page scrolls again when the last one is released. */
export function lockScroll(): () => void {
  if (!hasDom()) return noop;
  if (locks++ === 0) {
    const root = document.documentElement;
    const before = { overflow: root.style.overflow, gutter: root.style.scrollbarGutter };
    if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    root.style.overflow = 'hidden';
    restore = () => { root.style.overflow = before.overflow; root.style.scrollbarGutter = before.gutter; };
  }
  let done = false;
  return () => { if (done) return; done = true; if (--locks === 0) restore(); };
}

// ---- Focus ----
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"], summary';
/** The elements inside `root` that Tab stops at, in order (custom elements that take focus count too). */
export function focusable(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(`${FOCUSABLE}, *`)].filter((el) => {
    const custom = el.tagName.includes('-') && el.shadowRoot?.delegatesFocus && !el.hasAttribute('disabled');
    return (custom || el.matches(FOCUSABLE)) && !el.closest('[inert]') && el.getClientRects().length > 0;
  });
}
/** Whether `el` still holds the focus: on the page, drawn, in no part that is inert, and neither it nor the element it is a part of disabled. */
function holdsFocus(el: Element): boolean {
  if (!el.isConnected || !el.getClientRects().length) return false;
  for (let at: Element | undefined = el; at;) {
    if (at.matches(':disabled') || at.closest('[inert]') || Reflect.get(at, 'disabled') === true) return false;
    const root = at.getRootNode();
    at = root instanceof ShadowRoot ? root.host : undefined;
  }
  return true;
}
/** The dialog that `el` is drawn in: a `pm-dialog` has its `<dialog>` inside, around the slot that `el` is in. */
function dialogOf(el: Element): HTMLDialogElement | undefined {
  for (let at: Element | null = el; at; at = parentScope(at)) if (at instanceof HTMLDialogElement) return at;
  return undefined;
}
/**
 * What takes the place of `el` once it is gone: the same control of the row that is there now, the next one or else the
 * one before, or the nearest part of the page that was around it and still is. In an open dialog that is the dialog at
 * most, as nothing outside it takes the focus.
 */
function inPlaceOf(el: Element): () => Element | undefined {
  const action = el.getAttribute('data-action');
  // Another button beside it does something else, so a button needs the same action. Any field or tag of its kind will do.
  const same = action ? `[data-action="${CSS.escape(action)}"]` : /^(a|button|pm-button)$/.test(el.localName) ? '' : el.localName;
  const around: { part: Element; rows: ParentNode; at: number }[] = [];
  for (let at = el, rows; (rows = at.parentNode); ) {
    const part = rows instanceof ShadowRoot ? rows.host : at.parentElement;
    if (!part) break;
    around.push({ part, rows, at: [...rows.children].indexOf(at) });
    at = part;
  }
  const dialog = dialogOf(el);
  const place = () => {
    const here = around.find(({ part }) => part.isConnected && part.getClientRects().length);
    if (!here || !same) return here?.part;
    const rows = [...here.rows.children];
    const control = [...rows.slice(here.at), ...rows.slice(0, here.at).reverse()]
      .flatMap((row) => [row, ...row.querySelectorAll(same)]).find((c) => c.matches(same) && holdsFocus(c));
    const root = control?.shadowRoot;
    return (root && !root.delegatesFocus ? focusable(root)[0] : undefined) ?? control ?? here.part;
  };
  return () => {
    const found = place();
    return dialog?.open && (!found || dialogOf(found) !== dialog) ? dialog : found;
  };
}
/** The control that has the focus: an element of this library is one, and any that gives its focus on. In another component it is what has the focus in there. */
function activeControl(): Element | null {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement && !el.shadowRoot.delegatesFocus && !el.localName.startsWith('pm-')) el = el.shadowRoot.activeElement;
  return el === document.body ? null : el;
}
/** Whether `el`, or a part of the page around it, was taken out since the last question. Put in again elsewhere it is on the page as before, without the focus. */
function movesOf(el: Element | null): { moved: () => boolean; stop: () => void } {
  const around = new Set<Node>();
  let out = false;
  const note = (records: MutationRecord[]) => { out ||= records.some((r) => [...r.removedNodes].some((node) => around.has(node))); };
  const watch = new MutationObserver(note);
  for (let at = el; at; at = parentScope(at)) {
    around.add(at);
    if (!at.parentElement) watch.observe(at.getRootNode(), { childList: true, subtree: true });
  }
  return { moved: () => { note(watch.takeRecords()); const was = out; out = false; return was; }, stop: () => watch.disconnect() };
}
/**
 * Make a change that may take away what has the focus (a form gives way to its result, a row is deleted, a button
 * hides itself) and keep the focus where the person works. Focus that is still on the page stays where it is, also on a
 * row that moves up or down. When what had it is hidden, removed or disabled by the change, it goes to what `next`
 * gives; without `next`, to the same control of the next row (one with the same `data-action`, or a field or tag of its
 * kind), or to the nearest part of the page around it, which in a dialog is the dialog.
 *
 * The focus is looked after once more in the next frame, when the elements have drawn the change. A change that takes
 * time (it asks first, sends a request or closes a dialog) gives its promise: then again when that is done.
 *
 * `next` is asked after the change, so it can name something the change made, and also when nothing had the focus (a
 * tap, or a press in Safari, gives a button none). An element that takes no focus by itself (a result, a heading, a
 * list) takes it with a `tabindex="-1"` that goes when the focus does.
 */
export function keepFocus(change: () => unknown, next?: () => HTMLElement | null | undefined): void {
  if (!hasDom()) { change(); return; }
  const pressed = activeControl();
  const before = pressed && focused();
  const other = !next && pressed ? inPlaceOf(pressed) : undefined;
  const moves = movesOf(before);
  const look = (first: boolean) => {
    const holds = !!before && holdsFocus(before);
    const moved = moves.moved() && holds;
    // Later the person may have gone somewhere else by a tap: only what the change took away is given back.
    if (!first && (!before || (holds && !moved))) return;
    const now = focused();
    if (now && now !== document.body && holdsFocus(now)) return;
    const found = moved ? before : (next ?? other)?.();
    const el = found instanceof HTMLElement ? found : undefined;
    el?.focus();
    // What had the focus is still named as the active element until the next frame, also when it is inside `el`.
    if (!el || el.hasAttribute('tabindex') || (focused() !== before && el.matches(':focus-within'))) return;
    el.tabIndex = -1;
    el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true });
    el.focus();
  };
  // An element draws what changed in it a moment later.
  const drawn = (last: boolean) => requestAnimationFrame(() => { look(false); if (last) moves.stop(); });
  let done: unknown;
  try { done = change(); } finally { look(true); drawn(!(done instanceof Promise)); }
  if (done instanceof Promise) void done.finally(() => { look(false); drawn(true); });
}
/**
 * Keep Tab inside `el` (for your own popups; `<pm-dialog>` and `<pm-drawer>` already do this). Focus moves in,
 * and goes back to where it was when you release it.
 */
export function trapFocus(el: HTMLElement, options: { initial?: HTMLElement | null } = {}): () => void {
  if (!hasDom()) return noop;
  const before = focused();
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = focusable(el);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0]!; const last = items.at(-1)!;
    const active = (el.getRootNode() as Document | ShadowRoot).activeElement ?? document.activeElement;
    if (e.shiftKey && (active === first || !el.contains(active))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !el.contains(active))) { e.preventDefault(); first.focus(); }
  };
  el.addEventListener('keydown', onKey);
  (options.initial ?? focusable(el)[0] ?? el).focus();
  return () => { el.removeEventListener('keydown', onKey); if (before instanceof HTMLElement) before.focus(); };
}

// ---- Gestures ----
/** Call `fn` when the element is pressed and held (default 500 ms) without moving: touch, pen or mouse. */
export function longPress(el: HTMLElement, fn: (e: PointerEvent) => void, ms = 500): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: PointerEvent | undefined;
  const clear = () => { clearTimeout(timer); timer = undefined; start = undefined; };
  const down = (e: PointerEvent) => { if (e.button !== 0) return; start = e; clearTimeout(timer); timer = setTimeout(() => { if (start) fn(start); clear(); }, ms); };
  const move = (e: PointerEvent) => { if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 10) clear(); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  for (const name of ['pointerup', 'pointercancel', 'pointerleave'] as const) el.addEventListener(name, clear);
  return () => {
    clear();
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    for (const name of ['pointerup', 'pointercancel', 'pointerleave'] as const) el.removeEventListener(name, clear);
  };
}

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';
/** Call `fn` with the direction when a finger or pen swipes across the element (at least `distance` px, mostly along one axis). */
export function swipe(el: HTMLElement, fn: (direction: SwipeDirection, e: PointerEvent) => void, distance = 48): () => void {
  let start: PointerEvent | undefined;
  const down = (e: PointerEvent) => { if (e.pointerType !== 'mouse') start = e; };
  const up = (e: PointerEvent) => {
    if (!start) return;
    const dx = e.clientX - start.clientX; const dy = e.clientY - start.clientY;
    start = undefined;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < distance) return;
    if (Math.abs(dx) > Math.abs(dy) * 1.5) fn(dx < 0 ? 'left' : 'right', e);
    else if (Math.abs(dy) > Math.abs(dx) * 1.5) fn(dy < 0 ? 'up' : 'down', e);
  };
  const cancel = () => { start = undefined; };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); };
}
