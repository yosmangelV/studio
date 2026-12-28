import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOCK, LocalStorageSessionStore, SESSION_STORE } from '../../../core';
import { InMemoryStorage } from '../../../core/testing/in-memory-storage';
import { CounterFacade } from './counter.facade';
import { CriterionTicker } from './criterion-ticker';

const START = Date.UTC(2030, 0, 1, 10, 0, 0);
const SECOND = 1000;
const MINUTE = 60 * SECOND;

describe('CounterFacade', () => {
  let now: number;
  let storage: InMemoryStorage;

  beforeEach(() => {
    vi.useFakeTimers();
    now = START;
    storage = new InMemoryStorage();
    TestBed.configureTestingModule({
      providers: [
        CriterionTicker,
        CounterFacade,
        { provide: SESSION_STORE, useValue: new LocalStorageSessionStore(storage) },
        { provide: CLOCK, useValue: { now: () => now } },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  it('starts and ends a contraction with the toggle', () => {
    const facade = TestBed.inject(CounterFacade);

    facade.toggle();
    expect(facade.inProgress()).toBe(true);
    now += 30 * SECOND;
    facade.toggle();

    expect(facade.inProgress()).toBe(false);
    expect(facade.contractions()).toHaveLength(1);
  });

  it('reflects the criterion progress and ignores an undo on an empty session', () => {
    const facade = TestBed.inject(CounterFacade);
    facade.undoLast();

    expect(facade.contractions()).toHaveLength(0);
    expect(facade.progressView().state).toBe('empty');
  });

  it('re-evaluates the criterion on the 30 s tick', () => {
    const facade = TestBed.inject(CounterFacade);
    facade.toggle();
    now += 20 * SECOND;
    facade.toggle();
    expect(facade.stats().countInWindow).toBe(1);

    now += 11 * MINUTE;
    vi.advanceTimersByTime(30 * SECOND);

    expect(facade.stats().countInWindow).toBe(0);
    expect(facade.status().kind).toBe('not-met');
  });

  it('lists the most recent contraction first', () => {
    const facade = TestBed.inject(CounterFacade);
    facade.toggle();
    now += 30 * SECOND;
    facade.toggle();
    now += 3 * MINUTE;
    facade.toggle();

    const items = facade.listItems();
    expect(items.map((i) => i.index)).toEqual(['2', '1']);
    expect(items[0].description).toContain('en curso');
  });
});
