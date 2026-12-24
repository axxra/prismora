/**
 * Behaviour of the two-factor page: the wizard's steps follow the chosen method, the code is checked before the
 * recovery codes are shown, the codes can be copied and downloaded, and two-factor can be turned off again.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `check` and `newCodes` (in data.ts) with requests to your server.
 */
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmPinInput } from '../../components/pin-input';
import type { PmPhoneInput } from '../../components/phone-input';
import type { PmCopyButton } from '../../components/copy-button';
import type { PmCheckbox } from '../../components/checkbox';
import type { PmButton } from '../../components/button';
import type { PmCard } from '../../components/card';
import type { PmAlert } from '../../components/alert';
import type { PmWizard } from '../../components/wizard';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { downloadFile } from '../../utils/download';
import { type TwoFactorData, check, newCodes } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { formatDate } from '../../utils/format';
import { request } from '../../utils/request';

const VERIFY = 2;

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
  // The code of one way says nothing about the other.
  method.addEventListener('pm-change', () => { syncMethod(); verified = false; Object.assign(code, { value: '', error: '' }); }, on);
  syncMethod();

  /* ---- Steps: the code is checked before the recovery codes ---- */
  wizard.addEventListener('pm-change', (e) => {
    if (e.target !== wizard) return;
    const { index, previous } = e.detail;
    if (previous === 0 && index > 0 && method.value === 'sms') ref('texted-to').textContent = phone.value || data.phone;
    if (previous !== VERIFY || index <= VERIFY || verified) return;
    e.preventDefault();
    void verify(index);
  }, on);
  /** The wizard's own button cannot turn, so the code waits and says why. */
  const waiting = {
    get loading() { return code.readonly; },
    set loading(on: boolean) { Object.assign(code, { readonly: on, hint: on ? 'Checking the code…' : '' }); },
  };
  const verify = async (index: number) => {
    const typed = code.value;
    const answer = await request(() => check(typed), { button: waiting, failed: ref('failed'), signal: off.signal });
    if (!answer.ok || code.value !== typed) return;
    if (answer.value) {
      verified = true;
      // Gone back meanwhile: they go on when they are ready.
      if (wizard.current === VERIFY) wizard.goTo(index);
      return;
    }
    Object.assign(code, { value: '', error: 'That code is not right. Check the app and try again.' });
    code.focus();
  };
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
    ref('since').textContent = formatDate(new Date(), 'long', 'en-GB');
    keepFocus(() => show(true), () => ref('done'));
  }, on);
  ref<HTMLFormElement>('form').addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    download: () => { downloadFile('lumen-recovery-codes.txt', `Lumen recovery codes for ${data.account}\nEach code works once.\n\n${codes.join('\n')}\n`); },
    'new-codes': async () => {
      const ok = await confirm({ title: 'Make new recovery codes?', description: 'Your old codes stop working at once. The new ones are downloaded.', confirmLabel: 'Make new codes' });
      if (!ok || off.signal.aborted) return;
      const made = await request(newCodes, { button: ref<PmButton>('new-codes'), failed: ref('codes-failed'), signal: off.signal });
      if (!made.ok) return;
      codes = made.value;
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
      keepFocus(() => show(false), () => wizard);
      toast({ title: 'Two-factor authentication is off', description: 'You can turn it on again at any time.' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  return () => { off.abort(); stopShell(); };
}
