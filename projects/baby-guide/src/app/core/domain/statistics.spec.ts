import { describe, expect, it } from 'vitest';
import { computeStatistics } from './statistics';
import { at, contractionsAt, MIN, SEC, T0 } from './testing/fixtures';

const WINDOW = 10;

describe('computeStatistics', () => {
  it('returns nulls and zero count with no contractions', () => {
    expect(computeStatistics([], WINDOW, at(10))).toEqual({
      lastIntervalMs: null,
      meanIntervalMs: null,
      meanDurationMs: null,
      countInWindow: 0,
    });
  });

  it('with one contraction gives its duration but no interval (never 0)', () => {
    const stats = computeStatistics(contractionsAt(T0, [2 * MIN]), WINDOW, at(5));
    expect(stats).toEqual({
      lastIntervalMs: null,
      meanIntervalMs: null,
      meanDurationMs: 45 * SEC,
      countInWindow: 1,
    });
  });

  it('with two contractions gives exact interval and duration in ms', () => {
    const stats = computeStatistics(contractionsAt(T0, [0, 5 * MIN], 40 * SEC), WINDOW, at(9));
    expect(stats.lastIntervalMs).toBe(5 * MIN);
    expect(stats.meanIntervalMs).toBe(5 * MIN);
    expect(stats.meanDurationMs).toBe(40 * SEC);
    expect(stats.countInWindow).toBe(2);
  });

  it('averages uneven intervals', () => {
    const stats = computeStatistics(contractionsAt(T0, [0, 3 * MIN, 8 * MIN]), WINDOW, at(9));
    expect(stats.lastIntervalMs).toBe(5 * MIN);
    expect(stats.meanIntervalMs).toBe(4 * MIN);
  });

  it('keeps lastIntervalMs outside the window but not the means', () => {
    const stats = computeStatistics(contractionsAt(T0, [0, 5 * MIN]), WINDOW, at(30));
    expect(stats.lastIntervalMs).toBe(5 * MIN);
    expect(stats.meanIntervalMs).toBeNull();
    expect(stats.meanDurationMs).toBeNull();
    expect(stats.countInWindow).toBe(0);
  });

  it('uses a half-open window: a start at now - window counts', () => {
    const contractions = contractionsAt(T0, [0]);
    expect(computeStatistics(contractions, WINDOW, at(10)).countInWindow).toBe(1);
    expect(computeStatistics(contractions, WINDOW, at(10) + 1).countInWindow).toBe(0);
  });

  it('uses a half-open window: a start at now does not count', () => {
    const contractions = contractionsAt(T0, [10 * MIN]);
    expect(computeStatistics(contractions, WINDOW, at(10)).countInWindow).toBe(0);
    expect(computeStatistics(contractions, WINDOW, at(10) + 1).countInWindow).toBe(1);
  });

  it('counts an in-progress contraction in intervals but not in the duration', () => {
    const contractions = contractionsAt(T0, [0, 4 * MIN], 30 * SEC, { lastInProgress: true });
    const stats = computeStatistics(contractions, WINDOW, at(6));
    expect(stats.lastIntervalMs).toBe(4 * MIN);
    expect(stats.meanIntervalMs).toBe(4 * MIN);
    expect(stats.meanDurationMs).toBe(30 * SEC);
    expect(stats.countInWindow).toBe(2);
  });

  it('gives a null duration when the only contraction is in progress', () => {
    const stats = computeStatistics(
      contractionsAt(T0, [0], 0, { lastInProgress: true }),
      WINDOW,
      at(1),
    );
    expect(stats.meanDurationMs).toBeNull();
    expect(stats.countInWindow).toBe(1);
  });

  it('works across midnight with plain epoch ms (case J)', () => {
    const beforeMidnight = Date.UTC(2030, 0, 1, 23, 58, 0);
    const contractions = contractionsAt(beforeMidnight, [0, 4 * MIN], 50 * SEC);
    const stats = computeStatistics(contractions, WINDOW, Date.UTC(2030, 0, 2, 0, 5, 0));
    expect(contractions[1].start).toBe(Date.UTC(2030, 0, 2, 0, 2, 0));
    expect(stats.lastIntervalMs).toBe(4 * MIN);
    expect(stats.meanIntervalMs).toBe(4 * MIN);
    expect(stats.meanDurationMs).toBe(50 * SEC);
    expect(stats.countInWindow).toBe(2);
  });

  it('respects a window size other than 10 minutes', () => {
    const contractions = contractionsAt(T0, [0, 4 * MIN, 8 * MIN, 12 * MIN]);
    const short = computeStatistics(contractions, 5, at(13));
    expect(short.countInWindow).toBe(2);
    expect(short.meanIntervalMs).toBe(4 * MIN);
    const long = computeStatistics(contractions, 30, at(13));
    expect(long.countInWindow).toBe(4);
    expect(long.meanIntervalMs).toBe(4 * MIN);
  });

  it('ignores contractions older than the window in the means', () => {
    const contractions = contractionsAt(T0, [0, 20 * MIN, 25 * MIN], 60 * SEC);
    const stats = computeStatistics(contractions, WINDOW, at(30));
    expect(stats.countInWindow).toBe(2);
    expect(stats.meanIntervalMs).toBe(5 * MIN);
    expect(stats.lastIntervalMs).toBe(5 * MIN);
  });

  it('excludes contractions that start after now from the window', () => {
    const contractions = contractionsAt(T0, [0, 4 * MIN, 20 * MIN]);
    const stats = computeStatistics(contractions, WINDOW, at(6));
    expect(stats.countInWindow).toBe(2);
    expect(stats.meanIntervalMs).toBe(4 * MIN);
    expect(stats.meanDurationMs).toBe(45 * SEC);
  });

  it('summarises a realistic long session in the last window only', () => {
    // Intervals shrink from 10 to 3 minutes over two hours, 50 s each.
    const offsets: number[] = [];
    let t = 0;
    for (let gap = 10; gap >= 3; gap--) {
      for (let i = 0; i < 3; i++) {
        offsets.push(t * MIN);
        t += gap;
      }
    }
    const contractions = contractionsAt(T0, offsets, 50 * SEC);
    const now = T0 + (t - 3) * MIN + 30 * SEC;
    const stats = computeStatistics(contractions, WINDOW, now);
    expect(stats.lastIntervalMs).toBe(3 * MIN);
    expect(stats.meanIntervalMs).toBe(3 * MIN);
    expect(stats.meanDurationMs).toBe(50 * SEC);
    expect(stats.countInWindow).toBe(3);
  });

  it('does not mutate its input', () => {
    const contractions = Object.freeze(
      contractionsAt(T0, [0, 4 * MIN, 8 * MIN]).map((c) => Object.freeze({ ...c })),
    );
    const snapshot = JSON.stringify(contractions);
    expect(() => computeStatistics(contractions, WINDOW, at(9))).not.toThrow();
    expect(JSON.stringify(contractions)).toBe(snapshot);
  });

  it('returns the same result for the same input', () => {
    const contractions = contractionsAt(T0, [0, 4 * MIN]);
    expect(computeStatistics(contractions, WINDOW, at(6))).toEqual(
      computeStatistics(contractions, WINDOW, at(6)),
    );
  });

  it('ignores contractions that start after now for lastIntervalMs', () => {
    const contractions = contractionsAt(T0, [0, 4 * MIN, 20 * MIN]);
    expect(computeStatistics(contractions, WINDOW, at(6)).lastIntervalMs).toBe(4 * MIN);
  });

  it('counts a start exactly at now for lastIntervalMs', () => {
    const contractions = contractionsAt(T0, [0, 4 * MIN]);
    expect(computeStatistics(contractions, WINDOW, at(4)).lastIntervalMs).toBe(4 * MIN);
    expect(computeStatistics(contractions, WINDOW, at(4) - 1).lastIntervalMs).toBeNull();
  });
});
