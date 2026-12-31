import { describe, expect, it } from 'vitest';
import { evaluateCriterion, firstMetBetween } from './criterion';
import { CRITERION_PRESETS } from './criterion-presets';
import { createSession, recordAlert } from './session';
import { at, contractionsAt, MIN, SEC, T0 } from './testing/fixtures';
import { Contraction, Criterion } from './types';

const DEFAULT = CRITERION_PRESETS.DEFAULT;
const NOT_MET_ZERO = { kind: 'not-met', blocksMet: 0, blocksNeeded: 12 };

/** Contractions starting every `everyMin` minutes from `from` to `to` (inclusive), in minutes after `t0`. */
function every(everyMin: number, from: number, to: number, t0 = T0): Contraction[] {
  const offsets: number[] = [];
  for (let m = from; m <= to; m += everyMin) offsets.push(m * MIN);
  return contractionsAt(t0, offsets);
}

/** The classic series: 2 per 10 min at minutes 0, 5, ..., 115. */
const series = (t0 = T0): Contraction[] => every(5, 0, 115, t0);

describe('evaluateCriterion cases A to N', () => {
  it('A: no contractions is not met with 0 blocks', () => {
    expect(evaluateCriterion([], DEFAULT, at(120))).toEqual(NOT_MET_ZERO);
  });

  it('B: 119 minutes of 2 per 10 min is not met', () => {
    expect(evaluateCriterion(series(), DEFAULT, at(119)).kind).toBe('not-met');
  });

  it('C: 120 minutes of 2 per 10 min is met', () => {
    expect(evaluateCriterion(series(), DEFAULT, at(120))).toEqual({ kind: 'met', since: at(120) });
  });

  it('D: 3 per 10 min for 130 minutes is met', () => {
    const offsets = Array.from({ length: 13 }, (_, j) => [j * 10, j * 10 + 3, j * 10 + 6]).flat();
    const contractions = contractionsAt(
      T0,
      offsets.map((m) => m * MIN),
    );
    const status = evaluateCriterion(contractions, DEFAULT, at(130));
    expect(status.kind).toBe('met');
  });

  it('E: a block with a single contraction breaks the run', () => {
    const gap = series().filter((c) => c.start !== at(55));
    expect(evaluateCriterion(gap, DEFAULT, at(120))).toEqual({
      kind: 'not-met',
      blocksMet: 6,
      blocksNeeded: 12,
    });
  });

  it('F: met at C, then 25 minutes without contractions is not met; the alert instant stays', () => {
    const contractions = series();
    const metAt = evaluateCriterion(contractions, DEFAULT, at(120));
    expect(evaluateCriterion(contractions, DEFAULT, at(145)).kind).toBe('not-met');
    const session = recordAlert({ ...createSession('s1'), contractions }, metAt);
    expect(session.alertShownAt).toBe(at(120));
  });

  it('G: criterion 2/10/60 with 2 per 10 min is met at 60 minutes', () => {
    const preterm = CRITERION_PRESETS.PRETERM;
    expect(evaluateCriterion(every(5, 0, 55), preterm, at(60))).toEqual({
      kind: 'met',
      since: at(60),
    });
    expect(evaluateCriterion(every(5, 0, 55), preterm, at(59)).kind).toBe('not-met');
  });

  it('H: a contraction still in progress counts', () => {
    const contractions = contractionsAt(
      T0,
      series().map((c) => c.start - T0),
      45 * SEC,
      { lastInProgress: true },
    );
    expect(contractions.at(-1)?.end).toBeNull();
    expect(evaluateCriterion(contractions, DEFAULT, at(120)).kind).toBe('met');
  });

  it('I: a start exactly on a block boundary counts in the later block', () => {
    const tenMin: Criterion = { minCount: 2, windowMin: 10, sustainMin: 10 };
    const onBoundary = contractionsAt(T0, [10 * MIN, 15 * MIN]);
    expect(evaluateCriterion(onBoundary, tenMin, at(20)).kind).toBe('met');
    const justBefore = contractionsAt(T0, [5 * MIN, 10 * MIN]);
    expect(evaluateCriterion(justBefore, tenMin, at(20))).toEqual({
      kind: 'not-met',
      blocksMet: 0,
      blocksNeeded: 1,
    });
  });

  it('J: a series crossing midnight gives the same result as C (epoch ms only)', () => {
    const t0 = Date.UTC(2030, 0, 1, 22, 30, 0);
    const midnightEnd = Date.UTC(2030, 0, 2, 0, 30, 0);
    expect(evaluateCriterion(series(t0), DEFAULT, midnightEnd)).toEqual({
      kind: 'met',
      since: midnightEnd,
    });
    expect(evaluateCriterion(series(t0), DEFAULT, midnightEnd - 1 * MIN).kind).toBe('not-met');
  });

  describe('K: a met state shorter than the tick', () => {
    const offsets = [0, 4 * MIN];
    for (let k = 1; k <= 11; k++) offsets.push(10 * k * MIN + SEC, (10 * k + 4) * MIN + SEC);
    const contractions = contractionsAt(T0, offsets);

    it('is not met at the 120:10 and 120:40 ticks', () => {
      expect(evaluateCriterion(contractions, DEFAULT, at(120, 10)).kind).toBe('not-met');
      expect(evaluateCriterion(contractions, DEFAULT, at(120, 40)).kind).toBe('not-met');
    });

    it('is found between ticks, so the alert fires at the 120:10 tick', () => {
      expect(firstMetBetween(contractions, DEFAULT, at(119, 40), at(120, 10))).toBe(at(120));
    });
  });

  it('L: an isolated contraction before the series does not belong to it', () => {
    const contractions = [...contractionsAt(T0, [-30 * MIN]), ...series()].map((c, i) => ({
      ...c,
      id: `x${i}`,
    }));
    expect(evaluateCriterion(contractions, DEFAULT, at(119)).kind).toBe('not-met');
  });

  it('M: every 5 min up to 120:00 is met at 120:01 with since at 120:00', () => {
    const contractions = every(5, 0, 120);
    expect(evaluateCriterion(contractions, DEFAULT, at(120, 1))).toEqual({
      kind: 'met',
      since: at(120),
    });
  });

  describe('N: criterion 2/10/10 around a start at 21:00', () => {
    const tenMin: Criterion = { minCount: 2, windowMin: 10, sustainMin: 10 };
    const contractions = contractionsAt(
      T0,
      [0, 5, 10, 15, 21].map((m) => m * MIN),
    );

    it('is not met at 21:00 because the start at that instant does not count yet', () => {
      expect(evaluateCriterion(contractions, tenMin, at(21)).kind).toBe('not-met');
    });

    it('first becomes met one millisecond later', () => {
      expect(firstMetBetween(contractions, tenMin, at(20, 45), at(21, 15))).toBe(at(21) + 1);
      expect(evaluateCriterion(contractions, tenMin, at(21, 15))).toEqual({
        kind: 'met',
        since: at(21) + 1,
      });
    });
  });
});

