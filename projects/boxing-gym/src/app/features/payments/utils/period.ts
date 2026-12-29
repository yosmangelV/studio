// A billing period is a month, keyed as 'YYYY-MM' (the API's period_year/period_month).

const PERIOD_KEY = /^(\d{4})-(\d{2})$/;
/** Same bounds the API accepts. */
const MIN_YEAR = 2020;
const MAX_YEAR = 2100;

export function currentPeriod(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Parses 'YYYY-MM'; partial or out of range values (a browser without type=month) give null. */
export function parsePeriod(period: string | null | undefined): { year: number; month: number } | null {
  const match = PERIOD_KEY.exec(period ?? '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) return null;
  return { year, month };
}

/** "Noviembre de 2026": Intl gives "noviembre de 2026", and only the first letter is raised. */
export function periodLabel(year: number, month: number): string {
  const label = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Empty when the key is not a valid period. */
export function periodLabelFromKey(period: string): string {
  const parsed = parsePeriod(period);
  return parsed ? periodLabel(parsed.year, parsed.month) : '';
}

export function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** "Mensualidad de enero de 2027". */
export function monthlyFeeLabel(year: number, month: number): string {
  return `Mensualidad de ${lowerFirst(periodLabel(year, month))}`;
}
