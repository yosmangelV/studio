import { StorageLike } from './local-storage-session-store';

/**
 * In-memory fallback for when `localStorage` cannot be used (blocked by the browser,
 * private mode). The session lives until the page closes; the store reports no error.
 */
export class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}
