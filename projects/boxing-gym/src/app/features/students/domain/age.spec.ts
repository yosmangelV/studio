import { isMinor, todayInSpain } from './age';

describe('isMinor', () => {
  it('is a minor the day before the 18th birthday', () => {
    expect(isMinor('2008-06-20', '2026-06-19')).toBe(true);
  });

  it('is an adult on the 18th birthday', () => {
    expect(isMinor('2008-06-20', '2026-06-20')).toBe(false);
  });

  it('counts 28 February as the 18th birthday for someone born on 29 February', () => {
    expect(isMinor('2008-02-29', '2026-02-27')).toBe(true);
    expect(isMinor('2008-02-29', '2026-02-28')).toBe(false);
  });

  it('is an adult long after the 18th birthday', () => {
    expect(isMinor('1990-01-01', '2026-12-28')).toBe(false);
  });

  it('is a minor when born today', () => {
    expect(isMinor('2026-12-28', '2026-12-28')).toBe(true);
  });

  it('is not a minor for an empty or malformed date', () => {
    expect(isMinor('', '2026-12-28')).toBe(false);
    expect(isMinor(null, '2026-12-28')).toBe(false);
    expect(isMinor('20/06/2013', '2026-12-28')).toBe(false);
  });
});

describe('todayInSpain', () => {
  afterEach(() => vi.useRealTimers());

  it('uses the Madrid calendar day, not the UTC one, after midnight in Madrid', () => {
    const now = new Date('2026-12-28T23:30:00Z'); // 28 Dec in UTC, 29 Dec 00:30 in Madrid (CET)
    expect(now.toISOString().slice(0, 10)).toBe('2026-12-28');
    expect(todayInSpain(now)).toBe('2026-12-29');
  });

  it('follows summer time (CEST, UTC+2)', () => {
    expect(todayInSpain(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
  });

  it('keeps the same day before midnight in Madrid, with zero padding', () => {
    expect(todayInSpain(new Date('2026-01-05T22:59:00Z'))).toBe('2026-01-05');
  });

  it('defaults to the current instant', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-10T12:00:00Z'));
    expect(todayInSpain()).toBe('2026-03-10');
  });
});
