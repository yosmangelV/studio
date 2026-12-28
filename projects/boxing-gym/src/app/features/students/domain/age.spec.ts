import { isMinor, toIsoDate } from './age';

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

describe('toIsoDate', () => {
  it('formats the local calendar day with zero padding', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
