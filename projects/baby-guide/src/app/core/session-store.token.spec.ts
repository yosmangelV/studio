import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalStorageSessionStore } from './local-storage-session-store';
import { MemoryStorage } from './memory-storage';
import { safeStorage, SESSION_STORE } from './session-store.token';
import { createSession } from './domain/session';

describe('safeStorage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns the browser localStorage when it is available', () => {
    const fake = new MemoryStorage();
    vi.stubGlobal('localStorage', fake);
    expect(safeStorage()).toBe(fake);
  });

  it('falls back to memory when reading localStorage throws', () => {
    vi.stubGlobal('localStorage', undefined);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
    try {
      expect(safeStorage()).toBeInstanceOf(MemoryStorage);
    } finally {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('falls back to memory when localStorage is missing', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(safeStorage()).toBeInstanceOf(MemoryStorage);
  });
});

describe('MemoryStorage', () => {
  it('stores, reads and removes values', () => {
    const storage = new MemoryStorage();
    expect(storage.getItem('k')).toBeNull();
    storage.setItem('k', 'v');
    expect(storage.getItem('k')).toBe('v');
    storage.removeItem('k');
    expect(storage.getItem('k')).toBeNull();
  });
});

describe('SESSION_STORE', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('provides a localStorage-backed store that round-trips a session', () => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    const store = TestBed.inject(SESSION_STORE);
    expect(store).toBeInstanceOf(LocalStorageSessionStore);
    const session = createSession('s-1');
    expect(store.save(session)).toEqual({ ok: true });
    expect(store.load()).toEqual({ kind: 'loaded', session });
  });

  it('still works when browser storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    const store = TestBed.inject(SESSION_STORE);
    const session = createSession('s-2');
    expect(store.save(session)).toEqual({ ok: true });
    expect(store.load()).toEqual({ kind: 'loaded', session });
  });
});
