/**
 * Generates every real calendar Friday (YYYY-MM-DD) between startDate and endDate inclusive.
 * Uses UTC arithmetic to avoid daylight-saving or local timezone date shifts.
 */
export function getFridaysInRange(startDateStr: string, endDateStr: string): string[] {
  if (!startDateStr || !endDateStr) return [];
  const startParts = startDateStr.split('-').map(Number);
  const endParts = endDateStr.split('-').map(Number);
  if (startParts.length !== 3 || endParts.length !== 3) return [];

  const [sy, sm, sd] = startParts;
  const [ey, em, ed] = endParts;
  if ([sy, sm, sd, ey, em, ed].some((n) => Number.isNaN(n))) return [];

  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (startMs > endMs) return [];

  const fridays: string[] = [];
  const cursor = new Date(startMs);
  // 5 = Friday in JS Date.getUTCDay()
  const day = cursor.getUTCDay();
  const offsetToFriday = (5 - day + 7) % 7;
  cursor.setUTCDate(cursor.getUTCDate() + offsetToFriday);

  while (cursor.getTime() <= endMs) {
    const y = cursor.getUTCFullYear();
    const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cursor.getUTCDate()).padStart(2, '0');
    fridays.push(`${y}-${m}-${d}`);
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }

  return fridays;
}

export function formatArabicDate(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatArabicDateTime(isoStr: string): string {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
