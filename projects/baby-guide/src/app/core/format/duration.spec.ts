import { describe, expect, it } from 'vitest';
import { formatClock, formatDuration, formatMinutes } from './duration';

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [45_000, '0:45'],
    [65_000, '1:05'],
    [59_999, '0:59'],
    [3_723_000, '1:02:03'],
  ])('formats %i ms as %s', (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });

  it.each([null, undefined, -1, Number.NaN, Number.POSITIVE_INFINITY])('returns "-" for %s', (v) => {
    expect(formatDuration(v)).toBe('-');
  });
});

describe('formatMinutes', () => {
  it.each([
    [0, '0 min'],
    [4 * 60_000, '4 min'],
    [60 * 60_000, '1 h'],
    [65 * 60_000, '1 h 5 min'],
  ])('formats %i ms as %s', (ms, expected) => {
    expect(formatMinutes(ms)).toBe(expected);
  });

  it('rounds to the nearest minute', () => {
    expect(formatMinutes(89_000)).toBe('1 min');
  });

  it.each([null, -5, Number.NaN])('returns "-" for %s', (v) => {
    expect(formatMinutes(v)).toBe('-');
  });
});

describe('formatClock', () => {
  it('formats 24 h HH:MM in the given time zone', () => {
    expect(formatClock(Date.UTC(2030, 0, 1, 9, 5), 'UTC')).toBe('09:05');
    expect(formatClock(Date.UTC(2030, 0, 1, 0, 7), 'UTC')).toBe('00:07');
    expect(formatClock(Date.UTC(2030, 0, 1, 23, 59), 'UTC')).toBe('23:59');
  });

  it('applies the time zone offset', () => {
    expect(formatClock(Date.UTC(2030, 0, 1, 10, 0), 'Asia/Tokyo')).toBe('19:00');
  });

  it('returns "-" for a non finite instant', () => {
    expect(formatClock(Number.NaN, 'UTC')).toBe('-');
  });
});
