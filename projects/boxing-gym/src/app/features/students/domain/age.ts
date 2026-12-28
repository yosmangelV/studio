/** Age of majority in Spain; same rule as the API (`students_normalize` trigger and `rules.py`). */
export const ADULT_AGE = 18;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Local calendar day as `YYYY-MM-DD`, not UTC, so the minor check flips at local midnight. */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * A student is a minor on `today` when `birthDate + 18 years` is later than `today`.
 * Born on 29 February: the 18th birthday counts on 28 February (what PostgreSQL does with
 * `date + interval '18 years'`), because the target year is never a leap year.
 * Both arguments are `YYYY-MM-DD`; anything else is not a minor (the form shows its own error).
 */
export function isMinor(birthDate: string | null | undefined, today: string): boolean {
  const match = ISO_DATE.exec(birthDate ?? '');
  if (!match) return false;
  const [, year, month, day] = match;
  const adultDay = month === '02' && day === '29' ? '28' : day;
  const adultOn = `${Number(year) + ADULT_AGE}-${month}-${adultDay}`;
  return adultOn > today;
}
