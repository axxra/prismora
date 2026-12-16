import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { APP, consumerApp } from './consumer-types';

test('tests/consumer/app.ts imports every entry of the package (`bun tools/consumer-types.ts`)', () => {
  expect(readFileSync(APP, 'utf8')).toBe(consumerApp());
});
