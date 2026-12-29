/** Age of majority in Spain; same rule as the API (`students_normalize` trigger and `rules.py`). */
export const ADULT_AGE = 18;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Time zone of the gym and of the API: "today" and ages are always computed on this calendar. */
export const SPAIN_TIME_ZONE = 'Europe/Madrid';

const spainDateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: SPAIN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar day in Europe/Madrid as `YYYY-MM-DD`, independent of the device time zone. */
export function todayInSpain(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    spainDateFormat.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts['year']}-${parts['month']}-${parts['day']}`;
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
