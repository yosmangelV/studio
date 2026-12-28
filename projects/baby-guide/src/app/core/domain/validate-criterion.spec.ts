import { describe, expect, it } from 'vitest';
import { CRITERION_PRESETS } from './criterion-presets';
import { Criterion } from './types';
import { CriterionError, validateCriterion } from './validate-criterion';

const base: Criterion = { minCount: 2, windowMin: 10, sustainMin: 120 };

function errorsOf(criterion: Criterion): readonly CriterionError[] {
  const result = validateCriterion(criterion);
  if (result.ok) throw new Error('expected validation to fail');
  return result.errors;
}

describe('validateCriterion', () => {
  it('uses 2/10/120 as the DEFAULT preset', () => {
    expect(CRITERION_PRESETS.DEFAULT).toEqual(base);
  });

  it.each(['DEFAULT', 'PRETERM'] as const)('accepts the %s preset', (id) => {
    const result = validateCriterion(CRITERION_PRESETS[id]);
    expect(result).toEqual({ ok: true, value: CRITERION_PRESETS[id] });
  });

  it.each([
    ['minCount', 0],
    ['minCount', 11],
    ['windowMin', 0],
    ['windowMin', 61],
    ['sustainMin', 9],
    ['sustainMin', 241],
  ] as const)('rejects %s = %d as out of range', (field, value) => {
    const errors = errorsOf({ ...base, windowMin: 1, [field]: value });
    expect(errors).toContainEqual({ code: 'out-of-range', field });
  });

  it.each([
    ['minCount', 1],
    ['minCount', 10],
    ['windowMin', 60],
    ['sustainMin', 240],
  ] as const)('accepts %s = %d at the limit', (field, value) => {
    const result = validateCriterion({ ...base, windowMin: 10, sustainMin: 120, [field]: value });
    expect(result.ok).toBe(true);
  });

  it('rejects a decimal value', () => {
    expect(errorsOf({ ...base, minCount: 2.5 })).toEqual([
      { code: 'not-integer', field: 'minCount' },
    ]);
  });

  it.each([NaN, Infinity, -Infinity])('treats %s as not an integer', (value) => {
    expect(errorsOf({ ...base, windowMin: value })).toEqual([
      { code: 'not-integer', field: 'windowMin' },
    ]);
  });

  it('rejects a sustain time that is not a multiple of the window (2/7/120)', () => {
    expect(errorsOf({ minCount: 2, windowMin: 7, sustainMin: 120 })).toEqual([
      { code: 'not-multiple-of-window', field: 'sustainMin' },
    ]);
  });

  it('reports every error at once', () => {
    const errors = errorsOf({ minCount: 0, windowMin: 1.5, sustainMin: 241 });
    expect(errors).toEqual([
      { code: 'out-of-range', field: 'minCount' },
      { code: 'not-integer', field: 'windowMin' },
      { code: 'out-of-range', field: 'sustainMin' },
    ]);
  });

  it('never throws on malformed input', () => {
    const malformed = {
      minCount: undefined,
      windowMin: null,
      sustainMin: 'x',
    } as unknown as Criterion;
    expect(() => validateCriterion(malformed)).not.toThrow();
    expect(validateCriterion(malformed).ok).toBe(false);
  });

  it.each([null, undefined, 42, {}])('reports every field as not-integer for %s', (input) => {
    const result = validateCriterion(input);
    expect(result).toEqual({
      ok: false,
      errors: [
        { code: 'not-integer', field: 'minCount' },
        { code: 'not-integer', field: 'windowMin' },
        { code: 'not-integer', field: 'sustainMin' },
      ],
    });
  });

  it('reports a field whose getter throws as not-integer instead of throwing', () => {
    const input = {
      get minCount(): number {
        throw new Error('boom');
      },
      windowMin: 10,
      sustainMin: 120,
    };
    expect(validateCriterion(input)).toEqual({ ok: false, errors: [{ code: 'not-integer', field: 'minCount' }] });
  });

  it('never throws when a Proxy throws on every read', () => {
    const input = new Proxy(
      {},
      {
        get(): never {
          throw new Error('boom');
        },
      },
    );
    const result = validateCriterion(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((e) => e.field)).toEqual(['minCount', 'windowMin', 'sustainMin']);
    }
  });

  it('returns a new object with only the three criterion fields', () => {
    const input = { ...base, extra: 'x' };
    const result = validateCriterion(input);
    expect(result).toEqual({ ok: true, value: base });
    if (result.ok) expect(result.value).not.toBe(input);
  });

  it('uses 2/10/60 as the PRETERM preset', () => {
    expect(CRITERION_PRESETS.PRETERM).toEqual({ minCount: 2, windowMin: 10, sustainMin: 60 });
  });

  it('accepts a sustain time that is a multiple of the window (3/5/100)', () => {
    expect(validateCriterion({ minCount: 3, windowMin: 5, sustainMin: 100 }).ok).toBe(true);
  });

  it('reports only out-of-range for a multiple of the window above the limit (1/60/300)', () => {
    expect(errorsOf({ minCount: 1, windowMin: 60, sustainMin: 300 })).toEqual([
      { code: 'out-of-range', field: 'sustainMin' },
    ]);
  });

  it('reports only out-of-range for a multiple of the window below the limit (1/5/5)', () => {
    expect(errorsOf({ minCount: 1, windowMin: 5, sustainMin: 5 })).toEqual([
      { code: 'out-of-range', field: 'sustainMin' },
    ]);
  });

  it('does not report the multiple rule when the window is invalid (2/0/120)', () => {
    expect(errorsOf({ minCount: 2, windowMin: 0, sustainMin: 120 })).toEqual([
      { code: 'out-of-range', field: 'windowMin' },
    ]);
  });

  it('rejects negative values as out of range', () => {
    expect(errorsOf({ ...base, minCount: -1 })).toEqual([
      { code: 'out-of-range', field: 'minCount' },
    ]);
  });

  it('does not modify the criterion it receives', () => {
    const input: Criterion = { minCount: 0, windowMin: 7, sustainMin: 120 };
    validateCriterion(input);
    expect(input).toEqual({ minCount: 0, windowMin: 7, sustainMin: 120 });
  });

  it('keeps the presets unchanged after validating them', () => {
    validateCriterion(CRITERION_PRESETS.DEFAULT);
    validateCriterion(CRITERION_PRESETS.PRETERM);
    expect(CRITERION_PRESETS.DEFAULT).toEqual({ minCount: 2, windowMin: 10, sustainMin: 120 });
    expect(CRITERION_PRESETS.PRETERM).toEqual({ minCount: 2, windowMin: 10, sustainMin: 60 });
  });

  it('prevents presets from being mutated at runtime', () => {
    expect(Object.isFrozen(CRITERION_PRESETS.DEFAULT)).toBe(true);
    expect(Object.isFrozen(CRITERION_PRESETS.PRETERM)).toBe(true);
  });
});
