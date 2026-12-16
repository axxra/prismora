/**
 * Behaviour of the Files page: folders (tree, breadcrumb, opening a folder), grid and list views, search and kind
 * filter, selection with bulk actions (download, move, rename, delete), upload, new folder, the storage meter, and
 * the loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmSelect } from '../../components/select';
import type { PmSegmented } from '../../components/segmented';
import type { PmMeter } from '../../components/meter';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmButton } from '../../components/button';
import type { PmBreadcrumb } from '../../components/breadcrumb';
import type { PmBulkBar } from '../../components/bulk-bar';
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import type { PmFileUpload } from '../../components/file-upload';
import type { PmFilterBar } from '../../components/filter-bar';
import type { PmTree } from '../../components/tree';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { downloadFile } from '../../utils/download';
import { type Entry, type FilesData, type Folder, type StoredFile, bytes, entries } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, part, refs } from '../../utils/dom';


/** Make an element: properties, then attributes (slot, class, data-*), then children. */
function make(tag: string, props: Record<string, unknown> = {}, attrs: Record<string, string> = {}, children: (Node | string)[] = []): HTMLElement {
  const el = Object.assign(document.createElement(tag), props);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

const KIND_OF = (file: File): StoredFile['kind'] =>
  file.type.startsWith('image/') ? 'Image' : file.type.startsWith('video/') ? 'Video' : file.type === 'application/pdf' ? 'PDF'
    : /\.(xlsx?|csv|numbers)$/i.test(file.name) ? 'Spreadsheet' : 'Document';

export function setup(root: HTMLElement, data: FilesData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const table = ref<PmDataTable<Entry>>('table');
  const grid = ref<HTMLElement>('grid');
  const region = ref<HTMLElement>('region');
  const tree = ref<PmTree>('tree');
  const bar = ref<PmFilterBar>('filters');
  const bulk = ref<PmBulkBar>('bulk');
  let folders: Folder[] = data.folders.map((f) => ({ ...f }));
  let files: StoredFile[] = data.files.map((f) => ({ ...f }));
  let folder = data.folder;
  let selected = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let next = files.length + 1;

  const folderOf = (id: string) => folders.find((f) => f.id === id);
  const path = (id: string): Folder[] => { const f = folderOf(id); return f ? [...(f.parent ? path(f.parent) : []), f] : []; };
  /** A folder and every folder inside it. */
  const under = (id: string): string[] => [id, ...folders.filter((f) => f.parent === id).flatMap((f) => under(f.id))];

  /* ---- What is shown: the open folder's entries, or with a search, matches anywhere under it ---- */
  const shown = (): Entry[] => {
    const words = (bar.value ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    const kind = ref<PmSelect>('kind').value || 'all';
    const list = words.length ? under(folder).flatMap((id) => entries(id, folders, files)) : entries(folder, folders, files);
    return list.filter((e) => (kind === 'all' || e.kind === kind) && words.every((w) => e.name.toLowerCase().includes(w)));
  };
  const card = (e: Entry) => make('div', {}, { class: 'pm-card pm-stack pm-gap-2 pm-items-start', 'data-size': 'sm', 'data-id': e.id }, [
    make('div', {}, { class: 'pm-cluster pm-justify-between pm-full' }, [
      make('pm-icon', { name: e.icon }, { class: 'pm-text-accent pm-text-2xl' }),
      make('pm-checkbox', { label: `Select ${e.name}`, hideLabel: true, checked: selected.has(e.id) }, { 'data-select': e.id }),
    ]),
    make('pm-button', { variant: 'link', size: 'sm', textContent: e.name }, { 'data-action': 'open', 'data-id': e.id }),
    make('span', { textContent: `${e.kind} · ${e.size}` }, { class: 'pm-text-xs pm-muted' }),
  ]);
  const render = () => {
    const list = shown();
    grid.replaceChildren(...list.map(card));
    table.rows = list;
    table.selected = new Set(selected);
    const filtering = !!bar.value || (ref<PmSelect>('kind').value || 'all') !== 'all';
    bar.active = (ref<PmSelect>('kind').value || 'all') !== 'all' ? 1 : 0;
    const empty = ref<PmEmptyState>('empty');
    empty.setAttribute('heading', filtering ? 'Nothing matches' : 'This folder is empty');
    empty.setAttribute('description', filtering ? 'Try other words or another kind.' : 'Upload files or make a folder to start.');
    ref<PmButton>('empty-upload').hidden = filtering;
    ref<PmButton>('empty-clear').hidden = !filtering;
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = list.length ? 'ready' : 'empty';
    syncBulk();
  };

  /* ---- Folders: the tree, the breadcrumb and the title follow the open folder ---- */
  const go = (id: string) => {
    folder = id;
    selected.clear();
    const trail = path(id);
    ref<HTMLElement>('title').textContent = trail[trail.length - 1]?.name ?? 'All files';
    // At the top the title says where you are; deeper down the breadcrumb leads back.
    ref<PmBreadcrumb>('crumbs').hidden = trail.length < 2;
    ref<PmBreadcrumb>('crumbs').replaceChildren(...trail.map((f, i) => i === trail.length - 1
      ? make('pm-breadcrumb-item', { current: true, textContent: f.name })
      : make('pm-breadcrumb-item', { href: `/files?folder=${f.id}`, textContent: f.name }, { 'data-folder': f.id })));
    tree.value = id;
    for (const f of trail) { const item = tree.querySelector<HTMLElement & { expanded: boolean }>(`pm-tree-item[value="${f.id}"]`); if (item && f.id !== id) item.expanded = true; }
    render();
  };
  tree.addEventListener('pm-select', (e) => go(e.detail.value), on);
  ref<PmBreadcrumb>('crumbs').addEventListener('click', (e) => {
    const crumb = closestTarget<HTMLElement>(e, '[data-folder]');
    if (!crumb) return;
    e.preventDefault();
    go(crumb.dataset['folder'] ?? '');
  }, on);
  const addToTree = (f: Folder) => {
    const parent = tree.querySelector<HTMLElement & { expanded: boolean }>(`pm-tree-item[value="${f.parent}"]`);
    parent?.append(make('pm-tree-item', { label: f.name }, { value: f.id }, [make('pm-icon', { name: 'folder' }, { slot: 'icon' })]));
    if (parent) parent.expanded = true;
  };

  /* ---- Search, kind and view ---- */
  bar.addEventListener('pm-search', render, on);
  ref<PmSelect>('kind').addEventListener('pm-change', render, on);
  const clear = () => { bar.value = ''; ref<PmSelect>('kind').value = 'all'; render(); };
  bar.addEventListener('pm-clear', clear, on);
  const view = () => { const list = ref<PmSegmented>('view').value === 'list'; table.hidden = !list; grid.hidden = list; };
  ref<PmSegmented>('view').addEventListener('pm-change', view, on);

  /* ---- Selection: checkboxes in the grid, the table's own in the list; the bulk bar acts on it ---- */
  function syncBulk() {
    bulk.count = selected.size;
    ref<PmButton>('rename-button').hidden = selected.size !== 1;
  }
  grid.addEventListener('pm-change', (e) => {
    const box = closestTarget<HTMLElement & { checked: boolean }>(e, '[data-select]');
    if (!box) return;
    if (box.checked) selected.add(box.dataset['select'] ?? ''); else selected.delete(box.dataset['select'] ?? '');
    table.selected = new Set(selected);
    syncBulk();
  }, on);
  table.addEventListener('pm-selection-change', () => {
    selected = new Set([...table.selected].map(String));
    for (const box of grid.querySelectorAll<HTMLElement & { checked: boolean }>('[data-select]')) box.checked = selected.has(box.dataset['select'] ?? '');
    syncBulk();
  }, on);
  bulk.addEventListener('pm-clear', () => { selected.clear(); render(); }, on);

  /* ---- Opening: a folder opens, a file downloads ---- */
  const download = (file: StoredFile) => {
    downloadFile(file.name, `${file.name}, ${bytes(file.size)}`);
  };
  const open = (id: string) => { if (folderOf(id)) go(id); else { const f = files.find((x) => x.id === id); if (f) download(f); } };
  table.addEventListener('pm-row-click', (e) => open(e.detail.row.id), on);

  /* ---- Dialogs ---- */
  const uploadDialog = ref<PmDialog>('upload-dialog');
  const upload = ref<PmFileUpload>('upload');
  const folderDialog = ref<PmDialog>('folder-dialog');
  const renameDialog = ref<PmDialog>('rename-dialog');
  const moveDialog = ref<PmDialog>('move-dialog');
  const nameTaken = (name: string, parent: string, except?: string) =>
    [...folders.filter((f) => f.parent === parent), ...files.filter((f) => f.folder === parent)].some((x) => x.id !== except && x.name.toLowerCase() === name.toLowerCase());
  const used = () => {
    const total = files.reduce((sum, f) => sum + f.size, 0);
    const meter = ref<PmMeter>('storage');
    meter.value = total;
    meter.valueText = `${bytes(total)} of ${bytes(data.storage.quota)}`;
  };

  const saveUpload = () => {
    const chosen = upload.files ?? [];
    if (!chosen.length) { toast({ title: 'Choose files to upload first', tone: 'warning' }); return; }
    const today = new Date().toISOString().slice(0, 10);
    files = [...files, ...chosen.map((f) => ({ id: `f${next++}`, name: f.name, folder, kind: KIND_OF(f), size: f.size, modified: today, owner: 'You' }))];
    upload.files = [];
    void uploadDialog.close();
    used();
    render();
    toast({ title: `${chosen.length} ${chosen.length === 1 ? 'file' : 'files'} uploaded`, description: `To ${folderOf(folder)?.name}.`, tone: 'success' });
  };
  const saveFolder = () => {
    const field = ref<PmInput>('folder-name');
    const name = field.value.trim();
    field.error = !name ? 'Give the folder a name.' : nameTaken(name, folder) ? 'Something here already has that name.' : '';
    if (field.error) return;
    const made: Folder = { id: `d${next++}`, name, parent: folder };
    folders = [...folders, made];
    addToTree(made);
    void folderDialog.close();
    render();
    toast({ title: `Folder ${name} created`, tone: 'success' });
  };
  const one = () => [...selected][0] ?? '';
  const nameOf = (id: string) => folderOf(id)?.name ?? files.find((f) => f.id === id)?.name ?? '';
  const saveRename = () => {
    const field = ref<PmInput>('rename-name');
    const name = field.value.trim();
    const id = one();
    field.error = !name ? 'Enter a name.' : nameTaken(name, folder, id) ? 'Something here already has that name.' : '';
    if (field.error) return;
    if (folderOf(id)) {
      folders = folders.map((f) => (f.id === id ? { ...f, name } : f));
      part<HTMLElement & { label: string }>(tree, `pm-tree-item[value="${id}"]`).label = name;
    } else files = files.map((f) => (f.id === id ? { ...f, name } : f));
    void renameDialog.close();
    render();
    toast({ title: `Renamed to ${name}` });
  };
  const saveMove = () => {
    const to = ref<PmSelect>('move-to').value;
    if (!to) return;
    const ids = [...selected];
    folders = folders.map((f) => (ids.includes(f.id) ? { ...f, parent: to } : f));
    files = files.map((f) => (ids.includes(f.id) ? { ...f, folder: to } : f));
    for (const id of ids) { const item = tree.querySelector(`pm-tree-item[value="${id}"]`); if (item) tree.querySelector(`pm-tree-item[value="${to}"]`)?.append(item); }
    selected.clear();
    void moveDialog.close();
    render();
    toast({ title: `${ids.length} ${ids.length === 1 ? 'item' : 'items'} moved`, description: `To ${folderOf(to)?.name}.`, tone: 'success' });
  };
  for (const [form, save] of [['folder-form', saveFolder], ['rename-form', saveRename]] as const) ref<HTMLFormElement>(form).addEventListener('submit', (e) => { e.preventDefault(); save(); }, on);

  /* ---- Loading and error states: "Try again" shows the skeleton, then the folder ---- */
  const refresh = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; render(); }, 700);
  };

  /* ---- Buttons ---- */
  const actions: Record<string, (button: HTMLElement) => void | Promise<void>> = {
    open: (button) => open(button.dataset['id'] ?? ''),
    upload: () => uploadDialog.show(),
    'close-upload': () => void uploadDialog.close(),
    'save-upload': saveUpload,
    'new-folder': () => { const f = ref<PmInput>('folder-name'); f.value = ''; f.error = ''; folderDialog.show(); },
    'close-folder': () => void folderDialog.close(),
    'save-folder': saveFolder,
    rename: () => { const f = ref<PmInput>('rename-name'); f.value = nameOf(one()); f.error = ''; renameDialog.show(); },
    'close-rename': () => void renameDialog.close(),
    'save-rename': saveRename,
    move: () => {
      const ids = [...selected];
      // A folder cannot go into itself or into a folder inside it.
      const blocked = new Set(ids.filter((id) => folderOf(id)).flatMap(under));
      const select = ref<PmSelect>('move-to');
      const options = folders.filter((f) => !blocked.has(f.id) && f.id !== folder).map((f) => ({ value: f.id, label: path(f.id).map((p) => p.name).join(' / ') }));
      select.options = options;
      select.value = options[0]?.value ?? '';
      moveDialog.show();
    },
    'close-move': () => void moveDialog.close(),
    'save-move': saveMove,
    download: () => {
      const chosen = files.filter((f) => selected.has(f.id));
      const [only] = chosen;
      if (only && chosen.length === 1) download(only);
      else toast({ title: `Preparing ${selected.size} items`, description: 'They download as one zip file when it is ready.' });
    },
    delete: async () => {
      const ids = [...selected];
      const label = ids.length === 1 ? nameOf(ids[0] ?? '') : `${ids.length} items`;
      const ok = await confirm({ title: `Delete ${label}?`, description: 'Folders are deleted with everything in them. You can restore them from the bin for 30 days.', confirmLabel: 'Delete', tone: 'danger' });
      if (!ok) return;
      const gone = new Set(ids.filter((id) => folderOf(id)).flatMap(under));
      folders = folders.filter((f) => !gone.has(f.id));
      files = files.filter((f) => !selected.has(f.id) && !gone.has(f.folder));
      for (const id of gone) tree.querySelector(`pm-tree-item[value="${id}"]`)?.remove();
      selected.clear();
      used();
      render();
      toast({ title: `${label} deleted` });
    },
    clear,
    refresh,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) void run(button);
  }, on);

  view();
  go(folder);
  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}

