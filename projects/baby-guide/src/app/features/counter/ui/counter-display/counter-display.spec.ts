import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { LastAction } from '../../data-access/counter.facade';
import { CounterDisplay } from './counter-display';

const EMPTY_STATS = {
  lastIntervalMs: null,
  meanIntervalMs: null,
  meanDurationMs: null,
  countInWindow: 0,
};

const text = () => (screen.getByRole('status').textContent ?? '').replace(/\u00A0/g, '').trim();

async function show(inProgress: boolean, lastAction: LastAction | null, count = 1) {
  return render(CounterDisplay, {
    inputs: { inProgress, elapsedMs: 65_000, count, stats: EMPTY_STATS, lastAction },
  });
}

describe('CounterDisplay', () => {
  it('shows dashes when there is nothing to average', async () => {
    await show(false, null, 0);

    expect(screen.getByTestId('stat-last-interval')).toHaveTextContent('-');
    expect(screen.getByTestId('stat-mean-duration')).toHaveTextContent('-');
    expect(text()).toBe('');
  });

  it('keeps the stopwatch out of the live region', async () => {
    await show(true, { kind: 'started', remaining: 1, seq: 1 });

    expect(text()).toBe('Contracción iniciada');
    expect(screen.getByTestId('counter-elapsed')).toHaveTextContent('1:05');
    expect(screen.getByTestId('counter-elapsed').closest('[aria-live]')).toBeNull();
  });

  it.each([
    [{ kind: 'ended', remaining: 1, seq: 1 }, 'Contracción terminada'],
    [{ kind: 'undone', remaining: 2, seq: 1 }, 'Última contracción eliminada. Quedan 2'],
    [
      { kind: 'undone', remaining: 0, seq: 1 },
      'Última contracción eliminada. No quedan contracciones',
    ],
  ] as const)('announces the action %j', async (action, expected) => {
    await show(false, action);

    expect(text()).toBe(expected);
  });

  it('changes the text on a repeated action so it is read again', async () => {
    const first = await show(false, { kind: 'undone', remaining: 1, seq: 1 });
    const before = screen.getByRole('status').textContent;

    await first.rerender({
      inputs: {
        inProgress: false,
        elapsedMs: 0,
        count: 1,
        stats: EMPTY_STATS,
        lastAction: { kind: 'undone', remaining: 1, seq: 2 },
      },
    });

    expect(screen.getByRole('status').textContent).not.toBe(before);
  });
});
