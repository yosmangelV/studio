import { Contraction, CriterionStatus, EpochMs, Session } from './types';

export type SessionErrorCode =
  | 'contraction-in-progress'
  | 'no-contraction-in-progress'
  | 'end-before-start'
  | 'start-before-previous'
  | 'not-found'
  | 'empty'
  | 'invalid-instant'
  | 'invalid-id'
  | 'duplicate-id'
  | 'invalid-session';

export type SessionResult =
  | { readonly ok: true; readonly session: Session }
  | { readonly ok: false; readonly error: SessionErrorCode };

/*
 * Session invariants (checked by isValidSession):
 *  - contractions are ordered by start;
 *  - at most one is in progress (end === null) and it is always the last;
 *  - end >= start for every finished contraction;
 *  - each start is >= the end of the previous contraction;
 *  - ids are non-empty and unique (enforced on start).
 * Every function is pure: it never mutates its input.
 */

/** Longest id accepted for a session or a contraction. */
export const MAX_ID_LENGTH = 64;

/** Largest time value a JS Date accepts (ms). */
const MAX_EPOCH_MS = 8.64e15;

const isEpoch = (value: unknown): value is EpochMs =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_EPOCH_MS;

const succeed = (session: Session): SessionResult => ({ ok: true, session });
const fail = (error: SessionErrorCode): SessionResult => ({ ok: false, error });

const withContractions = (session: Session, contractions: readonly Contraction[]): Session => ({
  ...session,
  contractions,
});

const hasValidId = (session: Session): boolean =>
  typeof session.id === 'string' && session.id !== '' && session.id.length <= MAX_ID_LENGTH;

/**
 * Creates an empty session. Callers pass a non-empty id (the app uses `newId()`);
 * every reducer below rejects a session with an empty id with `invalid-session`,
 * so an invalid session can never be extended (and `isValidSession` rejects it on save).
 */
export function createSession(id: string): Session {
  return { id, contractions: [], alertShownAt: null };
}

/**
 * Starts a contraction at `at`. Fails with `invalid-instant` for a non-epoch `at`,
 * `invalid-id` for an empty id, `duplicate-id` for an id already in the session,
 * `contraction-in-progress` while another one is open, and `start-before-previous`
 * if `at` precedes the previous end.
 */
export function startContraction(session: Session, id: string, at: EpochMs): SessionResult {
  if (!hasValidId(session)) return fail('invalid-session');
  if (!isEpoch(at)) return fail('invalid-instant');
  if (typeof id !== 'string' || id === '' || id.length > MAX_ID_LENGTH) return fail('invalid-id');
  if (session.contractions.some((c) => c.id === id)) return fail('duplicate-id');
  const last = session.contractions.at(-1);
  if (last) {
    if (last.end === null) return fail('contraction-in-progress');
    if (at < last.end) return fail('start-before-previous');
  }
  return succeed(
    withContractions(session, [...session.contractions, { id, start: at, end: null }]),
  );
}

/** Ends the contraction in progress at `at`. Fails with `invalid-instant` for a non-epoch `at`. */
export function endContraction(session: Session, at: EpochMs): SessionResult {
  if (!hasValidId(session)) return fail('invalid-session');
  if (!isEpoch(at)) return fail('invalid-instant');
  const last = session.contractions.at(-1);
  if (!last || last.end !== null) return fail('no-contraction-in-progress');
  if (at < last.start) return fail('end-before-start');
  return succeed(
    withContractions(session, [...session.contractions.slice(0, -1), { ...last, end: at }]),
  );
}

/**
 * Removes the most recent contraction, whether it is in progress or finished
 * (a mistaken tap is undone either way). Fails with `empty` when there is none.
 */
export function undoLast(session: Session): SessionResult {
  if (!hasValidId(session)) return fail('invalid-session');
  if (session.contractions.length === 0) return fail('empty');
  return succeed(withContractions(session, session.contractions.slice(0, -1)));
}

/** Removes the contraction with the given id. Removing from any position keeps the invariants. */
export function removeContraction(session: Session, id: string): SessionResult {
  if (!hasValidId(session)) return fail('invalid-session');
  if (!session.contractions.some((c) => c.id === id)) return fail('not-found');
  return succeed(
    withContractions(
      session,
      session.contractions.filter((c) => c.id !== id),
    ),
  );
}

/**
 * Records that the alert was shown. Only a `met` status on a session with no
 * recorded alert and a valid `since` changes anything; otherwise the same session is returned.
 */
export function recordAlert(session: Session, status: CriterionStatus): Session {
  if (
    !hasValidId(session) ||
    status.kind !== 'met' ||
    session.alertShownAt !== null ||
    !isEpoch(status.since)
  )
    return session;
  return { ...session, alertShownAt: status.since };
}

/**
 * Checks the session invariants. Safe on untrusted input (e.g. parsed storage). Never throws:
 * a getter or a Proxy trap that throws while being read makes the value invalid.
 */
export function isValidSession(value: unknown): value is Session {
  try {
    return checkSession(value);
  } catch {
    return false;
  }
}

function checkSession(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const { id, contractions, alertShownAt } = value as Partial<Session>;
  if (
    typeof id !== 'string' ||
    id === '' ||
    id.length > MAX_ID_LENGTH ||
    !Array.isArray(contractions)
  )
    return false;
  if (alertShownAt !== null && !isEpoch(alertShownAt)) return false;

  const ids = new Set<string>();
  let previousEnd: EpochMs | null = null;
  for (let i = 0; i < contractions.length; i++) {
    const c = contractions[i] as Partial<Contraction> | null;
    if (typeof c !== 'object' || c === null) return false;
    if (typeof c.id !== 'string' || c.id === '' || c.id.length > MAX_ID_LENGTH || ids.has(c.id))
      return false;
    ids.add(c.id);
    if (!isEpoch(c.start)) return false;
    if (previousEnd !== null && c.start < previousEnd) return false;
    if (c.end === null) {
      if (i !== contractions.length - 1) return false;
      previousEnd = c.start;
    } else {
      if (!isEpoch(c.end) || c.end < c.start) return false;
      previousEnd = c.end;
    }
  }
  return true;
}
