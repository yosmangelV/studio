import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder: T-07 builds the counter screen here. */
@Component({
  selector: 'app-counter-page',
  template: `
    <section class="counter-page" data-testid="counter-page" aria-labelledby="counter-title">
      <h1 id="counter-title" class="counter-page__title">Contador de contracciones</h1>
      <p class="counter-page__text">Pantalla en preparación.</p>
    </section>
  `,
  styles: `
    .counter-page {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-6) var(--space-4);
    }
    .counter-page__title {
      margin: 0;
      font-size: var(--text-2xl);
      color: var(--color-text-primary);
    }
    .counter-page__text {
      margin: 0;
      color: var(--color-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CounterPage {}
