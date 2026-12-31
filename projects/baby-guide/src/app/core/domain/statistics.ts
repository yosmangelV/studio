import { MS_PER_MIN } from './time';
import { Contraction, EpochMs } from './types';

export interface ContractionStats {
  /** Start-to-start gap between the two most recent contractions, or null with fewer than 2. */
  readonly lastIntervalMs: number | null;
  readonly meanIntervalMs: number | null;
  readonly meanDurationMs: number | null;
  readonly countInWindow: number;
}

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;

/**
 * Statistics shown on the counter screen. Pure; expects contractions ordered by start.
 *
 * Interpretation (technical, not clinical):
 *  - An interval is measured from one start to the next start.
 *  - `lastIntervalMs` uses the two most recent contractions that started at or
 *    before `now` (a start exactly at `now` counts, so the interval shows right
 *    after tapping), even if they fall outside the window. Later starts are
 *    ignored. With fewer than 2 such contractions it is null, never 0.
 *  - The window is the half-open `[now - windowMin, now)`, the same semantics as
 *    the criterion blocks: a start exactly at `now - windowMin` counts, one at
 *    `now` does not. `countInWindow` counts starts in it, including one in progress.
 *  - `meanIntervalMs` averages the gaps between consecutive in-window starts;
 *    null with fewer than 2 in the window. An in-progress contraction takes part.
 *  - `meanDurationMs` averages `end - start` of finished in-window contractions
 *    only; null when there is none. An in-progress one is excluded.
 */
export function computeStatistics(
  contractions: readonly Contraction[],
  windowMin: number,
  now: EpochMs,
): ContractionStats {
  const windowStart = now - windowMin * MS_PER_MIN;
  const inWindow = contractions.filter((c) => c.start >= windowStart && c.start < now);

  const gaps = inWindow.slice(1).map((c, i) => c.start - inWindow[i].start);
  const durations = inWindow.flatMap((c) => (c.end === null ? [] : [c.end - c.start]));

  const [previous, last] = contractions.filter((c) => c.start <= now).slice(-2);
  const lastIntervalMs = previous && last ? last.start - previous.start : null;

  return {
    lastIntervalMs,
    meanIntervalMs: mean(gaps),
    meanDurationMs: mean(durations),
    countInWindow: inWindow.length,
  };
}
