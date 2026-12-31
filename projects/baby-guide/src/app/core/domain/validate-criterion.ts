import { CRITERION_LIMITS } from './criterion-presets';
import { Criterion } from './types';

export type CriterionErrorCode = 'not-integer' | 'out-of-range' | 'not-multiple-of-window';

export interface CriterionError {
  readonly code: CriterionErrorCode;
  readonly field: keyof Criterion;
}

export type CriterionValidation =
  | { readonly ok: true; readonly value: Criterion }
  | { readonly ok: false; readonly errors: readonly CriterionError[] };

const FIELDS = [
  'minCount',
  'windowMin',
  'sustainMin',
] as const satisfies readonly (keyof Criterion)[];

/**
 * Reads a field from an unknown input. Anything that is not an object has no fields,
 * and a field whose read throws (a getter or a Proxy trap) counts as missing.
 */
function readField(input: unknown, field: keyof Criterion): unknown {
  if (typeof input !== 'object' || input === null) {
    return undefined;
  }
  try {
    return (input as Record<string, unknown>)[field];
  } catch {
    return undefined;
  }
}

/** Checks a criterion. Accepts any input, returns every error found, never throws. */
export function validateCriterion(input: unknown): CriterionValidation {
  const errors: CriterionError[] = [];
  const read: Partial<Record<keyof Criterion, number>> = {};

  for (const field of FIELDS) {
    const value = readField(input, field);
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      errors.push({ code: 'not-integer', field });
      continue;
    }
    const { min, max } = CRITERION_LIMITS[field];
    if (value < min || value > max) {
      errors.push({ code: 'out-of-range', field });
      continue;
    }
    read[field] = value;
  }

  const { minCount, windowMin, sustainMin } = read;
  if (windowMin !== undefined && sustainMin !== undefined && sustainMin % windowMin !== 0) {
    errors.push({ code: 'not-multiple-of-window', field: 'sustainMin' });
  }

  if (
    errors.length > 0 ||
    minCount === undefined ||
    windowMin === undefined ||
    sustainMin === undefined
  ) {
    return { ok: false, errors };
  }
  return { ok: true, value: { minCount, windowMin, sustainMin } };
}
