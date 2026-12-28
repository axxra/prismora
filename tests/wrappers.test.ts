/**
 * The framework wrappers in a browser: what a prop becomes on the element, also when it changes after the first render,
 * that `v-model` / `bind:value` follow the element, and what a form reset does to a field, the form and the app's state.
 * React has more of its own (form actions, transitions) in react-wrapper.test.ts.
 *
 * Text and numbers go out as the element's attribute (`icon-start`), so server-rendered HTML is right (the unit
 * tests in each package render it); here the same props must still arrive as properties, be taken back when they
 * become `undefined`, and booleans must stay properties. A date picker fires `pm-change` and never `pm-input`:
 * a model bound to `pm-input` never followed it.
 *
 * And in React, Vue and Svelte: an app that holds the value of a control keeps it when it gives the control other options,
 * what a person did stays when the app changes something else, and a prop with nothing in it is the element's default.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BunPlugin } from 'bun';
import type { Browser, Page } from 'playwright-core';
import ts from 'typescript';
import { BOUND, type Item, LIST } from '../packages/elements/test/bound-choices';
import { BOOLEANS, onInHtml } from '../packages/elements/test/forms/booleans';
import manifest from '../packages/elements/components.json';
import { ENTERED } from '../packages/elements/src/form-reset';
import { CONTROLS } from '../packages/elements/test/forms/controls';
import type {} from '../packages/elements/test/angular/validity';
import type {} from '../packages/elements/test/forms/models';
import { STORED } from '../packages/elements/test/in-use';
import type {} from '../packages/elements/test/svelte/slots';
import * as vueServer from '../packages/elements/test/vue/forms-server';
import { eventually, launch, serve, updated } from './serve';

setDefaultTimeout(90_000);
const root = join(import.meta.dir, '..');
const dir = mkdtempSync(join(tmpdir(), 'prismora-wrappers-'));
let browser: Browser;
let server: ReturnType<typeof serve>;
const errors: string[] = [];

/** Every boolean prop `false`, in the HTML of the frameworks that render on the server in this suite. */
const booleans = { vue: '', svelte: '' };

/** Every page is a script of a framework, built with that framework's own compiler. */
async function build(name: string, entry: string, plugins: BunPlugin[] = [], target: 'browser' | 'bun' = 'browser') {
  const built = await Bun.build({
    entrypoints: [join(root, 'packages/elements/test', entry)], outdir: join(dir, name), target, minify: false, ...(target === 'browser' ? { conditions: ['browser'] } : {}),
    define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'false', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' },
    plugins,
  });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
}
const write = (name: string, script: string, body = '') =>
  writeFileSync(join(dir, name, `${script}.html`), `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>${name} wrappers</title></head><body><div id="root">${body}</div><script type="module" src="./${script}.js"></script></body></html>`);

/** Svelte's own compiler, the one @prismora/elements builds with: the wrappers are .svelte files. */
async function svelte(generate: 'client' | 'server'): Promise<BunPlugin> {
  const { compile, compileModule } = await import(Bun.resolveSync('svelte/compiler', join(root, 'packages/elements')));
  return {
    name: 'svelte',
    setup(build) {
      build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { generate, filename: path }).js.code, loader: 'js' }));
      build.onLoad({ filter: /\.svelte\.[jt]s$/ }, async ({ path }) => ({ contents: compileModule(await Bun.file(path).text(), { generate, filename: path }).js.code, loader: 'js' }));
    },
  };
}
/** Angular's decorators are TypeScript's older ones; Angular compiles the rest in the browser. */
const angular: BunPlugin = {
  name: 'angular',
  setup(build) {
    const compilerOptions = { experimentalDecorators: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, useDefineForClassFields: false };
    build.onLoad({ filter: /\/angular\/[^/]+\.ts$/ }, async ({ path }) => ({ contents: ts.transpileModule(await Bun.file(path).text(), { compilerOptions }).outputText, loader: 'js' }));
  },
};
/** Solid's JSX is compiled by its Babel preset, which vite-plugin-solid brings. */
async function solid(): Promise<BunPlugin> {
  const from = join(Bun.resolveSync('vite-plugin-solid', join(root, 'examples/solid-vite')), '..');
  const { transformAsync } = await import(Bun.resolveSync('@babel/core', from));
  const { default: preset } = await import(Bun.resolveSync('babel-preset-solid', from));
  const source = `export const Booleans = (props) => <>${BOOLEANS.filter((b) => b.prop !== 'once').map((b) => `<${b.tag} id="${b.id}" ${b.attribute}={props.on}></${b.tag}>`).join('')}</>;`;
  return {
    name: 'solid',
    setup(build) {
      build.onResolve({ filter: /^virtual:booleans$/ }, ({ importer }) => ({ path: join(importer, '../booleans.tsx') }));
      build.onLoad({ filter: /\/test\/solid\/.*\.tsx$/ }, async ({ path }) => {
        const { code } = await transformAsync(path.endsWith('booleans.tsx') ? source : await Bun.file(path).text(), { filename: path, babelrc: false, configFile: false, presets: [preset], parserOpts: { plugins: ['jsx', 'typescript'] } });
        return { contents: code, loader: 'ts' };
      });
    },
  };
}

