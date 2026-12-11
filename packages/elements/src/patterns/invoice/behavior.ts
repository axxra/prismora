/**
 * Behaviour of the invoice page: print (in light colours, whatever the theme), download, send by email and mark as
 * paid.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * What prints is set by CSS: the app's navigation and bars and anything marked `data-print="hide"` stay on screen.
 */
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import { type InvoiceData, invoiceText } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Field = HTMLElement & { value: string; error?: string; checked?: boolean; focus(): void };

function save(name: string, content: string, type: string): void {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  link.click();
  // Kept for a minute: Firefox reads a download's blob after the click returns (late on a busy machine), and a
  // URL revoked before then fails the download with an InvalidStateError.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function setup(root: HTMLElement, data: InvoiceData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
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
  const to = ref<Field>('send-to');
  const send = () => {
    const address = to.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { to.error = address ? 'Enter a full email address.' : 'Enter an email address.'; to.focus(); return; }
    void dialog.close();
    if (!paid) { ref('status').textContent = 'Sent'; ref('status').setAttribute('tone', 'info'); }
    toast({ title: `Invoice ${data.invoice.number} sent`, description: `To ${address}${ref<Field>('send-copy').checked ? ', with a copy to you' : ''}.`, tone: 'success' });
  };
  to.addEventListener('pm-input', () => { to.error = ''; }, on);
  ref<HTMLFormElement>('send-form').addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); send(); }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void> = {
    print: () => window.print(),
    download: () => save(`${data.invoice.number}.txt`, invoiceText(data, paid), 'text/plain;charset=utf-8'),
    send: () => dialog.show(),
    'close-send': () => void dialog.close(),
    'save-send': send,
    paid: () => {
      paid = true;
      ref('status').textContent = 'Paid';
      ref('status').setAttribute('tone', 'success');
      ref('due').textContent = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(0);
      ref('paid').hidden = false;
      ref('mark-paid').hidden = true;
      toast({ title: `Invoice ${data.invoice.number} marked as paid`, tone: 'success' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const run = button && actions[button.dataset['action']!];
    if (run) run();
  }, on);

  return () => { off.abort(); stopShell(); };
}
