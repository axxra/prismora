import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as stroke from '../src';
import { check, icon, iconDataUrl, trash, x } from '../src';
import { ICONS, ICON_NAMES, iconByName } from '../src/all';
import * as brands from '../src/brands';
import { loadIcon } from '../src/lazy';
import { BRAND_ICONS, ICON_GROUPS, ICON_WORDS } from '../src/meta';
import type { IconData } from '../src/types';
import { exportName, generate } from '../../../tools/build-icons';
import { iconExport } from '../../elements/src/catalog';

/** Every icon of 0.1.3 as `export=name`. Names are public API: an icon may be redrawn, never renamed or removed. */
const RELEASED_0_1 = ['check=check', 'x=x', 'plus=plus', 'minus=minus', 'chevronDown=chevron-down', 'chevronUp=chevron-up', 'chevronLeft=chevron-left', 'chevronRight=chevron-right', 'arrowRight=arrow-right', 'arrowLeft=arrow-left', 'arrowUp=arrow-up', 'arrowDown=arrow-down', 'externalLink=external-link', 'menu=menu', 'moreHorizontal=more-horizontal', 'search=search', 'info=info', 'alertCircle=alert-circle', 'alertTriangle=alert-triangle', 'checkCircle=check-circle', 'xCircle=x-circle', 'sun=sun', 'moon=moon', 'monitor=monitor', 'user=user', 'users=users', 'home=home', 'settings=settings', 'bell=bell', 'mail=mail', 'calendar=calendar', 'clock=clock', 'heart=heart', 'star=star', 'trash=trash', 'edit=edit', 'copy=copy', 'download=download', 'upload=upload', 'link=link', 'eye=eye', 'eyeOff=eye-off', 'lock=lock', 'filter=filter', 'sparkles=sparkles', 'palette=palette', 'grid=grid', 'logOut=log-out', 'moreVertical=more-vertical', 'chevronsUpDown=chevrons-up-down', 'arrowUpRight=arrow-up-right', 'refresh=refresh', 'rotateCcw=rotate-ccw', 'helpCircle=help-circle', 'unlock=unlock', 'shield=shield', 'shieldCheck=shield-check', 'key=key', 'logIn=log-in', 'userPlus=user-plus', 'folder=folder', 'file=file', 'fileText=file-text', 'image=image', 'paperclip=paperclip', 'bookmark=bookmark', 'tag=tag', 'share=share', 'send=send', 'messageCircle=message-circle', 'messageSquare=message-square', 'phone=phone', 'mapPin=map-pin', 'globe=globe', 'creditCard=credit-card', 'shoppingCart=shopping-cart', 'box=box', 'barChart=bar-chart', 'pieChart=pie-chart', 'trendingUp=trending-up', 'trendingDown=trending-down', 'activity=activity', 'zap=zap', 'code=code', 'terminal=terminal', 'database=database', 'server=server', 'cloud=cloud', 'wifi=wifi', 'list=list', 'layout=layout', 'columns=columns', 'sliders=sliders', 'maximize=maximize', 'minimize=minimize', 'play=play', 'pause=pause', 'volume=volume', 'camera=camera', 'mic=mic', 'thumbsUp=thumbs-up', 'gift=gift', 'wallet=wallet', 'briefcase=briefcase', 'flag=flag', 'inbox=inbox', 'archive=archive', 'circle=circle', 'loader=loader', 'bold=bold', 'italic=italic', 'underline=underline', 'strikethrough=strikethrough', 'alignLeft=align-left', 'alignCenter=align-center', 'alignRight=align-right', 'gripVertical=grip-vertical', 'panelLeft=panel-left', 'pipette=pipette'];

