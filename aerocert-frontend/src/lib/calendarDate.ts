export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export const IMPOSSIBLE_DATE_MESSAGE = 'This date does not exist.';
export const DATE_FORMAT_MESSAGE = 'Use the format YYYY-MM-DD.';

export function typedDateProblem(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return DATE_FORMAT_MESSAGE;
  return isValidCalendarDate(value) ? null : IMPOSSIBLE_DATE_MESSAGE;
}

export function isImpossibleCalendarDate(value: unknown): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isValidCalendarDate(value);
}

/** A date written day first (05/12/2026, 5.12.2026, 05-12-2026) as YYYY-MM-DD, or null when it is not one. */
export function dayFirstDate(value: string): string | null {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value.trim());
  if (!match) return null;
  const iso = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  return isValidCalendarDate(iso) ? iso : null;
}

/** Why an imported date was refused, in words that end the sentence "<field> …". */
export function importedDateProblem(value: string): string {
  if (isImpossibleCalendarDate(value)) return 'is a date that does not exist';
  const dayFirst = /^(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}$/.exec(value.trim());
  if (dayFirst && Number(dayFirst[2]) > 12) return 'must be written day first, such as 17/07/2026';
  if (dayFirst) return 'is a date that does not exist';
  return 'must be a date, such as 2026-12-05 or 05/12/2026';
}
