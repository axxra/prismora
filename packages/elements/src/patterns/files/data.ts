/**
 * Sample data for the Files page. Replace `folders` and `files` with your storage API's, `loadFiles` with the request that
 * brings them again, and `QUOTA` and `ELSEWHERE` with your plan's numbers: the tree, the breadcrumb, the storage meter and
 * both views are worked out from them, and the page and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';
import { formatDate } from '../../utils/format';

export type FileKind = 'Folder' | 'Document' | 'Image' | 'Spreadsheet' | 'Video' | 'PDF';

export interface Folder { id: string; name: string; /** `null` for a folder at the top. */ parent: string | null }
export interface StoredFile { id: string; name: string; folder: string; kind: Exclude<FileKind, 'Folder'>; /** Bytes. */ size: number; /** ISO date. */ modified: string; owner: string; /** The file itself, once it was uploaded here. */ content?: Blob }

/** A row of either view: a folder or a file, with what the views show. A type alias: table rows are plain records. */
export type Entry = { id: string; name: string; kind: FileKind; icon: string; size: string; modified: string; owner: string };

/** The top of the tree: every folder without a parent is in it. */
export const ROOT = 'root';

export const folders: Folder[] = [
  { id: ROOT, name: 'All files', parent: null },
  { id: 'design', name: 'Design', parent: ROOT },
  { id: 'brand', name: 'Brand', parent: 'design' },
  { id: 'finance', name: 'Finance', parent: ROOT },
  { id: 'invoices', name: 'Invoices', parent: 'finance' },
  { id: 'photos', name: 'Photos', parent: ROOT },
  { id: 'archive', name: 'Archive', parent: ROOT },
];

type Row = [name: string, folder: string, kind: StoredFile['kind'], size: number, modified: string, owner: string];
const ROWS: Row[] = [
  ['Roadmap 2027.docx', ROOT, 'Document', 184_320, '2026-12-08', 'Grace Hopper'],
  ['Launch plan.pdf', ROOT, 'PDF', 2_516_582, '2026-12-04', 'Alan Turing'],
  ['Team offsite.mp4', ROOT, 'Video', 412_090_368, '2026-11-21', 'Hedy Lamarr'],
  ['Budget 2027.xlsx', 'finance', 'Spreadsheet', 96_256, '2026-12-07', 'Margaret Hamilton'],
  ['Forecast Q1.xlsx', 'finance', 'Spreadsheet', 71_680, '2026-11-30', 'Margaret Hamilton'],
  ['INV-2061.pdf', 'invoices', 'PDF', 148_480, '2026-12-01', 'Margaret Hamilton'],
  ['INV-2059.pdf', 'invoices', 'PDF', 151_552, '2026-11-01', 'Margaret Hamilton'],
  ['INV-2057.pdf', 'invoices', 'PDF', 146_432, '2026-10-01', 'Margaret Hamilton'],
  ['Homepage.fig', 'design', 'Document', 18_874_368, '2026-12-09', 'Linus Torvalds'],
  ['Onboarding flow.png', 'design', 'Image', 1_258_291, '2026-12-03', 'Linus Torvalds'],
  ['Logo.svg', 'brand', 'Image', 8_192, '2026-09-14', 'Hedy Lamarr'],
  ['Brand guide.pdf', 'brand', 'PDF', 6_291_456, '2026-10-22', 'Hedy Lamarr'],
  ['Office.jpg', 'photos', 'Image', 3_984_588, '2026-11-12', 'Alan Turing'],
  ['Team photo.jpg', 'photos', 'Image', 5_452_595, '2026-11-12', 'Alan Turing'],
  ['Product shoot.jpg', 'photos', 'Image', 7_340_032, '2026-10-30', 'Grace Hopper'],
];
export const files: StoredFile[] = ROWS.map(([name, folder, kind, size, modified, owner], i) => ({ id: `f${i + 1}`, name, folder, kind, size, modified, owner }));

/** The folders and files again, after a moment. In your app ask your API, and throw when no answer comes: the page says so and offers another try. */
export function loadFiles(): Promise<{ folders: Folder[]; files: StoredFile[] }> {
  return new Promise((resolve) => setTimeout(() => resolve({ folders, files }), 700));
}

export const ICONS: Record<FileKind, string> = { Folder: 'folder', Document: 'file-text', Image: 'image', Spreadsheet: 'file-spreadsheet', Video: 'file-video', PDF: 'file-text' };

/** "2.4 MB": a size in the units people read. */
export function bytes(n: number): string {
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return i ? `${n.toFixed(n < 10 ? 1 : 0)} ${units[i]}` : `${n} ${units[0]}`;
}
const day = (iso: string) => formatDate(iso, 'medium', 'en-US', false, { timeZone: 'UTC' });

/** What one folder holds, folders first, each group by name. */
export function entries(folder: string, allFolders: Folder[], allFiles: StoredFile[]): Entry[] {
  const subs = allFolders.filter((f) => f.parent === folder).sort((a, b) => a.name.localeCompare(b.name)).map((f): Entry => {
    const n = allFolders.filter((x) => x.parent === f.id).length + allFiles.filter((x) => x.folder === f.id).length;
    return { id: f.id, name: f.name, kind: 'Folder', icon: ICONS.Folder, size: `${n} ${n === 1 ? 'item' : 'items'}`, modified: '', owner: '' };
  });
  const own = allFiles.filter((f) => f.folder === folder).sort((a, b) => a.name.localeCompare(b.name))
    .map((f): Entry => ({ id: f.id, name: f.name, kind: f.kind, icon: ICONS[f.kind], size: bytes(f.size), modified: day(f.modified), owner: f.owner }));
  return [...subs, ...own];
}

const columns: DataTableColumn<Entry>[] = [
  { key: 'name', label: 'Name', sortable: true, stack: 'title' },
  { key: 'kind', label: 'Kind', sortable: true },
  { key: 'size', label: 'Size', align: 'end' },
  { key: 'modified', label: 'Modified', stack: 'hide' },
  { key: 'owner', label: 'Owner', sortable: true, stack: 'hide' },
];

/** The plan's storage, and what is used of it outside these files, in bytes. */
const QUOTA = 250 * 1024 ** 3;
const ELSEWHERE = 229_000_000_000;

/** What the meter shows: "214 GB of 250 GB", in amber from 80% and in red from 95%. */
export function storage(list: StoredFile[]): { used: number; quota: number; low: number; high: number; text: string } {
  const used = list.reduce((sum, f) => sum + f.size, ELSEWHERE);
  return { used, quota: QUOTA, low: 0.8 * QUOTA, high: 0.95 * QUOTA, text: `${bytes(used)} of ${bytes(QUOTA)}` };
}

export const data = {
  folders,
  files,
  /** The folder the page opens on. */
  folder: ROOT,
  items: entries(ROOT, folders, files),
  columns,
  /** The tree in the side column: the folders at the top, each with its own. */
  tree: folders.filter((f) => f.parent === ROOT).map((f) => ({ id: f.id, name: f.name, children: folders.filter((c) => c.parent === f.id).map((c) => ({ id: c.id, name: c.name })) })),
  storage: storage(files),
  kinds: [{ value: 'all', label: 'All kinds' }, ...(['Folder', 'Document', 'PDF', 'Image', 'Spreadsheet', 'Video'] as const).map((k) => ({ value: k as string, label: k === 'Folder' ? 'Folders' : `${k}s` }))],
};

export type FilesData = typeof data;
