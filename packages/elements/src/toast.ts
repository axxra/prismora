import { language, type MessageKey } from './messages';
import { nextId } from './id';
import { adoptShared } from './register';
import { transitionSheet } from './transition-sheet';
import buttonCss from './styles/button';
import overlayCss from './styles/overlay';
import toastCss from './styles/toast';
import { ControlledPresence, transitionName, type TransitionName } from './transition';
import { focused } from './focused';
import { builtIn, parentScope } from './locale';
import { isPhone } from './sheet';
import { shared } from './shared';
import { drawIcon } from './draw-icon';
import { CLOSE, toneShape } from './shapes';
import { announce, modalAround } from './announce';

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

export type ToastPosition = 'top-start' | 'top-center' | 'top-end' | 'bottom-start' | 'bottom-center' | 'bottom-end';
export type ToastTone = 'accent' | 'neutral' | 'success' | 'warning' | 'danger' | 'info';
export interface ToastOptions {
  title?: string | undefined;
  description?: string | undefined;
  tone?: ToastTone | undefined;
  /** ms before auto-dismiss; 0 = persistent (default for danger/warning and toasts with an action). */
  duration?: number | undefined;
  action?: { label: string; onClick: () => void };
  /** Reuse an id to update a toast in place instead of stacking a new one. */
  id?: string | undefined;
  /** Show a spinner instead of the tone icon (used by `toast.promise`). */
  loading?: boolean | undefined;
  /** Hide the close button. */
  dismissible?: boolean | undefined;
  /** Called after the toast is removed. */
  onDismiss?: (() => void) | undefined;
  /**
   * How it comes and goes: `none`, `fade`, `scale`, `slide-up`, `slide-down`, `slide-start`, `slide-end`, `expand`
   * or `custom`. Default: the toaster's `transition`, else a slide from the edge it stacks at. The toast element fires
   * `pm-open-start`, `pm-open-end`, `pm-close-start` and `pm-close-end` (they bubble to the toaster); it is removed
   * after its exit.
   */
  transition?: TransitionName | undefined;
}

const sheets = [transitionSheet, overlayCss, buttonCss, toastCss];

/** Region that holds toasts (created on demand; a `<pm-toaster>` element configures it). */
function toaster(): HTMLElement {
  adoptShared(sheets);
  let region = document.querySelector<HTMLElement>('pm-toaster, [data-pm-toaster]');
  if (!region) {
    region = document.createElement('div');
    region.dataset['pmToaster'] = '';
    region.role = 'region';
    document.body.append(region);
  }
  return region;
}
const positionOf = (region: HTMLElement) => region.getAttribute('position') ?? 'bottom-end';

// A top-layer popover is still inert if its DOM parent lies outside the active modal.
// Follow focus through nested shadow trees and slots, including controls supplied by the app.
function activeModal(): Element | undefined {
  return modalAround(focused());
}

function restack(region: HTMLElement) {
  const position = positionOf(region);
  const pos = isPhone() && !region.hasAttribute('keep-position') ? `${position.split('-')[0]}-center` : position;
  const toasts = [...LIVE.values()].reverse();
  for (const { el } of toasts) el.dataset['position'] = pos;
  // Batch layout reads before offset writes so stacking does not reflow once per notification.
  const heights = toasts.map(({ el }) => el.offsetHeight);
  let offset = 0;
  toasts.forEach(({ el }, i) => {
    el.style.setProperty('--pm-toast-offset', `${offset}px`);
    offset += heights[i]! + 8;
  });
}

interface Live { el: HTMLElement; dismiss: () => Promise<void>; update: (o: ToastOptions) => void }
// Page-wide, so toast.dismiss() from one copy of this package closes toasts another copy opened.
const LIVE = shared('toasts', () => new Map<string, Live>());

/** What gave the focus to the messages. It has it again when the last of them goes. */
let before: HTMLElement | undefined;
const inToast = (at: EventTarget | null | undefined) => at instanceof Element && !!at.closest('.pm-toast');
/** Heard in the tree the messages are in. There a control inside an element (a button in a table's row) is seen too. */
function noteFocus(e: Event) {
  const [from] = e.composedPath();
  if (!(e instanceof FocusEvent) || inToast(from)) return;
  before = inToast(e.relatedTarget) && from instanceof HTMLElement ? from : undefined;
}

