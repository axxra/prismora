/**
 * Behaviour of the new-password page: each rule turns green when the password meets it, the repeat must match,
 * and saving has a waiting state and a confirmation. The expired-link state is `data-state="error"` on the region.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, rules by `data-rule`.
 * Replace `change` (in data.ts) with a request to your server.
 */
import type { PmIcon } from '../../components/icon';
import type { PmResult } from '../../components/result';
import type { PmInput } from '../../components/input';
import type { PmCheckbox } from '../../components/checkbox';
import type { PmButton } from '../../components/button';
import { type ResetData, change, rules } from './data';
import { keepFocus, part, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: ResetData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const password = ref<PmInput>('password');
  const repeat = ref<PmInput>('repeat');
  const done = ref<PmResult>('done');

  /* ---- Rules: a line per rule, green with a tick when met ---- */
  const check = () => {
    let met = 0;
    for (const rule of rules) {
      const ok = rule.test(password.value, data.email);
      const line = root.querySelector<HTMLElement>(`[data-rule="${rule.id}"]`);
      if (ok) met++;
      if (!line) continue;
      line.classList.toggle('pm-muted', !ok);
      line.classList.toggle('pm-text-success', ok);
      part<PmIcon>(line, 'pm-icon').name = ok ? 'check-circle' : 'circle';
    }
    return met === rules.length;
  };
  password.addEventListener('pm-input', () => { if (password.error) password.error = ''; check(); }, on);
  repeat.addEventListener('pm-input', () => { if (repeat.error) repeat.error = ''; }, on);

  ref<HTMLFormElement>('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    password.error = check() ? '' : 'The password does not meet every rule yet.';
    repeat.error = !repeat.value ? 'Repeat the new password.' : repeat.value === password.value ? '' : 'The two passwords are not the same.';
    const wrong = [password, repeat].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const others = ref<PmCheckbox>('others').checked;
    const changed = await request(() => change(password.value, others), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!changed.ok) return;
    done.description = others ? 'Every other device is signed out. Sign in with the new password.' : 'Sign in with the new password.';
    keepFocus(() => {
      for (const part of ['form', 'intro']) ref(part).hidden = true;
      done.hidden = false;
    }, () => done);
  }, on);

  return () => off.abort();
}
