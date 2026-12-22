/**
 * Behaviour of the invoice page: print (in light colours, whatever the theme), download, send by email and mark as
 * paid.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * What prints is set by CSS: the app's navigation and bars and anything marked `data-print="hide"` stay on screen.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmInput } from '../../components/input';
import type { PmCheckbox } from '../../components/checkbox';
import type { PmButton } from '../../components/button';
import type { PmBadge } from '../../components/badge';
import type { PmAlert } from '../../components/alert';
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import { downloadFile } from '../../utils/download';
import { type InvoiceData, invoiceText, money } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, refs } from '../../utils/dom';


export function setup(root: HTMLElement, data: InvoiceData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const dialog = ref<PmDialog>('send-dialog');
  let paid = false;

  /* ---- Printing: paper is light, so a dark theme is switched to light while the page prints ---- */
  const html = document.documentElement;
  let mode: string | null | undefined;
  addEventListener('beforeprint', () => { mode = html.getAttribute('data-mode'); html.setAttribute('data-mode', 'light'); }, on);
  addEventListener('afterprint', () => {
    if (mode === undefined) return;
    if (mode === null) html.removeAttribute('data-mode'); else html.setAttribute('data-mode', mode);
    mode = undefined;
  }, on);

  /* ---- Sending by email ---- */
  const to = ref<PmInput>('send-to');
  const send = () => {
    const address = to.value.trim();
    if (!isEmailAddress(address)) { to.error = address ? 'Enter a full email address.' : 'Enter an email address.'; to.focus(); return; }
    void dialog.close();
    if (!paid) { ref<PmBadge>('status').textContent = 'Sent'; ref<PmBadge>('status').setAttribute('tone', 'info'); }
    toast({ title: `Invoice ${data.invoice.number} sent`, description: `To ${address}${ref<PmCheckbox>('send-copy').checked ? ', with a copy to you' : ''}.`, tone: 'success' });
  };
  to.addEventListener('pm-input', () => { to.error = ''; }, on);
  ref<HTMLFormElement>('send-form').addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); send(); }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void> = {
    print: () => window.print(),
    download: () => downloadFile(`${data.invoice.number}.txt`, invoiceText(data, paid)),
    send: () => dialog.show(),
    'close-send': () => void dialog.close(),
    'save-send': send,
    paid: () => {
      paid = true;
      ref<PmBadge>('status').textContent = 'Paid';
      ref<PmBadge>('status').setAttribute('tone', 'success');
      ref('due').textContent = money(0);
      ref<PmAlert>('paid').hidden = false;
      ref<PmButton>('mark-paid').hidden = true;
      toast({ title: `Invoice ${data.invoice.number} marked as paid`, tone: 'success' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) run();
  }, on);

  return () => { off.abort(); stopShell(); };
}
