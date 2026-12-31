import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { SETTINGS_PHONE } from '../../core/settings-phone';
import { Shell } from './shell';

function providers(phone: string | null) {
  return [provideRouter([]), { provide: SETTINGS_PHONE, useValue: signal(phone) }];
}

describe('Shell skip link and layout', () => {
  it('makes main programmatically focusable', async () => {
    await render(Shell, { providers: providers(null) });
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');
  });

  it('moves focus to main without changing the URL', async () => {
    await render(Shell, { providers: providers(null) });
    const before = window.location.href;
    await userEvent.click(screen.getByRole('link', { name: 'Saltar al contenido' }));
    expect(screen.getByRole('main')).toHaveFocus();
    expect(window.location.href).toBe(before);
  });

  it('places the emergency bar after main', async () => {
    await render(Shell, { providers: providers(null) });
    const main = screen.getByRole('main');
    const bar = screen.getByTestId('emergency-bar');
    expect(main.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows a valid hospital phone as the second call', async () => {
    await render(Shell, { providers: providers('+00 000 000 000') });
    const links = screen.getAllByRole('link', { name: /llamar/i });
    expect(links.map((l) => l.textContent?.trim())).toEqual(['Llamar al 112', 'Llamar al hospital']);
    expect(links[1]).toHaveAttribute('href', 'tel:+00000000000');
  });

  it('hides an invalid hospital phone', async () => {
    await render(Shell, { providers: providers('abc') });
    expect(screen.queryByRole('link', { name: 'Llamar al hospital' })).toBeNull();
  });
});
