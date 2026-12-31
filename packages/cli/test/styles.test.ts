/**
 * The style sheets of the classes in a project: `add` brings those of the code it writes and `doctor` names a class
 * that no loaded sheet styles. cli.test.ts adds a page to every kind of project; here are the special cases.
 */
import { describe, expect, test } from 'bun:test';
import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { cli, doctor, init, pkg, read, tree, workspace, write } from './workspace';

const { project } = workspace('styles');
const sheet = (name: string) => `@prismora/elements/css/components/${name}.css`;
const react = { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}' };
const FOUNDATION = "import '@prismora/elements/css/foundation.css';\n";
/** What doctor says of the classes in a project. */
const unstyled = (dir: string) => doctor(dir).filter((c) => c.message.startsWith('no loaded style sheet')).map((c) => `${c.level}: ${c.message}`);

describe('prismora add', () => {
  test('code for a project that loads every sheet imports none by name', () => {
    const dir = project('every', { ...react, 'src/main.tsx': "import '@prismora/elements/css';\n" });
    expect(cli(dir, ['add', 'landing', '--write']).code).toBe(0);
    expect(read(dir, 'src/pages/Landing.tsx')).not.toContain('/css/');
    expect(cli(dir, ['add', 'back-to-top']).out).not.toContain('/css/');
    expect(JSON.parse(cli(dir, ['add', 'landing', '--json']).out).styles).toEqual([]);
    write(dir, 'src/main.tsx', FOUNDATION);
    expect(cli(dir, ['add', 'back-to-top']).out).toContain(`import '${sheet('scroll-area')}';\n`);
  });

  test('Angular: the sheets go into the global stylesheet once, in the order of the cascade', () => {
    const files = { 'package.json': pkg({ '@angular/core': '21' }), 'tsconfig.json': '{}', 'src/index.html': '<!doctype html>\n<html><head><meta charset="utf-8"></head><body></body></html>\n', 'src/main.ts': '\n' };
    for (const [style, before, end] of [['css', 'body { margin: 0; }\n', ';'], ['scss', '@use "sass:math";\nbody { margin: 0; }\n', ';'], ['sass', '@use "sass:math"\nbody\n  margin: 0\n', '']] as const) {
      const dir = project(`angular-${style}`, { ...files, [`src/styles.${style}`]: before });
      init(dir);
      const wired = read(dir, `src/styles.${style}`);
      expect(cli(dir, ['add', 'landing', '--write']).err).toContain(`src/styles.${style}: ${sheet('site')}.`);
      expect(cli(dir, ['add', 'dashboard', '--write']).code).toBe(0);
      const line = (path: string) => `@import '${path}'${end}\n`;
      const own = line('@prismora/fonts/pairing-inter.css');
      expect(read(dir, `src/styles.${style}`)).toBe(wired.replace(own, `${own}${['badge', 'overlay', 'app', 'site'].map((name) => line(sheet(name))).join('')}`));
      // The page needs no note about them, and a second page of the same kind changes nothing.
      expect(read(dir, 'src/app/landing/landing.component.ts')).toStartWith('import {');
      expect(cli(dir, ['add', 'pricing', '--write']).err).not.toContain('src/styles.');
      expect(unstyled(dir)).toEqual([]);
    }
    // With no global stylesheet to add them to, the page says what to add.
    const bare = project('angular-bare', files);
    expect(cli(bare, ['add', 'landing', '--write']).code).toBe(0);
    expect(read(bare, 'src/pages/landing/landing.component.ts')).toStartWith(`// Add to src/styles.css, after the other Prismora styles:\n//   @import '${sheet('site')}';\nimport {`);
  });

  test('a page that is there already changes no stylesheet', () => {
    const dir = project('angular-again', { 'package.json': pkg({ '@angular/core': '21' }), 'src/styles.css': `@import '@prismora/elements/css/foundation.css';\n`, 'src/pages/landing/landing.component.ts': 'mine\n' });
    const before = tree(dir);
    expect(cli(dir, ['add', 'landing', '--write']).code).toBe(1);
    expect(tree(dir)).toEqual(before);
  });
});