describe('firstMetBetween', () => {
  it('returns null when from is not before to', () => {
    expect(firstMetBetween(series(), DEFAULT, at(120), at(120))).toBeNull();
    expect(firstMetBetween(series(), DEFAULT, at(121), at(120))).toBeNull();
  });

  it('returns from + 1 when the criterion already holds at the start of the interval', () => {
    expect(firstMetBetween(every(5, 0, 130), DEFAULT, at(125), at(126))).toBe(at(125) + 1);
  });

  it('returns null when it is never met', () => {
    expect(firstMetBetween(series(), DEFAULT, at(0), at(100))).toBeNull();
  });
});

/** Deterministic PRNG (mulberry32). */
function prng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('oracle against a millisecond sweep', () => {
  const criteria: Criterion[] = [
    { minCount: 1, windowMin: 1, sustainMin: 3 },
    { minCount: 2, windowMin: 1, sustainMin: 2 },
    { minCount: 2, windowMin: 2, sustainMin: 4 },
  ];

  it.each(criteria)('matches a ms-by-ms sweep around block boundaries (%o)', (criterion) => {
    const random = prng(criterion.minCount * 100 + criterion.sustainMin);
    const offsets = Array.from({ length: 14 }, () => Math.floor(random() * 9 * MIN)).sort(
      (a, b) => a - b,
    );
    const contractions = contractionsAt(T0, [...new Set(offsets)]);
    const W = criterion.windowMin * MIN;
    const boundaries = contractions.slice(0, 8).map((c) => c.start + 2 * W);

    let found = 0;
    for (const b of boundaries) {
      const from = b - 2 * SEC;
      const to = b + 2 * SEC;
      let expected: number | null = null;
      for (let t = from + 1; t <= to; t++) {
        if (evaluateCriterion(contractions, criterion, t).kind === 'met') {
          expected = t;
          break;
        }
      }
      expect(firstMetBetween(contractions, criterion, from, to)).toBe(expected);
      if (expected !== null) found++;
    }
    expect(found).toBeGreaterThan(0);
  });

  it('since is the first instant of its run', () => {
    const random = prng(7);
    const offsets = Array.from({ length: 30 }, () => Math.floor(random() * 12 * MIN)).sort(
      (a, b) => a - b,
    );
    const contractions = contractionsAt(T0, [...new Set(offsets)]);
    const criterion = criteria[0];
    let metCount = 0;
    for (let now = at(2); now < at(14); now += 7 * SEC + 13) {
      const status = evaluateCriterion(contractions, criterion, now);
      if (status.kind !== 'met') continue;
      metCount++;
      expect(status.since).toBeLessThanOrEqual(now);
      expect(evaluateCriterion(contractions, criterion, status.since)).toEqual(status);
      expect(evaluateCriterion(contractions, criterion, status.since - 1).kind).toBe('not-met');
    }
    expect(metCount).toBeGreaterThan(0);
  });
});

