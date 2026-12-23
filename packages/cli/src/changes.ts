/** The changes that a command is about to make in a project, file by file. Nothing is written before they are applied. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { asIn, plain } from './files';
import { codeIn, sources } from './sources';

interface FileChange {
  type: 'create' | 'edit';
  file: string;
  content: string;
  summary: string;
  /** The copy of a file that is replaced whole (--force). Every other edit keeps the text that is there. */
  backup?: string | undefined;
}
export type Change = FileChange
  /** Something to know, or, with `todo`, a step of the setup that is left to a person. */
  | { type: 'manual'; summary: string; code?: string | undefined; todo?: boolean };

/** Collects the changes of one run. A file is read with the changes made so far, so several steps can edit the same one. */
export function changesIn(cwd: string) {
  const list: Change[] = [];
  const files = new Map<string, FileChange>();
  // Files are patched as LF text and written back as they were (CRLF on Windows checkouts, a byte order mark).
  const before = new Map<string, string>();
  let app: ReadonlyMap<string, string> | undefined;
  const onDisk = (file: string) => existsSync(join(cwd, file));
  const add = (change: FileChange) => {
    const earlier = files.get(change.file);
    if (!earlier) {
      files.set(change.file, change);
      list.push(change);
      return;
    }
    earlier.content = change.content;
    if (!earlier.summary.includes(change.summary)) earlier.summary += `, ${change.summary}`;
  };
  /** The text of a file, or nothing when it is not there. */
  const read = (file: string): string => {
    const change = files.get(file);
    if (change || !onDisk(file)) return change?.content ?? '';
    const text = readFileSync(join(cwd, file), 'utf8');
    before.set(file, text);
    return plain(text);
  };
  return {
    read,
    edit(file: string, next: string, summary: string, backup?: string) {
      if (next !== read(file)) add({ type: files.get(file)?.type ?? 'edit', file, content: next, summary, backup });
    },
    /** A new file. One that is there stays. */
    create(file: string, content: string, summary: string) {
      if (!files.has(file) && !onDisk(file)) add({ type: 'create', file, content, summary });
    },
    manual(summary: string, code?: string) { list.push({ type: 'manual', summary, code }); },
    todo(summary: string, code?: string) { list.push({ type: 'manual', summary, code, todo: true }); },
    /** The code of the app's files as they are now, by name. */
    app: () => (app ??= new Map([...sources()].map((file) => [file, codeIn(file)]))),
    list: () => list.map((change): Change => (change.type === 'manual' ? change : { ...change, content: asIn(before.get(change.file) ?? '', change.content) })),
  };
}
export type Changes = ReturnType<typeof changesIn>;
