import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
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
