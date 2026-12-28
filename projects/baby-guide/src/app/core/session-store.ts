import { Session } from './domain/types';
import { SessionRecoveryReason } from './session-schema';

export type SessionLoadResult =
  | { readonly kind: 'empty' }
  | { readonly kind: 'loaded'; readonly session: Session }
  | { readonly kind: 'recovered'; readonly reason: SessionRecoveryReason };

export type SessionSaveResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly error: 'quota-exceeded' | 'unavailable' | 'too-large' | 'invalid';
    };

/**
 * Local persistence of the session. No method throws. `recovered` means stored
 * data could not be used: the caller starts a new session and warns the user.
 * `save` writes nothing and reports `invalid` or `too-large` when the session
 * could not be loaded back.
 */
export interface SessionStore {
  load(): SessionLoadResult;
  save(session: Session): SessionSaveResult;
  /** Removes the saved session only. The backup copies of unreadable data are kept. */
  clear(): void;
}
