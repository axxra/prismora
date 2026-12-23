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
import { toast } from '../../toast';
import { type CareersData, type RoleRow, apply as sendApplication, reload } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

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

  const retry = async () => { if ((await request(reload, { region, signal: off.signal })).ok) apply(); };

  /* ---- The job detail and the application ---- */
  const drawer = ref<PmDrawer>('detail');
  const form = ref<HTMLFormElement>('apply');
  const applied = ref<PmResult>('applied');
  const fields = { name: ref<PmInput>('apply-name'), email: ref<PmInput>('apply-email'), link: ref<PmInput>('apply-link'), note: ref<PmTextarea>('apply-note') };
  const cv = ref<PmFileUpload>('apply-cv');
  const send = ref<PmButton>('send');
  let open: RoleRow | undefined;
  /** What was typed for a role and is not sent yet: it is there again when the role is opened again. */
  const drafts = new Map<RoleRow, { texts: string[]; files: File[] }>();
  const texts = Object.values(fields);

  const items = (list: HTMLElement, lines: string[]) => list.replaceChildren(...lines.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
  const openRole = (id: string) => {
    if (open && !form.hidden) drafts.set(open, { texts: texts.map((f) => f.value), files: cv.files });
    open = data.roles.find((r) => r.id === id);
    if (!open) return;
    const draft = drafts.get(open);
    drawer.heading = open.title;
    drawer.description = `${open.meta} · ${open.kind}`;
    ref('detail-summary').textContent = open.summary;
    ref('detail-team').textContent = open.department;
    ref('detail-place').textContent = open.remote ? `${open.location}, or remote in Europe and the Americas` : `${open.location}, in the office`;
    ref('detail-salary').textContent = open.salary;
    items(ref('detail-duties'), open.duties);
    items(ref('detail-needs'), open.needs);
    form.reset();
    for (const f of [...texts, cv]) f.error = '';
    if (draft) texts.forEach((f, i) => { f.value = draft.texts[i] ?? ''; });
    cv.files = draft?.files ?? [];
    form.hidden = false;
    ref('failed').hidden = true;
    applied.hidden = true;
    send.hidden = false;
    drawer.show();
  };
  ref<PmList>('roles').addEventListener('pm-select', (e) => {
    const row = closestTarget<HTMLElement>(e, '[data-id]');
    if (row) openRole(row.dataset['id'] ?? '');
  }, on);

  const submit = async () => {
    const name = fields.name.value.trim();
    const email = fields.email.value.trim();
    const link = fields.link.value.trim();
    fields.name.error = name ? '' : 'Enter your name.';
    fields.email.error = isEmailAddress(email) ? '' : email ? 'Enter a full email address, like you@example.com.' : 'Enter your email.';
    fields.link.error = !link || /^https?:\/\/\S+\.\S+/.test(link) ? '' : 'Enter a full address, starting with https://.';
    cv.error = cv.files?.length ? '' : 'Add your CV as a PDF.';
    const first = [fields.name, fields.email, fields.link, cv].find((f) => f.error);
    if (first) { first.focus(); return; }
    const role = open;
    if (!role) return;
    const application = new FormData(form);
    application.set('role', role.id);
    const sent = await request(() => sendApplication(application), { button: send, failed: ref('failed'), signal: off.signal });
    // The drawer can be closed, or show another role, before the answer comes: the page says then how it ended.
    const away = open !== role || !drawer.open;
    if ('error' in sent && away) {
      ref('failed').hidden = open !== role;
      toast({ title: 'Your application was not sent', description: `${role.title}: open the job again to send it. What you filled in is still there.`, tone: 'danger' });
    }
    if (!sent.ok) return;
    drafts.delete(role);
    if (away) toast({ title: 'Application sent', description: role.title, tone: 'success' });
    if (open !== role) return;
    applied.description = `Thank you, ${name.split(' ')[0]}. We read every application for ${role.title} and answer ${email} within a week.`;
    keepFocus(() => { form.hidden = true; applied.hidden = false; send.hidden = true; }, () => applied);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); void submit(); }, on);
  for (const f of texts) f.addEventListener('pm-input', () => { if (f.error) f.error = ''; }, on);
  cv.addEventListener('pm-change', () => { if (cv.files.length) cv.error = ''; }, on);

  const actions: Record<string, () => void> = {
    clear,
    retry: () => void retry(),
    send: () => void submit(),
    'close-detail': () => void drawer.close(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => off.abort();
}
