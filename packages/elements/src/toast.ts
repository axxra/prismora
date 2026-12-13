import { nextId } from './id';
import { adoptDocumentStyles } from './register';
import { transitionSheet } from './transition-sheet';
import buttonCss from './styles/button';
import overlayCss from './styles/overlay';
import toastCss from './styles/toast';
import { Presence, transitionName, type TransitionName } from './transition';
import { isPhone } from './sheet';
import { shared } from './shared';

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

const SVG = (d: string) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const TOAST_ICONS: Record<string, string> = {
  success: SVG('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>'),
  warning: SVG('<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>'),
  danger: SVG('<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>'),
  info: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  accent: SVG('<path d="M12 3l2 5.5L19.5 10 14 12l-2 5.5L10 12 4.5 10 10 8.5z"/>'),
  neutral: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2"/>'),
};
const SPINNER = '<span class="pm-toast-spinner"></span>';
const CLOSE = SVG('<path d="M18 6L6 18M6 6l12 12"/>');

/** Region that holds toasts (created on demand; a `<pm-toaster>` element configures it). */
function toaster(): HTMLElement {
  adoptDocumentStyles([transitionSheet, overlayCss, buttonCss, toastCss]);
  let region = document.querySelector<HTMLElement>('pm-toaster, [data-pm-toaster]');
  if (!region) {
    region = document.createElement('div');
    region.setAttribute('data-pm-toaster', '');
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', 'Notifications');
    document.body.append(region);
  }
  return region;
}
const positionOf = (): ToastPosition => (toaster().getAttribute('position') as ToastPosition | null) ?? 'bottom-end';
const maxOf = () => Number(toaster().getAttribute('max')) || 4;

function announce(text: string, urgent = false) {
  const doc = document as Document & { ariaNotify?: ((t: string, o?: { priority?: string | undefined }) => void) | undefined };
  if (typeof doc.ariaNotify === 'function') {
    doc.ariaNotify(text, urgent ? { priority: 'high' } : undefined);
    return;
  }
  const id = urgent ? 'pm-live-assertive' : 'pm-live';
  let live = document.getElementById(id);
  if (!live) {
    live = document.createElement('div');
    live.id = id;
    live.className = 'pm-visually-hidden';
    live.setAttribute('aria-live', urgent ? 'assertive' : 'polite');
    document.body.append(live);
  }
  live.textContent = '';
  setTimeout(() => { live!.textContent = text; }, 50);
}