describe('malformed criteria', () => {
  const bad: Criterion[] = [
    { minCount: 2, windowMin: 0, sustainMin: 120 },
    { minCount: 2, windowMin: -10, sustainMin: 120 },
    { minCount: 2, windowMin: NaN, sustainMin: 120 },
    { minCount: 2, windowMin: 10, sustainMin: NaN },
    { minCount: 0, windowMin: 10, sustainMin: 120 },
    { minCount: 2, windowMin: 7, sustainMin: 120 },
    { minCount: 2, windowMin: 1, sustainMin: 1e9 },
  ];

  it.each(bad)('terminates with not-met and null for %o', (criterion) => {
    expect(evaluateCriterion(series(), criterion, at(120))).toEqual({
      kind: 'not-met',
      blocksMet: 0,
      blocksNeeded: 0,
    });
    expect(firstMetBetween(series(), criterion, at(100), at(130))).toBeNull();
  });
});

describe('old sessions', () => {
  it('finds nothing in a 2-day interval over a session that ended long ago, quickly', () => {
    const began = performance.now();
    const result = firstMetBetween(series(), DEFAULT, at(500), at(500) + 2 * 24 * 60 * MIN);
    expect(result).toBeNull();
    expect(performance.now() - began).toBeLessThan(2_000);
  });

  it('still finds the met state when a 2-day interval starts before it', () => {
    expect(firstMetBetween(series(), DEFAULT, T0 - MIN, at(120) + 2 * 24 * 60 * MIN)).toBe(at(120));
  });
});

describe('volume', () => {
  it('evaluates 1000 contractions over 24 hours quickly', () => {
    const step = (24 * 60 * MIN) / 1000;
    const contractions = contractionsAt(
      T0,
      Array.from({ length: 1000 }, (_, i) => Math.round(i * step)),
    );
    const now = T0 + 24 * 60 * MIN;
    const began = performance.now();
    const status = evaluateCriterion(contractions, DEFAULT, now);
    firstMetBetween(contractions, DEFAULT, now - 30 * SEC, now);
    expect(status.kind).toBe('met');
    expect(performance.now() - began).toBeLessThan(5_000);
  });
});

describe('additional behaviour', () => {
  it('H: firstMetBetween also counts a contraction still in progress in the last block', () => {
    const contractions = contractionsAt(
      T0,
      series().map((c) => c.start - T0),
      45 * SEC,
      { lastInProgress: true },
    );
    expect(firstMetBetween(contractions, DEFAULT, at(119, 40), at(120, 10))).toBe(at(120));
  });

  it('works with the PRETERM preset (2/10/60) and reports progress in blocks of 6', () => {
    const preterm = CRITERION_PRESETS.PRETERM;
    expect(evaluateCriterion(every(5, 0, 55), preterm, at(60))).toEqual({
      kind: 'met',
      since: at(60),
    });
    expect(evaluateCriterion(every(5, 0, 30), preterm, at(35))).toEqual({
      kind: 'not-met',
      blocksMet: 3,
      blocksNeeded: 6,
    });
  });

  it('with the DEFAULT preset the same 60 minutes are not enough', () => {
    expect(evaluateCriterion(every(5, 0, 55), DEFAULT, at(60)).kind).toBe('not-met');
  });

  it('after a gap the state is not met, and a later run gets a new since', () => {
    const first = series();
    const second = every(5, 200, 330).map((c, i) => ({ ...c, id: `n${i}` }));
    const contractions = [...first, ...second];
    expect(evaluateCriterion(contractions, DEFAULT, at(120))).toEqual({
      kind: 'met',
      since: at(120),
    });
    expect(evaluateCriterion(contractions, DEFAULT, at(145)).kind).toBe('not-met');
    expect(evaluateCriterion(contractions, DEFAULT, at(319)).kind).toBe('not-met');
    expect(evaluateCriterion(contractions, DEFAULT, at(320))).toEqual({
      kind: 'met',
      since: at(320),
    });
    expect(evaluateCriterion(contractions, DEFAULT, at(330))).toEqual({
      kind: 'met',
      since: at(320),
    });
    expect(firstMetBetween(contractions, DEFAULT, at(300), at(330))).toBe(at(320));
  });

  it('does not mutate its input and does not depend on input order', () => {
    const contractions = Object.freeze(series().map((c) => Object.freeze({ ...c })));
    const snapshot = JSON.stringify(contractions);
    const status = evaluateCriterion(contractions, DEFAULT, at(120));
    firstMetBetween(contractions, DEFAULT, at(119, 40), at(120, 10));
    expect(JSON.stringify(contractions)).toBe(snapshot);
    expect(evaluateCriterion([...contractions].reverse(), DEFAULT, at(120))).toEqual(status);
  });

  it('is deterministic: the same input gives the same result', () => {
    const contractions = series();
    expect(evaluateCriterion(contractions, DEFAULT, at(125))).toEqual(
      evaluateCriterion(contractions, DEFAULT, at(125)),
    );
  });
});

