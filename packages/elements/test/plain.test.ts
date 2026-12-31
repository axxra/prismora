/** The examples without JavaScript: nothing in them needs an element, and every class is one that a stylesheet has. */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { snippetSheets } from '../src/catalog';
import { COMPONENTS } from '../src/manifest';
import { PLAIN_HTML } from '../src/plain';

const css = readFileSync(join(import.meta.dir, '../css/dist/prismora.css'), 'utf8');
const known = new Set([...css.matchAll(/\.(pm-[\w-]+)/g)].map(([, name]) => name));

for (const [tag, { html, adds }] of Object.entries(PLAIN_HTML))
  test(tag, () => {
    expect(html).not.toMatch(/<pm-|\son\w+=|<script/);
    const classes = [...html.matchAll(/class="([^"]+)"/g)].flatMap(([, names = '']) => names.split(' '));
    expect(classes.length).toBeGreaterThan(0);
    expect(classes.filter((name) => !known.has(name))).toEqual([]);
    expect(snippetSheets(html).length).toBeGreaterThan(0);
    // A link leads somewhere: a place on the page has to be in the example itself.
    for (const [, id = ''] of html.matchAll(/\shref="#([^"]*)"/g)) expect(html).toContain(`id="${id}"`);
    // A field has its label, and what a label or a description points at is there.
    for (const [, id = ''] of html.matchAll(/\s(?:for|aria-describedby)="([^"]+)"/g)) expect(html).toContain(`id="${id}"`);
    expect(adds).toMatch(/^[a-z].*[^.]$/);
    expect(COMPONENTS.find((c) => c.tag === tag)?.plainHtml).toEqual({ html, adds });
  });
