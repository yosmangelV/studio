import { describe, expect, it } from 'vitest';
import {
  createSession,
  endContraction,
  isValidSession,
  MAX_ID_LENGTH,
  recordAlert,
  removeContraction,
  SessionResult,
  startContraction,
  undoLast,
} from './session';
import { at, contractionsAt, MIN, T0 } from './testing/fixtures';
import { CriterionStatus, Session } from './types';

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function sessionWith(
  contractions: Session['contractions'],
  alertShownAt: number | null = null,
): Session {
  return { id: 's1', contractions, alertShownAt };
}

function expectOk(result: SessionResult): Session {
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`);
  return result.session;
}

describe('session reducer', () => {
  const finished = sessionWith(contractionsAt(T0, [0, 5 * MIN]));
  const inProgress = sessionWith(
    contractionsAt(T0, [0, 5 * MIN], 45_000, { lastInProgress: true }),
  );

  it('starts and ends a contraction', () => {
    const started = expectOk(startContraction(createSession('s1'), 'a', at(0)));
    expect(started.contractions).toEqual([{ id: 'a', start: at(0), end: null }]);
    const ended = expectOk(endContraction(started, at(0, 40)));
    expect(ended.contractions).toEqual([{ id: 'a', start: at(0), end: at(0, 40) }]);
  });

  it('rejects a second contraction in progress', () => {
    expect(startContraction(inProgress, 'x', at(9))).toEqual({
      ok: false,
      error: 'contraction-in-progress',
    });
  });

  it('rejects an end before the start', () => {
    expect(endContraction(inProgress, at(4))).toEqual({ ok: false, error: 'end-before-start' });
  });

  it('rejects an end when nothing is in progress', () => {
    expect(endContraction(finished, at(20))).toEqual({
      ok: false,
      error: 'no-contraction-in-progress',
    });
    expect(endContraction(createSession('s1'), at(1))).toEqual({
      ok: false,
      error: 'no-contraction-in-progress',
    });
  });

  it('rejects a start before the previous end', () => {
    expect(startContraction(finished, 'x', at(5, 10))).toEqual({
      ok: false,
      error: 'start-before-previous',
    });
  });

  it('accepts a start exactly at the previous end', () => {
    expect(startContraction(finished, 'x', at(5, 45)).ok).toBe(true);
  });

  it('undoLast removes the contraction in progress', () => {
    expect(expectOk(undoLast(inProgress)).contractions).toHaveLength(1);
  });

  it('undoLast removes the last finished contraction', () => {
    expect(expectOk(undoLast(finished)).contractions.map((c) => c.id)).toEqual(['c1']);
  });

  it('undoLast fails on an empty session', () => {
    expect(undoLast(createSession('s1'))).toEqual({ ok: false, error: 'empty' });
  });

  it('removeContraction removes by id and fails when missing', () => {
    expect(expectOk(removeContraction(finished, 'c1')).contractions.map((c) => c.id)).toEqual([
      'c2',
    ]);
    expect(removeContraction(finished, 'nope')).toEqual({ ok: false, error: 'not-found' });
    expect(removeContraction(createSession('s1'), 'c1')).toEqual({ ok: false, error: 'not-found' });
  });

  it('never mutates its input', () => {
    const frozen = deepFreeze(
      sessionWith(contractionsAt(T0, [0, 5 * MIN], 45_000, { lastInProgress: true })),
    );
    const done = deepFreeze(sessionWith(contractionsAt(T0, [0, 5 * MIN])));
    const frozenBefore = structuredClone(frozen);
    const doneBefore = structuredClone(done);
    expect(() => {
      endContraction(frozen, at(6));
      startContraction(frozen, 'x', at(9));
      startContraction(done, 'x', at(9));
      undoLast(frozen);
      removeContraction(frozen, 'c1');
      recordAlert(frozen, { kind: 'met', since: at(1) });
    }).not.toThrow();
    expect(frozen).toEqual(frozenBefore);
    expect(done).toEqual(doneBefore);
  });

  it('rejects a start or end with an invalid instant', () => {
    const empty = createSession('s1');
    for (const bad of [NaN, Infinity, -1, 1.5, 1e300]) {
      expect(startContraction(empty, 'a', bad)).toEqual({ ok: false, error: 'invalid-instant' });
      expect(endContraction(inProgress, bad)).toEqual({ ok: false, error: 'invalid-instant' });
    }
  });

  it('rejects an id longer than the limit on start and in validation', () => {
    const tooLong = 'x'.repeat(MAX_ID_LENGTH + 1);
    expect(startContraction(finished, tooLong, at(20))).toEqual({ ok: false, error: 'invalid-id' });
    expect(startContraction(finished, 'x'.repeat(MAX_ID_LENGTH), at(20)).ok).toBe(true);
    expect(isValidSession({ ...finished, id: tooLong })).toBe(false);
    expect(isValidSession(sessionWith([{ id: tooLong, start: at(0), end: at(1) }]))).toBe(false);
  });

  it('rejects an empty or duplicate id on start', () => {
    expect(startContraction(finished, '', at(20))).toEqual({ ok: false, error: 'invalid-id' });
    expect(startContraction(finished, 'c1', at(20))).toEqual({ ok: false, error: 'duplicate-id' });
  });

  it('every ok result over a mixed sequence of operations is a valid session', () => {
    const ids = ['a', 'b', '', 'a', 'c'];
    const instants = [at(0), at(1), at(3), at(2), NaN, 1.5, -1, at(10), at(10, 30), 1e300];
    let s = createSession('s1');
    let okCount = 0;
    for (let i = 0; i < 400; i++) {
      const t = instants[(i * 7) % instants.length];
      const id = ids[(i * 3) % ids.length] + (i % 11 === 0 ? i : '');
      const result: SessionResult | Session = [
        () => startContraction(s, id, t),
        () => endContraction(s, t),
        () => undoLast(s),
        () => removeContraction(s, id),
        () => recordAlert(s, { kind: 'met', since: t }),
      ][i % 5]();
      if ('ok' in result) {
        if (result.ok) {
          okCount++;
          expect(isValidSession(result.session)).toBe(true);
          s = result.session;
        }
      } else {
        expect(isValidSession(result) || !isValidSession(s)).toBe(true);
        if (isValidSession(result)) s = result;
      }
    }
    expect(okCount).toBeGreaterThan(20);
    expect(isValidSession(s)).toBe(true);
  });

  it('keeps the invariants after every operation', () => {
    let s = createSession('s1');
    s = expectOk(startContraction(s, 'a', at(0)));
    s = expectOk(endContraction(s, at(0, 40)));
    s = expectOk(startContraction(s, 'b', at(5)));
    expect(isValidSession(s)).toBe(true);
    s = expectOk(removeContraction(s, 'a'));
    expect(isValidSession(s)).toBe(true);
  });

  it('records a realistic sequence of start, end and undo', () => {
    let s = createSession('s1');
    s = expectOk(startContraction(s, 'a', at(0)));
    s = expectOk(endContraction(s, at(0, 40)));
    s = expectOk(startContraction(s, 'b', at(5)));
    s = expectOk(undoLast(s));
    expect(s.contractions.map((c) => c.id)).toEqual(['a']);
    s = expectOk(startContraction(s, 'c', at(6)));
    s = expectOk(endContraction(s, at(6, 30)));
    expect(s.contractions).toEqual([
      { id: 'a', start: at(0), end: at(0, 40) },
      { id: 'c', start: at(6), end: at(6, 30) },
    ]);
    expect(isValidSession(s)).toBe(true);
  });

  it('allows a new contraction after undoing the one in progress', () => {
    const s = expectOk(undoLast(inProgress));
    expect(startContraction(s, 'x', at(9)).ok).toBe(true);
  });

  it('allows ending a contraction at the same instant it started', () => {
    const started = expectOk(startContraction(createSession('s1'), 'a', at(0)));
    expect(expectOk(endContraction(started, at(0))).contractions[0].end).toBe(at(0));
  });

  it('removing the contraction in progress lets the user start another', () => {
    const s = expectOk(removeContraction(inProgress, 'c2'));
    expect(startContraction(s, 'x', at(9)).ok).toBe(true);
  });

  it('removing a middle contraction keeps the session valid', () => {
    const three = sessionWith(contractionsAt(T0, [0, 5 * MIN, 10 * MIN]));
    const s = expectOk(removeContraction(three, 'c2'));
    expect(s.contractions.map((c) => c.id)).toEqual(['c1', 'c3']);
    expect(isValidSession(s)).toBe(true);
  });

  it('keeps the recorded alert when undoing or removing contractions', () => {
    const alerted = sessionWith(contractionsAt(T0, [0, 5 * MIN]), at(120));
    expect(expectOk(undoLast(alerted)).alertShownAt).toBe(at(120));
    expect(expectOk(removeContraction(alerted, 'c1')).alertShownAt).toBe(at(120));
  });

  it('keeps the session id and alert through start and end', () => {
    const alerted = sessionWith([], at(120));
    const s = expectOk(startContraction(alerted, 'a', at(130)));
    expect(s.id).toBe('s1');
    expect(expectOk(endContraction(s, at(131))).alertShownAt).toBe(at(120));
  });
});

describe('recordAlert (case F, T-02 part)', () => {
  const base = sessionWith(contractionsAt(T0, [0]));

  it('stores since when met and nothing was recorded', () => {
    expect(recordAlert(base, { kind: 'met', since: at(120) }).alertShownAt).toBe(at(120));
  });

  it('ignores a met status whose since is not a valid instant', () => {
    expect(recordAlert(base, { kind: 'met', since: NaN })).toBe(base);
    expect(recordAlert(base, { kind: 'met', since: 1e300 })).toBe(base);
  });

  it('keeps the same session on not-met', () => {
    expect(recordAlert(base, { kind: 'not-met', blocksMet: 3, blocksNeeded: 12 })).toBe(base);
  });

  it('keeps the first instant after not-met or a second met', () => {
    const recorded = recordAlert(base, { kind: 'met', since: at(120) });
    expect(recordAlert(recorded, { kind: 'not-met', blocksMet: 0, blocksNeeded: 12 })).toBe(
      recorded,
    );
    expect(recordAlert(recorded, { kind: 'met', since: at(150) })).toBe(recorded);
    expect(recorded.alertShownAt).toBe(at(120));
  });

  it('records the alert again only if it was never recorded, after not-met then met', () => {
    const afterNotMet = recordAlert(base, { kind: 'not-met', blocksMet: 1, blocksNeeded: 12 });
    expect(afterNotMet.alertShownAt).toBeNull();
    expect(recordAlert(afterNotMet, { kind: 'met', since: at(200) }).alertShownAt).toBe(at(200));
  });

  it('does not touch the contractions when recording', () => {
    expect(recordAlert(base, { kind: 'met', since: at(120) }).contractions).toBe(base.contractions);
  });
});

describe('isValidSession', () => {
  it('rejects a value whose getter throws instead of throwing', () => {
    const value = {
      get id(): string {
        throw new Error('boom');
      },
      contractions: [],
      alertShownAt: null,
    };
    expect(isValidSession(value)).toBe(false);
  });

  it('rejects a Proxy that throws on every read instead of throwing', () => {
    const value = new Proxy(
      {},
      {
        get(): never {
          throw new Error('boom');
        },
      },
    );
    expect(isValidSession(value)).toBe(false);
  });

  it('accepts valid sessions', () => {
    expect(isValidSession(createSession('s1'))).toBe(true);
    expect(
      isValidSession(
        sessionWith(contractionsAt(T0, [0, 5 * MIN], 45_000, { lastInProgress: true })),
      ),
    ).toBe(true);
  });

  it.each([
    ['unordered', contractionsAt(T0, [5 * MIN, 0])],
    ['end before start', [{ id: 'a', start: at(1), end: at(0) }]],
    [
      'overlap',
      [
        { id: 'a', start: at(0), end: at(2) },
        { id: 'b', start: at(1), end: at(3) },
      ],
    ],
    [
      'in progress not last',
      [
        { id: 'a', start: at(0), end: null },
        { id: 'b', start: at(1), end: at(2) },
      ],
    ],
    [
      'duplicate id',
      [
        { id: 'a', start: at(0), end: at(1) },
        { id: 'a', start: at(2), end: at(3) },
      ],
    ],
    ['NaN start', [{ id: 'a', start: NaN, end: null }]],
  ])('rejects %s', (_name, contractions) => {
    expect(isValidSession(sessionWith(contractions))).toBe(false);
  });

  it('rejects malformed input without throwing', () => {
    expect(isValidSession(null)).toBe(false);
    expect(isValidSession({ id: 1, contractions: 'x' })).toBe(false);
    expect(isValidSession({ id: 's', contractions: [null], alertShownAt: null })).toBe(false);
  });

  it('accepts a contraction whose end equals its start', () => {
    expect(isValidSession(sessionWith([{ id: 'a', start: at(0), end: at(0) }]))).toBe(true);
  });

  it('accepts a start equal to the previous end', () => {
    expect(
      isValidSession(
        sessionWith([
          { id: 'a', start: at(0), end: at(1) },
          { id: 'b', start: at(1), end: null },
        ]),
      ),
    ).toBe(true);
  });

  it('rejects a duplicate id even when one contraction is in progress', () => {
    expect(
      isValidSession(
        sessionWith([
          { id: 'a', start: at(0), end: at(1) },
          { id: 'a', start: at(2), end: null },
        ]),
      ),
    ).toBe(false);
  });

  it('rejects an in-progress contraction that starts before the previous end', () => {
    expect(
      isValidSession(
        sessionWith([
          { id: 'a', start: at(0), end: at(5) },
          { id: 'b', start: at(3), end: null },
        ]),
      ),
    ).toBe(false);
  });

  it('rejects an empty id and a non-finite end', () => {
    expect(isValidSession(sessionWith([{ id: '', start: at(0), end: null }]))).toBe(false);
    expect(isValidSession(sessionWith([{ id: 'a', start: at(0), end: Infinity }]))).toBe(false);
  });

  it('rejects a bad alertShownAt', () => {
    expect(isValidSession(sessionWith([], NaN))).toBe(false);
    expect(isValidSession({ id: 's', contractions: [], alertShownAt: '1' })).toBe(false);
    expect(isValidSession({ id: 's', contractions: [] })).toBe(false);
  });

  it('survives a JSON round trip', () => {
    const s = sessionWith(
      contractionsAt(T0, [0, 5 * MIN], 45_000, { lastInProgress: true }),
      at(3),
    );
    expect(isValidSession(JSON.parse(JSON.stringify(s)))).toBe(true);
  });

  it('rejects instants outside the Date range and non-integers', () => {
    expect(isValidSession(sessionWith([{ id: 'a', start: -1e300, end: 1e300 }]))).toBe(false);
    expect(isValidSession(sessionWith([{ id: 'a', start: at(0), end: 1e300 }]))).toBe(false);
    expect(isValidSession(sessionWith([{ id: 'a', start: at(0) + 0.5, end: null }]))).toBe(false);
    expect(isValidSession(sessionWith([], 1e300))).toBe(false);
    expect(isValidSession(sessionWith([], T0 + 0.5))).toBe(false);
  });

  describe('session with an empty id', () => {
    const invalid = createSession('');

    it('is rejected by every reducer with invalid-session', () => {
      expect(startContraction(invalid, 'a', 0)).toEqual({ ok: false, error: 'invalid-session' });
      expect(endContraction(invalid, 0)).toEqual({ ok: false, error: 'invalid-session' });
      expect(undoLast(invalid)).toEqual({ ok: false, error: 'invalid-session' });
      expect(removeContraction(invalid, 'a')).toEqual({ ok: false, error: 'invalid-session' });
    });

    it('is left unchanged by recordAlert', () => {
      expect(recordAlert(invalid, { kind: 'met', since: 0 } as CriterionStatus)).toBe(invalid);
    });

    it('is not a valid session', () => {
      expect(isValidSession(invalid)).toBe(false);
    });
  });
});