describe('performance (one 30 s tick)', () => {
  const HOUR = 60 * MIN;

  function measure(label: string, calls: number, fn: () => void): number {
    fn();
    const began = performance.now();
    for (let i = 0; i < calls; i++) fn();
    const perCall = (performance.now() - began) / calls;
    return perCall;
  }

  it('default 2/10/120, 8 h run every 3 min', () => {
    const contractions = contractionsAt(
      T0,
      Array.from({ length: 160 }, (_, i) => i * 3 * MIN),
    );
    const now = T0 + 8 * HOUR;
    expect(evaluateCriterion(contractions, DEFAULT, now).kind).toBe('met');
    const evaluate = measure('default evaluateCriterion at the end', 50, () =>
      evaluateCriterion(contractions, DEFAULT, now),
    );
    const between = measure('default firstMetBetween over 30 s', 50, () =>
      firstMetBetween(contractions, DEFAULT, now - 30 * SEC, now),
    );
    expect(evaluate).toBeLessThan(25);
    expect(between).toBeLessThan(25);
  });

  it('worst case within limits 1/1/240, 8 h run every 30 s', () => {
    const worst: Criterion = { minCount: 1, windowMin: 1, sustainMin: 240 };
    const contractions = contractionsAt(
      T0,
      Array.from({ length: 960 }, (_, i) => i * 30 * SEC),
    );
    const now = T0 + 8 * HOUR;
    expect(evaluateCriterion(contractions, worst, now).kind).toBe('met');
    const evaluate = measure('worst evaluateCriterion at the end', 20, () =>
      evaluateCriterion(contractions, worst, now),
    );
    const between = measure('worst firstMetBetween over 30 s', 20, () =>
      firstMetBetween(contractions, worst, now - 30 * SEC, now),
    );
    // Loose bound: measured about 47 ms on a laptop, so roughly 190 ms on a phone (see report).
    expect(evaluate).toBeLessThan(1000);
    expect(between).toBeLessThan(1000);
  });

  it('worst case with uneven starts 1/1/240 (no recount per candidate)', () => {
    const worst: Criterion = { minCount: 1, windowMin: 1, sustainMin: 240 };
    // Small offsets between starts multiply the distinct candidate instants.
    const contractions = contractionsAt(
      T0,
      Array.from({ length: 960 }, (_, i) => i * 30 * SEC + ((i * 997) % 5000)),
      SEC,
    );
    const now = T0 + 8 * HOUR;
    expect(evaluateCriterion(contractions, worst, now)).toEqual({ kind: 'met', since: T0 + 4 * HOUR });
    const evaluate = measure('uneven evaluateCriterion at the end', 5, () =>
      evaluateCriterion(contractions, worst, now),
    );
    const between = measure('uneven firstMetBetween over 30 s', 5, () =>
      firstMetBetween(contractions, worst, now - 30 * SEC, now),
    );
    const whole = measure('uneven firstMetBetween over the whole session', 5, () =>
      firstMetBetween(contractions, worst, T0, now),
    );
    // Measured about 50 ms each on a laptop (it took seconds before the sweep).
    expect(evaluate).toBeLessThan(1000);
    expect(between).toBeLessThan(1000);
    expect(whole).toBeLessThan(1000);
  });
});
