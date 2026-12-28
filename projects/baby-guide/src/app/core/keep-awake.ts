import { InjectionToken, Signal } from '@angular/core';

/**
 * Keeps the screen on. Never throws or rejects. `active` is true only while the
 * system holds the lock; it can turn false by itself (page hidden, low battery).
 */
export interface KeepAwake {
  readonly supported: boolean;
  readonly active: Signal<boolean>;
  enable(): Promise<void>;
  disable(): Promise<void>;
}

export const KEEP_AWAKE = new InjectionToken<KeepAwake>('KEEP_AWAKE');
