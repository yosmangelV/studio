import { Haptics } from './haptics';

/** Vibration API adapter. iOS Safari has no `navigator.vibrate`, so it reports `supported: false`. */
export class WebHaptics implements Haptics {
  readonly supported: boolean;

  constructor(private readonly nav: Pick<Navigator, 'vibrate'> | undefined) {
    this.supported = typeof nav?.vibrate === 'function';
  }

  vibrate(pattern: readonly number[]): void {
    if (!this.supported || !this.nav) return;
    try {
      this.nav.vibrate([...pattern]);
    } catch {
      // Vibration is best effort: a failure must never break the alert.
    }
  }
}
