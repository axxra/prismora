import { expect, test } from 'bun:test';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stageSite } from '../scripts/finish.ts';
import { generatedFiles } from '../scripts/generated-files.ts';

test('a rebuild leaves untouched icons alone and removes only obsolete outputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'site-assets-'));
  try {
    const active = join(dir, 'active.svg');
    const old = join(dir, 'old.svg');
    const other = join(dir, 'index.json');
    const first = generatedFiles();
    first.write(active, 'one');
    first.write(old, 'two');
    first.write(other, '{}');
    utimesSync(active, 1000, 1000);
    const next = generatedFiles();
    next.write(active, new TextEncoder().encode('one'));
    next.prune(dir, /\.svg$/);
    expect(statSync(active).mtimeMs).toBe(1000000);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(other)).toBe(true);
    next.write(active, 'new');
    expect(readFileSync(active, 'utf8')).toBe('new');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the publish folder travels alone and leaves the static preview usable', () => {
  const site = mkdtempSync(join(tmpdir(), 'site-publish-'));
  try {
    const output = join(site, 'dist/static');
    const publish = join(site, 'build');
    mkdirSync(join(output, 'docs'), { recursive: true });
    writeFileSync(join(output, 'index.html'), 'home');
    writeFileSync(join(output, 'docs/index.html'), 'docs');
    writeFileSync(join(output, '_headers'), 'headers');
    writeFileSync(join(site, 'dist/server.js'), 'private');
    // Upgrade from the earlier directory link without removing its target.
    symlinkSync(output, publish, process.platform === 'win32' ? 'junction' : 'dir');
    stageSite(site);
    expect(lstatSync(publish).isDirectory()).toBe(true);
    expect(readFileSync(join(output, 'docs/index.html'), 'utf8')).toBe('docs');
    expect(existsSync(join(publish, 'server.js'))).toBe(false);
    writeFileSync(join(publish, 'obsolete.js'), 'old');
    stageSite(site);
    expect(existsSync(join(publish, 'obsolete.js'))).toBe(false);
    renameSync(output, join(site, 'elsewhere'));
    expect(readFileSync(join(publish, 'docs/index.html'), 'utf8')).toBe('docs');
    expect(readFileSync(join(publish, '_headers'), 'utf8')).toBe('headers');
  } finally { rmSync(site, { recursive: true, force: true }); }
});

test('a link in the static tree cannot publish a server directory', () => {
  const site = mkdtempSync(join(tmpdir(), 'site-link-'));
  try {
    const output = join(site, 'dist/static');
    mkdirSync(output, { recursive: true });
    const server = join(site, 'dist/server');
    mkdirSync(server);
    symlinkSync(server, join(output, 'private'), process.platform === 'win32' ? 'junction' : 'dir');
    expect(() => stageSite(site)).toThrow('Unexpected file in the static site');
    expect(existsSync(join(site, 'build/private'))).toBe(false);
  } finally { rmSync(site, { recursive: true, force: true }); }
});