beforeAll(async () => {
  await build('react', 'react/choices.tsx');
  write('react', 'choices');
  await build('react', 'react/in-use.tsx');
  write('react', 'in-use');
  await build('vue', 'vue/client.ts');
  write('vue', 'client');
  await build('vue', 'vue/choices.ts');
  write('vue', 'choices');
  await build('vue', 'vue/in-use.ts');
  write('vue', 'in-use');
  await build('vue', 'vue/forms.ts');
  write('vue', 'forms', await vueServer.html());
  booleans.vue = await vueServer.booleansHtml();
  await build('svelte', 'svelte/client.ts', [await svelte('client')]);
  write('svelte', 'client');
  await build('svelte', 'svelte/choices.ts', [await svelte('client')]);
  write('svelte', 'choices');
  await build('svelte', 'svelte/in-use.ts', [await svelte('client')]);
  write('svelte', 'in-use');
  await build('svelte', 'svelte/slots.ts', [await svelte('client')]);
  write('svelte', 'slots');
  copyFileSync(join(root, 'packages/elements/css/dist/foundation.css'), join(dir, 'svelte/foundation.css'));
  await build('svelte', 'svelte/forms.ts', [await svelte('client')]);
  await build('svelte-server', 'svelte/forms-server.ts', [await svelte('server')], 'bun');
  const svelteServer = await import(join(dir, 'svelte-server/forms-server.js'));
  write('svelte', 'forms', svelteServer.html());
  booleans.svelte = svelteServer.booleansHtml();
  await build('angular', 'angular/forms.ts', [angular]);
  write('angular', 'forms', '<app-forms></app-forms>');
  await build('angular', 'angular/validity.ts', [angular]);
  write('angular', 'validity', '<app-forms></app-forms>');
  await build('solid', 'solid/forms.tsx', [await solid()]);
  write('solid', 'forms');
  await build('vue', 'vue/models.ts');
  await build('svelte', 'svelte/models.ts', [await svelte('client')]);
  await build('angular', 'angular/models.ts', [angular]);
  await build('solid', 'solid/models.tsx', [await solid()]);
  for (const name of ['vue', 'svelte', 'angular', 'solid']) write(name, 'models', name === 'angular' ? '<app-forms></app-forms>' : '');
  server = serve(dir);
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); rmSync(dir, { recursive: true, force: true }); });

