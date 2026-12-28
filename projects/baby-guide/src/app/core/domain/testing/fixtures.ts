import { MS_PER_MIN, MS_PER_SEC } from '../time';
import { Contraction, EpochMs } from '../types';

export const SEC = MS_PER_SEC;
export const MIN = MS_PER_MIN;
/** Arbitrary generic epoch for tests: 2030-01-01T10:00:00Z. */
export const T0: EpochMs = Date.UTC(2030, 0, 1, 10, 0, 0);

/** Instant `minutes` and `seconds` after T0. */
export function at(minutes: number, seconds = 0): EpochMs {
  return T0 + minutes * MIN + seconds * SEC;
}

export interface ContractionsAtOptions {
  /** Leaves the last contraction in progress (end null). */
  readonly lastInProgress?: boolean;
}

/** Builds contractions starting at `t0 + offset` for each offset, each lasting `durationMs`. */
export function contractionsAt(
  t0: EpochMs,
  offsetsMs: readonly number[],
  durationMs = 45 * SEC,
  options: ContractionsAtOptions = {},
): Contraction[] {
  return offsetsMs.map((offset, i) => ({
    id: `c${i + 1}`,
    start: t0 + offset,
    end: options.lastInProgress && i === offsetsMs.length - 1 ? null : t0 + offset + durationMs,
  }));
}
