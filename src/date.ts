/**
 * Calendar-date helpers.
 *
 * A "date key" is a `YYYY-MM-DD` string in the user's **local** timezone.
 * Anything that answers "what day is it" must go through this module.
 *
 * Do not use `new Date().toISOString().split('T')[0]` for this. `toISOString()`
 * converts to UTC first, so the day rolls over at UTC midnight instead of local
 * midnight — 5am for a user at UTC+5. A habit logged at 2am would be recorded
 * against the previous day and could appear to break a streak.
 */

/** Local `YYYY-MM-DD` for a given Date. */
export function dateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Local `YYYY-MM-DD` for right now. */
export function todayKey(): string {
  return dateKey(new Date());
}

/**
 * Parse a date key into a Date at **local** midnight.
 *
 * `new Date('2026-08-13')` parses as UTC midnight, which is the previous day
 * for any negative UTC offset — use this instead whenever a key needs to become
 * a Date for local calendar arithmetic.
 */
export function parseDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Shift a date key by whole days, staying on local calendar days. */
export function addDays(key: string, days: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}
