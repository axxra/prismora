/**
 * The transition of each element that opens and closes, chosen per instance (`transition`, `data-transition`):
 * - every value on every element opens and closes it, with the four events in order and the chosen value in them;
 * - a close keeps the element on screen until its exit has run, and only then hides it;
 * - `custom` moves nothing by itself and waits for the promise the app hands to `waitUntil`;
 * - where motion is reduced every value is a fade at most: nothing translates or scales;
 * - an open during a close (and a close during an open) reverses it, with no stuck state and no end for the earlier.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { TRANSITIONS } from '../packages/elements/src/transition';
import { launch, serve } from './serve';

setDefaultTimeout(240_000);

/** The elements, by the id of each in tests/fixtures/transitions.html (toast: made by `toast()`). */
const ELEMENTS = ['dialog', 'drawer', 'command', 'popover', 'menu', 'tooltip', 'select', 'combobox', 'notify', 'accordion', 'collapsible', 'banner', 'toast'] as const;
type Kind = (typeof ELEMENTS)[number];

let browser: Browser;
let server: ReturnType<typeof serve>;
const contexts: BrowserContext[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { for (const c of contexts) await c.close(); await browser?.close(); server?.stop(true); });

/**
 * The fixture, with the drivers. `<pm-select>` shows the platform's own list on a desktop, which the platform opens
 * and closes: its themed list (native mode, `mobile`) is tested on a phone.
 */
async function open(reducedMotion: 'reduce' | 'no-preference' = 'no-preference', phone = false): Promise<Page> {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 900 }, reducedMotion, hasTouch: phone });
  contexts.push(ctx);
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${server.port}/tests/fixtures/transitions.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => ['pm-dialog', 'pm-select', 'pm-combobox', 'pm-banner', 'pm-collapsible', 'pm-accordion-item', 'pm-notification-center'].every((t) => customElements.get(t)));
  // The drivers: how each element is opened, closed and seen, in the page.
  await page.evaluate(() => {
    type Driver = { open(): void; close(): void; surface(): HTMLElement | null; host(): HTMLElement | null; shown(): boolean };
    const $ = (id: string) => document.getElementById(id);
    const inner = (id: string, sel: string) => $(id)?.shadowRoot?.querySelector<HTMLElement>(sel) ?? null;
    const popoverOpen = (el: Element | null) => !!el?.matches(':popover-open');
    const painted = (el: Element | null) => !!el && el.checkVisibility({ opacityProperty: false, visibilityProperty: true });
    let dismiss: (() => void) | undefined;
    const W = window as unknown as { drivers: Record<string, Driver>; Prismora: { toast(o: unknown): () => void }; toastTransition?: string };
    const modal = (id: string): Driver => ({
      open: () => ($(id) as HTMLElement & { show(): void }).show(),
      close: () => void ($(id) as HTMLElement & { hide(): unknown }).hide(),
      surface: () => inner(id, 'dialog'), host: () => $(id), shown: () => painted(inner(id, 'dialog')),
    });
    const native = (id: string): Driver => ({
      open: () => { try { $(id)!.showPopover(); } catch { /* open */ } },
      close: () => { try { $(id)!.hidePopover(); } catch { /* closed */ } },
      surface: () => $(id), host: () => $(id), shown: () => painted($(id)),
    });
    W.drivers = {
      dialog: modal('dialog'), drawer: modal('drawer'), command: modal('command'),
      popover: native('popover'), menu: native('menu'), tooltip: native('tooltip'),
      select: {
        open: () => { if (!popoverOpen(inner('select', '.pm-listbox-popup'))) inner('select', '[role="combobox"]')!.click(); },
        close: () => { if (popoverOpen(inner('select', '.pm-listbox-popup'))) inner('select', '[role="combobox"]')!.click(); },
        surface: () => inner('select', '.pm-listbox-popup'), host: () => $('select'), shown: () => painted(inner('select', '.pm-listbox-popup')),
      },
      combobox: {
        open: () => inner('combobox', '.pm-combobox')!.click(),
        close: () => inner('combobox', 'input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true })),
        surface: () => inner('combobox', '.pm-listbox-popup'), host: () => $('combobox'), shown: () => painted(inner('combobox', '.pm-listbox-popup')),
      },
      notify: {
        open: () => ($('notify') as HTMLElement & { show(): void }).show(),
        close: () => ($('notify') as HTMLElement & { hide(): void }).hide(),
        surface: () => inner('notify', '.pm-notify'), host: () => $('notify'), shown: () => painted(inner('notify', '.pm-notify')),
      },
      accordion: {
        open: () => { ($('accordion') as HTMLElement & { open: boolean }).open = true; },
        close: () => { ($('accordion') as HTMLElement & { open: boolean }).open = false; },
        surface: () => inner('accordion', 'details'), host: () => $('accordion'), shown: () => painted(inner('accordion', '[part="content"]')),
      },
      collapsible: {
        open: () => ($('collapsible') as HTMLElement & { show(): void }).show(),
        close: () => ($('collapsible') as HTMLElement & { hide(): void }).hide(),
        surface: () => inner('collapsible', '.pm-collapsible'), host: () => $('collapsible'),
        shown: () => { const i = inner('collapsible', '.pm-collapsible-inner'); return painted(i) && (i?.getBoundingClientRect().height ?? 0) > 0; },
      },
      banner: {
        open: () => void ($('banner') as HTMLElement & { show(): unknown }).show(),
        close: () => void ($('banner') as HTMLElement & { hide(): unknown }).hide(),
        surface: () => inner('banner', '.pm-banner'), host: () => $('banner'), shown: () => painted($('banner')),
      },
      toast: {
        open: () => { dismiss = W.Prismora.toast({ title: 'A toast', duration: 0, ...(W.toastTransition ? { transition: W.toastTransition } : {}) }); },
        close: () => dismiss?.(),
        surface: () => document.querySelector<HTMLElement>('.pm-toast:last-of-type'), host: () => document.querySelector<HTMLElement>('.pm-toast:last-of-type'),
        shown: () => painted(document.querySelector('.pm-toast')),
      },
    };
  });
  return page;
}

