import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type { StripedListItem } from 'design-system';
import {
  CLOCK,
  CRITERION_PRESETS,
  Contraction,
  Criterion,
  CriterionStatus,
  EMPTY_DURATION,
  EpochMs,
  SESSION_STORE,
  Session,
  SessionResult,
  computeStatistics,
  createSession,
  describeCriterionProgress,
  endContraction,
  evaluateCriterion,
  formatClock,
  formatDuration,
  newId,
  recordAlert,
  startContraction,
  undoLast,
} from '../../../core';
import { CriterionTicker } from './criterion-ticker';

export interface LastAction {
  readonly kind: 'started' | 'ended' | 'undone';
  /** Contractions left in the session after the action. */
  readonly remaining: number;
  /** Increases on every action, so a repeated kind is still a new event. */
  readonly seq: number;
}

export type StorageNotice = 'recovered' | 'unavailable' | 'save-failed';

const IN_PROGRESS_LABEL = 'en curso';

/** State and actions of the counter screen. Provided by the page, so each page owns one. */
@Injectable()
export class CounterFacade {
  private readonly store = inject(SESSION_STORE);
  private readonly clock = inject(CLOCK);
  private readonly ticker = inject(CriterionTicker);

  private readonly sessionState = signal<Session>(createSession(newId()));
  private readonly noticeState = signal<StorageNotice | null>(null);

  private readonly lastActionState = signal<LastAction | null>(null);
  private seq = 0;

  readonly session = this.sessionState.asReadonly();
  readonly lastAction = this.lastActionState.asReadonly();
  readonly storageNotice = this.noticeState.asReadonly();
  /** Provisional preset until the settings screen (T-10) exists. */
  readonly criterion = signal<Criterion>(CRITERION_PRESETS.DEFAULT).asReadonly();

  readonly contractions = computed(() => this.sessionState().contractions);
  readonly inProgress = computed(() => this.contractions().at(-1)?.end === null);
  readonly elapsedMs = computed(() => {
    const last = this.contractions().at(-1);
    return last?.end === null ? Math.max(0, this.ticker.now() - last.start) : 0;
  });

  readonly stats = computed(() =>
    computeStatistics(this.contractions(), this.criterion().windowMin, this.ticker.now()),
  );
  readonly status = computed<CriterionStatus>(() =>
    evaluateCriterion(this.contractions(), this.criterion(), this.ticker.now()),
  );
  readonly progressView = computed(() =>
    describeCriterionProgress(this.status(), this.criterion()),
  );
  readonly listItems = computed<StripedListItem[]>(() => toListItems(this.contractions()));

  constructor() {
    this.restore();
    effect(() => this.ticker.setStopwatch(this.inProgress()));
  }

  /** Starts a contraction, or ends the one in progress. */
  toggle(): void {
    const now = this.clock.now();
    const ending = this.inProgress();
    this.apply(
      ending
        ? endContraction(this.sessionState(), now)
        : startContraction(this.sessionState(), newId(), now),
      ending ? 'ended' : 'started',
    );
  }

  /** Saves that the alert was shown for the criterion met since `since`. */
  recordAlert(since: EpochMs): void {
    const current = this.sessionState();
    const next = recordAlert(current, { kind: 'met', since });
    if (next === current) return;
    this.sessionState.set(next);
    this.persist(next);
  }

  /** Removes the most recent contraction, in progress or finished. */
  undoLast(): void {
    this.apply(undoLast(this.sessionState()), 'undone');
  }

  private restore(): void {
    const loaded = this.store.load();
    if (loaded.kind === 'loaded') {
      this.sessionState.set(loaded.session);
      return;
    }
    if (loaded.kind === 'recovered') {
      // Save the fresh session at once so the warning is not repeated on every start.
      this.noticeState.set('recovered');
      this.persist(this.sessionState());
    }
  }

  private apply(result: SessionResult, kind: LastAction['kind']): void {
    // The reducer errors cannot happen from the UI (the button is the only entry point); ignore them.
    if (result.ok) {
      this.sessionState.set(result.session);
      this.lastActionState.set({
        kind,
        remaining: result.session.contractions.length,
        seq: ++this.seq,
      });
      this.persist(result.session);
    }
    this.ticker.bump();
  }

  private persist(session: Session): void {
    const saved = this.store.save(session);
    if (!saved.ok) {
      this.noticeState.set(saved.error === 'unavailable' ? 'unavailable' : 'save-failed');
    } else if (this.noticeState() !== 'recovered') {
      this.noticeState.set(null);
    }
  }
}

function toListItems(contractions: readonly Contraction[]): StripedListItem[] {
  return contractions
    .map((c, i): StripedListItem => {
      const previous = contractions[i - 1];
      const duration = c.end === null ? IN_PROGRESS_LABEL : formatDuration(c.end - c.start);
      const interval = previous ? formatDuration(c.start - previous.start) : EMPTY_DURATION;
      return {
        index: String(i + 1),
        name: formatClock(c.start),
        description: `Contracción ${i + 1}. Duración ${duration}. Intervalo ${interval}`,
      };
    })
    .reverse();
}
