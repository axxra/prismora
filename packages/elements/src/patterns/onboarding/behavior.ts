/**
 * Behaviour of the onboarding wizard: each step is checked before the next opens and earlier steps can be opened
 * again; the address follows the name until it is edited and is checked for being free; people are added to and
 * removed from the invitations; the last step shows everything before the workspace is created. On a phone in
 * native mode a "Step 2 of 4" header stands in for the step indicator.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, `data-step` and `data-action`.
 * Replace `available` and `create` (in data.ts) with requests to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmSwitch } from '../../components/switch';
import type { PmStep, PmSteps } from '../../components/steps';
import type { PmSelect } from '../../components/select';
import type { PmSegmented } from '../../components/segmented';
import type { PmResult } from '../../components/result';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmProgress } from '../../components/progress';
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmCheckboxGroup } from '../../components/checkbox-group';
import type { PmButton } from '../../components/button';
import { type OnboardingData, available, create, slugOf } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: OnboardingData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const steps = ref<PmSteps>('steps');
  const forms = [...root.querySelectorAll<HTMLFormElement>('[data-step]')];
  const name = ref<PmInput>('name');
  const slug = ref<PmInput>('slug');
  const invite = ref<PmInput>('invite');
  const list = ref<PmList>('invites');
  const invites: { email: string; role: string }[] = [];
  const labelOf = (options: { value: string; label: string }[], value: string) => options.find((o) => o.value === value)?.label ?? '';
  let step = 0;
  let own = false; // the address was typed by hand, so it no longer follows the name
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* ---- Step 1: the address follows the name and is checked for being free ---- */
  const checkSlug = async () => {
    const value = slug.value.trim();
    if (!value) { slug.error = 'Enter an address.'; return false; }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value)) { slug.error = 'Use lower-case letters, digits and hyphens.'; return false; }
    const answer = await request(() => available(value), { signal: off.signal });
    if (off.signal.aborted || slug.value.trim() !== value) return false; // it changed while we asked
    if (!answer.ok) { slug.error = 'We could not check this address. Check your connection and try again.'; return false; }
    const free = answer.value;
    slug.error = free ? '' : `lumen.example/${value} is taken. Try another.`;
    slug.hint = free ? `lumen.example/${value} is free.` : 'Lower-case letters, digits and hyphens.';
    return free;
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => void checkSlug(), 350); };
  name.addEventListener('pm-input', () => {
    if (name.error) name.error = '';
    if (!own) { slug.value = slugOf(name.value); slug.error = ''; soon(); }
  }, on);
  slug.addEventListener('pm-input', () => { own = slug.value !== ''; slug.error = ''; soon(); }, on);

  /* ---- Step 2: invitations ---- */
  const showInvites = () => {
    list.hidden = invites.length === 0;
    ref('no-invites').hidden = invites.length > 0;
    ref<PmButton>('next-1').textContent = invites.length ? 'Continue' : 'Skip for now';
  };
  const add = () => {
    const email = invite.value.trim().toLowerCase();
    invite.error = !email ? 'Enter an email.'
      : !isEmailAddress(email) ? 'Enter a full email address, like colleague@company.com.'
      : invites.some((i) => i.email === email) ? `${email} is already on the list.`
      : invites.length >= data.maxInvites ? `You can invite ${data.maxInvites} people now, and more later.` : '';
    if (invite.error) { invite.focus(); return; }
    const role = ref<PmSelect>('role').value || data.role;
    invites.push({ email, role });
    const item = Object.assign(document.createElement('pm-list-item'), { heading: email, description: labelOf(data.roles, role), iconStart: 'mail' });
    item.dataset['email'] = email;
    const remove = Object.assign(document.createElement('pm-button'), { variant: 'ghost', tone: 'neutral', size: 'sm', icon: true, iconStart: 'x', label: `Remove ${email}` });
    remove.slot = 'end';
    remove.dataset['action'] = 'remove';
    item.append(remove);
    list.append(item);
    invite.value = '';
    showInvites();
    invite.focus();
  };
  invite.addEventListener('pm-input', () => { if (invite.error) invite.error = ''; }, on);

  /* ---- Moving between the steps ---- */
  const uses = () => (ref<PmCheckboxGroup>('use').value || '').split(',').filter(Boolean);
  /* ---- "Step 2 of 4": the phone's header in native mode, in place of the step indicator ---- */
  const header = (to: number) => {
    const items = steps.querySelectorAll<PmStep>('pm-step');
    const next = items[to + 1]?.label;
    ref('step-count').textContent = `Step ${to + 1} of ${items.length}`;
    ref('step-next').textContent = next ? `Next: ${next}` : 'Last step';
    ref<PmProgress>('step-progress').value = to + 1;
  };

  const go = (to: number) => {
    step = to;
    steps.current = to;
    header(to);
    const title = forms[to]?.querySelector<HTMLElement>('h2');
    keepFocus(() => forms.forEach((form, i) => { form.hidden = i !== to; }), () => title);
    if (to === 3) {
      const use = uses().map((value) => labelOf(data.uses, value));
      const texts: Record<string, string> = {
        name: name.value.trim(),
        slug: `lumen.example/${slug.value.trim()}`,
        size: labelOf(data.sizes, ref<PmSegmented>('size').value || data.size),
        invites: invites.length ? invites.map((i) => i.email).join(', ') : 'None yet',
        use: use.length ? use.join(', ') : 'Not chosen',
        theme: labelOf(data.themes, ref<PmRadioGroup>('theme').value || data.theme),
        summary: ref<PmSwitch>('summary').checked ? 'Yes' : 'No',
      };
      for (const [key, text] of Object.entries(texts)) ref(`sum-${key}`).textContent = text;
    }
    title?.scrollIntoView({ block: 'nearest' });
  };
  forms.forEach((form, i) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (i === 0) {
      name.error = name.value.trim() ? '' : 'Enter a name for the workspace.';
      const checked = await request(checkSlug, { button: ref<PmButton>('next-0'), signal: off.signal });
      if (!checked.ok) return;
      if (name.error) { name.focus(); return; }
      if (!checked.value) { slug.focus(); return; }
    }
    // An address that was typed but not added yet (Enter in the field, or Continue): add it and stay on the step.
    if (i === 1 && invite.value.trim()) { add(); return; }
    if (i === 2) {
      const use = ref<PmCheckboxGroup>('use');
      use.error = use.value ? '' : 'Choose at least one.';
      if (use.error) { use.focus(); return; }
    }
    if (i < 3) { go(i + 1); return; }
    const workspace = {
      name: name.value.trim(), slug: slug.value.trim(), size: ref<PmSegmented>('size').value || data.size, invites, uses: uses(),
      theme: ref<PmRadioGroup>('theme').value || data.theme, summary: ref<PmSwitch>('summary').checked,
    };
    const created = await request(() => create(workspace), { button: ref<PmButton>('create'), failed: ref('failed'), signal: off.signal });
    if (!created.ok) return;
    const done = ref<PmResult>('done');
    done.description = `${workspace.name} is at lumen.example/${workspace.slug}.${invites.length ? ` ${invites.length} ${invites.length === 1 ? 'invitation is' : 'invitations are'} on the way.` : ''}`;
    keepFocus(() => { ref('flow').hidden = true; done.hidden = false; }, () => done);
  }, on));
  ref<PmCheckboxGroup>('use').addEventListener('pm-change', () => { ref<PmCheckboxGroup>('use').error = ''; }, on);

  steps.addEventListener('pm-change', (e) => {
    const index = e.detail.index;
    if (index < step) go(index); else steps.current = step;
  }, on);
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const action = button?.dataset['action'];
    if (action === 'back') go(Math.max(0, step - 1));
    if (action === 'add') add();
    const item = button?.closest<HTMLElement>('[data-email]');
    if (action === 'remove' && item) {
      invites.splice(invites.findIndex((i) => i.email === item.dataset['email']), 1);
      const beside = item.nextElementSibling ?? item.previousElementSibling;
      keepFocus(() => { item.remove(); showInvites(); }, () => beside?.querySelector<HTMLElement>('[data-action="remove"]') ?? invite);
    }
  }, on);

  return () => { off.abort(); clearTimeout(timer); };
}
