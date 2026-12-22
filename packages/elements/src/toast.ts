import { language, type MessageKey } from './messages';
import { nextId } from './id';
import { adoptDocumentStyles } from './register';
import { transitionSheet } from './transition-sheet';
import buttonCss from './styles/button';
import overlayCss from './styles/overlay';
import toastCss from './styles/toast';
import { ControlledPresence, transitionName, type TransitionName } from './transition';
import { isPhone } from './sheet';
import { shared } from './shared';
import { composedParent, type Step } from './reduced-motion';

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

const SVG = (d: string, circle = true) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${circle ? '<circle cx="12" cy="12" r="9"/>' : ''}<path d="${d}"/></svg>`;
const TOAST_ICONS: Record<ToastTone, string> = {
  success: SVG('m8 12.5 2.5 2.5 5.5-5.5'),
  warning: SVG('M12 3.5L2.5 20h19zM12 10v4M12 17h.01', false),
  danger: SVG('M15 9l-6 6M9 9l6 6'),
  info: SVG('M12 11v5M12 8h.01'),
  accent: SVG('M12 3l2 5.5 5.5 1.5-5.5 2-2 5.5-2-5.5-5.5-2L10 8.5z', false),
  neutral: SVG('M12 8v4l2.5 2'),
};
const SPINNER = '<span class="pm-toast-spinner"></span>';
const CLOSE = SVG('M18 6L6 18M6 6l12 12', false);
const sheets = [transitionSheet, overlayCss, buttonCss, toastCss];

/** Region that holds toasts (created on demand; a `<pm-toaster>` element configures it). */
function toaster(): HTMLElement {
  adoptDocumentStyles(sheets);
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
  let node: Element | null = document.activeElement;
  while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement;
  for (let n: Step | null | undefined = node; n; n = composedParent(n)) {
    if (n instanceof Element && n.matches('dialog:modal')) return n;
  }
  return undefined;
}

function announce(region: HTMLElement, text: string, urgent = false) {
  const doc = document as Document & { ariaNotify?: ((t: string, o?: { priority?: string | undefined }) => void) | undefined };
  if (doc.ariaNotify) {
    doc.ariaNotify(text, urgent ? { priority: 'high' } : undefined);
    return;
  }
  const id = urgent ? 'pm-live-assertive' : 'pm-live';
  let live = region.querySelector<HTMLElement>(`#${id}`);
  if (!live) {
    live = document.createElement('div');
    live.id = id;
    live.className = 'pm-visually-hidden';
    live.ariaLive = urgent ? 'assertive' : 'polite';
    region.append(live);
  }
  live.textContent = '';
  setTimeout(() => { live!.textContent = text; }, 50);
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
  el.innerHTML = `<span class="pm-toast-icon" aria-hidden="true"></span>
    <div class="pm-toast-title"></div>
    <div class="pm-toast-body"></div>
    <button type="button" class="pm-button pm-toast-close" data-variant="ghost" data-tone="neutral" data-size="xs" data-icon>${CLOSE}</button>`;
  let timer = 0;
  let current: ToastOptions = {};
  const region = toaster();
  // These four nodes are stable for the lifetime of the notification, including progress updates.
  const [icon, title, body, close] = el.children as HTMLCollection & [Element, Element, HTMLElement, HTMLButtonElement];
  const text = (key: MessageKey) => language.read?.(el, key) ?? key;
  const chosen = o.transition ?? transitionName(region.getAttribute('transition'));
  if (chosen) el.dataset['transition'] = chosen;
  const presence = new ControlledPresence(el, { surface: () => el, name: () => chosen ?? (positionOf(region).startsWith('top') ? 'slide-down' : 'slide-up') });

  const render = (n: ToastOptions) => {
    current = { ...current, ...n };
    if (n.tone || n.title) current.loading = n.loading;
    const tone = current.tone ?? 'neutral';
    el.dataset['tone'] = tone;
    icon.innerHTML = current.loading ? SPINNER : TOAST_ICONS[tone] ?? '';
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
      btn.onclick = () => { action.onClick(); void dismiss(); };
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
    const hadFocus = el.contains(document.activeElement);
    // Out of the stack at once (the others make room), on screen until its exit has run, then gone.
    restack(region);
    await presence.close(() => { try { el.hidePopover(); } catch { /* closed */ } });
    el.remove();
    current.onDismiss?.();
    if (hadFocus) region.querySelector<HTMLElement>('.pm-toast-close')?.focus();
  }

  let placement: MutationObserver | undefined;
  function place() {
    placement?.disconnect();
    const modal = activeModal();
    // Removing a dialog or its host skips the native close event. Watch only the modal's own
    // attributes and direct child changes on its ancestor path, never the full document subtree.
    if (modal) {
      const root = modal.getRootNode();
      if (root instanceof ShadowRoot) adoptDocumentStyles(sheets, root);
      placement = new MutationObserver(() => { if (!modal.matches(':modal')) place(); });
      for (let n: Step | null | undefined = modal; n instanceof Node; n = composedParent(n)) {
        placement.observe(n, { childList: n !== modal, attributes: n === modal });
      }
    }
    (modal ?? region).append(el);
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
