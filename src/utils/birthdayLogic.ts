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

/**
 * Finds birthdays within the next `windowDays` days (default 14 days).
 * Uses deterministic yearly dedupeKey (`birthday_${uid}_${targetYear}`) to prevent duplicates.
 */
export function findUpcomingBirthdays(
  users: CombinedUser[],
  referenceDate: Date = new Date(),
  windowDays = 14
): UpcomingBirthday[] {
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();
  const refDay = referenceDate.getDate();
  const todayUtcMs = Date.UTC(refYear, refMonth, refDay);

  const results: UpcomingBirthday[] = [];

  for (const user of users) {
    if (user.status !== 'approved') continue;
    const birthday = user.privateInfo?.birthday;
    if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) continue;

    const [birthYear, birthMonth, birthDay] = birthday.split('-').map(Number);
    let targetYear = refYear;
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
