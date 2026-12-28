import { Criterion } from './types';

export type CriterionPresetId = 'DEFAULT' | 'PRETERM';

/**
 * Provisional values, pending confirmation with the midwife (P-02).
 * The UI must keep showing them as unconfirmed.
 */
export const CRITERION_PRESETS = Object.freeze({
  DEFAULT: Object.freeze({ minCount: 2, windowMin: 10, sustainMin: 120 } as const),
  PRETERM: Object.freeze({ minCount: 2, windowMin: 10, sustainMin: 60 } as const),
} as const) satisfies Record<CriterionPresetId, Criterion>;

/** The PRETERM preset is suggested below this many weeks of gestation. */
export const PRETERM_WEEKS_THRESHOLD = 37;

/** Inclusive bounds accepted for each criterion field (provisional, P-02). */
export const CRITERION_LIMITS = Object.freeze({
  minCount: Object.freeze({ min: 1, max: 10 } as const),
  windowMin: Object.freeze({ min: 1, max: 60 } as const),
  sustainMin: Object.freeze({ min: 10, max: 240 } as const),
} as const) satisfies Record<keyof Criterion, { readonly min: number; readonly max: number }>;
