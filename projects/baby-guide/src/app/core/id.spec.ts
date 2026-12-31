import { afterEach, describe, expect, it, vi } from 'vitest';
import { newId } from './id';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses crypto.randomUUID when it exists', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'from-random-uuid' });
    expect(newId()).toBe('from-random-uuid');
  });

  it('builds a v4 UUID from getRandomValues when randomUUID is missing (insecure context)', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(0xff);
        return bytes;
      },
    });
    expect(newId()).toMatch(UUID_V4);
  });

  it('still returns a valid id with no Web Crypto at all', () => {
    vi.stubGlobal('crypto', undefined);
    expect(newId()).toMatch(UUID_V4);
  });

  it('returns different ids on each call', () => {
    vi.stubGlobal('crypto', undefined);
    expect(newId()).not.toBe(newId());
  });

  it('returns unique ids across many calls with randomUUID', () => {
    let n = 0;
    vi.stubGlobal('crypto', { randomUUID: () => `id-${n++}` });
    const ids = new Set(Array.from({ length: 1000 }, () => newId()));
    expect(ids.size).toBe(1000);
  });

  it('returns unique v4 ids across many calls with getRandomValues', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
        return bytes;
      },
    });
    const ids = Array.from({ length: 1000 }, () => newId());
    expect(new Set(ids).size).toBe(1000);
    expect(ids.every((id) => UUID_V4.test(id))).toBe(true);
  });

  it('returns unique v4 ids across many calls with Math.random only', () => {
    vi.stubGlobal('crypto', {});
    const ids = Array.from({ length: 1000 }, () => newId());
    expect(new Set(ids).size).toBe(1000);
    expect(ids.every((id) => UUID_V4.test(id))).toBe(true);
  });

  it('keeps the version and variant bits even when every random byte is zero', () => {
    vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(0) });
    expect(newId()).toBe('00000000-0000-4000-8000-000000000000');
  });
});
