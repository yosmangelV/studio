import { describe, expect, it } from 'vitest';
import { Session } from './domain/types';
import { LocalStorageSessionStore } from './local-storage-session-store';
import {
  MAX_CONTRACTIONS,
  SESSION_BACKUP_KEY,
  SESSION_NEWER_KEY,
  SESSION_SCHEMA_VERSION,
  SESSION_STORAGE_KEY,
} from './session-schema';
import {
  createSession,
  endContraction,
  MAX_ID_LENGTH,
  recordAlert,
  SessionResult,
  startContraction,
} from './domain/session';
import { at, contractionsAt, MIN, T0 } from './domain/testing/fixtures';
import { InMemoryStorage } from './testing/in-memory-storage';

const session: Session = {
  id: 's1',
  contractions: contractionsAt(T0, [0, 5 * MIN, 10 * MIN], 45_000, { lastInProgress: true }),
  alertShownAt: at(3),
};

const envelope = (value: unknown, version: number = SESSION_SCHEMA_VERSION): string =>
  JSON.stringify({ version, session: value });

function setup(raw?: string) {
  const storage = new InMemoryStorage();
  if (raw !== undefined) storage.data.set(SESSION_STORAGE_KEY, raw);
  return { storage, store: new LocalStorageSessionStore(storage) };
}

