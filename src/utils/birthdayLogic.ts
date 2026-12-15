import { CombinedUser } from '../types/domain';

export interface UpcomingBirthday {
  uid: string;
  fullName: string;
  birthday: string; // YYYY-MM-DD
  daysUntil: number;
  isToday: boolean;
  turningAge: number | null;
  dedupeKey: string;
}

export interface CairoDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string; // YYYY-MM-DD
}

/**
 * Extracts exact current date/time in Africa/Cairo timezone.
 */
export function getCairoDateParts(referenceDate: Date = new Date()): CairoDateParts {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(referenceDate);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const year = Number(map.year || referenceDate.getUTCFullYear());
  const month = Number(map.month || referenceDate.getUTCMonth() + 1);
  const day = Number(map.day || referenceDate.getUTCDate());
  const rawHour = Number(map.hour || 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute || 0);
  const second = Number(map.second || 0);

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${mm}-${dd}`,
  };
}

/**
 * Returns milliseconds remaining until the next 12:00:02 AM in Africa/Cairo timezone.
 */
export function getMsUntilNextCairoMidnight(referenceDate: Date = new Date()): number {
  const cairo = getCairoDateParts(referenceDate);
  const elapsedTodayMs = ((cairo.hour * 60 + cairo.minute) * 60 + cairo.second) * 1000;
  const dayMs = 24 * 60 * 60 * 1000;
  const remaining = dayMs - elapsedTodayMs + 2000; // +2s buffer past 00:00:00
  return Math.max(2000, remaining);
}

/**
 * Creates a Date representing the Cairo calendar day (year-month-day at noon UTC)
 * so upcoming birthday calculations always align with Egypt time.
 */
export function getCairoReferenceDate(referenceDate: Date = new Date()): Date {
  const cairo = getCairoDateParts(referenceDate);
  return new Date(Date.UTC(cairo.year, cairo.month - 1, cairo.day, 12, 0, 0));
}

/**
 * Calculates exact current age in whole years from a YYYY-MM-DD birthday string.
 * Returns undefined if invalid, unrealistically old (< 1920), or out of range.
 */
export function calculateAgeFromBirthday(
  birthday?: string,
  referenceDate: Date = new Date()
): number | undefined {
  if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return undefined;
  const [y, m, d] = birthday.split('-').map(Number);
  if (y < 1920 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;

  const checkDate = new Date(Date.UTC(y, m - 1, d));
  if (
    checkDate.getUTCFullYear() !== y ||
    checkDate.getUTCMonth() !== m - 1 ||
    checkDate.getUTCDate() !== d
  ) {
    return undefined;
  }

  const cairo = getCairoDateParts(referenceDate);
  let age = cairo.year - y;
  if (cairo.month < m || (cairo.month === m && cairo.day < d)) {
    age -= 1;
  }
  if (age < 5 || age > 120) return undefined;
  return age;
}

/**
 * Finds birthdays within the next `windowDays` days (default 14 days), aligned to Africa/Cairo calendar day.
 * Uses deterministic yearly dedupeKey (`birthday_${uid}_${targetYear}`) to prevent duplicates.
 */
export function findUpcomingBirthdays(
  users: CombinedUser[],
  referenceDate: Date = new Date(),
  windowDays = 14
): UpcomingBirthday[] {
  const cairo = getCairoDateParts(referenceDate);
  const todayUtcMs = Date.UTC(cairo.year, cairo.month - 1, cairo.day);

  const results: UpcomingBirthday[] = [];

  for (const user of users) {
    if (user.status !== 'approved') continue;
    const birthday = user.privateInfo?.birthday;
    if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) continue;

    const [birthYear, birthMonth, birthDay] = birthday.split('-').map(Number);
    let targetYear = cairo.year;
    let nextBdayMs = Date.UTC(targetYear, birthMonth - 1, birthDay);

    if (nextBdayMs < todayUtcMs) {
      targetYear += 1;
      nextBdayMs = Date.UTC(targetYear, birthMonth - 1, birthDay);
    }

    const daysUntil = Math.round((nextBdayMs - todayUtcMs) / (1000 * 60 * 60 * 24));
    if (daysUntil >= 0 && daysUntil <= windowDays) {
      const turningAge = birthYear > 1920 ? targetYear - birthYear : null;
      results.push({
        uid: user.uid,
        fullName: user.fullName,
        birthday,
        daysUntil,
        isToday: daysUntil === 0,
        turningAge,
        dedupeKey: `birthday_${user.uid}_${targetYear}`,
      });
    }
  }

  return results.sort((a, b) => a.daysUntil - b.daysUntil);
}
