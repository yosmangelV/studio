import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render, screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLOCK,
  HAPTICS,
  Haptics,
  KEEP_AWAKE,
  KeepAwake,
  LocalStorageSessionStore,
  SESSION_STORE,
  Session,
  formatClock,
} from '../../core';
import { MIN, SEC, T0, contractionsAt } from '../../core/domain/testing/fixtures';
import { InMemoryStorage } from '../../core/testing/in-memory-storage';
import { CounterPage } from './counter-page';
import { CRITERION_TICK_MS } from './data-access/criterion-ticker';
import { TAP_GUARD_MS } from './ui/time-to-go-card/time-to-go-card';

const MET_SINCE = T0 + 120 * MIN;

/** Two contractions per 10 min block, `from` to `to` blocks (inclusive). */
function blocks(from: number, to: number): number[] {
  const offsets: number[] = [];
  for (let k = from; k <= to; k++) offsets.push(k * 10 * MIN, k * 10 * MIN + 4 * MIN);
  return offsets;
}

const session = (offsets: number[], alertShownAt: number | null = null): Session => ({
  id: 'session-1',
  contractions: contractionsAt(T0, offsets),
  alertShownAt,
});

class FakeKeepAwake implements KeepAwake {
  readonly active = signal(false).asReadonly();
  readonly supported = true;
  enable = vi.fn(async () => undefined);
  disable = vi.fn(async () => undefined);
}

describe('Time to go alert behaviour', () => {
  let now: number;
  let store: LocalStorageSessionStore;
  let vibrate: ReturnType<typeof vi.fn<Haptics['vibrate']>>;
  let keepAwake: FakeKeepAwake;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    store = new LocalStorageSessionStore(new InMemoryStorage());
    vibrate = vi.fn<Haptics['vibrate']>();
    keepAwake = new FakeKeepAwake();
  });
  afterEach(() => vi.useRealTimers());

  async function open(at: number) {
    now = at;
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const view = await render(CounterPage, {
      providers: [
        { provide: SESSION_STORE, useValue: store },
        { provide: CLOCK, useValue: { now: () => now } },
        { provide: HAPTICS, useValue: { supported: true, vibrate } },
        { provide: KEEP_AWAKE, useValue: keepAwake },
      ],
    });
    return { user, view };
  }

  async function tickTo(at: number, view: Awaited<ReturnType<typeof open>>['view']) {
    now = at;
    await vi.advanceTimersByTimeAsync(CRITERION_TICK_MS);
    view.detectChanges();
  }

  const savedAlert = () => {
    const loaded = store.load();
    return loaded.kind === 'loaded' ? loaded.session.alertShownAt : 'not-loaded';
  };

  it('shows the instant the criterion started, not the instant of opening', async () => {
    store.save(session(blocks(0, 12)));
    const { view } = await open(T0 + 119 * MIN);

    await tickTo(T0 + 125 * MIN, view);

    expect(await screen.findByTestId('time-to-go-since')).toHaveTextContent(
      `a las ${formatClock(MET_SINCE)}`,
    );
  });

  it('on reopening after the criterion was met while closed (and no longer met) shows the right "since"', async () => {
    store.save(session(blocks(0, 12)));

    await open(T0 + 200 * MIN);

    expect(await screen.findByTestId('time-to-go-since')).toHaveTextContent(
      `a las ${formatClock(MET_SINCE)}`,
    );
    expect(savedAlert()).toBe(MET_SINCE);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('case K: shows the card at the next tick although the criterion held for less than a tick', async () => {
    const offsets = [0, 4 * MIN];
    for (let k = 1; k <= 11; k++) offsets.push(10 * k * MIN + SEC, (10 * k + 4) * MIN + SEC);
    store.save(session(offsets));
    const { view } = await open(T0 + 119 * MIN + 40 * SEC);
    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();

    await tickTo(T0 + 120 * MIN + 10 * SEC, view);

    expect(await screen.findByTestId('time-to-go-card')).toBeInTheDocument();
    expect(screen.getByTestId('time-to-go-since')).toHaveTextContent(`a las ${formatClock(MET_SINCE)}`);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('does not repeat the alert for a second run in the same session', async () => {
    store.save(session([...blocks(0, 12), ...blocks(30, 43)], MET_SINCE));

    await open(T0 + 450 * MIN);

    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();
    expect(vibrate).not.toHaveBeenCalled();
    expect(savedAlert()).toBe(MET_SINCE);
  });

  it('does not repeat the alert when a second run is completed live after dismissing the first', async () => {
    store.save(session([...blocks(0, 12), ...blocks(30, 41)]));
    const { user, view } = await open(T0 + 200 * MIN);
    await screen.findByTestId('time-to-go-card');
    await vi.advanceTimersByTimeAsync(TAP_GUARD_MS);
    await user.click(within(screen.getByTestId('time-to-go-dismiss')).getByRole('button'));
    view.detectChanges();
    vibrate.mockClear();

    await tickTo(T0 + 430 * MIN, view);
    await tickTo(T0 + 460 * MIN, view);

    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();
    expect(vibrate).not.toHaveBeenCalled();
    expect(savedAlert()).toBe(MET_SINCE);
  });

  it('closes when the browser closes the dialog (what Escape does in a real browser)', async () => {
    // jsdom does not implement the native Escape handling of <dialog>, so the browser's
    // `close` event is dispatched here; the Escape key itself is covered by UJ-11.
    store.save(session(blocks(0, 12)));
    const { view } = await open(T0 + 140 * MIN);
    const card = await screen.findByTestId('time-to-go-card');

    card.dispatchEvent(new Event('close'));
    view.detectChanges();

    await waitFor(() => expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument());
  });

  it('does not show the card or vibrate while the criterion is not met', async () => {
    store.save(session(blocks(0, 5)));
    const { view } = await open(T0 + 60 * MIN);

    await tickTo(T0 + 61 * MIN, view);

    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();
    expect(vibrate).not.toHaveBeenCalled();
    expect(savedAlert()).toBeNull();
  });

  it('releases the screen lock when the last contraction is undone', async () => {
    const { user } = await open(T0);
    await user.click(within(screen.getByTestId('counter-toggle')).getByRole('button'));
    expect(keepAwake.enable).toHaveBeenCalled();
    keepAwake.disable.mockClear();

    await user.click(within(screen.getByTestId('undo-last')).getByRole('button'));

    await waitFor(() => expect(keepAwake.disable).toHaveBeenCalled());
  });

  it('survives a reload after the alert and keeps the contractions', async () => {
    store.save(session(blocks(0, 12)));
    const { view } = await open(T0 + 140 * MIN);
    await screen.findByTestId('time-to-go-card');
    view.fixture.destroy();
    TestBed.resetTestingModule();

    await open(T0 + 141 * MIN);

    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('counter-count')).toHaveTextContent('26');
  });
});
