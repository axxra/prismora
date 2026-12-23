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
import type { PmTree, PmTreeItem } from '../../components/tree';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { downloadFile } from '../../utils/download';
import { type Entry, type FilesData, type Folder, ROOT, type StoredFile, bytes, entries, loadFiles, storage } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { localDay } from '../../utils/format';
import { request } from '../../utils/request';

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
  // Value is a property in framework wrappers and IDs may contain selector punctuation.
  const treeItem = (id: string | null) => [...tree.querySelectorAll<PmTreeItem>('pm-tree-item')].find((item) => item.value === id);
  const bar = ref<PmFilterBar>('filters');
  const bulk = ref<PmBulkBar>('bulk');
  let folders: Folder[] = data.folders.map((f) => ({ ...f }));
  let files: StoredFile[] = data.files.map((f) => ({ ...f }));
  let folder = data.folder;
  let selected = new Set<string>();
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
    for (const f of trail) { const item = treeItem(f.id); if (item && f.id !== id) item.expanded = true; }
    render();
  };
  tree.addEventListener('pm-select', (e) => go(e.detail.value), on);
  ref<PmBreadcrumb>('crumbs').addEventListener('click', (e) => {
    const crumb = closestTarget<HTMLElement>(e, '[data-folder]');
    if (!crumb) return;
    e.preventDefault();
    keepFocus(() => go(crumb.dataset['folder'] ?? ''));
  }, on);
  /** A folder as the tree shows it, with every folder inside it. */
  const branch = (f: Folder): HTMLElement => make('pm-tree-item', { label: f.name }, { value: f.id }, [make('pm-icon', { name: 'folder' }, { slot: 'icon' }), ...folders.filter((c) => c.parent === f.id).map(branch)]);

  /* ---- Search, kind and view ---- */
  bar.addEventListener('pm-search', render, on);
  ref<PmSelect>('kind').addEventListener('pm-change', render, on);
  const clear = () => { bar.value = ''; ref<PmSelect>('kind').value = 'all'; render(); };
  bar.addEventListener('pm-clear', clear, on);
  const view = () => { const list = ref<PmSegmented>('view').value === 'list'; table.hidden = !list; grid.hidden = list; };
  ref<PmSegmented>('view').addEventListener('pm-change', view, on);

  /* ---- Selection: checkboxes in the grid, the table's own in the list; the bulk bar acts on what of it is shown ---- */
  const picked = () => shown().map((e) => e.id).filter((id) => selected.has(id));
  function syncBulk() {
    const { length } = picked();
    bulk.count = length;
    ref<PmButton>('rename-button').hidden = length !== 1;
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
  /** The files as they are shown now: the focus goes on to them when what had it goes away. */
  const inView = () => [table, grid, ref('empty')].find((el) => el.checkVisibility());
  /** The bar goes away with the selection. */
  const deselect = () => keepFocus(() => { selected.clear(); render(); bulk.blur(); }, inView);
  bulk.addEventListener('pm-clear', deselect, on);

  /* ---- Opening: a folder opens, a file downloads ---- */
  // The samples have no content, so a text about them is saved. In your app open the file's address here.
  const download = (file: StoredFile) => {
    if (file.content) downloadFile(file.name, file.content); else downloadFile(`${file.name}.txt`, `${file.name}, ${bytes(file.size)}: a sample without content.`);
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
  /** A name nothing in the folder has: "report.pdf" becomes "report (2).pdf" when it is taken. Folders have no `ending`. */
  const freeName = (name: string, parent: string, ending = /.(\.\w+)$/.exec(name)?.[1] ?? '') => {
    let free = name;
    for (let n = 2; nameTaken(free, parent); n++) free = `${name.slice(0, name.length - ending.length)} (${n})${ending}`;
    return free;
  };
  const used = () => {
    const { used: value, text: valueText } = storage(files);
    Object.assign(ref<PmMeter>('storage'), { value, valueText });
  };

  /** Shows what a dialog has saved once it has given the focus back: the button that opened it can go with the change. */
  const showSaved = async (dialog: PmDialog) => { await dialog.close(); keepFocus(() => { used(); render(); }, inView); };

  const saveUpload = async () => {
    const chosen = upload.files ?? [];
    if (!chosen.length) { toast({ title: 'Choose files to upload first', tone: 'warning' }); return; }
    const today = localDay(new Date());
    const names = chosen.map((f) => {
      const name = freeName(f.name, folder);
      files = [...files, { id: `f${next++}`, name, folder, kind: KIND_OF(f), size: f.size, modified: today, owner: 'You', content: f }];
      return name;
    });
    upload.files = [];
    await showSaved(uploadDialog);
    const only = names.length === 1 ? names[0] : undefined;
    toast({ title: only ? `${only} uploaded` : `${names.length} files uploaded`, description: `To ${folderOf(folder)?.name}.`, tone: 'success' });
  };
  const saveFolder = async () => {
    const field = ref<PmInput>('folder-name');
    const name = field.value.trim();
    field.error = !name ? 'Give the folder a name.' : nameTaken(name, folder) ? 'Something here already has that name.' : '';
    if (field.error) { field.focus(); return; }
    const made: Folder = { id: `d${next++}`, name, parent: folder };
    folders = [...folders, made];
    const parent = treeItem(folder);
    parent?.append(branch(made));
    if (parent) parent.expanded = true;
    await showSaved(folderDialog);
    toast({ title: `Folder ${name} created`, tone: 'success' });
  };
  const one = () => picked()[0] ?? '';
  const nameOf = (id: string) => folderOf(id)?.name ?? files.find((f) => f.id === id)?.name ?? '';
  const saveRename = async () => {
    const field = ref<PmInput>('rename-name');
    const name = field.value.trim();
    const id = one();
    field.error = !name ? 'Enter a name.' : nameTaken(name, folder, id) ? 'Something here already has that name.' : '';
    if (field.error) { field.focus(); return; }
    if (folderOf(id)) {
      folders = folders.map((f) => (f.id === id ? { ...f, name } : f));
      const item = treeItem(id);
      if (item) item.label = name;
    } else files = files.map((f) => (f.id === id ? { ...f, name } : f));
    await showSaved(renameDialog);
    toast({ title: `Renamed to ${name}` });
  };
  const saveMove = async () => {
    const to = ref<PmSelect>('move-to').value;
    if (!to) return;
    const ids = picked();
    // One by one: two of them can have the same name, and the folder may have it already.
    for (const id of ids) {
      const name = freeName(nameOf(id), to, folderOf(id) ? '' : undefined);
      folders = folders.map((f) => (f.id === id ? { ...f, name, parent: to } : f));
      files = files.map((f) => (f.id === id ? { ...f, name, folder: to } : f));
      const item = treeItem(id);
      if (item) { item.label = name; treeItem(to)?.append(item); }
    }
    await moveDialog.close();
    deselect();
    toast({ title: `${ids.length} ${ids.length === 1 ? 'item' : 'items'} moved`, description: `To ${folderOf(to)?.name}.`, tone: 'success' });
  };
  for (const [form, save] of [['folder-form', saveFolder], ['rename-form', saveRename]] as const) ref<HTMLFormElement>(form).addEventListener('submit', (e) => { e.preventDefault(); void save(); }, on);

  /* ---- "Try again" asks for the folders and files again ---- */
  const refresh = async () => {
    const answer = await request(loadFiles, { region, signal: off.signal });
    if (!answer.ok) return;
    ({ folders, files } = answer.value);
    // The tree shows the folders that came, and the open one may be gone.
    const top = treeItem(ROOT);
    for (const item of top?.querySelectorAll(':scope > pm-tree-item') ?? []) item.remove();
    top?.append(...folders.filter((f) => f.parent === ROOT).map(branch));
    used();
    go(folderOf(folder) ? folder : ROOT);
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
      const ids = picked();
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
      const ids = picked();
      const only = files.find((f) => f.id === ids[0]);
      if (only && ids.length === 1) download(only);
      else toast({ title: `Preparing ${ids.length} items`, description: 'They download as one zip file when it is ready.' });
    },
    delete: async () => {
      const ids = picked();
      const label = ids.length === 1 ? nameOf(ids[0] ?? '') : `${ids.length} items`;
      const ok = await confirm({ title: `Delete ${label}?`, description: 'Folders are deleted with everything in them. You can restore them from the bin for 30 days.', confirmLabel: 'Delete', tone: 'danger' });
      if (!ok) return;
      const gone = new Set(ids.filter((id) => folderOf(id)).flatMap(under));
      folders = folders.filter((f) => !gone.has(f.id));
      files = files.filter((f) => !ids.includes(f.id) && !gone.has(f.folder));
      for (const id of gone) treeItem(id)?.remove();
      used();
      deselect();
      toast({ title: `${label} deleted` });
    },
    clear,
    refresh,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run(button));
  }, on);

  view();
  go(folder);
  return () => { off.abort(); stopShell(); };
}

