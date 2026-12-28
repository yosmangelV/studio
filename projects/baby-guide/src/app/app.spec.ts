import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  it('shows the app name and the counter page inside the main landmark', async () => {
    const { navigate } = await render(App, { providers: [provideRouter(routes)] });
    await navigate('/');

    expect(screen.getByTestId('shell-app-name')).toHaveTextContent('Baby Guide');
    const main = screen.getByRole('main');
    expect(main).toContainElement(await screen.findByTestId('counter-page'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Contador de contracciones');
  });

  it('sends an unknown route to the counter', async () => {
    const { navigate } = await render(App, { providers: [provideRouter(routes)] });
    await navigate('/nope');

    expect(await screen.findByTestId('counter-page')).toBeInTheDocument();
  });
});
