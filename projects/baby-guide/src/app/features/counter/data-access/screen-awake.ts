import { DestroyRef, Injectable, effect, inject } from '@angular/core';
import { KEEP_AWAKE } from '../../../core';
import { CounterFacade } from './counter.facade';

/**
 * Keeps the screen on while the counter page is mounted and the session has contractions.
 * Released when the page is destroyed. Without an adapter or without browser support it does nothing.
 */
@Injectable()
export class ScreenAwake {
  private readonly keepAwake = inject(KEEP_AWAKE);
  private readonly facade = inject(CounterFacade);

  /** False when the browser cannot keep the screen on (shown as an extra hint). */
  readonly supported = this.keepAwake.supported;

  constructor() {
    const keepAwake = this.keepAwake;
    effect(() => {
      if (this.facade.contractions().length > 0) void keepAwake.enable();
      else void keepAwake.disable();
    });
    inject(DestroyRef).onDestroy(() => void keepAwake.disable());
  }
}
