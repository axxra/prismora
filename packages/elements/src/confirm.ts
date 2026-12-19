import { msg } from './messages';
import { watchLanguage } from './watch-ancestors';
import { nextId } from './id';
import { adoptDocumentStyles } from './register';
import { transitionSheet } from './transition-sheet';
import buttonCss from './styles/button';
import dialogCss from './styles/dialog';
import overlayCss from './styles/overlay';
import { closeTopLayer } from './top-layer';
import { isMobile, isCompact } from './sheet';

export interface ConfirmOptions {
  title: string;
  description?: string | undefined;
  /** Label of the confirming button (default "Confirm"). */
  confirmLabel?: string | undefined;
  /** Label of the cancelling button (default "Cancel"). */
  cancelLabel?: string | undefined;
  /** `danger` for destructive actions: the confirm button turns red and Cancel takes focus. */
  tone?: 'accent' | 'danger' | 'warning' | 'success' | undefined;
  /** Hide the cancel button (an acknowledgement: resolves true when closed with the button). */
  alert?: boolean | undefined;
}

/**
 * Ask the user to confirm before an action that is hard to undo. Opens a modal alert dialog (a bottom sheet in
 * native phone mode) and resolves `true` when confirmed, `false` when cancelled, dismissed or closed with Escape.
 * Focus returns to the element that had it.
 * @example if (await confirm({ title: 'Delete project?', description: 'This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' })) remove();
 */
export function confirm(opts: ConfirmOptions | string): Promise<boolean> {
  const o: ConfirmOptions = typeof opts === 'string' ? { title: opts } : opts;
  adoptDocumentStyles([transitionSheet, overlayCss, buttonCss, dialogCss]);
  const d = document.createElement('dialog');
  const id = nextId('confirm');
  d.className = 'pm-dialog';
  d.dataset['size'] = 'sm';
  d.setAttribute('role', 'alertdialog');
  d.setAttribute('aria-labelledby', `${id}-t`);
  if (o.description) d.setAttribute('aria-describedby', `${id}-d`);
  if (isMobile(document.body) && isCompact()) d.setAttribute('data-sheet', '');
  const header = document.createElement('header');
  const h = document.createElement('h2');
  h.className = 'pm-dialog-title'; h.id = `${id}-t`; h.textContent = o.title;
  header.append(h);
  if (o.description) { const p = document.createElement('p'); p.className = 'pm-dialog-description'; p.id = `${id}-d`; p.textContent = o.description; header.append(p); }
  const footer = document.createElement('footer');
  const button = (value: string, variant?: string, tone?: string) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pm-button'; b.value = value;
    if (variant) b.dataset['variant'] = variant;
    if (tone) b.dataset['tone'] = tone;
    b.addEventListener('click', () => void closeTopLayer(d, () => d.close(value)));
    return b;
  };
  const cancel = o.alert ? undefined : button('cancel', 'outline', 'neutral');
  const ok = button('confirm', undefined, o.tone && o.tone !== 'accent' ? o.tone : undefined);
  if (cancel) footer.append(cancel);
  footer.append(ok);
  d.append(header, footer);
  document.body.append(d);
  const label = () => {
    if (cancel) cancel.textContent = o.cancelLabel ?? msg(d, 'Cancel');
    ok.textContent = o.confirmLabel ?? msg(d, o.alert ? 'OK' : 'Confirm');
  };
  label();
  const unwatch = watchLanguage(d, label);
  return new Promise((resolve) => {
    d.addEventListener('close', () => { unwatch(); d.remove(); resolve(d.returnValue === 'confirm'); }, { once: true });
    d.showModal();
    // Destructive: the safe choice has focus, so Enter does not delete by accident.
    (o.tone === 'danger' && cancel ? cancel : ok).focus();
  });
}

/** Tell the user something they must acknowledge. Resolves when closed. */
export const alert = (opts: Omit<ConfirmOptions, 'alert' | 'cancelLabel'> | string): Promise<void> =>
  confirm({ ...(typeof opts === 'string' ? { title: opts } : opts), alert: true }).then(() => undefined);
