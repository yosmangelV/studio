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

const FIELDS = ['minCount', 'windowMin', 'sustainMin'] as const satisfies readonly (keyof Criterion)[];

/** Checks a criterion. Returns every error found, never throws. */
export function validateCriterion(criterion: Criterion): CriterionValidation {
  const errors: CriterionError[] = [];
  const valid: Partial<Record<keyof Criterion, boolean>> = {};

  for (const field of FIELDS) {
    const value = criterion[field];
    if (!Number.isInteger(value)) {
      errors.push({ code: 'not-integer', field });
      continue;
    }
    const { min, max } = CRITERION_LIMITS[field];
    if (value < min || value > max) {
      errors.push({ code: 'out-of-range', field });
      continue;
    }
    valid[field] = true;
  }

  if (valid.windowMin && valid.sustainMin && criterion.sustainMin % criterion.windowMin !== 0) {
    errors.push({ code: 'not-multiple-of-window', field: 'sustainMin' });
  }

  return errors.length === 0 ? { ok: true, value: criterion } : { ok: false, errors };
}
