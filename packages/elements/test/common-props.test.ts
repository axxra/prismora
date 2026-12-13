/**
 * The common props (AGENTS.md, "Component API contract"): the same name means the same values on every element,
 * read from the manifest that the docs, the wrappers and the types are generated from. An element that differs is
 * listed here with its reason.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import manifest from '../components.json' with { type: 'json' };

interface Attr { name: string; type?: string; values?: string[] }
interface Component { tag: string; formAssociated?: boolean; attributes: Attr[] }
const components: Component[] = manifest.components;
const attr = (c: Component, name: string) => c.attributes.find((a) => a.name === name);
const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'];

describe('common props', () => {
  test('tone, surface, radius, density and motion: every element that draws, the same values', () => {
    const context: Record<string, string[]> = manifest.contextAttributes;
    // An element that only carries data for its parent (a tab, a command item, a choice) has none: its parent draws it.
    const drawing = components.filter((c) => Object.keys(context).some((name) => attr(c, name)));
    expect(drawing.length).toBeGreaterThan(100);
    const wrong = drawing.flatMap((c) => Object.entries(context)
      .filter(([name, values]) => JSON.stringify(attr(c, name)?.values) !== JSON.stringify(values)).map(([name]) => `${c.tag} ${name}`));
    expect(wrong).toEqual([]);
  });

  // A size is a run of the one scale, in its order. These add a step of their own, each for its reason.
  const OWN_SIZE: Record<string, string> = {
    'pm-dialog': 'full: the whole screen',
    'pm-drawer': 'full: the whole screen',
    'pm-qr-code': 'a number of pixels: a code is drawn at an exact size',
  };
  test('size: a run of xs, sm, md, lg, xl', () => {
    const wrong = components.flatMap((c) => {
      const values = attr(c, 'size')?.values;
      if (!values || c.tag in OWN_SIZE) return [];
      const at = values.map((v) => SIZES.indexOf(v));
      const run = at.every((i, k) => i >= 0 && (k === 0 || i === (at[k - 1] ?? -2) + 1));
      return run ? [] : [`${c.tag}: ${values.join(' ')}`];
    });
    expect(wrong).toEqual([]);
    for (const tag of Object.keys(OWN_SIZE)) expect(components.some((c) => c.tag === tag && attr(c, 'size')), tag).toBe(true);
  });

  // An appearance variant comes from the button's list. Other elements name a layout with `variant`.
  const LOOKS = ['solid', 'soft', 'outline', 'ghost', 'link'];
  const LAYOUT_VARIANT: Record<string, string> = {
    'pm-chat-message': 'bubble or plain text',
    'pm-checkbox-group': 'a list or cards',
    'pm-radio-group': 'a list or cards',
    'pm-code-block': 'a named variant of the code (a language, a package manager)',
    'pm-countdown': 'blocks or one line',
    'pm-pagination': 'every page or previous and next',
    'pm-progress': 'a bar or a ring',
    'pm-tabs': 'a line or pills',
    'pm-theme-switch': 'segments or one toggle',
  };
  test('variant: the looks of the button, or a layout of its own', () => {
    const wrong = components.flatMap((c) => {
      const values = attr(c, 'variant')?.values;
      if (!values || c.tag in LAYOUT_VARIANT) return [];
      return values.every((v) => LOOKS.includes(v)) ? [] : [`${c.tag}: ${values.join(' ')}`];
    });
    expect(wrong).toEqual([]);
  });

  test('a form control has a label, a hint, an error (its invalid state), disabled and readonly', () => {
    // The button is form-associated to submit and reset; it has no value to be wrong about.
    const wrong = components.filter((c) => c.formAssociated && c.tag !== 'pm-button').flatMap((c) =>
      ['label', 'hint', 'error', 'disabled', 'readonly'].filter((n) => attr(c, n)?.type !== (n === 'label' || n === 'hint' || n === 'error' ? 'string' : 'boolean')).map((n) => `${c.tag} ${n}`));
    expect(wrong).toEqual([]);
  });

  test('transition: the same choices wherever an element opens and closes', () => {
    const values = components.map((c) => attr(c, 'transition')?.values).filter((v) => v !== undefined);
    expect(values.length).toBeGreaterThan(10);
    expect(new Set(values.map((v) => JSON.stringify(v))).size).toBe(1);
  });

  // Elements that move by the transition machinery (src/transition.ts) but do not yet take a `transition` of their
  // own: their popups take the default. Only shorten this list.
  const NO_TRANSITION_YET = ['block-editor', 'cascader', 'chat', 'color-picker', 'data-table', 'date-picker', 'file-upload',
    'menubar', 'nav', 'phone-input', 'theme-settings', 'time-picker', 'transfer', 'tree-select'];
  test('an element that opens and closes takes a transition, or is listed as not yet', () => {
    const src = join(import.meta.dir, '../src/components');
    const moving = components.filter((c) => {
      try { return /from '\.\.\/transition'/.test(readFileSync(join(src, `${c.tag.slice(3)}.ts`), 'utf8')); } catch { return false; }
    });
    const missing = moving.filter((c) => !attr(c, 'transition') && !NO_TRANSITION_YET.includes(c.tag.slice(3))).map((c) => c.tag);
    expect(missing).toEqual([]);
    const listed = NO_TRANSITION_YET.filter((n) => components.some((c) => c.tag === `pm-${n}` && attr(c, 'transition')));
    expect(listed, 'These take a transition now: remove them from NO_TRANSITION_YET').toEqual([]);
  });
});
