import { expect, test } from 'bun:test';
import { UI_TYPES } from '../packages/elements/src/ai/index';
import { catalogueReport, evaluate, prompts, score } from './ai-eval';
import manual from './ai-manual.json';

test('all catalogue types reach both prompt modes, the tool and schema', () => {
  const report = catalogueReport();
  expect(report.components).toBe(UI_TYPES.length);
  expect(report.compactCharacters).toBeLessThan(report.fullCharacters * 0.6);
  const full = prompts(false);
  for (const [i, compact] of prompts(true).entries()) {
    expect(compact.system.length).toBeLessThan(full[i]?.system.length ?? 0);
  }
});

test('replay held-out manual answers with no repairs and preserve requested facts', () => {
  const total = prompts(true).length;
  expect(evaluate(manual)).toMatchObject([{ mode: 'compact', tasks: total, accepted: total, passed: total }]);
  expect(() => evaluate([...manual, ...manual])).toThrow('Duplicate');
  expect(() => evaluate(manual.slice(1))).toThrow('Missing');
});

test('malformed, repaired, valid but wrong, and correct replies are distinct', () => {
  const fence = (value: unknown) => `\`\`\`ui\n${JSON.stringify(value)}\n\`\`\``;
  expect(score('links', 'Help')).toBe('invalid');
  expect(score('links', '```ui\n{"type":"button",}\n```')).toBe('invalid');
  expect(score('links', fence({ type: 'button', label: 'Help', action: 'do' }))).toBe('corrected');
  expect(score('links', fence({ type: 'button', label: 'Help', href: '/other' }))).toBe('wrong');
  expect(score('links', fence({ type: 'button', label: 'Help', href: '/help' }))).toBe('pass');
});
