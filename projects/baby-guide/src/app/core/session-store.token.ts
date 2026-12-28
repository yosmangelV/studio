import { InjectionToken } from '@angular/core';
import { LocalStorageSessionStore, StorageLike } from './local-storage-session-store';
import { MemoryStorage } from './memory-storage';
import { SessionStore } from './session-store';

/**
 * The browser's `localStorage`, or an in-memory fallback when reading the global
 * throws (some browsers block storage access outright) or when it is missing.
 */
export function safeStorage(): StorageLike {
  try {
    const storage = globalThis.localStorage as Storage | undefined;
    if (storage) return storage;
  } catch {
    // Access denied: fall through to the in-memory fallback.
  }
  return new MemoryStorage();
}

/** Where the session is persisted. Tests and stories provide their own store. */
export const SESSION_STORE = new InjectionToken<SessionStore>('SESSION_STORE', {
  providedIn: 'root',
  factory: () => new LocalStorageSessionStore(safeStorage()),
});