for (const name of ['vue', 'svelte']) {
  describe(name, () => {
    let page: Page;
    const prop = <T>(id: string, key: string) => page.evaluate(([i, k]) => (document.getElementById(i!) as unknown as Record<string, unknown>)[k!] as never, [id, key]) as Promise<T>;
    const attr = (id: string, key: string) => page.evaluate(([i, k]) => document.getElementById(i!)!.getAttribute(k!), [id, key]);
    const set = async (key: string, value: unknown) => { await page.evaluate(([k, v]) => (window as unknown as { __set: (k: string, v: unknown) => void }).__set(k as string, v), [key, value] as const); await page.waitForTimeout(60); };
    const out = () => page.locator('#out').textContent();

    beforeAll(async () => {
      page = await browser.newPage();
      page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
      await page.goto(`http://localhost:${server.port}/${name}/client.html`);
      await page.waitForFunction(() => ['pm-app', 'pm-input', 'pm-date-picker', 'pm-checkbox', 'pm-data-table'].every((t) => customElements.get(t)) && document.getElementById('date'));
      await page.waitForTimeout(150);
    });
    afterAll(() => page?.close());

    test('text and numbers are the attributes the element reads, and its properties', async () => {
      expect(await attr('app', 'mobile-nav')).toBe('drawer');
      expect(await attr('app', 'max-tabs')).toBe('4');
      expect(await prop('app', 'mobileNav')).toBe('drawer');
      expect(await prop('app', 'maxTabs')).toBe(4);
      expect(await prop('input', 'iconStart')).toBe('search');
      expect(await prop('input', 'minlength')).toBe(2);
      expect(await page.evaluate(() => document.body.innerHTML)).not.toMatch(/mobilenav|iconstart|maxtabs/i);
    });

    test('an inherited boolean set to false says "off"', async () => {
      expect(await attr('app', 'mobile')).toBe('false');
      expect(await prop('app', 'mobile')).toBe(false);
    });

    test('a prop that changes, or goes away, reaches the element', async () => {
      await set('nav', 'bar');
      expect(await attr('app', 'mobile-nav')).toBe('bar');
      if (name === 'vue') expect(await prop('rating', 'max')).toBe(8);
      await set('icon', undefined);
      if (name === 'vue') expect(await prop('rating', 'max')).toBe(5);
      expect(await attr('input', 'icon-start')).toBeNull();
      expect(await prop<string | undefined>('input', 'iconStart') ?? null).toBeNull();
      await set('icon', 'mail');
      expect(await prop('input', 'iconStart')).toBe('mail');
      // A boolean with a name of two words: on, off and on again. It goes out as the element's attribute
      // (`hide-label`), never as the lowercased prop (`hidelabel`), which no element reads.
      for (const value of [true, false, true]) {
        await set('hide', value);
        expect(await prop('input', 'hideLabel')).toBe(value);
        expect(await attr('input', 'hide-label')).toBe(value ? '' : null);
        expect(await attr('input', 'hidelabel')).toBeNull();
      }
      // A list with a name of two words is set as a property: an attribute cannot hold it.
      expect(await prop<number[]>('table', 'pageSizes')).toEqual([5, 10]);
      await set('sizes', [20, 40]);
      expect(await prop<number[]>('table', 'pageSizes')).toEqual([20, 40]);
      // On unless switched off: `false` must say so.
      expect(await prop('table', 'columnMenu')).toBe(false);
    });

    test('the model follows a control that fires only pm-change', async () => {
      expect(await out()).toBe('2031-03-14|false');
      expect(await prop('date', 'value')).toBe('2031-03-14');
      // A nested control can report changes without becoming the parent model.
      await page.evaluate(() => {
        const nested = Object.assign(document.createElement('input'), { value: 'unrelated' });
        document.getElementById('date')!.append(nested);
        nested.dispatchEvent(new CustomEvent('pm-change', { bubbles: true, composed: true, detail: { value: nested.value } }));
        nested.remove();
      });
      expect(await out()).toBe('2031-03-14|false');
      // What the picker does when a day is chosen.
      await page.evaluate(() => {
        const el = document.getElementById('date') as HTMLElement & { value: string };
        el.value = '2031-04-01';
        el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true, composed: true, detail: { value: el.value } }));
      });
      await page.waitForTimeout(60);
      expect(await out()).toBe('2031-04-01|false');
      // On the box itself: the element is as wide as the page here (no stylesheet is loaded).
      await page.locator('#agree').click({ position: { x: 8, y: 8 } });
      await page.waitForTimeout(60);
      expect(await out()).toBe('2031-04-01|true');
    });
  });
}

test('a boolean that is off is off in the HTML of the server', () => {
  expect(onInHtml(booleans.vue)).toEqual([]);
  expect(onInHtml(booleans.svelte)).toEqual([]);
});

test('the form pages have every control that a person enters something in', () => {
  const controls = manifest.components.filter((c) => c.formAssociated && c.events.length).map((c) => c.tag);
  expect([...new Set(CONTROLS.map((c) => c.tag))].sort()).toEqual(controls.sort());
});

