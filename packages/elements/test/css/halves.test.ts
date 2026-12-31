/** base.css in two halves (tools/css-elements.ts): what a page of classes can match, and what needs an element. */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { needsElement, splitByElement } from '../../../../tools/css-elements';
import { splitList, styleRules } from '../../../../tools/css-rules';

const sheet = (name: string) => readFileSync(join(import.meta.dir, '../../css/dist', name), 'utf8');

test('a selector needs an element when nothing without one can match it', () => {
  for (const selector of ['pm-button', ':where(pm-card) > :where(img)', '.a pm-list', ':not(:defined):where(pm-input, pm-select[size="sm"])', 'section:has(> pm-tabs)', ':is(:where(pm-a), pm-b)::before', 'a>pm-x']) expect([selector, needsElement(selector)]).toEqual([selector, true]);
  for (const selector of ['.pm-button', ':where(.pm-card, pm-card)', ':not(pm-button)', 'a:not(:has(pm-icon))', '[data-for="pm-button"]', '[data-for=" pm-x"] b', '[class*=" pm-"]', ':root', '::part(pm-x)', 'button']) expect([selector, needsElement(selector)]).toEqual([selector, false]);
});

test('each rule goes to its half, a list to both, with what stands around it', () => {
  expect(splitByElement('@layer a, b; @layer a { html { margin: 0 } /* x */ .pm-a, pm-a { color: red; &:hover { color: blue } } @media print { pm-b { content: "}" } } } @keyframes k { to { top: 0 } }')).toEqual({
    classes: '@layer a, b;@layer a{html{ margin: 0 }.pm-a{ color: red; &:hover { color: blue } }}@keyframes k{ to { top: 0 } }',
    elements: '@layer a, b;@layer a{pm-a{ color: red; &:hover { color: blue } }@media print{pm-b{ content: "}" }}}',
  });
  expect(() => splitByElement('a { color: red')).toThrow('not closed');
});

test('the halves of base.css have all its rules, and each only its own', () => {
  const rules = (name: string) => styleRules(sheet(name)).flatMap((rule) => splitList(rule.selector).map((selector) => `${rule.layer} ${rule.at.join(' ')} ${selector} { ${rule.declarations.map((d) => `${d.property}: ${d.value}`).join('; ')} }`));
  const [whole, classes, elements] = [rules('base.css'), rules('base-classes.css'), rules('base-elements.css')];
  expect([...new Set([...classes, ...elements])].sort()).toEqual([...new Set(whole)].sort());
  expect(classes.filter((rule) => elements.includes(rule))).toEqual([]);
  expect(elements.length).toBeGreaterThan(200);
  // Nothing about elements is left for a page that has none.
  expect(sheet('base-classes.css')).not.toContain(':defined');
});
