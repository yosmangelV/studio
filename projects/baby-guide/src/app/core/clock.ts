import { InjectionToken } from '@angular/core';
import { EpochMs } from './domain/types';

export interface Clock {
  now(): EpochMs;
}

/** The current time. Tests provide a fake clock to control ticks. */
export const CLOCK = new InjectionToken<Clock>('CLOCK', {
  providedIn: 'root',
  factory: () => ({ now: () => Date.now() }),
});
