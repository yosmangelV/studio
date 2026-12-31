import { TestBed } from '@angular/core/testing';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOCK, LocalStorageSessionStore, SESSION_STORE, SessionStore } from '../../core';
import { InMemoryStorage } from '../../core/testing/in-memory-storage';
import { CounterPage } from './counter-page';

const START = Date.UTC(2030, 0, 1, 10, 0, 0);
const SECOND = 1000;
const MINUTE = 60 * SECOND;

describe('CounterPage', () => {
  let now: number;
  let storage: InMemoryStorage;
  let store: SessionStore;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    now = START;
    storage = new InMemoryStorage();
    store = new LocalStorageSessionStore(storage);
  });
  afterEach(() => vi.useRealTimers());

  async function open(sessionStore: SessionStore = store) {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const view = await render(CounterPage, {
      providers: [
        { provide: SESSION_STORE, useValue: sessionStore },
        { provide: CLOCK, useValue: { now: () => now } },
      ],
    });
    return { user, view };
  }

  const toggleButton = () => within(screen.getByTestId('counter-toggle')).getByRole('button');

  async function contract(user: ReturnType<typeof userEvent.setup>, lastsMs: number) {
    await user.click(toggleButton());
    now += lastsMs;
    await user.click(toggleButton());
  }

  it('uses an extra large button labelled for the next action', async () => {
    const { user } = await open();

    expect(toggleButton()).toHaveClass('btn--xl');
    expect(toggleButton()).toHaveTextContent('Empieza contracción');
    await user.click(toggleButton());
    expect(toggleButton()).toHaveTextContent('Termina contracción');
  });

  it('shows the interval and the mean duration after two contractions', async () => {
    const { user } = await open();

    await contract(user, 40 * SECOND);
    now += 4 * MINUTE;
    await contract(user, 50 * SECOND);

    expect(screen.getByTestId('counter-count')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-last-interval')).toHaveTextContent('4:40');
    expect(screen.getByTestId('stat-mean-interval')).toHaveTextContent('4:40');
    expect(screen.getByTestId('stat-mean-duration')).toHaveTextContent('0:45');
    expect(within(screen.getByTestId('contraction-list')).getAllByRole('listitem')).toHaveLength(2);
  });

  it('shows the pending-criterion notice with the values', async () => {
    await open();

    expect(screen.getByTestId('criterion-pending-notice')).toHaveTextContent(
      'pendiente de confirmar con la matrona',
    );
    expect(screen.getByTestId('criterion-pending-notice')).toHaveTextContent(
      '2 contracciones en 10 min durante 120 min',
    );
  });

  it('keeps the session after a reload', async () => {
    const first = await open();
    await contract(first.user, 30 * SECOND);
    TestBed.resetTestingModule();

    await open();

    expect(screen.getByTestId('counter-count')).toHaveTextContent('1');
    expect(screen.getByTestId('contraction-list')).toBeInTheDocument();
  });

  it('warns when stored data was unreadable and saves a fresh session', async () => {
    const save = vi.fn().mockReturnValue({ ok: true });
    const recovering: SessionStore = {
      load: () => ({ kind: 'recovered', reason: 'invalid-shape' }),
      save,
      clear: vi.fn(),
    };

    await open(recovering);

    expect(screen.getByTestId('storage-notice')).toHaveTextContent('No se pudo recuperar');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('clears the save warning once saving works again', async () => {
    storage.throwOnSet = new Error('denied');
    const { user } = await open();
    await user.click(toggleButton());
    expect(screen.getByTestId('storage-notice')).toHaveTextContent('No se pudo guardar');

    storage.throwOnSet = null;
    await user.click(toggleButton());

    expect(screen.getByTestId('storage-notice')).not.toHaveTextContent('No se pudo guardar');
  });

  it('keeps an empty status region in the page when there is no storage problem', async () => {
    await open();

    const region = screen.getByTestId('storage-notice');
    expect(region).toHaveAttribute('role', 'status');
    expect(region.textContent?.trim()).toBe('');
  });

  it('announces what undo did', async () => {
    const { user } = await open();
    await user.click(toggleButton());

    await user.click(within(screen.getByTestId('undo-last')).getByRole('button'));

    expect(screen.getByTestId('counter-announcement')).toHaveTextContent(
      'Última contracción eliminada. No quedan contracciones',
    );
  });

  it('moves focus to the main button when undo removes the last contraction', async () => {
    const { user } = await open();
    await user.click(toggleButton());

    await user.click(within(screen.getByTestId('undo-last')).getByRole('button'));

    await vi.waitFor(() => expect(toggleButton()).toHaveFocus());
  });

  it('warns when saving fails', async () => {
    storage.throwOnSet = new Error('denied');
    const { user } = await open();

    await user.click(toggleButton());

    expect(screen.getByTestId('storage-notice')).toHaveTextContent('No se pudo guardar');
  });

  it('undoes the last contraction', async () => {
    const { user } = await open();
    await contract(user, 30 * SECOND);

    await user.click(within(screen.getByTestId('undo-last')).getByRole('button'));

    expect(screen.getByTestId('counter-count')).toHaveTextContent('0');
    expect(screen.queryByTestId('contraction-list')).not.toBeInTheDocument();
  });

  it('runs the stopwatch while a contraction is in progress', async () => {
    const { user } = await open();
    await user.click(toggleButton());

    now += 5 * SECOND;
    await vi.advanceTimersByTimeAsync(1100);

    expect(screen.getByTestId('counter-elapsed')).toHaveTextContent('0:05');
  });
});
