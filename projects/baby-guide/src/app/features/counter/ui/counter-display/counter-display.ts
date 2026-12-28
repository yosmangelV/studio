import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ContractionStats, formatDuration } from '../../../../core';
import type { LastAction } from '../../data-access/counter.facade';

interface StatView {
  readonly testId: string;
  readonly label: string;
  readonly value: string;
}

const ANNOUNCEMENTS: Record<LastAction['kind'], (remaining: number) => string> = {
  started: () => 'Contracción iniciada',
  ended: () => 'Contracción terminada',
  undone: (remaining) =>
    remaining === 0
      ? 'Última contracción eliminada. No quedan contracciones'
      : `Última contracción eliminada. Quedan ${remaining}`,
};

/** Presentational: the stopwatch, the contraction count and the statistics. */
@Component({
  selector: 'app-counter-display',
  templateUrl: './counter-display.html',
  styleUrl: './counter-display.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CounterDisplay {
  readonly inProgress = input.required<boolean>();
  readonly elapsedMs = input.required<number>();
  readonly count = input.required<number>();
  readonly lastAction = input.required<LastAction | null>();
  readonly stats = input.required<ContractionStats>();

  protected readonly elapsed = computed(() => formatDuration(this.elapsedMs()));
  /** Read out by a separate live region: the stopwatch itself changes every second. */
  protected readonly announcement = computed(() => {
    const action = this.lastAction();
    if (!action) return '';
    const text = ANNOUNCEMENTS[action.kind](action.remaining);
    // A repeated message would not be read again: alternate an invisible space so the text changes.
    return action.seq % 2 === 0 ? `${text}\u00A0` : text;
  });
  protected readonly statViews = computed<readonly StatView[]>(() => {
    const { lastIntervalMs, meanIntervalMs, meanDurationMs } = this.stats();
    return [
      {
        testId: 'stat-last-interval',
        label: 'Último intervalo',
        value: formatDuration(lastIntervalMs),
      },
      {
        testId: 'stat-mean-interval',
        label: 'Intervalo medio',
        value: formatDuration(meanIntervalMs),
      },
      {
        testId: 'stat-mean-duration',
        label: 'Duración media',
        value: formatDuration(meanDurationMs),
      },
    ];
  });
}