describe('prismora doctor', () => {
  test('the small bases: they are the styles of an app, and what they leave out is named', () => {
    const code = 'export const App = () => <main className="pm-stack pm-lead"><a className="pm-card" href="/">a</a></main>;\n';
    for (const base of ['base', 'base-classes']) {
      const dir = project(`small-${base}`, { ...react, 'src/main.tsx': `import '@prismora/elements/css/${base}.css';\n`, 'src/app.tsx': code });
      const say = () => doctor(dir).filter((c) => /set up|wired|loaded style sheet|no room/.test(c.message)).map((c) => c.message);
      expect(say().filter((message) => message.includes('styles') && message.includes('set up'))).toEqual([]);
      expect(say().filter((message) => message.startsWith('no loaded'))).toEqual([
        "no loaded style sheet has .pm-stack (src/app.tsx) — import '@prismora/elements/css/layout.css'",
        "no loaded style sheet has .pm-lead (src/app.tsx) — import '@prismora/elements/css/typography.css'",
        `no loaded style sheet has .pm-card (src/app.tsx) — import '${sheet('card')}'`,
      ]);
      write(dir, 'src/main.tsx', ['base', 'layout', 'typography', 'components/card'].map((name) => `import '@prismora/elements/css/${name === 'base' ? base : name}.css';\n`).join(''));
      expect(say().filter((message) => message.startsWith('no loaded'))).toEqual([]);
      // Elements hold no room with the base for classes alone.
      write(dir, 'src/other.tsx', 'export const Other = () => <pm-button>Go</pm-button>;\n');
      expect(say().filter((message) => message.includes('no room'))).toEqual(base === 'base' ? [] : ["base-classes.css keeps no room for elements before their script has run (src/other.tsx) — load '@prismora/elements/css/base-elements.css' too"]);
      write(dir, 'src/other.tsx', "import '@prismora/elements/css/base-elements.css';\nexport const Other = () => <pm-button>Go</pm-button>;\n");
      expect(say().filter((message) => message.includes('no room'))).toEqual([]);
    }
  });

  test('a class without its sheet is named once for each import, with the files that use it', () => {
    const dir = project('missing', {
      ...react, 'src/main.tsx': FOUNDATION,
      'src/A.tsx': '<header className="pm-site-header pm-stack"><p className="pm-hero pm-hero-copy pm-cta">Hi</p></header>',
      'src/B.tsx': '<p className="pm-hero pm-mt-4 mine pm-mine">Hi</p>',
    });
    expect(unstyled(dir)).toEqual([
      `warn: no loaded style sheet has .pm-site-header, .pm-hero, .pm-hero-copy, .pm-cta (src/A.tsx, src/B.tsx) — import '${sheet('site')}'`,
      "warn: no loaded style sheet has .pm-mt-4 (src/B.tsx) — import '@prismora/elements/css/utilities.css'",
    ]);
    expect(cli(dir, ['doctor']).out).toContain('! no loaded style sheet has .pm-site-header');
    write(dir, 'src/main.tsx', `${FOUNDATION}import '${sheet('site')}';\nimport '@prismora/elements/css/utilities.css';\n`);
    expect(unstyled(dir)).toEqual([]);
    write(dir, 'src/main.tsx', "import '@prismora/elements/css/core.css';\nimport '@prismora/elements/css/utilities.css';\n");
    expect(unstyled(dir)).toEqual([]);
  });

  test('a class counts where a class is written, in every syntax, and not as an event, a tag or a comment', () => {
    // Each class has a sheet of its own, so each place gives its own warning.
    const places: Record<string, string> = {
      'a.astro': "<p class:list={['pm-accordion']}></p>", 'a.html': "<p class='pm-alert'></p>", 'a.svelte': '<p class:pm-avatar={open}></p>', 'a.vue': `<template><p :class="{ 'pm-badge': open }"></p></template>`,
      'b.tsx': '<p className={open ? "pm-breadcrumb" : ""} />', 'c.tsx': '<p className={`pm-card ${size}`} />', 'd.tsx': '<p className={clsx("a", { "pm-kbd": open })} />', 'e.ts': "el.classList.add('open', 'pm-list')",
      'f.ts': "el.className = open ? 'pm-meter' : ''", 'g.ts': "h('p', { class: 'pm-separator' })", 'h.tsx': '<div innerHTML={"<p class=\\"pm-skeleton\\"></p>"} />', 'i.ts': 'template: `<p [class.pm-stat]="open"></p>`',
      'j.ts': `template: \`<p [ngClass]="{ 'pm-tag': open }"></p>\``,
    };
    const files = Object.fromEntries(Object.entries(places).map(([file, text]) => [`src/${file}`, text]));
    const found = unstyled(project('places', { ...react, 'src/main.tsx': FOUNDATION, ...files }));
    expect(found.map((m) => /has \.(pm-[\w-]+) \(src\/([\w.]+)\)/.exec(m)?.slice(1).join(' '))).toEqual(Object.entries(places).map(([file, text]) => `${/pm-[\w-]+/.exec(text)?.[0]} ${file}`));
    expect(unstyled(project('not-places', {
      ...react, 'src/main.tsx': FOUNDATION,
      'src/a.ts': "el.addEventListener('pm-select', () => customElements.get('pm-card'));\n// <p class=\"pm-card\">\n", 'src/b.html': '<pm-card class="mine"></pm-card><!-- <p class="pm-card"></p> -->',
      'src/c.tsx': '<p className={`pm-card${n}`} />;\n{/* <p className="pm-card" /> */}\n',
    }))).toEqual([]);
  });

  test('a sheet counts as loaded from a link, through a sheet that imports it, and from an element that brings it', () => {
    const with_ = (name: string, files: Record<string, string>) => unstyled(project(`loaded-${name}`, { ...react, 'src/main.tsx': FOUNDATION, ...files }));
    expect(with_('link', { 'index.html': '<link rel="stylesheet" href="https://cdn.example/npm/@prismora/elements@0.16.1/css/dist/components/card.css"><p class="pm-card"></p>' })).toEqual([]);
    expect(with_('config', { 'nuxt.config.ts': `export default { css: ['${sheet('card')}'] };`, 'app/a.vue': '<p class="pm-card" />' })).toEqual([]);
    expect(with_('through', { 'src/a.tsx': `import '${sheet('site')}';\n<nav className="pm-toc" />` })).toEqual([]);
    expect(with_('tag', { 'src/a.vue': '<pm-app><aside class="pm-app-side"></aside></pm-app>' })).toEqual([]);
    expect(with_('wrapper', { 'src/a.tsx': "import { App as Shell } from '@prismora/elements/react';\n<Shell><aside className=\"pm-app-side\" /></Shell>" })).toEqual([]);
    expect(with_('define', { 'src/a.tsx': "import '@prismora/elements/define';\n<aside className=\"pm-app-side\" />" })).toEqual([]);
    expect(with_('type', { 'src/a.tsx': "import type { PmApp } from '@prismora/elements';\n<aside className=\"pm-app-side\" />" })).toHaveLength(1);
    expect(with_('note', { 'src/a.tsx': `// @import '${sheet('app')}';\n<aside className="pm-app-side" />` })).toHaveLength(1);
  });

  test('a project that loads nothing of Prismora is told to set it up, not about its classes', () => {
    expect(unstyled(project('nothing', { ...react, 'src/a.tsx': '<p className="pm-card" />' }))).toEqual([]);
  });
});

