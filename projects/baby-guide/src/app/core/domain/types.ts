/** Milliseconds since the Unix epoch. */
export type EpochMs = number;

export interface Contraction {
  readonly id: string;
  readonly start: EpochMs;
  /** `null` while the contraction is in progress. */
  readonly end: EpochMs | null;
}

export interface Criterion {
  /** Contractions required per window. */
  readonly minCount: number;
  /** Window size in minutes. */
  readonly windowMin: number;
  /** Time the pattern must be sustained, in minutes. */
  readonly sustainMin: number;
}

export interface Settings {
  readonly criterion: Criterion;
  /** No default value: the user enters it. */
  readonly hospitalPhone: string | null;
  readonly gestationWeeks: number | null;
}

export interface Session {
  readonly id: string;
  readonly contractions: readonly Contraction[];
  readonly alertShownAt: EpochMs | null;
}

export type CriterionStatus =
  | { readonly kind: 'not-met'; readonly blocksMet: number; readonly blocksNeeded: number }
  | { readonly kind: 'met'; readonly since: EpochMs };
