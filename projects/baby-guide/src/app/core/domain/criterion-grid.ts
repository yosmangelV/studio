import { CRITERION_LIMITS } from './criterion-presets';
import { MS_PER_MIN } from './time';
import { Criterion, EpochMs } from './types';

/*
 * Internal helpers of the criterion rule (not exported from the barrel).
 * `starts` is an ascending array of contraction start instants.
 *
 * Block i (0 = most recent) at instant t is the half-open interval
 * [t - (i + 1) * W, t - i * W). A start s belongs to block i exactly when
 * s + i * W < t <= s + (i + 1) * W, so counts only change at the instants
 * b + 1 with b = s + k * W (k >= 0), and the sustained-duration condition
 * turns true at b. Those two instants per boundary are the "candidates".
 */

/** Index of the first start >= value (binary search). */
function lowerBound(starts: readonly number[], value: number): number {
  let lo = 0;
  let hi = starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (starts[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Structural guard so a malformed criterion can never make the loops spin or
 * grow without bound: positive integers, `sustainMin` a multiple of `windowMin`
 * and not above the sustain limit. The product limits on the other fields are
 * enforced by validateCriterion, not here.
 */
export function isEvaluable(c: Criterion): boolean {
  const { minCount, windowMin, sustainMin } = c;
  return (
    Number.isInteger(minCount) &&
    minCount >= 1 &&
    Number.isInteger(windowMin) &&
    windowMin >= 1 &&
    Number.isInteger(sustainMin) &&
    sustainMin >= windowMin &&
    sustainMin <= CRITERION_LIMITS.sustainMin.max &&
    sustainMin % windowMin === 0
  );
}

export const windowMs = (c: Criterion): number => c.windowMin * MS_PER_MIN;
export const sustainMs = (c: Criterion): number => c.sustainMin * MS_PER_MIN;
export const blocksNeeded = (c: Criterion): number => c.sustainMin / c.windowMin;

/** Number of starts in [lo, hi). */
export function countInBlock(starts: readonly number[], lo: number, hi: number): number {
  return lowerBound(starts, hi) - lowerBound(starts, lo);
}

function blockMeets(starts: readonly number[], c: Criterion, t: EpochMs, i: number): boolean {
  const w = windowMs(c);
  return countInBlock(starts, t - (i + 1) * w, t - i * w) >= c.minCount;
}

/** Consecutive most recent blocks (up to `cap`) that reach `minCount`. */
export function consecutiveMetBlocks(
  starts: readonly number[],
  c: Criterion,
  t: EpochMs,
  cap: number,
): number {
  let i = 0;
  while (i < cap && blockMeets(starts, c, t, i)) i++;
  return i;
}

/** True when every block of [t - sustain, t) has at least `minCount` starts. */
export function blocksMeet(starts: readonly number[], c: Criterion, t: EpochMs): boolean {
  const n = blocksNeeded(c);
  return consecutiveMetBlocks(starts, c, t, n) === n;
}

/**
 * `entry(t)`: blocksMeet(t) and the series lasts the full sustained time.
 * The series is the streak of consecutive meeting blocks counted back from t on
 * the same grid, and its start is the oldest start of its oldest block.
 * If block N (just before the window) also meets, the series starts before
 * t - sustain, so it lasts long enough. If it does not, the series starts at the
 * oldest start inside block N-1, which is >= t - sustain, so it lasts long enough
 * only when a start sits exactly at t - sustain.
 */
export function entry(starts: readonly number[], c: Criterion, t: EpochMs): boolean {
  if (!blocksMeet(starts, c, t)) return false;
  if (blockMeets(starts, c, t, blocksNeeded(c))) return true;
  const edge = t - sustainMs(c);
  return countInBlock(starts, edge, edge + 1) > 0;
}

/**
 * Every candidate instant in [lo, hi], ascending and without repeats: b and b + 1
 * for each boundary b = start + k * W with 0 <= k <= blocks + 1. A start only
 * influences blocksMeet and entry up to start + (blocks + 1) * W (block N is read
 * by `entry`), so later boundaries cannot change the result.
 */
export function candidates(
  starts: readonly number[],
  windowMilliseconds: number,
  blocks: number,
  lo: number,
  hi: number,
): number[] {
  if (!(windowMilliseconds > 0) || !Number.isFinite(blocks)) return [];
  const maxK = blocks + 1;
  const found = new Set<number>();
  for (const s of starts) {
    if (s > hi) break;
    for (let k = Math.max(0, Math.ceil((lo - 1 - s) / windowMilliseconds)); k <= maxK; k++) {
      const b = s + k * windowMilliseconds;
      if (b > hi) break;
      if (b >= lo) found.add(b);
      if (b + 1 >= lo && b + 1 <= hi) found.add(b + 1);
    }
  }
  return [...found].sort((a, b) => a - b);
}