/**
 * The form pages (packages/elements/test/<framework>/forms*). `again`: the forms are made anew after the first page
 * load, so no field has an attribute from the server to go back to.
 */
for (const [name, again] of [['vue', false], ['vue', true], ['svelte', false], ['svelte', true], ['angular', false], ['solid', false]] as const) {
  describe(`${name}, forms${again ? ' made after the first page load' : ''}`, () => {
    let page: Page;
    type Form = 'record' | 'state' | 'free';
    const screen = (form: Form) => page.evaluate((id) => window.forms.screen(id), form);
    const sent = (form: Form) => page.evaluate((id) => window.forms.sent(id), form);
    /** The app's state, of the fields that are on the page. */
    const state = async () => {
      const [written, shown] = await Promise.all([page.evaluate(() => window.forms.written(window.app.state())), screen('state')]);
      return Object.fromEntries(Object.entries(written).filter(([control]) => control in shown));
    };
    const enter = async (form: Form) => { await page.evaluate((id) => window.forms.enter(id), form); await updated(page); };
    /** What is there in the same step as the reset, and what is there when everything has been drawn. */
    const reset = async (form: Form, how: 'script' | 'click') => {
      const now = how === 'script' && await page.evaluate((id) => { document.querySelector<HTMLFormElement>(`#${id}`)!.reset(); return { screen: window.forms.screen(id), sent: window.forms.sent(id) }; }, form);
      if (how === 'click') await page.locator(`#${form} [type="reset"]`).click();
      await updated(page);
      const later = { screen: await screen(form), sent: await sent(form) };
      // In Solid the app sets the fields itself, and what the form sends follows with the drawing.
      if (now) expect(now).toEqual(name === 'solid' ? { ...later, sent: now.sent } : later);
      return later;
    };

    beforeAll(async () => {
      page = await browser.newPage();
      page.on('pageerror', (e) => errors.push(`${name} forms: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${name} forms: ${m.text()}`); });
    });
    beforeEach(async () => {
      await page.goto(`http://localhost:${server.port}/${name}/forms.html`);
      await page.waitForFunction((tags) => 'app' in window && tags.every((t) => customElements.get(t)) && document.querySelector('#state'), CONTROLS.map((c) => c.tag));
      if (again) await page.locator('#again').click();
      await updated(page);
    });
    afterAll(() => page?.close());

    if (!again) {
      test('every boolean prop of every element is what it is on the plain element: off, on, off again', async () => {
        for (const value of [false, true, false]) {
          await page.evaluate((v) => window.app.booleans(v), value);
          await updated(page);
          expect({ value, wrong: await page.evaluate((v) => window.wrongBooleans(v), value) }).toEqual({ value, wrong: [] });
        }
      });
    }

    if (name === 'solid') {
      test('the wrappers know every prop that a reset changes on the elements', async () => {
        expect(await page.evaluate(() => window.forms.resetChanges())).toEqual([...ENTERED].sort());
      });

      test('a control tells its wrapper once of a reset', async () => {
        expect(await page.evaluate(() => window.forms.notToldOnce())).toEqual([]);
      });
    }

    if (name === 'vue' || name === 'svelte') {
      test('a field keeps what was entered when another prop changes', async () => {
        // A value that is given in Svelte stays entered over, too. Vue writes it again with every drawing, to its own fields as well.
        const forms: Form[] = name === 'svelte' ? ['free', 'record'] : ['free'];
        const all = () => Promise.all(forms.map(screen));
        for (const form of forms) await enter(form);
        const typed = await all();
        await page.evaluate(() => window.app.lock(true));
        await updated(page);
        expect(await page.evaluate((ids) => ids.flatMap((id) => [...document.querySelectorAll(`#${id} [name]`)]).filter((el) => !Reflect.get(el, 'readonly')).map((el) => el.localName), forms)).toEqual([]);
        expect(await all()).toEqual(typed);
      });

      test('a field that is given no value is empty again after a reset', async () => {
        const start = await screen('free');
        await enter('free');
        expect((await reset('free', 'script')).screen).toEqual(start);
      });
    }

    if (name !== 'solid') {
      test('a field that is given a value shows it again after a reset', async () => {
        const start = { screen: await screen('record'), sent: await sent('record') };
        expect(start.screen).toMatchObject({ input: '"Ada"', news: 'true', rating: '2', topics: '["news"]' });
        for (const how of ['script', 'click'] as const) {
          await enter('record');
          for (const [control, value] of Object.entries(await screen('record'))) expect({ [control]: value }).not.toEqual({ [control]: start.screen[control] });
          expect(await reset('record', how)).toEqual(start);
        }
      });

      test('a form that is reset after it was saved, and given the saved record, sends what it shows, the second time too', async () => {
        await enter('record');
        const saved = { screen: await screen('record'), sent: await sent('record') };
        for (const how of ['script', 'click'] as const) {
          await reset('record', how);
          await page.evaluate(() => window.app.give(window.forms.entered()));
          await updated(page);
          expect({ screen: await screen('record'), sent: await sent('record') }).toEqual(saved);
        }
      });
    }

    test('a field and the state it shares its value with agree after a reset', async () => {
      // Solid: the app cancels the reset and sets its state, as saved.
      let after = await screen('state');
      if (name === 'svelte' || name === 'angular') {
        // Back at nothing: what the field shows when its state holds nothing.
        await page.evaluate((all) => window.app.change(window.forms.nothing(all)), name === 'angular');
        await updated(page);
        after = await screen('state');
        await page.evaluate(() => window.app.change(window.forms.saved()));
      }
      for (const how of ['script', 'click'] as const) {
        await enter('state');
        const typed = await screen('state');
        expect(await state()).toEqual(typed);
        const { screen: shown } = await reset('state', how);
        if (name === 'angular') expect(new Set(Object.values(await state()))).toEqual(new Set(['null']));
        else expect(await state()).toEqual(shown);
        // Vue: back at the element's own default, the value in the server's HTML if there is one.
        if (name === 'vue') after = { ...shown, input: again ? '""' : '"Ada"' };
        // Vue and Svelte bind a value and a tick. A list is given, and reported by an event: the state keeps what was entered.
        const given = name === 'vue' || name === 'svelte' ? CONTROLS.filter((c) => c.name in typed && c.prop !== 'value' && c.prop !== 'checked') : [];
        expect(shown).toEqual({ ...after, ...Object.fromEntries(given.map((c) => [c.name, typed[c.name]!])) });
        // The framework's own field in the form, bound in the same way, shows the same. (Vue's is empty until the next drawing brings the old state back.)
        if (name === 'svelte' || name === 'angular') expect(JSON.stringify(await page.locator('#state [name="native"]').inputValue())).toBe(shown['input']!);
      }
    });

    test('a state that is set in the same step as the reset is what the field shows', async () => {
      await enter('state');
      const typed = await screen('state');
      await page.evaluate(() => { document.querySelector<HTMLFormElement>('#state')!.reset(); window.app.change({ ...window.forms.entered(), native: 'Ada Lovelace' }); });
      await updated(page);
      expect(await state()).toEqual(typed);
      // Angular writes a field when its binding changes, and in one step this one has not: its own field stays empty too.
      if (name === 'angular') expect((await screen('state'))['input']).toBe(JSON.stringify(await page.locator('#state [name="native"]').inputValue()));
      else expect(await screen('state')).toEqual(typed);
    });
  });
}

