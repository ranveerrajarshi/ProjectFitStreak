/**
 * Local calendar date helpers (avoids UTC timezone drift when comparing YYYY-MM-DD strings).
 */

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatLocalDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayISO(): string {
  return formatLocalDateISO(new Date());
}

/**
 * Strictly validates that a YYYY-MM-DD string represents a real Gregorian calendar date.
 * Rejects impossible dates like "2026-02-30" or "2026-13-01".
 */
export function isValidCalendarDate(dateStr: string): boolean {
  if (typeof dateStr !== 'string') return false;
  const match = ISO_DATE_REGEX.exec(dateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const testDate = new Date(year, month - 1, day);
  return (
    testDate.getFullYear() === year &&
    testDate.getMonth() === month - 1 &&
    testDate.getDate() === day
  );
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function isFutureDate(dateStr: string, referenceISO: string = todayISO()): boolean {
  if (!isValidCalendarDate(dateStr)) return false;
  return dateStr > referenceISO;
}

/**
 * Returns (laterISO - earlierISO) in whole calendar days.
 */
export function diffCalendarDays(earlierISO: string, laterISO: string): number {
  const a = parseLocalDate(earlierISO);
  const b = parseLocalDate(laterISO);
  const msPerDay = 86_400_000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function addDaysISO(dateStr: string, deltaDays: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + deltaDays);
  return formatLocalDateISO(d);
}

/**
 * Rubric definition: "This week" means the last 7 days, including today and the 6 days before it.
 * Returned in chronological order: [today - 6, ..., today].
 */
export function getLast7DaysISO(referenceISO: string = todayISO()): string[] {
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    days.push(addDaysISO(referenceISO, -i));
  }
  return days;
}

export function formatShortDay(dateStr: string): string {
  if (!isValidCalendarDate(dateStr)) return dateStr;
  return parseLocalDate(dateStr).toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatReadableDate(dateStr: string): string {
  if (!isValidCalendarDate(dateStr)) return dateStr;
  return parseLocalDate(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCompactDate(dateStr: string): string {
  if (!isValidCalendarDate(dateStr)) return dateStr;
  return parseLocalDate(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatRelativeDayLabel(dateStr: string, refISO: string = todayISO()): string {
  if (!isValidCalendarDate(dateStr)) return dateStr;
  const diff = diffCalendarDays(dateStr, refISO);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff > 1 && diff < 7) return `${diff} days ago`;
  return formatReadableDate(dateStr);
}
