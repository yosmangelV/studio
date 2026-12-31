import { Criterion, CriterionStatus } from './domain/types';
import { formatClock } from './format/duration';

export type CriterionProgressState = 'empty' | 'building' | 'window-full' | 'met';

export interface CriterionProgressView {
  readonly state: CriterionProgressState;
  readonly blocksLine: string;
  readonly hintLine: string | null;
  /** One flag per block, oldest first: the latest `blocksMet` are true (most recent on the right). */
  readonly segments: readonly boolean[];
}

/** Maps the domain status to what the progress component renders. Pure and timezone-aware. */
export function describeCriterionProgress(
  status: CriterionStatus,
  criterion: Criterion,
  timeZone?: string,
): CriterionProgressView {
  if (status.kind === 'met') {
    const total = Math.max(0, Math.floor(criterion.sustainMin / criterion.windowMin));
    return {
      state: 'met',
      blocksLine: `Criterio cumplido desde ${formatClock(status.since, timeZone)}`,
      hintLine: null,
      segments: Array.from({ length: total }, () => true),
    };
  }

  const { blocksMet, blocksNeeded } = status;
  const blocksLine =
    `${blocksMet} de ${blocksNeeded} bloques de ${criterion.windowMin} min ` +
    `con ${criterion.minCount} o más contracciones`;
  const segments = Array.from({ length: blocksNeeded }, (_, i) => i >= blocksNeeded - blocksMet);

  if (blocksMet === 0) return { state: 'empty', blocksLine, hintLine: null, segments };
  if (blocksNeeded > 0 && blocksMet >= blocksNeeded) {
    return {
      state: 'window-full',
      blocksLine,
      hintLine: `La ventana cumple, pero la serie aún no dura ${criterion.sustainMin} min seguidos`,
      segments,
    };
  }
  return { state: 'building', blocksLine, hintLine: null, segments };
}
