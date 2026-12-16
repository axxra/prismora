/**
 * Behaviour of the two-factor page: the wizard's steps follow the chosen method, the code is checked before the
 * recovery codes are shown, the codes can be copied and downloaded, and two-factor can be turned off again.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `check` (in data.ts) with a request to your server.
 */
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmPinInput } from '../../components/pin-input';
import type { PmPhoneInput } from '../../components/phone-input';
import type { PmCopyButton } from '../../components/copy-button';
import type { PmCheckbox } from '../../components/checkbox';
import type { PmCard } from '../../components/card';
import type { PmAlert } from '../../components/alert';
import type { PmWizard } from '../../components/wizard';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { downloadFile } from '../../utils/download';
import { type TwoFactorData, check } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, refs } from '../../utils/dom';

const VERIFY = 2;

/** Ten new recovery codes like `4f7k-29qd`. */
function newCodes(): string[] {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 10 }, () => {
    let s = '';
    // Five bits of each byte choose among the 31 letters; the one value past them is drawn again, so every letter
    // is as likely as any other (a remainder would favour the first ones).
    while (s.length < 8) for (const byte of crypto.getRandomValues(new Uint8Array(8))) s += letters[byte & 31] ?? '';
    return `${s.slice(0, 4)}-${s.slice(4, 8)}`;
  });
}

export function setup(root: HTMLElement, data: TwoFactorData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const wizard = ref<PmWizard>('wizard');
  const method = ref<PmRadioGroup>('method');
  const phone = ref<PmPhoneInput>('phone');
  const code = ref<PmPinInput>('code');
  let codes = [...data.codes];
  let verified = false;

  wizard.strings = { finish: 'Turn on' };

  /* ---- Recovery codes: one per line when copied or downloaded ---- */
  const showCodes = () => {
    const list = ref('codes');
    list.replaceChildren(...codes.map((c) => Object.assign(document.createElement('li'), { textContent: c })));
    ref<PmCopyButton>('copy-codes').value = codes.join('\n');
  };
  showCodes();

  /* ---- Method: a phone number only for text messages; the connect step shows the QR code or the text ---- */
  const syncMethod = () => {
    const sms = method.value === 'sms';
    phone.hidden = !sms;
    phone.disabled = !sms;
    ref('scan').hidden = sms;
    ref<PmAlert>('texted').hidden = !sms;
  };
  method.addEventListener('pm-change', syncMethod, on);
  syncMethod();

  /* ---- Steps: the code is checked before the recovery codes ---- */
  wizard.addEventListener('pm-change', (e) => {
    if (e.target !== wizard) return;
    const { index, previous } = e.detail;
    if (previous === 0 && index > 0 && method.value === 'sms') ref('texted-to').textContent = phone.value || data.phone;
    if (previous !== VERIFY || index <= VERIFY || verified) return;
    e.preventDefault();
    void check(code.value).then((right) => {
      if (off.signal.aborted) return;
      if (!right) { code.error = 'That code is not right. Check the app and try again.'; code.value = ''; code.focus(); return; }
      verified = true;
      wizard.goTo(index);
    });
  }, on);
  code.addEventListener('pm-input', () => { if (code.value) code.error = ''; verified = false; }, on);

  /* ---- Finish: two-factor is on ---- */
  const show = (enabled: boolean) => {
    ref<PmCard>('setup').hidden = enabled;
    ref('enabled').hidden = !enabled;
  };
  wizard.addEventListener('pm-finish', (e) => {
    e.preventDefault();
    ref('summary-method').textContent = method.value === 'sms' ? `Text message to ${phone.value || data.phone}` : 'Authenticator app';
    ref('summary-codes').textContent = `${codes.length} of ${codes.length} left`;
    show(true);
    toast({ title: 'Two-factor authentication is on', tone: 'success' });
  }, on);
  ref<HTMLFormElement>('form').addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    download: () => { downloadFile('lumen-recovery-codes.txt', `Lumen recovery codes for ${data.account}\nEach code works once.\n\n${codes.join('\n')}\n`); },
    'new-codes': async () => {
      const ok = await confirm({ title: 'Make new recovery codes?', description: 'Your old codes stop working at once. The new ones are downloaded.', confirmLabel: 'Make new codes' });
      if (!ok || off.signal.aborted) return;
      codes = newCodes();
      showCodes();
      actions['download']?.();
      ref('summary-codes').textContent = `${codes.length} of ${codes.length} left`;
      toast({ title: 'New recovery codes', description: 'The old ones no longer work.', tone: 'success' });
    },
    'turn-off': async () => {
      const ok = await confirm({ title: 'Turn off two-factor authentication?', description: 'Signing in will need only your password. Your recovery codes stop working.', confirmLabel: 'Turn off', tone: 'danger' });
      if (!ok || off.signal.aborted) return;
      verified = false;
      Object.assign(code, { value: '', error: '' });
      ref<PmCheckbox>('saved').checked = false;
      wizard.current = 0;
      show(false);
      toast({ title: 'Two-factor authentication is off', description: 'You can turn it on again at any time.' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) void run();
  }, on);

  return () => { off.abort(); stopShell(); };
}
