import {
  checkPersistable,
  MAX_RAW_LENGTH,
  parsePersistedSession,
  SESSION_BACKUP_KEY,
  SESSION_STORAGE_KEY,
  SESSION_NEWER_KEY,
  SessionRecoveryReason,
} from './session-schema';
import { SessionLoadResult, SessionSaveResult, SessionStore } from './session-store';
import { Session } from './domain/types';

/** The subset of `Storage` the store needs. The global `localStorage` is injected by the caller. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const QUOTA_CODES: readonly number[] = [22, 1014];

function isQuotaError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { name, code } = error as { name?: unknown; code?: unknown };
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    QUOTA_CODES.includes(code as number)
  );
}

export class LocalStorageSessionStore implements SessionStore {
  constructor(private readonly storage: StorageLike) {}

  load(): SessionLoadResult {
    let raw: string | null;
    try {
      raw = this.storage.getItem(SESSION_STORAGE_KEY);
    } catch {
      return { kind: 'recovered', reason: 'storage-unavailable' };
    }
    if (raw === null) return { kind: 'empty' };
    if (raw.length > MAX_RAW_LENGTH) return { kind: 'recovered', reason: 'too-large' };

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return this.recover(raw, 'corrupt-json');
    }
    const parsed = parsePersistedSession(parsedJson);
    return parsed.ok
      ? { kind: 'loaded', session: parsed.session }
      : this.recover(raw, parsed.reason);
  }

  save(session: Session): SessionSaveResult {
    const check = checkPersistable(session);
    if (!check.ok) return { ok: false, error: check.error };
    try {
      this.storage.setItem(SESSION_STORAGE_KEY, check.text);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: isQuotaError(error) ? 'quota-exceeded' : 'unavailable' };
    }
  }

  clear(): void {
    try {
      this.storage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Nothing useful to do: the next load reports the problem.
    }
  }

  /**
   * Keeps the unreadable text once, never overwriting an earlier copy, and reports
   * why. Data from a newer schema version goes to its own key.
   */
  private recover(raw: string, reason: SessionRecoveryReason): SessionLoadResult {
    try {
      const key = reason === 'unsupported-version' ? SESSION_NEWER_KEY : SESSION_BACKUP_KEY;
      if (this.storage.getItem(key) === null) this.storage.setItem(key, raw);
    } catch {
      // The backup is best effort.
    }
    return { kind: 'recovered', reason };
  }
}
