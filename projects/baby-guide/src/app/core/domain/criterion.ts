import { blocksMeet, blocksNeeded, consecutiveMetBlocks, isEvaluable } from './criterion-grid';
import { sweep } from './criterion-sweep';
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
 * Cost: both run one sweep over the block events (see criterion-sweep.ts),
 * O(E log E) with E = n * (N + 2) and N = sustainMin / windowMin. When the
 * blocks do not meet at `now`, `evaluateCriterion` answers in O(N log n)
 * without sweeping.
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

  let since: EpochMs | null = null;
  sweep(starts, criterion, now, [now], (t, runSince) => {
    if (t === now) since = runSince;
    return false;
  });
  return since === null ? notMet() : { kind: 'met', since };
}

/**
 * First instant in (from, to] where the criterion is met, or null. Visits
 * `from + 1`, every instant in range where the state can change, and `to`, so
 * a met state shorter than a tick is not missed. `from >= to` gives null.
 */
export function firstMetBetween(
  contractions: readonly Contraction[],
  criterion: Criterion,
  from: EpochMs,
  to: EpochMs,
): EpochMs | null {
  if (from >= to || !isEvaluable(criterion)) return null;
  let found: EpochMs | null = null;
  sweep(sortedStarts(contractions), criterion, to, [from + 1, to], (t, since) => {
    if (t > from && since !== null) {
      found = t;
      return true;
    }
    return false;
  });
  return found;
}