/** Choose a transition on an element (unset with null). */
async function choose(page: Page, kind: Kind, value: string | null) {
  await page.evaluate(({ kind, value }) => {
    const w = window as unknown as { toastTransition?: string | undefined };
    if (kind === 'toast') { w.toastTransition = value ?? undefined; return; }
    const host = document.getElementById(kind)!;
    if (value === null) host.removeAttribute('transition'); else host.setAttribute('transition', value);
  }, { kind, value });
  // A component draws the attribute on its next update.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

interface Cycle { events: string[]; names: string[]; shownAtCloseStart: boolean; hiddenAtCloseEnd: boolean; waited: number; moved: string[] }

/**
 * Open the element and close it once it has opened, recording the events, whether it was on screen when its close
 * started and hidden when it ended, and what its opening animated. With `custom`, the app's own animation runs and
 * is waited on.
 */
async function cycle(page: Page, kind: Kind): Promise<Cycle> {
  return page.evaluate(async (kind) => {
    const d = (window as unknown as { drivers: Record<string, { open(): void; close(): void; surface(): HTMLElement | null; host(): HTMLElement | null; shown(): boolean }> }).drivers[kind]!;
    const out = { events: [] as string[], names: [] as string[], shownAtCloseStart: false, hiddenAtCloseEnd: false, waited: 0, moved: [] as string[] };
    let started = 0;
    const next = (type: string) => new Promise<void>((resolve) => {
      const on = (e: Event) => {
        // Only this element's (another may still be finishing a close of its own).
        const host = d.host();
        if (host && e.target !== host) return;
        document.removeEventListener(type, on);
        const detail = (e as CustomEvent<{ transition: string; waitUntil?: (p: PromiseLike<unknown>) => void }>).detail;
        out.events.push(type);
        out.names.push(detail.transition);
        const surface = d.surface();
        if (detail.transition === 'custom' && detail.waitUntil && surface) {
          const a = surface.animate(type === 'pm-open-start' ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: 160 });
          detail.waitUntil(a.finished);
        }
        if (type === 'pm-open-start') {
          // What the stylesheet moves as it opens: read now and over the next frames (a region's content is
          // skipped by the browser until its region is shown, and its keyframes are seen only then).
          const read = () => {
            const s = d.surface();
            const anims = s ? [...s.getAnimations(), ...s.getAnimations({ subtree: true }).filter((a) => (a.effect as KeyframeEffect | null)?.target !== s)] : [];
            // A transition names its property; a keyframe animation, the properties of its keyframes.
            const props = (a: Animation): string[] => {
              const prop = (a as Animation & { transitionProperty?: string }).transitionProperty;
              if (prop) return [prop];
              // Only those whose value changes (a fade's keyframes also name translate and scale, unchanged).
              const frames = a.effect instanceof KeyframeEffect ? a.effect.getKeyframes() : [];
              const keys = [...new Set(frames.flatMap((f) => Object.keys(f)))].filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k));
              return keys.filter((k) => new Set(frames.map((f) => String(f[k]))).size > 1);
            };
            // A details' region moves where getAnimations() does not see it: its transitions that take time.
            const region: string[] = [];
            if (s instanceof HTMLDetailsElement) {
              const st = getComputedStyle(s, '::details-content');
              const durations = st.transitionDuration.split(',');
              st.transitionProperty.split(',').forEach((p, i) => { if (Number.parseFloat(durations[i % durations.length] ?? '0') > 0 && p.trim() !== 'content-visibility') region.push(p.trim()); });
            }
            out.moved = [...new Set([...out.moved, ...anims.flatMap(props), ...region])];
          };
          read();
          requestAnimationFrame(() => { read(); requestAnimationFrame(read); });
          setTimeout(read, 60);
        }
        if (type === 'pm-close-start') { out.shownAtCloseStart = d.shown(); started = performance.now(); }
        if (type === 'pm-close-end') { out.waited = performance.now() - started; requestAnimationFrame(() => { out.hiddenAtCloseEnd = !d.shown(); resolve(); }); return; }
        resolve();
      };
      document.addEventListener(type, on);
    });
    // An event that never comes is a failure of this cycle, not of the whole run.
    const within = (p: Promise<unknown>, what: string) => {
      let timer = 0;
      return Promise.race([p.then(() => clearTimeout(timer)), new Promise((r) => { timer = window.setTimeout(() => { out.events.push(`no ${what} after 4 s`); r(null); }, 4000); })]);
    };
    const opened = Promise.all([next('pm-open-start'), next('pm-open-end')]);
    d.open();
    await within(opened, 'open');
    const closed = Promise.all([next('pm-close-start'), next('pm-close-end')]);
    d.close();
    await within(closed, 'close');
    return out;
  }, kind);
}