const part = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => Object.assign(document.createElement(tag), { className });
/** What a toast is made of. The nodes stay for its lifetime, including progress updates. */
function parts() {
  const icon = part('span', 'pm-toast-icon');
  const close = part('button', 'pm-button pm-toast-close');
  icon.ariaHidden = 'true';
  close.type = 'button';
  Object.assign(close.dataset, { variant: 'ghost', tone: 'neutral', size: 'xs', icon: '' });
  close.append(drawIcon(`<path d="${CLOSE}"/>`));
  return [icon, part('div', 'pm-toast-title'), part('div', 'pm-toast-body'), close] as const;
}

/**
 * Show a toast. Returns a function that dismisses it. Toasts stack at the toaster's `position` (bottom-end by
 * default; centred and full-width on phones), pause on hover/focus, and can be swiped away.
 * @example toast({ title: 'Saved', description: 'Your changes are live.', tone: 'success' })
 */
export function toast(opts: ToastOptions | string): () => void {
  const o: ToastOptions = typeof opts === 'string' ? { title: opts } : opts;
  const existing = o.id ? LIVE.get(o.id) : undefined;
  if (existing) { existing.update(o); return existing.dismiss; }

  const el = document.createElement('div');
  el.className = 'pm-toast';
  el.popover = 'manual';
  const id = o.id ?? nextId('toast');
  let timer = 0;
  let current: ToastOptions = {};
  const region = toaster();
  const [icon, title, body, close] = parts();
  el.append(icon, title, body, close);
  const text = (key: MessageKey) => language.read?.(el, key) ?? key;
  const chosen = o.transition ?? transitionName(region.getAttribute('transition'));
  if (chosen) el.dataset['transition'] = chosen;
  const presence = new ControlledPresence(el, { surface: () => el, name: () => chosen ?? (positionOf(region).startsWith('top') ? 'slide-down' : 'slide-up') });

  const render = (n: ToastOptions) => {
    current = { ...current, ...n };
    if (n.tone || n.title) current.loading = n.loading;
    const tone = current.tone ?? 'neutral';
    el.dataset['tone'] = tone;
    icon.replaceChildren(current.loading ? part('span', 'pm-toast-spinner') : drawIcon(`<path d="${toneShape(tone)}"/>`));
    title.textContent = current.title ?? '';
    body.textContent = current.description ?? '';
    body.hidden = !current.description;
    close.hidden = current.dismissible === false;
    close.nextElementSibling?.remove();
    if (current.action) {
      const btn = document.createElement('button');
      const action = current.action;
      btn.type = 'button';
      btn.className = 'pm-button pm-toast-action';
      btn.dataset['variant'] = 'soft';
      btn.dataset['size'] = 'xs';
      btn.textContent = action.label;
      btn.onclick = () => {
        // On its way out already: a double press counts once.
        if (LIVE.get(id)?.el !== el) return;
        // The page has its focus again when the action changes it, so that sees it and can move it.
        void dismiss();
        action.onClick();
      };
      el.append(btn);
    }
    el.ariaBusy = String(!!current.loading);
    start();
    restack(region);
    announce(el.parentElement ?? region, [n.title, n.description, n.action ? text('Actions available') : ''].filter(Boolean).join('. '), n.tone === 'danger');
  };
  const start = () => {
    pause();
    const { loading, duration, tone, action } = current;
    const d = duration ?? (tone === 'danger' || tone === 'warning' || action ? 0 : 5000);
    if (!loading && d > 0 && !el.matches(':hover, :focus-within')) timer = window.setTimeout(dismiss, d);
  };
  const pause = () => clearTimeout(timer);

  async function dismiss() {
    pause();
    if (LIVE.get(id)?.el !== el) return;
    LIVE.delete(id);
    unwatch?.();
    placement?.disconnect();
    const at = el.querySelector(':focus');
    if (at) {
      // Who uses the keyboard goes on with the next message. After a press that one would wait for the focus to leave it.
      const next = at.matches(':focus-visible') ? [...LIVE.values()].map((live) => live.el.querySelector<HTMLElement>('button:not([hidden])')).find((button) => button) : undefined;
      (next ?? before)?.focus({ preventScroll: true });
    }
    // Out of the stack at once (the others make room), on screen until its exit has run, then gone.
    restack(region);
    await presence.close(() => { try { el.hidePopover(); } catch { /* closed */ } });
    el.remove();
    current.onDismiss?.();
  }

  let placement: MutationObserver | undefined;
  function place() {
    placement?.disconnect();
    const modal = activeModal();
    // Removing a dialog or its host skips the native close event. Watch only the modal's own
    // attributes and direct child changes on its ancestor path, never the full document subtree.
    if (modal) {
      const root = modal.getRootNode();
      if (root instanceof ShadowRoot) adoptShared(sheets, root);
      placement = new MutationObserver(() => { if (!modal.matches(':modal')) place(); });
      for (let n: Element | null = modal; n; n = parentScope(n)) {
        placement.observe(n, { childList: n !== modal, attributes: n === modal });
        const above = builtIn(n, 'parentNode');
        if (above && !(above instanceof Element)) placement.observe(above, { childList: true });
      }
    }
    (modal ?? region).append(el);
    el.getRootNode().addEventListener('focusout', noteFocus, true);
    el.showPopover();
  }
  const label = () => {
    if ('pmToaster' in region.dataset) region.ariaLabel = text('Notifications');
    close.ariaLabel = text('Close');
  };
  place();
  label();
  const unwatch = language.watch?.(el, label);
  LIVE.set(id, { el, dismiss, update: render });
  render(o);
  void presence.opened();

  const max = Number(region.getAttribute('max')) || 4;
  for (const old of LIVE.values()) {
    if (LIVE.size <= max) break;
    void old.dismiss();
  }

  el.onpointerenter = pause;
  el.onpointerleave = start;
  el.addEventListener('focusin', pause);
  el.addEventListener('focusout', start);
  close.onclick = dismiss;

  // Swipe sideways (touch or mouse drag) to dismiss.
  let sx = 0; let dragging = false; let pid = -1;
  el.onpointerdown = (e) => { if ((e.target as Element).closest('button')) return; sx = e.clientX; pid = e.pointerId; dragging = false; };
  el.onpointermove = (e) => {
    if (e.pointerId !== pid) return;
    const dx = e.clientX - sx;
    if (!dragging && Math.abs(dx) > 8) { dragging = true; el.dataset['swiping'] = ''; try { el.setPointerCapture(pid); } catch { /* ignore */ } }
    if (dragging) { el.style.translate = `${dx}px 0`; el.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / 240)); }
  };
  el.onpointerup = el.onpointercancel = (e) => {
    if (e.pointerId !== pid) return;
    pid = -1;
    if (!dragging) return;
    delete el.dataset['swiping'];
    if (e.type === 'pointerup' && Math.abs(e.clientX - sx) > 90) void dismiss();
    else { el.style.translate = ''; el.style.opacity = ''; }
  };
  return dismiss;
}

