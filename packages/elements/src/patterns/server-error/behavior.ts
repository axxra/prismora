/**
 * Behaviour of the server-error page: "Try again" asks whether the service is back (with a waiting state), the page
 * also asks by itself after a countdown while the switch is on, and when the answer is yes it shows the way back.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `check` (in data.ts) with a request to your health endpoint; in a real app, reload the page when it is back.
 */
import type { PmSwitch } from '../../components/switch';
import type { PmResult } from '../../components/result';
import type { PmButton } from '../../components/button';
import { toast } from '../../toast';
import { type ServerErrorData, check } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: ServerErrorData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const button = ref<PmButton>('retry');
  const auto = ref<PmSwitch>('auto');
  const note = ref('note');
  let attempts = 0;
  let left = data.wait;
  let timer: ReturnType<typeof setInterval> | undefined;

  // Beside the note and not in it: a screen reader reads out what the note says, and would read every second.
  const count = () => { ref('next').textContent = auto.checked ? `Trying again in ${left} s.` : ''; };
  const schedule = () => {
    clearInterval(timer);
    left = data.wait;
    note.textContent = attempts ? `Still not working after ${attempts} ${attempts === 1 ? 'try' : 'tries'}.` : '';
    count();
    if (!auto.checked) return;
    timer = setInterval(() => {
      left -= 1;
      if (left <= 0) void retry(); else count();
    }, 1000);
  };
  const retry = async () => {
    if (button.loading) return;
    clearInterval(timer);
    note.textContent = 'Checking…';
    ref('next').textContent = '';
    const answer = await request(check, { button, signal: off.signal });
    if (off.signal.aborted) return;
    if (answer.ok && answer.value) {
      const back = ref<PmResult>('back');
      keepFocus(() => {
        for (const name of ['problem', 'services']) ref(name).hidden = true;
        back.hidden = false;
      }, () => back);
      return;
    }
    attempts += 1;
    schedule();
  };

  root.addEventListener('click', (e) => { if (closestTarget(e, '[data-action="retry"]')) void retry(); }, on);
  auto.addEventListener('pm-change', schedule, on);
  root.addEventListener('pm-copy', () => toast({ title: 'Reference copied', id: 'copied' }), on);
  customElements.whenDefined('pm-switch').then(() => { if (!off.signal.aborted) schedule(); });

  return () => { off.abort(); clearInterval(timer); };
}