describe('the options of a control with a bound value change', () => {
  for (const name of ['react', 'vue', 'svelte']) {
    test(`${name}: the app keeps its value, and the form sends it while it is offered`, async () => {
      const page = await browser.newPage();
      page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
      await page.goto(`http://localhost:${server.port}/${name}/choices.html`);
      await page.waitForFunction((tags) => tags.every((tag) => customElements.get(tag)), Object.keys(BOUND));
      /** What the app holds, and what the form sends. */
      const state = (app: Record<string, string>, sent: Record<string, string>) => eventually(async () => {
        await updated(page.locator('#form'));
        expect(await page.evaluate(() => ({
          app: JSON.parse(document.getElementById('out')!.textContent!) as unknown,
          sent: Object.fromEntries([...new FormData(document.querySelector<HTMLFormElement>('#form')!)].map(([key, value]) => [key, String(value)])),
        }))).toEqual({ app, sent });
      });
      const offer = (list: Item[]) => page.evaluate((list) => { window.__offer(list); }, list);

      await state(BOUND, BOUND);
      for (const list of [[], LIST.filter((o) => o.value !== 'b')]) {
        await offer(list);
        await state(BOUND, {});
        await offer(LIST);
        await state(BOUND, BOUND);
      }
      // The choice of a person goes to the app, and stays as well.
      await page.locator('pm-select select').selectOption('c');
      await page.locator('pm-segment', { hasText: 'Gamma' }).click();
      const chosen = { ...BOUND, 'pm-select': 'c', 'pm-segmented': 'c' };
      await state(chosen, chosen);
      await offer([]);
      await state(chosen, {});
      await offer(LIST);
      await state(chosen, chosen);
      await page.close();
    });
  }
});

