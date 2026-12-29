import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import {
  ALERT_VIBRATION_PATTERN,
  EpochMs,
  HAPTICS,
  evaluateCriterion,
  firstMetBetween,
} from '../../../core';
import { CounterFacade } from './counter.facade';
import { CriterionTicker } from './criterion-ticker';

export interface PendingAlert {
  readonly since: EpochMs;
}

/**
 * Decides when the "time to go" card must be shown. One alert per session, as in the domain
 * (`recordAlert` keeps the first instant). The check runs on every tick, so it also covers a
 * criterion met while the app was closed (the first evaluation scans the whole session) and a met state
 * shorter than a tick (`firstMetBetween` over the last interval).
 *
 * Flow: `pendingAlert` is set, the card renders and calls `confirmShown()`, which vibrates once
 * and records the alert; `dismiss()` clears it. Only after the card is on screen is the alert
 * saved, so a crash before that shows it again at the next start instead of losing it.
 */
@Injectable()
export class AlertWatcher {
  private readonly facade = inject(CounterFacade);
  private readonly ticker = inject(CriterionTicker);
  private readonly haptics = inject(HAPTICS);

  private readonly pending = signal<PendingAlert | null>(null);
  readonly pendingAlert = this.pending.asReadonly();

  private lastEvaluatedAt: EpochMs | null = null;
  private confirmed = false;

  constructor() {
    effect(() => {
      const now = this.ticker.now();
      const status = this.facade.status();
      untracked(() => this.check(now, status));
    });
  }

  /** Called by the page once the card is visible. */
  confirmShown(): void {
    const alert = this.pending();
    if (!alert || this.confirmed) return;
    this.confirmed = true;
    this.haptics.vibrate(ALERT_VIBRATION_PATTERN);
    this.facade.recordAlert(alert.since);
  }

  dismiss(): void {
    this.pending.set(null);
    this.confirmed = false;
  }

  private check(now: EpochMs, status: ReturnType<CounterFacade['status']>): void {
    const previous = this.lastEvaluatedAt;
    this.lastEvaluatedAt = now;
    if (this.pending() !== null || this.facade.session().alertShownAt !== null) return;

    const contractions = this.facade.contractions();
    // First evaluation after opening: nothing is known about the time the app was closed,
    // so look back over the whole session.
    const from = previous ?? contractions[0]?.start ?? now;
    const criterion = this.facade.criterion();
    if (status.kind === 'met') {
      this.pending.set({ since: status.since });
      return;
    }
    // SPEC rule 6: evaluate at the first met instant and take `since` from that status.
    const firstMet = firstMetBetween(contractions, criterion, from, now);
    if (firstMet === null) return;
    const atFirstMet = evaluateCriterion(contractions, criterion, firstMet);
    if (atFirstMet.kind === 'met') this.pending.set({ since: atFirstMet.since });
  }
}
