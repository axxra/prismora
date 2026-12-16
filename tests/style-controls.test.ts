/**
 * The style controls in a real browser: every control changes what is drawn on the surfaces it belongs to, shadows
 * follow the light direction, depth, softness and strength as numbers, a control set on one section stays there,
 * and what is drawn without any control set is valid (a value a browser cannot work out would silently draw nothing).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { STYLE_COLORS, STYLE_CONTROLS, SURFACES, buildThemeCss, controlDefault } from '../packages/elements/src/theme';
import { launch, serve } from './serve';

setDefaultTimeout(60_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  page = await (await browser.newContext({ viewport: { width: 900, height: 900 }, colorScheme: 'light' })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/tests/fixtures/style-controls.html`);
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** Set the surface and the controls of a scope (`html` for the root), and read what is drawn. */
const draw = (surface: string, style: Record<string, string> = {}, scope = 'scope') => page.evaluate(([surface, style, scope]) => {
  for (const id of ['scope', 'other']) { const el = document.getElementById(id)!; el.setAttribute('data-surface', 'flat'); el.removeAttribute('style'); }
  document.documentElement.removeAttribute('style');
  const el = scope === 'html' ? document.documentElement : document.getElementById(scope)!;
  if (scope !== 'html') el.setAttribute('data-surface', surface);
  for (const [k, v] of Object.entries(style)) el.style.setProperty(k, v);
  const of = (id: string) => {
    const s = getComputedStyle(document.getElementById(id)!);
    return { shadow: s.boxShadow, border: `${s.borderTopWidth} ${s.borderTopColor}`, bg: s.backgroundColor, image: s.backgroundImage, backdrop: s.backdropFilter || (s as unknown as { webkitBackdropFilter: string }).webkitBackdropFilter || 'none' };
  };
  // What the parameters shape: corners, space, type, icons and motion (its tokens: the fixture stops transitions).
  const css = (id: string, sel?: string) => getComputedStyle(sel ? document.querySelector(sel)! : document.getElementById(id)!);
  const card = css('card');
  const look = {
    corners: [card.borderRadius, css('field').borderRadius, css('chip').borderRadius],
    space: [card.padding, css('field').height, css('chip').padding],
    text: ['text', 'heading', 'code'].map((id) => { const t = css(id); return `${t.fontSize} ${t.fontWeight} ${t.lineHeight} ${t.letterSpacing}`; }),
    icon: [css('icon').width, css('', '#icon svg').strokeWidth],
    motion: ['--pm-duration-move', '--pm-ease-spring', '--pm-press-scale'].map((t) => card.getPropertyValue(t)),
    // The focus ring of a button (recipes.css): focused from script, which draws the ring like the keyboard does.
    focus: (() => {
      const button = document.getElementById('ring')!;
      button.focus();
      const s = getComputedStyle(button);
      const ring = `${s.outlineStyle} ${s.outlineWidth} ${s.outlineOffset}`;
      button.blur();
      return ring;
    })(),
  };
  return { card: of('card'), raised: of('raised'), field: of('field'), solid: of('solid'), soft: of('soft'), page: of('page'), other: of('other-card'), root: of('root-card'), look };
}, [surface, style, scope] as const);

/** The lengths of the first shadow of a computed `box-shadow`: x, y, blur, spread. */
const lengths = (shadow: string) => (shadow.replace(/(rgba?|oklab|oklch|color)\([^)]*\)/g, '').split(',')[0]!.match(/-?[\d.]+(?:e-?\d+)?px/g) ?? []).map((v) => Math.round(parseFloat(v) * 100) / 100 + 0);
/** The opacity of the first colour of a computed value (1 when it has none). */
const alpha = (value: string) => { const m = /(?:rgba?|oklab|oklch|color)\(([^)]*)\)/.exec(value); const a = m && /[/,]\s*([\d.]+%?)\s*$/.exec(m[1]!.includes('/') || m[1]!.split(',').length === 4 ? m[1]! : ''); return a ? (a[1]!.endsWith('%') ? parseFloat(a[1]!) / 100 : parseFloat(a[1]!)) : 1; };