describe('icons', () => {
  test('every icon body uses only simple, closed SVG primitives', () => {
    expect(ICON_NAMES.length).toBeGreaterThanOrEqual(1000);
    for (const [name, { body, name: n }] of Object.entries(ICONS)) {
      expect(n).toBe(name);
      const tags = [...body.matchAll(/<(\w+)/g)].map((m) => m[1]);
      expect({ name, ok: tags.every((t) => ['path', 'circle', 'rect', 'ellipse'].includes(t!)) }).toEqual({ name, ok: true });
      expect({ name, selfClosed: (body.match(/<\w+/g) ?? []).length === (body.match(/\/>/g) ?? []).length }).toEqual({ name, selfClosed: true });
      // Nothing that could run or load: only geometry attributes.
      expect({ name, attrs: [...new Set([...body.matchAll(/\s([\w-]+)="/g)].map((m) => m[1]!))].filter((a) => !['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'fill'].includes(a)) }).toEqual({ name, attrs: [] });
      for (const d of body.matchAll(/d="([^"]+)"/g)) expect(/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(d[1]!)).toBe(true);
    }
  });

  test('icons of earlier releases keep their export and name', () => {
    const exports = stroke as unknown as Record<string, IconData>;
    const missing = RELEASED_0_1.filter((row) => { const [id, name] = row.split('='); return exports[id!]?.name !== name; });
    expect(missing).toEqual([]);
  });

  test('export names follow the icon name', () => {
    const exports = stroke as unknown as Record<string, IconData>;
    for (const name of ICON_NAMES) expect(exports[exportName(name)]?.name, name).toBe(name);
    expect(exportName('chevron-down')).toBe('chevronDown');
    expect(exportName('grid-2x2')).toBe('grid2x2');
    expect(exportName('import')).toBe('importIcon'); // reserved words get a suffix
    // Generated pages (snippet() in @prismora/elements/catalog) import icons by the same rule.
    expect(ICON_NAMES.filter((n) => iconExport(n) !== exportName(n))).toEqual([]);
  });

  test('decorative by default, labelled on request, escapes input', () => {
    expect(icon(check)).toContain('aria-hidden="true"');
    expect(icon(check)).toContain('data-icon="check"');
    const labelled = icon(trash, { label: 'Delete "all"', size: 20 });
    expect(labelled).toContain('role="img"');
    expect(labelled).toContain('aria-label="Delete &quot;all&quot;"');
    expect(labelled).toContain('width="20px"');
    // A size asked for holds over the elements' icon scale; without one the stylesheet's scale decides.
    expect(labelled).toContain('style="--pm-icon-size:20px;stroke-width:var(--pm-icon-stroke, 2);flex:none"');
    expect(icon(check)).toContain('style="stroke-width:var(--pm-icon-stroke, 2);flex:none"');
    expect(() => icon(undefined as never)).toThrow();
    expect(() => iconByName('nope')).toThrow();
    expect(iconByName('x')).toBe(x);
    expect(iconDataUrl(x)).toStartWith('url("data:image/svg+xml,');
  });

  test('brand marks: one filled path each, no name shared with a stroke icon', () => {
    const list = Object.values(brands as unknown as Record<string, IconData>);
    expect(list.length).toBeGreaterThanOrEqual(100);
    expect(BRAND_ICONS.map((b) => b.name).sort()).toEqual(list.map((b) => b.name).sort());
    for (const { name, body } of list) {
      expect({ name, ok: /^<path fill="currentColor" stroke="none" d="[MmLlHhVvCcSsQqTtAaZz0-9.,e\s-]+"\/>$/.test(body) }).toEqual({ name, ok: true });
      expect(ICONS[name], name).toBeUndefined();
    }
    expect(BRAND_ICONS.filter(({ name }) => iconExport(name) !== exportName(name))).toEqual([]);
    expect(icon(brands.github, { label: 'GitHub' })).toContain('aria-label="GitHub"');
  });

  test('categories and search words cover the whole set', () => {
    const grouped = new Set(ICON_GROUPS.flatMap((g) => g.icons));
    expect([...grouped].filter((n) => !ICONS[n])).toEqual([]);
    expect(ICON_NAMES.filter((n) => !grouped.has(n))).toEqual([]);
    expect(Object.keys(ICON_WORDS).sort()).toEqual([...ICON_NAMES].sort());
    expect(ICON_WORDS.trash).toContain('delete');
  });

  test('lazy names resolve to the named drawings, including aliases and reserved words', async () => {
    for (const name of ICON_NAMES) expect(await loadIcon(name)).toBe(iconByName(name));
    for (const name of ['constructor', '__proto__', 'toString', '../menu', 'menu ', '', 'not-listed']) {
      expect(await loadIcon(name)).toBeUndefined();
      expect(() => iconByName(name)).toThrow();
    }
  });

  test('the lazy browser build keeps its index and groups small', async () => {
    const result = await Bun.build({
      entrypoints: [join(import.meta.dir, '../src/lazy.ts')], target: 'browser', splitting: true, minify: true,
    });
    expect(result.success).toBe(true);
    expect(result.outputs.length).toBeGreaterThan(1);
    expect(result.outputs.length).toBeLessThanOrEqual(50);
    let total = 0;
    for (const output of result.outputs) {
      const bytes = Bun.gzipSync(new Uint8Array(await output.arrayBuffer())).byteLength;
      expect(bytes).toBeLessThanOrEqual(output.kind === 'entry-point' ? 7500 : 3000);
      total += bytes;
    }
    expect(total).toBeLessThan(90000);
  });

  test('the committed files match the lists (run `bun run icons` after editing packages/icons/icons.list.ts)', () => {
    const out = generate();
    const src = (f: string) => readFileSync(join(import.meta.dir, '..', f), 'utf8');
    expect(src('../elements/src/icon-names.ts') === out.snippetNames).toBe(true);
    expect(src('src/icons.ts') === out.icons).toBe(true);
    expect(src('src/lazy.ts')).toBe(out.lazy);
    expect(readdirSync(join(import.meta.dir, '../src/lazy')).sort()).toEqual(out.lazyIcons.map((f) => f.file.slice('src/lazy/'.length)).sort());
    for (const f of out.lazyIcons) expect(src(f.file)).toBe(f.text);
    expect(src('src/brands.ts') === out.brands).toBe(true);
    expect(src('src/meta.ts') === out.meta).toBe(true);
    expect(src('LICENSE') === out.license).toBe(true);
    expect(out.license).toContain('ISC License');
  }, 30_000);
});
