import { describe, expect, test } from 'bun:test';
import { stepValue } from '../src/number-step';

describe('stepValue: HTML\'s stepUp / stepDown in exact decimals (GPT audit B8)', () => {
  test('the cases of the review: a fractional min, a step written with an exponent, a sum that floats would not give', () => {
    // Before: 2 (off the steps from 0.5), 0, and 0.3 only by rounding.
    expect(stepValue('0.5', 1, { min: 0.5, step: 1 })).toBe('1.5');
    expect(stepValue('0.0000001', 1, { min: 0, step: 1e-7 })).toBe('0.0000002');
    expect(stepValue('0.2', 1, { min: 0, step: 0.1 })).toBe('0.3');
    expect(stepValue('0.7', 1, { step: 0.1 })).toBe('0.8');
    expect(stepValue('1.000001', 1, { step: 0.000001 })).toBe('1.000002');
  });

  test('down, and several steps at once', () => {
    expect(stepValue('1.5', -1, { min: 0.5, step: 1 })).toBe('0.5');
    expect(stepValue('0.5', -1, { min: 0.5, step: 1 })).toBeUndefined();
    expect(stepValue('3', 10, { step: 1 })).toBe('13');
    expect(stepValue('3', -10, { step: 0.5 })).toBe('-2');
    expect(stepValue('0.0000002', -2, { step: 1e-7 })).toBe('0');
  });

  test('negative minimums and values', () => {
    expect(stepValue('-1.5', 1, { min: -1.5, step: 0.5 })).toBe('-1');
    expect(stepValue('-1.5', -1, { min: -1.5, step: 0.5 })).toBeUndefined();
    expect(stepValue('-10', 1, { min: -10, max: 10, step: 3 })).toBe('-7');
    expect(stepValue('-0.1', -1, { step: 0.1 })).toBe('-0.2');
  });

  test('the bounds: kept inside min and max on a step, and no move the wrong way', () => {
    // From 8, +3 is 11: above max, so the highest value on a step from -10 under 10, which is 8 again.
    expect(stepValue('8', 1, { min: -10, max: 10, step: 3 })).toBeUndefined();
    expect(stepValue('8', -1, { min: -10, max: 10, step: 3 })).toBe('5');
    expect(stepValue('0.9', 1, { min: 0, max: 1, step: 0.3 })).toBeUndefined();
    expect(stepValue('0.6', 1, { min: 0, max: 1, step: 0.3 })).toBe('0.9');
    expect(stepValue('0.9', 1, { min: 0.05, max: 0.95, step: 0.05 })).toBe('0.95');
    // Above max already: up does nothing, down comes inside.
    expect(stepValue('12', 1, { min: 1, max: 10 })).toBeUndefined();
    expect(stepValue('12', -1, { min: 1, max: 10 })).toBe('10');
    // Below min: up comes inside.
    expect(stepValue('-3', 1, { min: 1, max: 10 })).toBe('1');
    // Steps count from min, so min is on one; max need not be. Min above max: no step at all.
    expect(stepValue('1', 1, { min: 1.1, max: 1.9, step: 1 })).toBe('1.1');
    expect(stepValue('1', 1, { min: 5, max: 1 })).toBeUndefined();
  });

  test('a value off the steps goes to the next one on a step first, and that is the first step (as browsers do)', () => {
    expect(stepValue('0.1', 1, { step: 0.25 })).toBe('0.25');
    expect(stepValue('0.1', -1, { step: 0.25 })).toBe('0');
    expect(stepValue('0.1', 10, { step: 0.25 })).toBe('2.5');
    expect(stepValue('0.1', -10, { step: 0.25 })).toBe('-2.25');
    expect(stepValue('0.4', 1, { min: 0.1, step: 0.2 })).toBe('0.5');
    expect(stepValue('0.4', -1, { min: 0.1, step: 0.2 })).toBe('0.3');
    expect(stepValue('0.4', 10, { min: 0.1, step: 0.2 })).toBe('2.3');
    expect(stepValue('0.4', -10, { min: 0.1, step: 0.2 })).toBe('0.1');
  });

  test('an empty field counts from 0, then comes inside the bounds, down as well (Chrome and Firefox)', () => {
    expect(stepValue('', 1, { min: 5, max: 50 })).toBe('5');
    expect(stepValue('', 10, { min: 5, max: 50 })).toBe('10');
    expect(stepValue('', -1, { min: 5, max: 50 })).toBe('5');
    expect(stepValue('', 1)).toBe('1');
    expect(stepValue('', -1)).toBe('-1');
  });

  test('a step that is not a positive number is 1, as in HTML; large and tiny numbers stay exact', () => {
    expect(stepValue('2', 1, { step: Number.NaN })).toBe('3');
    expect(stepValue('2', 1, { step: 0 })).toBe('3');
    expect(stepValue('2', 1, { step: -2 })).toBe('3');
    expect(stepValue('1e21', 1, { step: 1 })).toBe('1000000000000000000001');
    expect(stepValue('0.1', 1, { step: 0.2 })).toBe('0.2');
    expect(stepValue('5', 0)).toBeUndefined();
  });
});