describe('style controls', () => {
  test('without any control set, every surface draws what it is designed to', async () => {
    const flat = await draw('flat');
    // Elevation 3, first layer: 2px down, 4px blur. No sideways offset: the light is above.
    expect(lengths(flat.raised.shadow)).toEqual([0, 2, 4, 0]);
    expect(flat.card.shadow).not.toBe('none');
    expect(flat.card.border.startsWith('1px')).toBe(true);
    expect((await draw('outline')).card.shadow).toBe('none');
    const gradient = await draw('gradient');
    expect(gradient.card.image).toContain('gradient');
    expect(gradient.solid.image).toContain('gradient');
    const glass = await draw('glass');
    expect(glass.card.backdrop).toMatch(/blur\(18px\).*saturate\(1\.7\)/);
    expect(alpha(glass.card.bg)).toBeCloseTo(0.58, 1);
    expect(glass.card.shadow).toContain('inset');
    const neu = await draw('neumorphic');
    // Lit from the top left: the highlight is up and left, six pixels each way.
    expect(lengths(neu.card.shadow)).toEqual([-6, -6, 14, 0]);
    expect(neu.card.shadow.split(/,(?![^(]*\))/).length).toBe(2);
    expect(neu.field.shadow).toContain('inset');
    expect(neu.solid.shadow).not.toBe('none');
    expect(errors).toEqual([]);
  });

  test('a button that is on (aria-pressed) or the current one stays pressed in its highlight fill; plain and off ones do not', async () => {
    for (const surface of SURFACES) {
      const got = await page.evaluate((surface) => {
        const scope = document.getElementById('scope')!;
        scope.setAttribute('data-surface', surface);
        const row = document.createElement('div');
        scope.append(row);
        const out: Record<string, { plain: string[]; off: string[]; on: string[]; current: string[]; held: string[] }> = {};
        for (const variant of ['solid', 'soft', 'outline', 'ghost', 'ghost icon']) {
          const make = (attrs: Record<string, string>) => {
            const b = document.createElement('button');
            b.className = 'pm-button';
            b.dataset.variant = variant.split(' ')[0]!;
            if (variant.endsWith('icon')) b.dataset.icon = '';
            for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
            b.textContent = 'B';
            row.append(b);
            const cs = getComputedStyle(b);
            return [cs.boxShadow, cs.backgroundColor];
          };
          // What it draws while held: the pressed shadow and the hover fill, set as the button sets them.
          const held = make({ style: 'box-shadow: var(--_shadow-active); background-color: var(--_bg-hover)' });
          out[variant] = { plain: make({}), off: make({ 'aria-pressed': 'false' }), on: make({ 'aria-pressed': 'true' }), current: make({ 'aria-current': 'page' }), held };
        }
        row.remove();
        scope.setAttribute('data-surface', 'flat');
        return out;
      }, surface);
      for (const [variant, b] of Object.entries(got)) {
        const at = `${surface}, ${variant}`;
        expect(b.off, `${at}: off looks like a plain button`).toEqual(b.plain);
        expect(b.on, `${at}: on is pressed, in its highlight fill`).toEqual(b.held);
        expect(b.current, `${at}: the current one is pressed, in its highlight fill`).toEqual(b.held);
        expect(b.on, `${at}: on differs from off`).not.toEqual(b.off);
      }
    }
  });

  test('light direction, depth and softness move every shadow', async () => {
    // Light from the right: shadows fall to the left.
    expect(lengths((await draw('flat', { '--pm-light-angle': '90deg' })).raised.shadow)).toEqual([-2, 0, 4, 0]);
    // From below, and twice as deep.
    expect(lengths((await draw('flat', { '--pm-light-angle': '180deg', '--pm-shadow-depth': '2' })).raised.shadow)).toEqual([0, -4, 8, 0]);
    // A hard edge, and no shadow at all.
    expect(lengths((await draw('flat', { '--pm-shadow-softness': '0' })).raised.shadow)).toEqual([0, 2, 0, 0]);
    expect(lengths((await draw('flat', { '--pm-shadow-depth': '0' })).raised.shadow)).toEqual([0, 0, 0, 0]);
    // Neumorphic follows the same light: from above, the highlight is straight up.
    expect(lengths((await draw('neumorphic', { '--pm-light-angle': '0deg' })).card.shadow)).toEqual([0, -8.49, 14, 0]);
    expect(lengths((await draw('neumorphic', { '--pm-shadow-depth': '0.5' })).card.shadow)).toEqual([-3, -3, 7, 0]);
  });

  test('strength and colour change what shadows are made of', async () => {
    const usual = alpha((await draw('flat')).raised.shadow);
    expect(usual).toBeCloseTo(0.08, 2);
    expect(alpha((await draw('flat', { '--pm-shadow-strength': '2' })).raised.shadow)).toBeCloseTo(0.16, 2);
    expect(alpha((await draw('flat', { '--pm-shadow-strength': '0' })).raised.shadow)).toBe(0);
    const red = (await draw('flat', { '--pm-shadow-ink': 'rgb(255 0 0)' })).raised.shadow;
    expect(red).not.toBe((await draw('flat')).raised.shadow);
    expect(alpha(red)).toBeCloseTo(0.08, 2);
  });

  test('border width', async () => {
    const wide = await draw('outline', { '--pm-border-width': '3px' });
    expect(wide.card.border.startsWith('3px')).toBe(true);
    expect(wide.field.border.startsWith('3px')).toBe(true);
    expect((await draw('outline', { '--pm-border-width': '0px' })).card.border.startsWith('0px')).toBe(true);
  });

  test('a control set on one section stays there, and one set on the root reaches everything', async () => {
    const scoped = await draw('flat', { '--pm-shadow-depth': '3' });
    const plain = await draw('flat');
    expect(scoped.card.shadow).not.toBe(plain.card.shadow);
    expect(scoped.other.shadow).toBe(plain.other.shadow);
    expect(scoped.root.shadow).toBe(plain.root.shadow);
    const everywhere = await draw('flat', { '--pm-shadow-depth': '3' }, 'html');
    expect(everywhere.root.shadow).not.toBe(plain.root.shadow);
    expect(everywhere.other.shadow).toBe(scoped.card.shadow);
  });

  test('every control, and every colour, changes what is drawn on each surface it belongs to', async () => {
    const same: string[] = [];
    for (const surface of SURFACES) {
      const usual = JSON.stringify(await draw(surface));
      for (const c of STYLE_CONTROLS) {
        if (c.surfaces && !c.surfaces.includes(surface)) continue;
        // Outline has no shadows to move.
        if (surface === 'outline' && c.group === 'shadow') continue;
        const now = controlDefault(c, surface);
        // A quarter turn for angles (the largest one is a full turn: the same direction again).
        const value = c.unit === 'deg' ? (now + 90) % 360 : now === c.max ? c.min : c.max;
        if (JSON.stringify(await draw(surface, { [c.token]: `${value}${c.unit}` })) === usual) same.push(`${surface}: ${c.id}`);
      }
      for (const c of STYLE_COLORS) {
        if ((c.surfaces && !c.surfaces.includes(surface)) || (surface === 'outline' && c.group === 'shadow')) continue;
        if (JSON.stringify(await draw(surface, { [c.token]: 'rgb(255 0 128)' })) === usual) same.push(`${surface}: ${c.id}`);
      }
    }
    expect(same).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a theme built with style options draws them', async () => {
    await draw('flat');
    await page.addStyleTag({ content: buildThemeCss({ seed: '#7c5cff', surface: 'neumorphic', shadow: { angle: 0, depth: 2 }, border: { width: 2 }, neumorphic: { curve: 1 } }, { layer: false }) });
    const drawn = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('root-card')!); return { shadow: s.boxShadow, border: s.borderTopWidth, image: s.backgroundImage }; });
    expect(lengths(drawn.shadow)).toEqual([0, -16.98, 28, 0]);
    expect(drawn.border).toBe('2px');
    expect(drawn.image).toContain('gradient');
    expect(errors).toEqual([]);
  });
});
