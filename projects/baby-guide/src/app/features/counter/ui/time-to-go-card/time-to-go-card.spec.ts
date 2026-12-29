import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { T0 } from '../../../../core/domain/testing/fixtures';
import { TAP_GUARD_MS, TimeToGoCard } from './time-to-go-card';

describe('TimeToGoCard', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  async function setup() {
    const shown = vi.fn();
    const dismissed = vi.fn();
    const { fixture } = await render(TimeToGoCard, {
      inputs: { since: T0 },
      on: { shown, dismissed },
    });
    return { shown, dismissed, fixture };
  }

  it('opens the dialog, announces it and emits shown', async () => {
    const { shown } = await setup();

    expect(screen.getByTestId('time-to-go-card')).toHaveAttribute('open');
    expect(screen.getByTestId('time-to-go-card')).toHaveTextContent(
      'es momento de contactar con tu matrona o el hospital',
    );
    expect(screen.getByTestId('time-to-go-since')).toHaveTextContent(/^a las \d{2}:\d{2}$/);
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('calls 112 through a tel link', async () => {
    await setup();

    expect(screen.getByTestId('time-to-go-call')).toHaveAttribute('href', 'tel:112');
  });

  it('emits dismissed from "Entendido"', async () => {
    const { dismissed } = await setup();

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await vi.advanceTimersByTimeAsync(TAP_GUARD_MS);
    await user.click(within(screen.getByTestId('time-to-go-dismiss')).getByRole('button'));

    expect(dismissed).toHaveBeenCalledTimes(1);
  });

  it('is an alert dialog', async () => {
    await setup();
    expect(screen.getByTestId('time-to-go-card')).toHaveAttribute('role', 'alertdialog');
  });

  it('emits dismissed once even if the close event also fires', async () => {
    const { dismissed } = await setup();

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await vi.advanceTimersByTimeAsync(TAP_GUARD_MS);
    await user.click(within(screen.getByTestId('time-to-go-dismiss')).getByRole('button'));
    screen.getByTestId('time-to-go-card').dispatchEvent(new Event('close'));

    expect(dismissed).toHaveBeenCalledTimes(1);
  });

  it('ignores pointer input on the content only for the first moments', async () => {
    const { fixture } = await setup();
    const content = () => screen.getByTestId('time-to-go-card').firstElementChild;

    expect(content()).toHaveClass('time-to-go__content--guarded');
    await vi.advanceTimersByTimeAsync(TAP_GUARD_MS);
    await fixture.whenStable();
    expect(content()).not.toHaveClass('time-to-go__content--guarded');
  });
});
