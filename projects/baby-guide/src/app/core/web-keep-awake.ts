import { signal } from '@angular/core';
import { KeepAwake } from './keep-awake';

/** Minimal shape of `WakeLockSentinel`, so tests can fake it. */
export interface WakeLockSentinelLike {
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
}

export interface WakeLockNavigator {
  readonly wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
}

export type WakeLockDocument = Pick<
  Document,
  'visibilityState' | 'addEventListener' | 'removeEventListener'
>;

/**
 * Screen Wake Lock API adapter. The system drops the lock when the page is
 * hidden, so it is requested again on `visibilitychange` while still wanted.
 * Call `destroy()` to remove the document listener.
 */
export class WebKeepAwake implements KeepAwake {
  readonly supported: boolean;
  private readonly _active = signal(false);
  readonly active = this._active.asReadonly();

  private wanted = false;
  private sentinel: WakeLockSentinelLike | null = null;
  private requesting = false;

  private readonly onVisibilityChange = (): void => {
    if (this.wanted && !this.sentinel) void this.acquire();
  };

  constructor(
    private readonly nav: WakeLockNavigator | undefined,
    private readonly doc: WakeLockDocument,
  ) {
    this.supported = !!nav?.wakeLock;
    if (this.supported) {
      this.doc.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  async enable(): Promise<void> {
    this.wanted = true;
    await this.acquire();
  }

  async disable(): Promise<void> {
    this.wanted = false;
    const sentinel = this.sentinel;
    this.sentinel = null;
    this._active.set(false);
    if (!sentinel) return;
    try {
      await sentinel.release();
    } catch {
      // Already released by the system.
    }
  }

  destroy(): void {
    this.doc.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private async acquire(): Promise<void> {
    const wakeLock = this.nav?.wakeLock;
    if (!wakeLock || this.sentinel || this.requesting || this.doc.visibilityState !== 'visible') {
      return;
    }
    this.requesting = true;
    try {
      const sentinel = await wakeLock.request('screen');
      if (!this.wanted) {
        // disable() ran while the request was pending.
        await sentinel.release().catch(() => undefined);
        return;
      }
      this.sentinel = sentinel;
      this._active.set(true);
      sentinel.addEventListener('release', () => {
        if (this.sentinel === sentinel) {
          this.sentinel = null;
          this._active.set(false);
        }
      });
    } catch {
      // NotAllowedError (low battery, no permission) or any other failure.
      this._active.set(false);
    } finally {
      this.requesting = false;
    }
  }
}