describe('angular: what a field says of its value is a problem of the form', () => {
  let page: Page;
  const wrong = () => page.evaluate(() => window.checks.errors());
  beforeAll(async () => {
    page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(`angular: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`angular: ${m.text()}`); });
    await page.goto(`http://localhost:${server.port}/angular/validity.html`);
    await page.waitForFunction(() => 'checks' in window);
    await updated(page);
  });
  afterAll(() => page.close());

  test('a required control with nothing in it, a number over its max and half an address, as native fields do', async () => {
    const required = await page.evaluate(() => window.checks.required);
    expect(required.length).toBeGreaterThan(15);
    expect(await wrong()).toEqual({
      ...Object.fromEntries([...required, 'told', 'native-agree'].map((name) => [name, { required: true }])),
      seats: { max: { max: 5, actual: 99 } }, 'native-seats': { max: { max: 5, actual: 99 } },
      mail: { typeMismatch: expect.any(String) },
    });
    expect(await page.locator('#valid').textContent()).toBe('false');
  });

  test('a new max counts at once, and a form that is filled in is valid', async () => {
    await page.evaluate(() => { window.checks.most(100); });
    await eventually(async () => expect(Object.keys(await wrong())).not.toContain('seats'));
    await page.evaluate(() => window.forms.enter('all'));
    await page.locator('[name="native-agree"]').check();
    await page.locator('[name="mail"]').getByRole('textbox').fill('ada@example.com');
    await updated(page);
    // The text of the app is there, and does not keep the field from being right again.
    expect(await wrong()).toEqual({ told: { required: true } });
    const told = page.locator('[name="told"]');
    expect(await told.locator('[part="error"]').textContent()).toBe('Tell us your name');
    await told.getByRole('textbox').fill('Ada');
    await eventually(async () => expect(await page.locator('#valid').textContent()).toBe('true'));
    expect(await told.locator('[part="error"]').isVisible()).toBe(false);
  });

  test("with `updateOn: 'blur'` a value and what the field says of it count together, once the field is left", async () => {
    const late = () => page.evaluate(() => window.checks.late());
    const taken: [number, boolean][] = [[99, false], [99, false]];
    for (const [i, field] of ['#late input', '#native-late'].entries()) {
      await page.locator(field).fill('3');
      await updated(page);
      expect(await late()).toEqual(taken);
      await page.locator(field).blur();
      taken[i] = [3, true];
      await eventually(async () => expect(await late()).toEqual(taken));
    }
  });

  test('fields of Signal Forms', async () => {
    expect(await page.evaluate(() => window.checks.signals())).toEqual({ name: 'Ada', news: false, wrong: [[], ['required']] });
    expect(await page.locator('#signal-name').getByRole('textbox').inputValue()).toBe('Ada');
    await page.locator('#signal-news').getByRole('checkbox').check();
    await page.locator('#signal-name').getByRole('textbox').fill('');
    expect(await page.evaluate(() => window.checks.signals())).toEqual({ name: '', news: true, wrong: [['required'], []] });
  });
});

// A snippet stands in a box of its own in the slot, where the element's rules for what it holds (`::slotted()`) do not reach.
test('svelte: what stands in a named slot looks as it does in the tag itself', async () => {
  const page = await browser.newPage({ viewport: { width: 960, height: 800 }, reducedMotion: 'reduce' });
  await page.goto(`http://localhost:${server.port}/svelte/slots.html`);
  await page.addStyleTag({ url: 'foundation.css' });
  await page.waitForFunction(() => 'unfitted' in window);
  expect(await page.locator('[data-slot]').count()).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.unfitted())).toEqual([]);
  await page.close();
});

