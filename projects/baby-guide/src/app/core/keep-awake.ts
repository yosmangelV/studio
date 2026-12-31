import { DOCUMENT } from '@angular/common';
import { InjectionToken, Signal, inject } from '@angular/core';
import { WebKeepAwake } from './web-keep-awake';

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

export const KEEP_AWAKE = new InjectionToken<KeepAwake>('KEEP_AWAKE', {
  providedIn: 'root',
  factory: () => new WebKeepAwake(globalThis.navigator, inject(DOCUMENT)),
});
