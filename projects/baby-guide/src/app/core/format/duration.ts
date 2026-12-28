import { EpochMs } from '../domain/types';

/** Shown when a value is missing or not a finite, non-negative number. */
export const EMPTY_DURATION = '-';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

function isValid(ms: number | null | undefined): ms is number {
  return typeof ms === 'number' && Number.isFinite(ms) && ms >= 0;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats a duration as `m:ss` or `h:mm:ss` (seconds truncated).
 * Returns `-` for null, undefined, NaN, infinite or negative values.
 */
export function formatDuration(ms: number | null | undefined): string {
  if (!isValid(ms)) return EMPTY_DURATION;
  const totalSeconds = Math.floor(ms / MS_PER_SECOND);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  const totalMinutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  if (totalMinutes < MINUTES_PER_HOUR) return `${totalMinutes}:${pad(seconds)}`;
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  return `${hours}:${pad(totalMinutes % MINUTES_PER_HOUR)}:${pad(seconds)}`;
}

/**
 * Formats a duration in whole minutes: `4 min`, `1 h`, `1 h 5 min` (rounded to the nearest minute).
 * Returns `-` for invalid input, same as `formatDuration`.
 */
export function formatMinutes(ms: number | null | undefined): string {
  if (!isValid(ms)) return EMPTY_DURATION;
  const totalMinutes = Math.round(ms / (MS_PER_SECOND * SECONDS_PER_MINUTE));
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** Formats an instant as 24 h `HH:MM` in the given time zone (device zone by default). */
export function formatClock(epoch: EpochMs, timeZone?: string): string {
  if (!Number.isFinite(epoch)) return EMPTY_DURATION;
  return new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(epoch);
}
