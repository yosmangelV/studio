import { currentPeriod, lowerFirst, monthlyFeeLabel, parsePeriod, periodLabel, periodLabelFromKey } from './period';

describe('period', () => {
  it('keys the current month as YYYY-MM', () => {
    expect(currentPeriod(new Date(2026, 0, 15))).toBe('2026-01');
    expect(currentPeriod(new Date(2026, 10, 2))).toBe('2026-11');
  });

  it('raises only the first letter of the label', () => {
    expect(periodLabel(2026, 11)).toBe('Noviembre de 2026');
  });

  it('labels a YYYY-MM key', () => {
    expect(periodLabelFromKey('2026-03')).toBe('Marzo de 2026');
  });

  it('parses only complete, in range periods', () => {
    expect(parsePeriod('2027-01')).toEqual({ year: 2027, month: 1 });
    for (const bad of ['', '2', '2027-', '2027-1', '2027-13', '2027-00', '1999-05', '2101-01', 'abcd-ef']) {
      expect(parsePeriod(bad)).toBeNull();
    }
  });

  it('gives an empty label for a partial key instead of a wrong month', () => {
    expect(periodLabelFromKey('2')).toBe('');
    expect(periodLabelFromKey('2027-')).toBe('');
    expect(periodLabelFromKey('2027-13')).toBe('');
  });

  it('builds the monthly fee label with a lower case month', () => {
    expect(monthlyFeeLabel(2027, 1)).toBe('Mensualidad de enero de 2027');
    expect(lowerFirst('Enero')).toBe('enero');
  });
});
