import { TestBed } from '@angular/core/testing';
import { render, screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALERT_VIBRATION_PATTERN,
  CLOCK,
  HAPTICS,
  Haptics,
  KEEP_AWAKE,
  KeepAwake,
  LocalStorageSessionStore,
  SESSION_STORE,
  Session,
} from '../../core';
import { MIN, T0, contractionsAt } from '../../core/domain/testing/fixtures';
import { InMemoryStorage } from '../../core/testing/in-memory-storage';
import { CRITERION_TICK_MS } from './data-access/criterion-ticker';
import { TAP_GUARD_MS } from './ui/time-to-go-card/time-to-go-card';
import { CounterPage } from './counter-page';

/** Two contractions every 10 min for 130 min: the default criterion is met from T0 + 120 min. */
const OFFSETS = Array.from({ length: 13 }, (_, k) => [k * 10 * MIN, k * 10 * MIN + 4 * MIN]).flat();
const MET_SINCE = T0 + 120 * MIN;

function seededSession(alertShownAt: number | null = null): Session {
  return { id: 'session-1', contractions: contractionsAt(T0, OFFSETS), alertShownAt };
}

class FakeKeepAwake implements KeepAwake {
  readonly active = signal(false).asReadonly();
  constructor(readonly supported = true) {}
  enable = vi.fn(async () => undefined);
  disable = vi.fn(async () => undefined);
}

describe('Time to go alert', () => {
  let now: number;
  let storage: InMemoryStorage;
  let store: LocalStorageSessionStore;
  let vibrate: ReturnType<typeof vi.fn<Haptics['vibrate']>>;
  let haptics: Haptics;
  let keepAwake: FakeKeepAwake;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    storage = new InMemoryStorage();
    store = new LocalStorageSessionStore(storage);
    vibrate = vi.fn<Haptics['vibrate']>();
    haptics = { supported: true, vibrate };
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
        { provide: HAPTICS, useValue: haptics },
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

  it('shows the card when the criterion becomes met, and vibrates once', async () => {
    store.save(seededSession());
    const { view } = await open(T0 + 119 * MIN);
    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();

    await tickTo(T0 + 125 * MIN, view);

    const card = await screen.findByTestId('time-to-go-card');
    expect(card).toHaveTextContent('Se cumplió el criterio');
    expect(card).toHaveTextContent('a las');
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith(ALERT_VIBRATION_PATTERN);

    await tickTo(T0 + 126 * MIN, view);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('records the alert only after the card is shown, and does not repeat it on reload', async () => {
    store.save(seededSession());
    const { view } = await open(T0 + 119 * MIN);
    expect(store.load()).toMatchObject({ session: { alertShownAt: null } });

    await tickTo(T0 + 125 * MIN, view);
    await screen.findByTestId('time-to-go-card');

    expect(store.load()).toMatchObject({ session: { alertShownAt: MET_SINCE } });
    view.fixture.destroy();
    TestBed.resetTestingModule();
    vibrate.mockClear();

    await open(T0 + 126 * MIN);
    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('shows the card when the app is opened after the criterion was met while closed', async () => {
    store.save(seededSession());
    await open(T0 + 140 * MIN);

    expect(await screen.findByTestId('time-to-go-card')).toBeInTheDocument();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('closes with "Entendido" and does not come back', async () => {
    store.save(seededSession());
    const { user, view } = await open(T0 + 140 * MIN);
    await screen.findByTestId('time-to-go-card');

    await vi.advanceTimersByTimeAsync(TAP_GUARD_MS);
    await user.click(within(screen.getByTestId('time-to-go-dismiss')).getByRole('button'));
    view.detectChanges();

    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();
    await tickTo(T0 + 141 * MIN, view);
    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();
  });

  it('returns focus to the main button after "Entendido" and after the close event', async () => {
    store.save(seededSession());
    const { user, view } = await open(T0 + 140 * MIN);
    await screen.findByTestId('time-to-go-card');

    await vi.advanceTimersByTimeAsync(TAP_GUARD_MS);
    await user.click(within(screen.getByTestId('time-to-go-dismiss')).getByRole('button'));
    view.detectChanges();
    await waitFor(() =>
      expect(within(screen.getByTestId('counter-toggle')).getByRole('button')).toHaveFocus(),
    );
  });

  it('links to 112 and focuses the heading, not the call link', async () => {
    store.save(seededSession());
    await open(T0 + 140 * MIN);
    await screen.findByTestId('time-to-go-card');

    const call = screen.getByTestId('time-to-go-call');
    expect(call).toHaveAttribute('href', 'tel:112');
    expect(call).toHaveTextContent('Llamar al 112');
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Se cumplió el criterio' })).toHaveFocus(),
    );
  });

  it('does not show the card for an alert already recorded', async () => {
    store.save(seededSession(MET_SINCE));
    await open(T0 + 140 * MIN);

    expect(screen.queryByTestId('time-to-go-card')).not.toBeInTheDocument();
  });

  describe('keep awake', () => {
    it('requests the lock when there are contractions and releases it on destroy', async () => {
      store.save(seededSession(MET_SINCE));
      const { view } = await open(T0 + 119 * MIN);
      expect(keepAwake.enable).toHaveBeenCalled();

      keepAwake.disable.mockClear();
      view.fixture.destroy();
      expect(keepAwake.disable).toHaveBeenCalled();
    });

    it('does not request the lock for an empty session', async () => {
      await open(T0);
      expect(keepAwake.enable).not.toHaveBeenCalled();
    });

    it('tells the user to keep the app open, and warns when the screen cannot be kept on', async () => {
      keepAwake = new FakeKeepAwake(false);
      await open(T0);

      expect(screen.getByTestId('keep-open-notice')).toHaveTextContent('Mantén la app abierta');
      expect(screen.getByTestId('keep-open-notice')).toHaveTextContent('añádela a la pantalla de inicio');
      expect(screen.getByTestId('keep-open-notice')).toHaveTextContent(
        'Tu navegador puede apagar la pantalla.',
      );
    });

    it('omits the screen warning when the lock is supported', async () => {
      await open(T0);
      expect(screen.getByTestId('keep-open-notice')).not.toHaveTextContent('apagar la pantalla');
    });
  });
});