type Shortcut = (title: string, opts?: Omit<ToastOptions, 'title' | 'tone'>) => () => void;
const tone = (t: ToastTone): Shortcut => (title, opts) => toast({ ...opts, title, tone: t });
/** `toast.success('Saved')` and friends. */
toast.success = tone('success');
toast.error = tone('danger');
toast.warning = tone('warning');
toast.info = tone('info');
/** Dismiss one toast by id, or all of them. */
toast.dismiss = (id?: string) => { for (const [k, l] of LIVE) if (!id || k === id) void l.dismiss(); };
/**
 * Loading → success/error toast for async work. Returns the promise.
 * @example toast.promise(save(), { loading: 'Saving…', success: 'Saved', error: (e) => `Failed: ${e.message}` })
 */
toast.promise = <T>(p: Promise<T>, m: { loading: string; success: string | ((v: T) => string); error: string | ((e: unknown) => string); description?: string }): Promise<T> => {
  const id = nextId('toast-p');
  toast({ id, title: m.loading, description: m.description, loading: true, tone: 'neutral' });
  const finish = <V>(title: string | ((value: V) => string), tone: ToastTone, duration: number) =>
    (v: V) => toast({ id, title: typeof title === 'function' ? title(v) : title, tone, loading: false, duration });
  p.then(finish(m.success, 'success', 4000), finish(m.error, 'danger', 0));
  return p;
};
