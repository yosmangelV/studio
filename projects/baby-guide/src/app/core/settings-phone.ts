import { InjectionToken, signal, type Signal } from '@angular/core';

/**
 * Hospital phone shown in the emergency bar. By default there is none, so the bar shows 112 only.
 * T-10 replaces this with the saved setting.
 */
export const SETTINGS_PHONE = new InjectionToken<Signal<string | null>>('SETTINGS_PHONE', {
  providedIn: 'root',
  factory: () => signal<string | null>(null).asReadonly(),
});