/** The pages in-use.*: see packages/elements/test/in-use.ts. */
for (const name of ['react', 'vue', 'svelte']) {
  describe(`${name}, a page in use`, () => {
    let page: Page;
    beforeAll(async () => {
      page = await browser.newPage();
      page.on('pageerror', (e) => errors.push(`${name} in use: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name} in use: ${m.text()}`); });
      await page.goto(`http://localhost:${server.port}/${name}/in-use.html`);
      await page.waitForFunction(() => document.getElementById('turn') && !document.querySelector(':not(:defined)'));
      await updated(page);
    });
    afterAll(() => page?.close());

    test('an editor keeps its tools and what was written in it when the app gives it other children', async () => {
      const editors = ['note', 'line', 'article'];
      for (const id of editors) {
        await page.locator(`#${id} [role=textbox]`).click();
        await page.keyboard.press('End');
        await page.keyboard.type('!');
      }
      const shown = () => page.evaluate((ids) => ids.map((id) => {
        const el = document.getElementById(id)!;
        return { value: Reflect.get(el, 'value'), parts: [...el.childNodes].map((part) => (part instanceof Element ? part.className || part.localName : part.nodeValue)) };
      }), editors);
      const before = await shown();
      expect(before.map(({ value }) => value)).toEqual(['<p>one!</p>', '<p>one!</p>', '<p>one!</p>']);
      expect(before[0]!.parts).toEqual(['pm-field']);
      for (const turn of ['three', 'four']) {
        await page.evaluate((to) => window.__turn(to), turn);
        await page.waitForFunction((to) => document.getElementById('turn')?.textContent === to && document.getElementById('note')!.title === to, turn);
        await updated(page);
        expect(await shown()).toEqual(before);
      }
    });

    test('a picture put into a document is stored by the function of the app', async () => {
      await page.locator('#article [role=textbox]').evaluate((text) => {
        const data = new DataTransfer();
        data.items.add(new File(['a picture'], 'photo.gif', { type: 'image/gif' }));
        // Firefox leaves the files out of an event made with `new ClipboardEvent`.
        text.dispatchEvent(Object.defineProperty(new Event('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
      });
      await eventually(async () => expect(await page.evaluate(() => Reflect.get(document.getElementById('article')!, 'value'))).toContain(`<img src="${STORED}"`));
    });

    test('what a person opened, ticked, chose and typed stays when the app changes another prop', async () => {
      const shown = () => page.evaluate(() => {
        const get = (id: string, prop: string): unknown => Reflect.get(document.getElementById(id)!, prop);
        return { open: get('open', 'open'), ticked: get('ticked', 'checked'), unticked: get('unticked', 'checked'), chosen: get('chosen', 'values'), typed: get('typed', 'valueAsNumber'), picked: [...(get('picked', 'selected') as Set<string>)] };
      });
      expect(await shown()).toEqual({ open: false, ticked: false, unticked: true, chosen: ['news'], typed: 2, picked: [] });
      await page.locator('#open').getByRole('button').click();
      for (const id of ['ticked', 'unticked', ...(name === 'react' ? ['held'] : [])]) await page.locator(`#${id} input`).click();
      await page.locator('#chosen').getByRole('checkbox', { name: 'Tips' }).click();
      await page.locator('#typed input').fill('5');
      await page.locator('#picked tbody input').first().click();
      await updated(page);
      const used = { open: true, ticked: true, unticked: false, chosen: ['news', 'tips'], typed: 5, picked: ['ada'] };
      expect(await shown()).toEqual(used);
      await page.evaluate(() => window.__turn('two'));
      await page.waitForFunction(() => document.getElementById('turn')!.textContent === 'two' && document.getElementById('open')!.title === 'two');
      await updated(page);
      expect(await shown()).toEqual(used);
      // One the app listens to is the app's: what it did not take goes with the next drawing.
      if (name === 'react') expect(await page.evaluate(() => Reflect.get(document.getElementById('held')!, 'checked'))).toBe(false);
    });

    test('a handler hears the events of its own element, and not those of an element in it', async () => {
      const heard = () => page.evaluate(() => window.heard.splice(0));
      await heard();
      await page.locator('#inside input').fill('DE1');
      await page.locator('#inside input').press('Tab');
      await updated(page);
      expect(await page.evaluate(() => [window.heard, Reflect.get(document.getElementById('tabs')!, 'selected')])).toEqual([[], 1]);
      await page.locator('#tabs').getByRole('tab', { name: 'Profile' }).click();
      // Parts that speak for the element around them: a choice in a submenu, a branch to fill.
      await page.evaluate(() => { document.querySelector<HTMLElement>('#more button')!.click(); });
      await page.locator('#tree').getByRole('treeitem', { name: 'src' }).press('ArrowRight');
      await updated(page);
      expect(await heard()).toEqual(['tabs 0', 'menu Archive', 'tree src']);
    });

    test('a tab that a person closes leaves the open one open, and the focus on a tab', async () => {
      const files = page.locator('#files');
      const state = () => files.evaluate((el) => [
        [...el.querySelectorAll('pm-tab')].map((tab) => tab.textContent).join(), el.querySelector('pm-tab[aria-selected="true"]')?.textContent,
        Reflect.get(el, 'selected'), el.querySelector('pm-tab-panel:not([hidden])')?.textContent,
      ]);
      // The app takes the tab out of its own list, and draws the list anew.
      await files.locator('pm-tab', { hasText: 'plan' }).locator('.pm-tab-close').click();
      await eventually(async () => expect(await state()).toEqual(['budget,notes,team', 'notes', 1, 'notes']));
      await files.getByRole('tab', { name: 'team' }).click();
      await eventually(async () => expect(await state()).toEqual(['budget,notes,team', 'team', 2, 'team']));
      // One press closes one tab.
      await page.keyboard.press('Delete');
      await eventually(async () => expect(await state()).toEqual(['budget,notes', 'notes', 1, 'notes']));
      expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('notes');
    });

    test('a method of the element can be called', async () => {
      await page.locator('#tabs').getByRole('tab', { name: 'Billing' }).click();
      await page.evaluate(() => { window.__reach(); });
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('inside');
    });

    test('a button that was out of the Tab order for a while is in it again', async () => {
      const closed = () => page.evaluate(() => ['tabindex', 'title', 'lang'].map((name) => document.getElementById('closed')!.getAttribute(name)));
      expect(await closed()).toEqual(['-1', 'two', 'de']);
      await page.evaluate(() => { window.__turn('open'); });
      await page.waitForFunction(() => document.getElementById('turn')!.textContent === 'open');
      await updated(page);
      expect(await closed()).toEqual([null, null, null]);
      await page.locator('#tree').getByRole('treeitem', { name: 'src' }).focus();
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('closed');
    });

    test('a prop with nothing in it is what the element starts with', async () => {
      for (const value of [null, false] as const) {
        await page.evaluate((v) => window.__nothing(v), value);
        await page.waitForFunction((v) => document.getElementById(`${v}-pm-zoom`) && !document.querySelector(':not(:defined)'), String(value));
        await updated(page);
        expect({ value, wrong: await page.evaluate((v) => window.wrongDefaults(v), value) }).toEqual({ value, wrong: [] });
      }
    });
  });
}

// The pages models.*: see packages/elements/test/forms/models.ts.
for (const name of ['vue', 'svelte', 'angular', 'solid']) {
  test(`${name}: a model gets what its own field holds, as it is, and nothing of a field inside it`, async () => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(`${name} models: ${e.message}`));
    await page.goto(`http://localhost:${server.port}/${name}/models.html`);
    await page.waitForFunction(() => 'wrongModels' in window);
    // A reset reaches a model in Vue. In Svelte it empties the variable (test above), Angular's forms reset their own model.
    expect(await page.evaluate((asked) => window.wrongModels(asked), { resets: name === 'vue', checks: name === 'angular' })).toEqual([]);
    await page.close();
  });
}

test('no errors in any page', () => { expect(errors).toEqual([]); });
