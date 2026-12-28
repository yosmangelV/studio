import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { CLOCK, EpochMs } from '../../../core';
import { MS_PER_SEC } from '../../../core/domain/time';

/** How often the criterion is re-evaluated while the app sits idle. */
export const CRITERION_TICK_MS = 30 * MS_PER_SEC;
/** How often the stopwatch refreshes while a contraction is in progress. */
export const STOPWATCH_TICK_MS = MS_PER_SEC;

/**
 * The shared "now" of the counter screen. It advances every 30 s, when the page becomes
 * visible again, after each user action (`bump`) and every second while a contraction is
 * in progress. Consumers derive their values from it, so nothing recomputes on every read.
 */
@Injectable()
export class CriterionTicker {
  private readonly clock = inject(CLOCK);
  private readonly document = inject(DOCUMENT);

  private readonly nowSignal = signal<EpochMs>(this.clock.now());
  private stopwatchTimer: ReturnType<typeof setInterval> | null = null;

  readonly now = this.nowSignal.asReadonly();

  constructor() {
    const idleTimer = setInterval(() => this.bump(), CRITERION_TICK_MS);
    const onVisibility = (): void => {
      if (this.document.visibilityState === 'visible') this.bump();
    };
    this.document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(idleTimer);
      this.setStopwatch(false);
      this.document.removeEventListener('visibilitychange', onVisibility);
    });
  }

  /** Reads the clock again. Call after every action that changes the session. */
  bump(): void {
    this.nowSignal.set(this.clock.now());
  }

  /** Turns the 1 s tick on while a contraction is in progress, and off otherwise. */
  setStopwatch(active: boolean): void {
    if (active && this.stopwatchTimer === null) {
      this.stopwatchTimer = setInterval(() => this.bump(), STOPWATCH_TICK_MS);
    } else if (!active && this.stopwatchTimer !== null) {
      clearInterval(this.stopwatchTimer);
      this.stopwatchTimer = null;
    }
  }
}
