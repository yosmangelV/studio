import { provideRouter } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Shell } from './shell';

describe('Shell', () => {
  it('shows the app name in a banner', async () => {
    await render(Shell, { providers: [provideRouter([])] });
    const banner = screen.getByRole('banner');
    expect(banner).toHaveTextContent('Baby Guide');
  });

  it('has exactly one main landmark', async () => {
    await render(Shell, { providers: [provideRouter([])] });
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });
});

describe('Shell emergency bar', () => {
  it('shows the emergency bar with a 112 link', async () => {
    await render(Shell, { providers: [provideRouter([])] });
    expect(screen.getByTestId('emergency-bar')).toBeInTheDocument();
    const call = screen.getByRole('link', { name: 'Llamar al 112' });
    expect(call).toHaveAttribute('href', 'tel:112');
    expect(screen.getByTestId('ds-emergency-bar-call-emergency')).toBe(call);
  });

  it('names the bar region', async () => {
    await render(Shell, { providers: [provideRouter([])] });
    expect(screen.getByRole('region', { name: 'Llamadas de emergencia' })).toBeInTheDocument();
  });

  it('has no hospital link and no alarm signs button yet', async () => {
    await render(Shell, { providers: [provideRouter([])] });
    expect(screen.queryByRole('link', { name: /hospital/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /señales de alarma/i })).toBeNull();
    expect(screen.getAllByRole('link', { name: /llamar/i })).toHaveLength(1);
  });

  it('has a skip link that targets the main landmark', async () => {
    await render(Shell, { providers: [provideRouter([])] });
    const skip = screen.getByRole('link', { name: 'Saltar al contenido' });
    expect(skip).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });
});

describe('Shell emergency bar behaviour', () => {
  it('offers 112 as the only call, with exactly tel:112', async () => {
    await render(Shell, { providers: [provideRouter([])] });
    const region = screen.getByRole('region', { name: 'Llamadas de emergencia' });
    const links = within(region).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName('Llamar al 112');
    expect(links[0].getAttribute('href')).toBe('tel:112');
  });

  it('puts the skip link first in the keyboard order, then reaches the 112 call', async () => {
    const user = userEvent.setup();
    await render(Shell, { providers: [provideRouter([])] });

    await user.tab();
    expect(screen.getByRole('link', { name: 'Saltar al contenido' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Llamar al 112' })).toHaveFocus();
  });
});