const MOVES = ['translate', 'scale', 'transform', 'block-size', 'grid-template-rows'];

describe('transitions', () => {
  for (const kind of ELEMENTS) {
    test(`${kind}: every value opens and closes it, with the events in order and the close waiting for the exit`, async () => {
      const page = await open('no-preference', kind === 'select');
      const problems: string[] = [];
      for (const value of [null, ...TRANSITIONS]) {
        await choose(page, kind, value);
        const c = await cycle(page, kind);
        const label = `${kind} ${value ?? '(its role)'}`;
        if (c.events.join() !== 'pm-open-start,pm-open-end,pm-close-start,pm-close-end') problems.push(`${label}: events ${c.events.join(', ')}`);
        if (value && c.names.some((n) => n !== value)) problems.push(`${label}: the events say ${[...new Set(c.names)].join(', ')}`);
        // `none` goes at once: where the browser closes it (a details), it is gone before the close starts.
        if (!c.shownAtCloseStart && value !== 'none') problems.push(`${label}: hidden as soon as its close started`);
        if (!c.hiddenAtCloseEnd) problems.push(`${label}: still on screen after its close ended`);
        if (value === 'custom' && c.waited < 140) problems.push(`${label}: closed after ${Math.round(c.waited)} ms, before the app's animation ended`);
        const cssMoves = c.moved.filter((m) => MOVES.includes(m));
        if ((value === 'none' || value === 'custom') && cssMoves.length) problems.push(`${label}: the stylesheet moved ${cssMoves.join(', ')}`);
        if (['scale', 'slide-up', 'slide-down', 'slide-start', 'slide-end', 'expand'].includes(value ?? '') && !cssMoves.length) problems.push(`${label}: nothing moved (${c.moved.join(', ') || 'no animation'})`);
      }
      expect(problems).toEqual([]);
    });
  }

  test('where motion is reduced every value fades at most: nothing translates, scales or changes height', async () => {
    const desktop = await open('reduce');
    const phone = await open('reduce', true);
    const problems: string[] = [];
    for (const kind of ELEMENTS) {
      const page = kind === 'select' ? phone : desktop;
      for (const value of [null, 'scale', 'slide-up', 'slide-start', 'expand']) {
        await choose(page, kind, value);
        const c = await cycle(page, kind);
        const moved = c.moved.filter((m) => MOVES.includes(m));
        if (moved.length) problems.push(`${kind} ${value ?? '(its role)'}: moved ${moved.join(', ')}`);
        if (c.events.join() !== 'pm-open-start,pm-open-end,pm-close-start,pm-close-end') problems.push(`${kind} ${value}: events ${c.events.join(', ')}`);
      }
    }
    expect(problems).toEqual([]);
  });

  test('an open during a close reverses it, and a close during an open: no stuck state, no end for the earlier', async () => {
    const desktop = await open();
    const phone = await open('no-preference', true);
    const problems: string[] = [];
    for (const kind of ELEMENTS.filter((k) => k !== 'toast')) {
      const page = kind === 'select' ? phone : desktop;
      await choose(page, kind, null);
      const r = await page.evaluate(async (kind) => {
        const d = (window as unknown as { drivers: Record<string, { open(): void; close(): void; surface(): HTMLElement | null; host(): HTMLElement | null; shown(): boolean }> }).drivers[kind]!;
        const events: string[] = [];
        const types = ['pm-open-start', 'pm-open-end', 'pm-close-start', 'pm-close-end'];
        const log = (e: Event) => { if (e.target === d.host()) events.push(e.type); };
        for (const t of types) document.addEventListener(t, log);
        // Until this element fires `type` (bounded: a missing event shows in the log).
        const until = (type: string) => new Promise<void>((resolve) => {
          const t = setTimeout(resolve, 3000);
          const on = (e: Event) => { if (e.target !== d.host()) return; clearTimeout(t); document.removeEventListener(type, on); resolve(); };
          document.addEventListener(type, on);
        });
        const idle = async () => {
          // Until nothing on it moves any more.
          for (let i = 0; i < 200; i++) {
            await new Promise((r) => requestAnimationFrame(r));
            const s = d.surface();
            if (!s || !s.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && (a.effect?.getComputedTiming().iterations ?? 1) !== Infinity)) return;
          }
        };
        let ended = until('pm-open-end');
        d.open();
        await ended;
        await idle();
        // Close, then open again before the exit is over.
        events.length = 0;
        d.close();
        await new Promise((r) => requestAnimationFrame(r));
        ended = until('pm-open-end');
        d.open();
        await ended;
        await idle();
        const reopened = { shown: d.shown(), closing: !!d.surface()?.hasAttribute('data-closing'), events: events.join() };
        // Open, then close before the enter is over.
        ended = until('pm-close-end');
        d.close();
        await ended;
        events.length = 0;
        d.open();
        await new Promise((r) => requestAnimationFrame(r));
        ended = until('pm-close-end');
        d.close();
        await ended;
        await idle();
        const closed = { shown: d.shown(), events: events.join() };
        for (const t of types) document.removeEventListener(t, log);
        return { reopened, closed };
      }, kind);
      if (!r.reopened.shown || r.reopened.closing) problems.push(`${kind}: not open after an open during its close (${JSON.stringify(r.reopened)})`);
      if (r.reopened.events.includes('pm-close-end')) problems.push(`${kind}: a close that was reversed still ended (${r.reopened.events})`);
      if (r.closed.shown) problems.push(`${kind}: still on screen after a close during its open`);
      if (!r.closed.events.endsWith('pm-close-end')) problems.push(`${kind}: the last close did not end (${r.closed.events})`);
    }
    expect(problems).toEqual([]);
  });

  test('a dialog on its way out takes no second press, and still lets the app send its form', async () => {
    const page = await open();
    const sent = await page.evaluateHandle(() => {
      const form = Object.assign(document.createElement('form'), { innerHTML: '<input aria-label="Name" value="Ada"><button>Save</button>' });
      const sent: string[] = [];
      form.addEventListener('submit', (e) => { e.preventDefault(); sent.push(e.submitter ? 'person' : 'app'); void document.querySelector('pm-dialog')?.hide(); });
      document.querySelector('pm-dialog')?.replaceChildren(form);
      return Object.assign(sent, { form });
    });
    const shown = async (yes: boolean) => { await page.waitForFunction((yes) => document.querySelector('pm-dialog')?.dialog?.matches('[open]:not([data-closing])') === yes, yes); };
    const again = async (press: () => Promise<unknown>) => {
      await page.evaluate(() => document.querySelector('pm-dialog')?.show());
      await shown(true);
      await press();
      await page.waitForFunction(() => !document.querySelector('pm-dialog')?.dialog?.open);
      return sent.evaluate((sent) => sent.splice(0));
    };
    expect(await again(() => page.getByRole('button', { name: 'Save' }).dblclick())).toEqual(['person']);
    expect(await again(async () => { await page.getByLabel('Name').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); })).toEqual(['person']);
    expect(await again(() => sent.evaluate((sent) => { void document.querySelector('pm-dialog')?.hide(); sent.form.requestSubmit(); }))).toEqual(['app']);
  });

  test('an open and a close that overlap within one task keep only the latest', async () => {
    // Each case on a fresh page: the element's first opening and closing.
    const problems: string[] = [];
    for (const [kind, steps] of [['dialog', 'open close'], ['dialog', 'open close open'], ['menu', 'open close'], ['menu', 'open close open']] as const) {
      const page = await open();
      await choose(page, kind, null);
      const r = await page.evaluate(async ({ kind, steps }) => {
        const d = (window as unknown as { drivers: Record<string, { open(): void; close(): void; host(): HTMLElement | null; shown(): boolean }> }).drivers[kind]!;
        const events: string[] = [];
        const types = ['pm-open-start', 'pm-open-end', 'pm-close-start', 'pm-close-end'];
        const log = (e: Event) => { if (e.target === d.host()) events.push(e.type); };
        for (const t of types) document.addEventListener(t, log);
        const last = steps.endsWith('open') ? 'pm-open-end' : 'pm-close-end';
        const done = new Promise<void>((resolve) => {
          const t = setTimeout(resolve, 3000);
          document.addEventListener(last, (e) => { if (e.target === d.host()) { clearTimeout(t); resolve(); } });
        });
        // Within one task, a microtask apart (an element that updates in a microtask has shown itself by the next
        // step).
        for (const step of steps.split(' ')) { step === 'open' ? d.open() : d.close(); await Promise.resolve(); }
        await done;
        for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r));
        return { shown: d.shown(), events: events.join() };
      }, { kind, steps });
      const wantOpen = steps.endsWith('open');
      if (r.shown !== wantOpen) problems.push(`${kind} ${steps}: ${r.shown ? 'open' : 'closed'} (${r.events})`);
      if (!r.events.endsWith(wantOpen ? 'pm-open-end' : 'pm-close-end')) problems.push(`${kind} ${steps}: events ${r.events}`);
      await page.context().close();
    }
    expect(problems).toEqual([]);
  });

  test('the transition of a toaster is that of every toast it shows, and the one a toast names wins', async () => {
    const page = await open();
    const seen = await page.evaluate(async () => {
      const P = (window as unknown as { Prismora: { toast(o: unknown): () => void } }).Prismora;
      const names: string[] = [];
      const on = (e: Event) => names.push((e as CustomEvent<{ transition: string }>).detail.transition);
      document.addEventListener('pm-open-end', on);
      const ended = () => new Promise((r) => document.addEventListener('pm-open-end', r, { once: true }));
      let end = ended();
      const first = P.toast({ title: 'One', duration: 0 });
      await end;
      document.querySelector('pm-toaster')!.setAttribute('transition', 'fade');
      end = ended();
      const second = P.toast({ title: 'Two', duration: 0 });
      await end;
      end = ended();
      const third = P.toast({ title: 'Three', duration: 0, transition: 'scale' });
      await end;
      for (const d of [first, second, third]) d();
      document.removeEventListener('pm-open-end', on);
      return names;
    });
    // Unset: a slide from the edge they stack at (the bottom by default).
    expect(seen).toEqual(['slide-up', 'fade', 'scale']);
  });

  test('a page change moves by the transition of the app, unless it names its own; none changes it at once', async () => {
    const page = await open();
    const seen = await page.evaluate(async () => {
      const P = (window as unknown as { Prismora: { viewTransition(u: () => void, k?: string, o?: { transition?: string }): Promise<void> } }).Prismora;
      const app = document.body.appendChild(document.createElement('pm-app'));
      const during = async (o?: { transition?: string }) => {
        let marks = '';
        await P.viewTransition(() => { const r = document.documentElement.dataset; marks = `${r.pmNav ?? '-'} ${r.pmTransition ?? '-'}`; }, 'push', o);
        // Until this change has finished moving (its markers go then).
        while (document.documentElement.dataset.pmNav) await new Promise((r) => requestAnimationFrame(r));
        return marks;
      };
      app.setAttribute('transition', 'slide-up');
      const fromApp = await during();
      const own = await during({ transition: 'fade' });
      app.setAttribute('transition', 'none');
      const none = await during();
      app.remove();
      return { fromApp, own, none };
    });
    expect(seen).toEqual({ fromApp: 'push slide-up', own: 'push fade', none: '- -' });
  });

  test('a press while the page changes or takes another colour ends the animation and counts, once', async () => {
    const page = await open();
    page.setDefaultTimeout(8000);
    const src = join(import.meta.dir, '../packages/elements/src');
    const built = await Bun.build({
      entrypoints: ['/moving.ts'], target: 'browser',
      files: { '/moving.ts': `import { followNavigation, viewTransition } from '${src}/app-transition';\nimport { withViewTransition } from '${src}/motion/index';\nimport { ThemeController } from '${src}/theme/runtime';\nReflect.set(window, 'Moving', { followNavigation, viewTransition, withViewTransition, ThemeController });` },
    });
    await page.addScriptTag({ type: 'module', content: await built.outputs[0]?.text() ?? '' });
    await page.waitForFunction(() => 'Moving' in window);
    await page.addStyleTag({ content: '::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 4s !important; }' });
    await page.evaluate(() => {
      const box = document.createElement('div');
      box.style.cssText = 'position: fixed; inset: 0 0 auto; z-index: 9; display: flex; gap: 2rem; background: Canvas;';
      box.innerHTML = '<button id="plain">Plain</button><pm-button id="el">Element</pm-button>';
      document.body.append(box);
      const clicks: string[] = [];
      Reflect.set(window, 'clicks', clicks);
      box.addEventListener('click', (e) => { if (e.target instanceof Element) clicks.push(e.target.id); });
    });
    const start = (how: string) => page.evaluate(async (how) => {
      const P: {
        viewTransition(u: () => void): Promise<void>;
        withViewTransition(u: () => void): Promise<void>;
        followNavigation(o: { start: string; end: string }): () => void;
        ThemeController: new () => { flip(): Promise<void> };
      } = Reflect.get(window, 'Moving');
      const change = () => { document.documentElement.dataset['how'] = how; };
      if (how === 'page') void P.viewTransition(change);
      else if (how === 'motion') void P.withViewTransition(change);
      else if (how === 'theme') void new P.ThemeController().flip();
      // A router that runs its own.
      else { P.followNavigation({ start: 'router:start', end: 'router:end' }); document.startViewTransition(change); }
      // The pictures of the page are up.
      while (!document.documentElement.getAnimations({ subtree: true }).some((a) => a.effect instanceof KeyframeEffect && a.effect.pseudoElement?.startsWith('::view-transition')))
        await new Promise((r) => requestAnimationFrame(r));
    }, how);
    const place = async (id: string) => {
      const box = await page.locator(`#${id}`).boundingBox();
      if (!box) throw new Error(`#${id} is not there`);
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const at = { plain: await place('plain'), el: await place('el') };
    const heard = (): Promise<string[]> => page.evaluate(() => Reflect.get(window, 'clicks').splice(0));
    const seen: Record<string, string[]> = {};
    for (const how of ['page', 'motion', 'theme', 'router'])
      for (const id of ['plain', 'el'] as const) {
        await start(how);
        await page.mouse.click(at[id].x, at[id].y);
        seen[`${how} ${id}`] = await heard();
      }
    // Pressed on one and let go on the other: no click.
    await start('page');
    await page.mouse.move(at.plain.x, at.plain.y);
    await page.mouse.down();
    await page.mouse.move(at.el.x, at.el.y);
    await page.mouse.up();
    seen['let go elsewhere'] = await heard();
    // Nothing moves: a click is the browser's own again.
    await page.mouse.click(at.plain.x, at.plain.y);
    seen['at rest'] = await heard();
    expect(seen).toEqual({
      'page plain': ['plain'], 'page el': ['el'], 'motion plain': ['plain'], 'motion el': ['el'],
      'theme plain': ['plain'], 'theme el': ['el'], 'router plain': ['plain'], 'router el': ['el'],
      'let go elsewhere': [], 'at rest': ['plain'],
    });
  });

  test('a page change is never empty: the old page stays whole under the next one, which only dissolves in', async () => {
    const page = await open();
    const seen = await page.evaluate(async () => {
      const root = document.documentElement;
      const header = document.body.appendChild(document.createElement('header'));
      header.className = 'pm-site-header';
      // A long page: a browser takes a named element's picture whole, thousands of pixels of it.
      const main = document.body.appendChild(document.createElement('main'));
      main.style.blockSize = '20000px';
      root.setAttribute('data-page-transition', '');
      const names = { main: getComputedStyle(main).viewTransitionName, header: getComputedStyle(header).viewTransitionName };
      const vt = document.startViewTransition(() => { main.textContent = 'next'; });
      await vt.ready;
      const moving = document.getAnimations().map((a) => [(a.effect as KeyframeEffect).pseudoElement, (a as CSSAnimation).animationName] as const)
        .filter(([at]) => at?.startsWith('::view-transition-old') || at?.startsWith('::view-transition-new'))
        .map(([at, name]) => `${at} ${name}`).sort();
      // The two pictures at the start, in the middle and at the end.
      const frames = [0, 0.5, 1].map((part) => {
        for (const a of document.getAnimations()) { a.pause(); a.currentTime = part * Number(a.effect?.getComputedTiming().endTime); }
        const [old, next] = ['old', 'new'].map((of) => getComputedStyle(root, `::view-transition-${of}(root)`));
        return { old: old?.opacity, next: Number(next?.opacity), moved: [old?.translate, old?.scale, next?.translate, next?.scale].join(' ') };
      });
      vt.skipTransition();
      await vt.finished.catch(() => {});
      root.removeAttribute('data-page-transition');
      header.remove(); main.remove();
      return { names, moving, frames };
    });
    expect(seen.names).toEqual({ main: 'none', header: 'none' });
    expect(seen.moving).toEqual(['::view-transition-new(root) pm-page-in']);
    expect(seen.frames.map((frame) => frame.old)).toEqual(['1', '1', '1']);
    expect(seen.frames[0]?.next).toBe(0);
    expect(seen.frames[2]?.next).toBe(1);
    expect(new Set(seen.frames.map((frame) => frame.moved)).size).toBe(1);
  });

  test('a popup in an element of its own (a date picker) moves as the element\'s transition says', async () => {
    const page = await open();
    const looks = await page.evaluate(async () => {
      const picker = document.createElement('pm-date-picker');
      picker.setAttribute('label', 'Due');
      picker.setAttribute('transition', 'slide-down');
      document.body.append(picker);
      await customElements.whenDefined('pm-date-picker');
      await picker.updateComplete;
      picker.show();
      const popup = picker.shadowRoot!.querySelector<HTMLElement>('[popover]')!;
      await new Promise((r) => requestAnimationFrame(r));
      const out = { open: popup.matches(':popover-open'), chosen: popup.dataset.transition, tr: getComputedStyle(popup).getPropertyValue('--_t-in-tr').trim() };
      picker.remove();
      return out;
    });
    expect(looks.open).toBe(true);
    expect(looks.chosen).toBe('slide-down');
    expect(looks.tr).toMatch(/^0 calc\(-1/);
  });

  test('a CSS-only pattern takes data-transition', async () => {
    const page = await open();
    const looks = await page.evaluate(() => {
      const out: Record<string, string> = {};
      const d = document.getElementById('details')!;
      for (const v of ['fade', 'slide-up', 'scale', 'expand']) {
        d.dataset.transition = v;
        out[v] = `${getComputedStyle(d).getPropertyValue('--_t-in-tr').trim()} | ${getComputedStyle(d).getPropertyValue('--_t-in-sc').trim()}`;
      }
      return out;
    });
    // Fade: no offset, no scale. Slide up: an offset along the block axis. Scale and expand: a scale.
    expect(looks.fade).toBe('0 0 | 1');
    expect(looks['slide-up']).toMatch(/^0 calc\(.+\| 1$/);
    expect(looks.scale).toMatch(/^0 0 \| calc\(/);
    expect(looks.expand).toMatch(/^0 0 \| 1 calc\(/);
  });
});
