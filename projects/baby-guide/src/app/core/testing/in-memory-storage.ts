import { StorageLike } from '../local-storage-session-store';

/** Fake storage for tests. Set `throwOnGet` / `throwOnSet` to simulate browser failures. */
export class InMemoryStorage implements StorageLike {
  readonly data = new Map<string, string>();
  throwOnGet: Error | null = null;
  throwOnSet: Error | null = null;

  getItem(key: string): string | null {
    if (this.throwOnGet) throw this.throwOnGet;
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.throwOnSet) throw this.throwOnSet;
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}
