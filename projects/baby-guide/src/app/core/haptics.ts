import { InjectionToken } from '@angular/core';
import { WebHaptics } from './web-haptics';

/** Vibration pattern for the "time to go" alert, in milliseconds (vibrate, pause, ...). */
export const ALERT_VIBRATION_PATTERN: readonly number[] = [400, 200, 400, 200, 800];

/**
 * Device vibration. Never throws. When `supported` is false, `vibrate` does
 * nothing and the full-screen card is the only signal.
 */
export interface Haptics {
  readonly supported: boolean;
  vibrate(pattern: readonly number[]): void;
}

export const HAPTICS = new InjectionToken<Haptics>('HAPTICS', {
  providedIn: 'root',
  factory: () => new WebHaptics(globalThis.navigator),
});