describe('names that Prismora does not have', () => {
  const names = (label: string, files: Record<string, string>, installed = true) => {
    const dir = project(`names-${label}`, { ...react, 'src/main.tsx': FOUNDATION, ...files });
    if (installed) {
      mkdirSync(join(dir, 'node_modules/@prismora'), { recursive: true });
      symlinkSync(join(import.meta.dir, '../../elements'), join(dir, 'node_modules/@prismora/elements'), 'junction');
    }
    return doctor(dir).filter((c) => / custom property | part /.test(c.message)).map((c) => `${c.level}: ${c.message}`);
  };

  test('a property a letter off and a part that is not drawn', () => {
    expect(names('wrong', {
      'src/a.css': 'pm-dialog { --pm-dialog-widht: 40rem; } p { color: var(--pm-color-fg-mutd); }\npm-dialog pm-badge[dot]::part(bas) { color: red; } pm-badge::part(label), pm-menu::part(item) { color: red; }',
      'src/b.tsx': "export const B = () => <pm-dialog style={{ '--pm-dialog-widht': '30rem' }} />;",
    })).toEqual([
      'warn: --pm-dialog-widht is no custom property of Prismora (src/a.css, src/b.tsx) — did you mean --pm-dialog-width?',
      'warn: --pm-color-fg-mutd is no custom property of Prismora (src/a.css) — did you mean --pm-color-fg-muted?',
      'warn: pm-badge::part(bas): <pm-badge> draws no such part (src/a.css) — did you mean base?',
      'warn: pm-badge::part(label): <pm-badge> draws no such part (src/a.css) — it has base',
      'warn: pm-menu::part(item): <pm-menu> draws no such part (src/a.css) — it has none: style its classes',
    ]);
  });

  test('says nothing of right names, of a project\'s own ones and of what is put together', () => {
    expect(names('right', {
      'src/a.css': ':root { --pm-dialog-width: 40rem; --pm-default-button-variant: soft; --pm-shop-banner: 2rem; --pm-dialog-widths: 3; } p { order: var(--pm-dialog-widths); }\npm-badge::part(base), my-card::part(label) { color: var(--pm-color-fg-muted, red); } /* --pm-dialog-widht */',
      'src/b.ts': 'export const c = (n: string) => `var(--pm-color-${n}) var(--pm-space-${n})`;',
    })).toEqual([]);
  });

  test('says nothing when the package is not there to ask', () => {
    expect(names('absent', { 'src/a.css': 'pm-dialog { --pm-dialog-widht: 40rem; }' }, false)).toEqual([]);
  });
});
