import { isValidSession, MAX_ID_LENGTH } from './domain/session';
import { Contraction, Session } from './domain/types';

export const SESSION_SCHEMA_VERSION = 1;
export const SESSION_STORAGE_KEY = 'baby-guide.session';
/** Copy of unreadable (corrupt or invalid) text. Never overwritten once present. */
export const SESSION_BACKUP_KEY = 'baby-guide.session.corrupt';
/**
 * Copy of data written by a newer schema version. Kept apart from the corrupt
 * copy so a later app version can still read it; never overwritten once present.
 */
export const SESSION_NEWER_KEY = 'baby-guide.session.newer';

/** More contractions than this is treated as corrupt or hostile data. */
export const MAX_CONTRACTIONS = 2000;
/** Longest stored text the loader parses (characters). */
export const MAX_RAW_LENGTH = 1_000_000;

export type SessionRecoveryReason =
  | 'corrupt-json'
  | 'invalid-shape'
  | 'unsupported-version'
  | 'too-large'
  | 'storage-unavailable';

export type ParsedSession =
  | { readonly ok: true; readonly session: Session }
  | {
      readonly ok: false;
      readonly reason: Exclude<SessionRecoveryReason, 'corrupt-json' | 'storage-unavailable'>;
    };

/** What is written to storage. */
export interface PersistedSession {
  readonly version: number;
  readonly session: Session;
}

/**
 * Upgrades the payload of version N to version N + 1. Empty while the schema is
 * at version 1; add one entry per bump (key = the version it upgrades from).
 */
export const MIGRATIONS: Readonly<Record<number, (session: unknown) => unknown>> = {};

const invalid = (): ParsedSession => ({ ok: false, reason: 'invalid-shape' });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Copies only the validated fields, so nothing else from storage reaches the app. */
function clean(session: Session): Session {
  return {
    id: session.id,
    alertShownAt: session.alertShownAt,
    contractions: session.contractions.map(
      ({ id, start, end }): Contraction => ({ id, start, end }),
    ),
  };
}

/** Validates an already JSON-parsed value. Never throws. */
export function parsePersistedSession(raw: unknown): ParsedSession {
  if (!isRecord(raw)) return invalid();
  const version = raw['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return invalid();
  if (version > SESSION_SCHEMA_VERSION) return { ok: false, reason: 'unsupported-version' };

  let candidate: unknown = raw['session'];
  try {
    for (let v = version; v < SESSION_SCHEMA_VERSION; v++) {
      const migrate = MIGRATIONS[v];
      if (!migrate) return invalid();
      candidate = migrate(candidate);
    }
  } catch {
    return invalid();
  }

  if (!isRecord(candidate) || !Array.isArray(candidate['contractions'])) return invalid();
  if (candidate['contractions'].length > MAX_CONTRACTIONS)
    return { ok: false, reason: 'too-large' };
  if (!isValidSession(candidate)) return invalid();
  return { ok: true, session: clean(candidate) };
}

export type PersistCheck =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: 'too-large' | 'invalid' };

/**
 * Serializes a session only if `parsePersistedSession` would load it back, so a
 * save that succeeds is always readable by the next load. Never throws.
 */
export function checkPersistable(session: Session): PersistCheck {
  if (!isValidSession(session)) return { ok: false, error: 'invalid' };
  if (session.contractions.length > MAX_CONTRACTIONS) return { ok: false, error: 'too-large' };
  const payload: PersistedSession = { version: SESSION_SCHEMA_VERSION, session: clean(session) };
  const text = JSON.stringify(payload);
  // Defense in depth: a valid session stays far below this limit (about 300 KB at most).
  if (text.length > MAX_RAW_LENGTH) return { ok: false, error: 'too-large' };
  return { ok: true, text };
}
