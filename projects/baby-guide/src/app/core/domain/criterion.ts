import {
  blocksMeet,
  blocksNeeded,
  candidates,
  consecutiveMetBlocks,
  entry,
  isEvaluable,
  windowMs,
} from './criterion-grid';
import { Contraction, Criterion, CriterionStatus, EpochMs } from './types';

/*
 * The rule is defined in projects/baby-guide/SPEC.md ("Regla del criterio").
 * Both functions are pure and assume `criterion` already passed validateCriterion
 * (integers, sustainMin a multiple of windowMin). As defense in depth, a criterion
 * that is not structurally evaluable (see `isEvaluable`) gives `not-met` with
 * `blocksMet: 0, blocksNeeded: 0` from `evaluateCriterion` and `null` from
 * `firstMetBetween`, and never loops. Contractions are read only by
 * `start`, so one in progress counts like a finished one.
 *
 * Cost: a block count is O(log n). Evaluating one instant costs O(N log n) with
 * N = sustainMin / windowMin. `evaluateCriterion` walks back only while the
 * blocks keep meeting, in chunks of one sustain period, so a short run does not
 * pay for the whole session.
 */

const sortedStarts = (contractions: readonly Contraction[]): number[] =>
  contractions.map((c) => c.start).sort((a, b) => a - b);

/**
 * Evaluates the criterion at `now`. `met` carries `since`, the first millisecond
 * of the run of instants where the blocks keep meeting and the series has lasted
 * the full sustained time. Otherwise `not-met` reports how many of the most
 * recent blocks meet the minimum (capped at the blocks needed).
 */
export function evaluateCriterion(
  contractions: readonly Contraction[],
  criterion: Criterion,
  now: EpochMs,
): CriterionStatus {
  return evaluateSorted(sortedStarts(contractions), criterion, now);
}

function evaluateSorted(
  starts: readonly number[],
  criterion: Criterion,
  now: EpochMs,
): CriterionStatus {
  if (!isEvaluable(criterion)) return { kind: 'not-met', blocksMet: 0, blocksNeeded: 0 };
  const needed = blocksNeeded(criterion);
  const notMet = (): CriterionStatus => ({
    kind: 'not-met',
    blocksMet: consecutiveMetBlocks(starts, criterion, now, needed),
    blocksNeeded: needed,
  });
  if (starts.length === 0 || !blocksMeet(starts, criterion, now)) return notMet();

  const first = starts[0];
  const chunk = needed * windowMs(criterion);
  let since: EpochMs | null = entry(starts, criterion, now) ? now : null;
  let hi = now - 1;
  while (hi >= first) {
    const lo = Math.max(first, hi - chunk);
    const instants = candidates(starts, windowMs(criterion), needed, lo, hi);
    for (let i = instants.length - 1; i >= 0; i--) {
      const t = instants[i];
      if (!blocksMeet(starts, criterion, t))
        return since === null ? notMet() : { kind: 'met', since };
      if (entry(starts, criterion, t)) since = t;
    }
    hi = lo - 1;
  }
  return since === null ? notMet() : { kind: 'met', since };
}

/**
 * First instant in (from, to] where the criterion is met, or null. Checks
 * `from + 1`, every candidate boundary instant (b and b + 1) in range, and `to`,
 * so a met state shorter than a tick is not missed. `from >= to` gives null.
 */
export function firstMetBetween(
  contractions: readonly Contraction[],
  criterion: Criterion,
  from: EpochMs,
  to: EpochMs,
): EpochMs | null {
  if (from >= to || !isEvaluable(criterion)) return null;
  const starts = sortedStarts(contractions);
  const instants = new Set([
    from + 1,
    ...candidates(starts, windowMs(criterion), blocksNeeded(criterion), from + 1, to),
    to,
  ]);
  for (const t of [...instants].sort((a, b) => a - b)) {
    if (evaluateSorted(starts, criterion, t).kind === 'met') return t;
  }
  return null;
}
