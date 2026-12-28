import { TestBed } from '@angular/core/testing';
import { render, screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOCK, LocalStorageSessionStore, SESSION_STORE, Session, formatClock } from '../../core';
import { contractionsAt, MIN, T0 } from '../../core/domain/testing/fixtures';
import { SESSION_STORAGE_KEY } from '../../core/session-schema';
import { InMemoryStorage } from '../../core/testing/in-memory-storage';
import { CounterPage } from './counter-page';

const SECOND = 1000;

describe('CounterPage user journeys', () => {
  let now: number;
  let storage: InMemoryStorage;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    now = T0;
    storage = new InMemoryStorage();
  });
  afterEach(() => vi.useRealTimers());

  async function open() {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await render(CounterPage, {
      providers: [
        { provide: SESSION_STORE, useValue: new LocalStorageSessionStore(storage) },
        { provide: CLOCK, useValue: { now: () => now } },
      ],
    });
    return user;
  }

  const toggle = () => within(screen.getByTestId('counter-toggle')).getByRole('button');

  function seed(session: Session): void {
    new LocalStorageSessionStore(storage).save(session);
  }

  const seriesSession = (): Session => ({
    id: 'seed',
    alertShownAt: null,
    contractions: contractionsAt(
      T0,
      Array.from({ length: 24 }, (_, i) => i * 5 * MIN),
    ),
  });

  it('records two contractions and shows the exact interval and mean duration', async () => {
    const user = await open();

    await user.click(toggle());
    now += 40 * SECOND;
    await user.click(toggle());
    now += 4 * MIN;
    await user.click(toggle());
    now += 50 * SECOND;
    await user.click(toggle());

    expect(screen.getByTestId('counter-count')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-last-interval')).toHaveTextContent('4:40');
    expect(screen.getByTestId('stat-mean-duration')).toHaveTextContent('0:45');
    expect(toggle()).toHaveTextContent('Empieza contracción');
  });

  it('keeps a contraction in progress after a reload and lets the user end it', async () => {
    const first = await open();
    await first.click(toggle());
    now += 20 * SECOND;
    TestBed.resetTestingModule();

    const user = await open();

    expect(toggle()).toHaveTextContent('Termina contracción');
    expect(screen.getByTestId('counter-count')).toHaveTextContent('1');
    await user.click(toggle());
    expect(toggle()).toHaveTextContent('Empieza contracción');
    expect(screen.getByTestId('stat-mean-duration')).toHaveTextContent('0:20');
  });

  it('undoes a contraction in progress and offers to start again', async () => {
    const user = await open();
    await user.click(toggle());

    await user.click(within(screen.getByTestId('undo-last')).getByRole('button'));

    expect(toggle()).toHaveTextContent('Empieza contracción');
    expect(screen.getByTestId('counter-count')).toHaveTextContent('0');
  });

  it('shows the unreadable-data notice once, not on the next start', async () => {
    storage.data.set(SESSION_STORAGE_KEY, '{broken');
    await open();
    expect(screen.getByTestId('storage-notice')).toHaveTextContent('No se pudo recuperar');
    TestBed.resetTestingModule();

    await open();

    expect(screen.getByTestId('storage-notice')).not.toHaveTextContent(/No se pudo/);
  });

  it('shows no notice on a normal first start', async () => {
    await open();
    expect(screen.getByTestId('storage-notice')).not.toHaveTextContent(/No se pudo/);
  });

  it('shows "met since" for a seeded session that meets the default criterion', async () => {
    seed(seriesSession());
    now = T0 + 120 * MIN;

    await open();

    expect(screen.getByTestId('criterion-blocks')).toHaveTextContent(
      `Criterio cumplido desde ${formatClock(now)}`,
    );
    expect(screen.queryByTestId('criterion-sustain-hint')).not.toBeInTheDocument();
  });

  it('case B: one minute short of the sustained time shows the hint line', async () => {
    seed(seriesSession());
    now = T0 + 119 * MIN;

    await open();

    expect(screen.getByTestId('criterion-blocks')).toHaveTextContent('12 de 12 bloques');
    expect(screen.getByTestId('criterion-sustain-hint')).toHaveTextContent(
      'la serie aún no dura 120 min seguidos',
    );
  });

  it('re-evaluates the criterion when the clock advances 30 s with no user action', async () => {
    seed(seriesSession());
    now = T0 + 119 * MIN + 45 * SECOND;
    await open();
    expect(screen.getByTestId('criterion-sustain-hint')).toBeInTheDocument();

    now = T0 + 120 * MIN;
    await vi.advanceTimersByTimeAsync(30 * SECOND);

    await waitFor(() =>
      expect(screen.getByTestId('criterion-blocks')).toHaveTextContent('Criterio cumplido desde'),
    );
    expect(screen.queryByTestId('criterion-sustain-hint')).not.toBeInTheDocument();
  });

  it('always shows the pending-confirmation notice, also when the criterion is met', async () => {
    seed(seriesSession());
    now = T0 + 120 * MIN;
    await open();
    expect(screen.getByTestId('criterion-pending-notice')).toHaveTextContent(
      'pendiente de confirmar con la matrona',
    );
  });
});
