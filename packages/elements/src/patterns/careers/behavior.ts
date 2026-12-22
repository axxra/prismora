/**
 * Behaviour of the careers page: search, department, location and "remote only" narrow the open roles (with a count,
 * a "Clear all" in the filter bar and an empty state); a role opens its detail in a drawer, where the application is
 * checked in place and confirmed. "Try again" in the error state shows the loading state, then the roles.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real site, loading the roles and sending an application are requests to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmTextarea } from '../../components/textarea';
import type { PmSwitch } from '../../components/switch';
import type { PmSelect } from '../../components/select';
import type { PmResult } from '../../components/result';
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmFilterBar } from '../../components/filter-bar';
import type { PmFileUpload } from '../../components/file-upload';
import type { PmButton } from '../../components/button';
import type { PmDrawer } from '../../components/drawer';
import type { CareersData, RoleRow } from './data';
import { closestTarget, refs } from '../../utils/dom';


export function setup(root: HTMLElement, data: CareersData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const bar = ref<PmFilterBar>('filters');
  const department = ref<PmSelect>('department');
  const location = ref<PmSelect>('location');
  const remote = ref<PmSwitch>('remote');
  const region = ref('region');
  let query = bar.value ?? '';

  /* ---- Filters: the list, the count and the state of the region ---- */
  const matches = (r: RoleRow) => {
    const text = `${r.title} ${r.department} ${r.location} ${r.summary}`.toLowerCase();
    return query.trim().toLowerCase().split(/\s+/).filter(Boolean).every((w) => text.includes(w))
      && (department.value === 'all' || !department.value || r.department === department.value)
      && (location.value === 'all' || !location.value || r.location === location.value)
      && (!remote.checked || r.remote);
  };
  const apply = () => {
    let shown = 0;
    for (const row of root.querySelectorAll<HTMLElement>('[data-ref="roles"] [data-id]')) {
      const role = data.roles.find((r) => r.id === row.dataset['id']);
      row.hidden = !role || !matches(role);
      if (!row.hidden) shown++;
    }
    const total = data.roles.length;
    ref('count').textContent = shown === total ? `${total} open roles` : `${shown} of ${total} open roles`;
    bar.active = [department.value && department.value !== 'all', location.value && location.value !== 'all', remote.checked].filter(Boolean).length;
    if (region.dataset['state'] === 'ready' || region.dataset['state'] === 'empty') region.dataset['state'] = shown ? 'ready' : 'empty';
  };
  const clear = () => {
    query = '';
    bar.value = '';
    department.value = 'all';
    location.value = 'all';
    remote.checked = false;
    apply();
  };
  bar.addEventListener('pm-search', (e) => { query = e.detail.value; apply(); }, on);
  bar.addEventListener('pm-clear', clear, on);
  for (const el of [department, location, remote]) el.addEventListener('pm-change', apply, on);

  /* ---- Loading and error states: "Try again" shows the skeleton, then the roles ---- */
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reload = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; apply(); }, 600);
  };

  /* ---- The job detail and the application ---- */
  const drawer = ref<PmDrawer>('detail');
  const form = ref<HTMLFormElement>('apply');
  const applied = ref<PmResult>('applied');
  const fields = { name: ref<PmInput>('apply-name'), email: ref<PmInput>('apply-email'), link: ref<PmInput>('apply-link'), note: ref<PmTextarea>('apply-note') };
  const cv = ref<PmFileUpload>('apply-cv');
  const send = ref<PmButton>('send');
  let open: RoleRow | undefined;

  const items = (list: HTMLElement, lines: string[]) => list.replaceChildren(...lines.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
  const openRole = (id: string) => {
    open = data.roles.find((r) => r.id === id);
    if (!open) return;
    drawer.heading = open.title;
    drawer.description = `${open.meta} · ${open.kind}`;
    ref('detail-summary').textContent = open.summary;
    ref('detail-team').textContent = open.department;
    ref('detail-place').textContent = open.remote ? `${open.location}, or remote in Europe and the Americas` : `${open.location}, in the office`;
    ref('detail-salary').textContent = open.salary;
    items(ref('detail-duties'), open.duties);
    items(ref('detail-needs'), open.needs);
    form.reset();
    for (const f of [...Object.values(fields), cv]) f.error = '';
    cv.files = [];
    form.hidden = false;
    applied.hidden = true;
    send.hidden = false;
    drawer.show();
  };
  ref<PmList>('roles').addEventListener('pm-select', (e) => {
    const row = closestTarget<HTMLElement>(e, '[data-id]');
    if (row) openRole(row.dataset['id'] ?? '');
  }, on);

  /* Replace this with a request to your applicant tracking system. */
  const submit = () => {
    const name = fields.name.value.trim();
    const email = fields.email.value.trim();
    const link = fields.link.value.trim();
    fields.name.error = name ? '' : 'Enter your name.';
    fields.email.error = isEmailAddress(email) ? '' : email ? 'Enter a full email address, like you@example.com.' : 'Enter your email.';
    fields.link.error = !link || /^https?:\/\/\S+\.\S+/.test(link) ? '' : 'Enter a full address, starting with https://.';
    cv.error = cv.files?.length ? '' : 'Add your CV as a PDF.';
    const first = [fields.name, fields.email, fields.link].find((f) => f.error);
    if (first) { first.focus(); return; }
    if (cv.error) return;
    applied.description = `Thank you, ${name.split(' ')[0]}. We read every application for ${open?.title ?? 'this role'} and answer ${email} within a week.`;
    form.hidden = true;
    applied.hidden = false;
    send.hidden = true;
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); }, on);
  for (const f of Object.values(fields)) f.addEventListener('pm-input', () => { if (f.error) f.error = ''; }, on);
  cv.addEventListener('pm-change', () => { if (cv.files.length) cv.error = ''; }, on);

  const actions: Record<string, () => void> = {
    clear,
    retry: reload,
    send: submit,
    'close-detail': () => void drawer.close(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) actions[button.dataset['action'] ?? '']?.();
  }, on);

  return () => { clearTimeout(timer); off.abort(); };
}