describe('LocalStorageSessionStore', () => {
  it('is empty when nothing was saved', () => {
    expect(setup().store.load()).toEqual({ kind: 'empty' });
  });

  it('recovers the session after reopening (a new store over the same storage)', () => {
    const { storage, store } = setup();
    expect(store.save(session)).toEqual({ ok: true });
    expect(new LocalStorageSessionStore(storage).load()).toEqual({ kind: 'loaded', session });
  });

  it('clear removes the session', () => {
    const { store } = setup();
    store.save(session);
    store.clear();
    expect(store.load()).toEqual({ kind: 'empty' });
  });

  it('reports corrupt JSON and keeps a copy of the text', () => {
    const { storage, store } = setup('{not json');
    expect(store.load()).toEqual({ kind: 'recovered', reason: 'corrupt-json' });
    expect(storage.data.get(SESSION_BACKUP_KEY)).toBe('{not json');
  });

  it('does not overwrite an earlier backup', () => {
    const { storage, store } = setup('second');
    storage.data.set(SESSION_BACKUP_KEY, 'first');
    store.load();
    expect(storage.data.get(SESSION_BACKUP_KEY)).toBe('first');
  });

  it.each([
    ['wrong field types', { id: 5, contractions: [], alertShownAt: null }],
    [
      'two in progress',
      {
        id: 's',
        alertShownAt: null,
        contractions: [
          { id: 'a', start: at(0), end: null },
          { id: 'b', start: at(1), end: null },
        ],
      },
    ],
    [
      'end before start',
      { id: 's', alertShownAt: null, contractions: [{ id: 'a', start: at(2), end: at(1) }] },
    ],
    [
      'id too long',
      {
        id: 's',
        alertShownAt: null,
        contractions: [{ id: 'x'.repeat(MAX_ID_LENGTH + 1), start: at(0), end: at(1) }],
      },
    ],
    [
      'session id too long',
      { id: 'x'.repeat(MAX_ID_LENGTH + 1), alertShownAt: null, contractions: [] },
    ],
  ])('reports invalid shape: %s', (_name, value) => {
    const { storage, store } = setup(envelope(value));
    expect(store.load()).toEqual({ kind: 'recovered', reason: 'invalid-shape' });
    expect(storage.data.has(SESSION_BACKUP_KEY)).toBe(true);
  });

  it('reports an unsupported (newer) version', () => {
    expect(setup(envelope(session, 999)).store.load()).toEqual({
      kind: 'recovered',
      reason: 'unsupported-version',
    });
  });

  it('reports an invalid version number', () => {
    for (const version of [0, -1, 1.5, '1']) {
      expect(setup(JSON.stringify({ version, session })).store.load()).toEqual({
        kind: 'recovered',
        reason: 'invalid-shape',
      });
    }
  });

  it('reports too many contractions', () => {
    const many = Array.from({ length: MAX_CONTRACTIONS + 1 }, (_, i) => ({
      id: `c${i}`,
      start: T0 + i * 1000,
      end: T0 + i * 1000 + 500,
    }));
    expect(
      setup(envelope({ id: 's', alertShownAt: null, contractions: many })).store.load(),
    ).toEqual({
      kind: 'recovered',
      reason: 'too-large',
    });
  });

  it('accepts exactly the maximum number of contractions', () => {
    const max = Array.from({ length: MAX_CONTRACTIONS }, (_, i) => ({
      id: `c${i}`,
      start: T0 + i * 1000,
      end: T0 + i * 1000 + 500,
    }));
    expect(
      setup(envelope({ id: 's', alertShownAt: null, contractions: max })).store.load().kind,
    ).toBe('loaded');
  });

  it('reports a storage that cannot be read', () => {
    const { storage, store } = setup();
    storage.throwOnGet = new DOMException('denied', 'SecurityError');
    expect(store.load()).toEqual({ kind: 'recovered', reason: 'storage-unavailable' });
  });

  it('reports a full storage on save', () => {
    const { storage, store } = setup();
    storage.throwOnSet = new DOMException('full', 'QuotaExceededError');
    expect(store.save(session)).toEqual({ ok: false, error: 'quota-exceeded' });
  });

  it('reports other save failures as unavailable', () => {
    const { storage, store } = setup();
    storage.throwOnSet = new DOMException('denied', 'SecurityError');
    expect(store.save(session)).toEqual({ ok: false, error: 'unavailable' });
  });

  it('never throws on odd raw values', () => {
    const raws = [
      '',
      'null',
      '[]',
      '0',
      '"x"',
      '{"version":1}',
      '{"version":1,"session":null}',
      '{"version":1,"session":[]}',
      '{"version":1,"session":{"contractions":"x"}}',
      '{"version":1,"session":{"id":"s","alertShownAt":null,"contractions":[null]}}',
      '{"__proto__":{"polluted":true},"version":1,"session":{"__proto__":{"x":1}}}',
    ];
    for (const raw of raws) {
      const { store } = setup(raw);
      expect(() => store.load()).not.toThrow();
      expect(store.load().kind).toBe('recovered');
    }
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('drops extra and prototype keys from the loaded session', () => {
    const dirty = `{"version":1,"extra":1,"session":{"id":"s","alertShownAt":null,"extra":true,"__proto__":{"evil":1},
      "contractions":[{"id":"a","start":1000,"end":2000,"note":"x","__proto__":{"evil":1}}]}}`;
    const result = setup(dirty).store.load();
    if (result.kind !== 'loaded') throw new Error('expected loaded');
    expect(Object.keys(result.session).sort()).toEqual(['alertShownAt', 'contractions', 'id']);
    expect(Object.keys(result.session.contractions[0]).sort()).toEqual(['end', 'id', 'start']);
    expect(Object.getPrototypeOf(result.session)).toBe(Object.prototype);
    expect((result.session as unknown as Record<string, unknown>)['evil']).toBeUndefined();
  });
});

function ok(result: SessionResult): Session {
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`);
  return result.session;
}

function loaded(store: LocalStorageSessionStore): Session {
  const result = store.load();
  if (result.kind !== 'loaded') throw new Error(`expected loaded, got ${result.kind}`);
  return result.session;
}

describe('LocalStorageSessionStore with the session reducer', () => {
  it('keeps the alert instant and lets the user carry on after reloading', () => {
    const { storage, store } = setup();
    let s = createSession('s1');
    s = ok(startContraction(s, 'a', at(0)));
    s = ok(endContraction(s, at(0, 40)));
    s = recordAlert(s, { kind: 'met', since: at(120) });
    store.save(s);

    const reopened = new LocalStorageSessionStore(storage);
    let again = loaded(reopened);
    expect(again.alertShownAt).toBe(at(120));
    again = ok(startContraction(again, 'b', at(125)));
    again = recordAlert(again, { kind: 'met', since: at(130) });
    expect(again.alertShownAt).toBe(at(120));
    reopened.save(again);
    expect(loaded(new LocalStorageSessionStore(storage))).toEqual(again);
  });

  it('round-trips a session with a contraction in progress and can end it afterwards', () => {
    const { storage, store } = setup();
    const inProgress = ok(startContraction(createSession('s1'), 'a', at(0)));
    store.save(inProgress);
    const back = loaded(new LocalStorageSessionStore(storage));
    expect(back).toEqual(inProgress);
    expect(ok(endContraction(back, at(0, 30))).contractions[0].end).toBe(at(0, 30));
  });

  it('round-trips an empty session', () => {
    const { store } = setup();
    store.save(createSession('s1'));
    expect(loaded(store)).toEqual(createSession('s1'));
  });

  it('overwrites the previous session on every save', () => {
    const { store } = setup();
    store.save(session);
    const next = ok(endContraction(session, at(10, 30)));
    store.save(next);
    expect(loaded(store)).toEqual(next);
  });
});

describe('LocalStorageSessionStore after a recovery', () => {
  it('keeps reporting recovered until a new session is saved', () => {
    const { store } = setup('{broken');
    expect(store.load().kind).toBe('recovered');
    expect(store.load().kind).toBe('recovered');
  });

  it('saving a new session loads normally and leaves the backup untouched', () => {
    const { storage, store } = setup('{broken');
    expect(store.load()).toEqual({ kind: 'recovered', reason: 'corrupt-json' });
    store.save(createSession('fresh'));
    expect(store.load()).toEqual({ kind: 'loaded', session: createSession('fresh') });
    expect(storage.data.get(SESSION_BACKUP_KEY)).toBe('{broken');
  });

  it('a second corruption does not replace the first backup', () => {
    const { storage, store } = setup('first-bad');
    store.load();
    store.save(createSession('fresh'));
    storage.data.set(SESSION_STORAGE_KEY, 'second-bad');
    expect(store.load()).toEqual({ kind: 'recovered', reason: 'corrupt-json' });
    expect(storage.data.get(SESSION_BACKUP_KEY)).toBe('first-bad');
  });

  it('clear after a recovery does not delete the backup', () => {
    const { storage, store } = setup('{broken');
    store.load();
    store.clear();
    expect(store.load()).toEqual({ kind: 'empty' });
    expect(storage.data.get(SESSION_BACKUP_KEY)).toBe('{broken');
  });

  it('still recovers when the backup cannot be written', () => {
    const { storage, store } = setup('{broken');
    storage.throwOnSet = new DOMException('full', 'QuotaExceededError');
    expect(store.load()).toEqual({ kind: 'recovered', reason: 'corrupt-json' });
  });

  it('does not copy an oversized value into the backup', () => {
    const { storage, store } = setup('x'.repeat(1_000_001));
    expect(store.load()).toEqual({ kind: 'recovered', reason: 'too-large' });
    expect(storage.data.has(SESSION_BACKUP_KEY)).toBe(false);
  });

  it('clear does not throw when storage fails', () => {
    const storage = {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(() => new LocalStorageSessionStore(storage).clear()).not.toThrow();
  });

  describe('save only writes what load can read back', () => {
    const before = envelope(session);

    function saveRejected(bad: Session, error: 'invalid' | 'too-large') {
      const { storage, store } = setup(before);
      expect(store.save(bad)).toEqual({ ok: false, error });
      expect(storage.data.get(SESSION_STORAGE_KEY)).toBe(before);
    }

    it('rejects an id longer than the limit and keeps the previous value', () => {
      saveRejected({ ...session, id: 'x'.repeat(MAX_ID_LENGTH + 1) }, 'invalid');
      saveRejected(
        {
          ...session,
          contractions: [{ id: 'x'.repeat(MAX_ID_LENGTH + 1), start: at(0), end: at(1) }],
        },
        'invalid',
      );
    });

    it('rejects more contractions than the limit and keeps the previous value', () => {
      const many = Array.from({ length: MAX_CONTRACTIONS + 1 }, (_, i) => ({
        id: `c${i}`,
        start: T0 + i * 1000,
        end: T0 + i * 1000 + 500,
      }));
      saveRejected({ ...session, contractions: many }, 'too-large');
    });

    it('rejects a session that breaks the invariants', () => {
      saveRejected(
        { ...session, contractions: [{ id: 'a', start: at(2), end: at(1) }] },
        'invalid',
      );
    });

    it('every save that succeeds loads back as loaded', () => {
      const { store } = setup();
      let s = createSession('s1');
      let saved = 0;
      for (let i = 0; i < 60; i++) {
        const t = at(i * 2);
        const steps: SessionResult[] = [
          startContraction(s, i % 7 === 0 ? '' : `c${i}`, t),
          endContraction(s, t + 30_000),
          startContraction(s, `c${i}`, i % 5 === 0 ? NaN : t),
        ];
        for (const step of steps) {
          if (!step.ok) continue;
          s = step.session;
          if (!store.save(s).ok) continue;
          saved++;
          expect(store.load()).toEqual({ kind: 'loaded', session: s });
        }
      }
      expect(s.contractions.length).toBeGreaterThan(5);
      expect(saved).toBeGreaterThan(5);
    });
  });

  it('keeps data from a newer version under its own key', () => {
    const newer = envelope(session, 999);
    const { storage, store } = setup(newer);
    expect(store.load()).toEqual({ kind: 'recovered', reason: 'unsupported-version' });
    expect(storage.data.get(SESSION_NEWER_KEY)).toBe(newer);
    expect(storage.data.has(SESSION_BACKUP_KEY)).toBe(false);
  });

  it('clear leaves the backup copies in place', () => {
    const { storage, store } = setup('{broken');
    store.load();
    store.clear();
    expect(storage.data.get(SESSION_BACKUP_KEY)).toBe('{broken');
  });
});