function restack() {
  const pos = isPhone() && !toaster().hasAttribute('keep-position') ? `${positionOf().split('-')[0]}-center` : positionOf();
  let offset = 0;
  const toasts = [...toaster().querySelectorAll<HTMLElement>('.pm-toast:not([data-closing])')].reverse();
  for (const t of toasts) {
    t.dataset['position'] = pos;
    t.style.setProperty('--pm-toast-offset', `${offset}px`);
    offset += t.getBoundingClientRect().height + 8;
  }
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
  if (existing) { existing.update(o); return () => void existing.dismiss(); }

  const el = document.createElement('div');
  el.className = 'pm-toast';
  el.setAttribute('popover', 'manual');
  const id = o.id ?? nextId('toast');
  el.innerHTML = `<span class="pm-toast-icon" aria-hidden="true"></span>
    <div class="pm-toast-title"></div>
    <div class="pm-toast-body"></div>
    <button type="button" class="pm-button pm-toast-close" data-variant="ghost" data-tone="neutral" data-size="xs" data-icon aria-label="Close">${CLOSE}</button>`;
  let timer = 0;
  let current: ToastOptions = {};
  const chosen = o.transition ?? transitionName(toaster().getAttribute('transition'));
  if (chosen) el.dataset['transition'] = chosen;
  const presence = new Presence(el, { surface: () => el, name: () => chosen ?? (positionOf().startsWith('top') ? 'slide-down' : 'slide-up') });

  const render = (n: ToastOptions) => {
    current = { ...current, ...n };
    if (n.loading === undefined && (n.tone || n.title)) current.loading = n.loading;
    const tone = current.tone ?? 'neutral';
    el.dataset['tone'] = tone;
    (el.querySelector('.pm-toast-icon') as HTMLElement).innerHTML = current.loading ? SPINNER : TOAST_ICONS[tone] ?? '';
    (el.querySelector('.pm-toast-title') as HTMLElement).textContent = current.title ?? '';
    const body = el.querySelector('.pm-toast-body') as HTMLElement;
    body.textContent = current.description ?? '';
    body.hidden = !current.description;
    (el.querySelector('.pm-toast-close') as HTMLElement).hidden = current.dismissible === false;
    el.querySelector('.pm-toast-action')?.remove();
    if (current.action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pm-button pm-toast-action';
      btn.dataset['variant'] = 'soft';
      btn.dataset['size'] = 'xs';
      btn.textContent = current.action.label;
      const action = current.action;
      btn.addEventListener('click', () => { action.onClick(); void dismiss(); });
      el.append(btn);
    }
    el.setAttribute('aria-busy', current.loading ? 'true' : 'false');
    clearTimeout(timer);
    start();
    restack();
  };
  const durationOf = () => current.loading ? 0 : current.duration ?? (current.tone === 'danger' || current.tone === 'warning' || current.action ? 0 : 5000);
  const start = () => { const d = durationOf(); if (d > 0 && !el.matches(':hover, :focus-within')) timer = window.setTimeout(() => void dismiss(), d); };
  const pause = () => clearTimeout(timer);

  async function dismiss() {
    clearTimeout(timer);
    LIVE.delete(id);
    if (!el.isConnected) return;
    const hadFocus = el.contains(document.activeElement);
    // Out of the stack at once (the others make room), on screen until its exit has run, then gone.
    el.setAttribute('data-closing', '');
    restack();
    await presence.close(() => { try { el.hidePopover(); } catch { /* closed */ } });
    el.remove();
    restack();
    current.onDismiss?.();
    if (hadFocus) toaster().querySelector<HTMLElement>('.pm-toast .pm-toast-close')?.focus();
  }

  toaster().append(el);
  el.showPopover();
  render(o);
  void presence.opened();
  LIVE.set(id, { el, dismiss, update: (n) => { render(n); announce([n.title, n.description].filter(Boolean).join('. '), n.tone === 'danger'); } });
  announce([o.title, o.description, o.action ? 'Actions available' : ''].filter(Boolean).join('. '), o.tone === 'danger');

  // Keep at most `max` toasts: the oldest leave first.
  const all = [...toaster().querySelectorAll<HTMLElement>('.pm-toast:not([data-closing])')];
  for (const old of all.slice(0, Math.max(0, all.length - maxOf()))) [...LIVE.values()].find((l) => l.el === old)?.dismiss();

  el.addEventListener('pointerenter', pause);
  el.addEventListener('pointerleave', start);
  el.addEventListener('focusin', pause);
  el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget as Node)) start(); });
  el.querySelector('.pm-toast-close')?.addEventListener('click', () => void dismiss());

  // Swipe sideways (touch or mouse drag) to dismiss.
  let sx = 0; let dragging = false; let pid = -1;
  el.addEventListener('pointerdown', (e) => { if ((e.target as Element).closest('button')) return; sx = e.clientX; pid = e.pointerId; dragging = false; });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    const dx = e.clientX - sx;
    if (!dragging && Math.abs(dx) > 8) { dragging = true; el.setAttribute('data-swiping', ''); try { el.setPointerCapture(pid); } catch { /* ignore */ } }
    if (dragging) { el.style.translate = `${dx}px 0`; el.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / 240)); }
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pid) return;
    pid = -1;
    if (!dragging) return;
    el.removeAttribute('data-swiping');
    if (Math.abs(e.clientX - sx) > 90) void dismiss();
    else { el.style.translate = ''; el.style.opacity = ''; }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  return () => void dismiss();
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
  p.then(
    (v) => toast({ id, title: typeof m.success === 'function' ? m.success(v) : m.success, tone: 'success', loading: false, duration: 4000 }),
    (e) => toast({ id, title: typeof m.error === 'function' ? m.error(e) : m.error, tone: 'danger', loading: false, duration: 0 }),
  );
  return p;
};
