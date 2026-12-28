/** The parts of `tools/codeql.ts` that decide what is scanned and what counts as new. */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { alertsOf, newAlerts, workflowConfig, workflowLanguages } from './codeql';

const workflow = readFileSync(join(import.meta.dir, '..', '.github', 'workflows', 'codeql.yml'), 'utf8');

test("the scan reads the workflow's own languages and paths-ignore list", () => {
  expect(workflowLanguages(workflow)).toContain('javascript-typescript');
  const config = workflowConfig(workflow);
  expect(config.startsWith('paths-ignore:\n')).toBe(true);
  expect(config).toContain("  - '**/node_modules'\n");
  // Nothing of the step that follows the block.
  expect(config).not.toContain('uses:');
});

test('an alert is new when main has fewer of that rule in that file', () => {
  const result = (ruleId: string, message: string, uri: string, region: Record<string, number>) =>
    ({ ruleId, message: { text: message }, locations: [{ physicalLocation: { artifactLocation: { uri }, region } }] });
  const sarif = { runs: [{ results: [
    result('js/polynomial-redos', 'May run slow.\nSecond line.', 'src/a.ts', { startLine: 7 }),
    result('js/polynomial-redos', 'May run slow.', 'src/a.ts', { startLine: 40 }),
    result('js/xss', 'Cross-site scripting.', 'src/b.ts', {}),
  ] }] };
  const found = alertsOf(sarif);
  expect(found).toEqual([
    { rule: 'js/polynomial-redos', file: 'src/a.ts', line: 7, message: 'May run slow.' },
    { rule: 'js/polynomial-redos', file: 'src/a.ts', line: 40, message: 'May run slow.' },
    { rule: 'js/xss', file: 'src/b.ts', line: 0, message: 'Cross-site scripting.' },
  ]);
  // Main has one of the two in a.ts and the one in b.ts: the second in a.ts is the new one.
  const known = new Map([['js/polynomial-redos\tsrc/a.ts', 1], ['js/xss\tsrc/b.ts', 1]]);
  expect(newAlerts(found, known).map((a) => a.line)).toEqual([40]);
  expect(newAlerts(found, new Map())).toHaveLength(3);
  // On a changed line it is new for GitHub, whatever main has.
  expect(newAlerts(found, new Map([['js/polynomial-redos\tsrc/a.ts', 2], ['js/xss\tsrc/b.ts', 1]]), (a) => a.line === 7).map((a) => a.line)).toEqual([7]);
  // Not a SARIF file: no alerts, no throw.
  expect(alertsOf('nothing')).toEqual([]);
});
