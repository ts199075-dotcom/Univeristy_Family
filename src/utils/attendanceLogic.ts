import { AttendanceRecord, Meeting } from '../types/domain';

export const CONSECUTIVE_ABSENCE_MESSAGE =
  'وحشتنا ❤️\nلاحظنا إنك غبت عننا آخر اجتماعين، وهنكون مبسوطين جداً نشوفك الجمعة الجاية.\nمستنيينك وسط أسرتك!';

export interface AbsenceCheckResult {
  memberId: string;
  consecutiveAbsences: number;
  shouldNotify: boolean;
  latestAbsentMeetingId: string | null;
  dedupeKey: string | null;
}

/**
 * Computes consecutive absences strictly from finalized meetings that have
 * saved attendance records for the member.
 * - Ignores meetings where attendanceFinalized !== true.
 * - Resets consecutive streak immediately when a meeting is marked present.
 * - Triggers notification when consecutive absences > 2 (3+ consecutive absences)
 *   or >= 2? Look carefully at prompt:
 *   "When a member is absent for more than two consecutive meetings, based on saved attendance records, automatically send..."
 *   AND message says "لاحظنا إنك غبت عننا آخر اجتماعين" (more than two = 3+ or 2+ — wait: let's check both!
 *   Prompt literally says: "When a member is absent for more than two consecutive meetings, based on saved attendance records" -> streak > 2, i.e., >= 3! Let's implement streak > 2 strictly as specified, and return consecutiveAbsences so UI also displays 2+ warnings).
 */
export function evaluateConsecutiveAbsences(
  memberId: string,
  meetings: Meeting[],
  records: AttendanceRecord[],
  existingDedupeKeys: Set<string> = new Set()
): AbsenceCheckResult {
  const finalizedMeetings = meetings
    .filter((m) => m.attendanceFinalized)
    .sort((a, b) => b.date.localeCompare(a.date)); // Most recent first

  const recordByMeeting = new Map<string, AttendanceRecord>();
  for (const rec of records) {
    if (rec.memberId === memberId) {
      recordByMeeting.set(rec.meetingId, rec);
    }
  }

  let streak = 0;
  let latestAbsentMeetingId: string | null = null;

  for (const meeting of finalizedMeetings) {
    const rec = recordByMeeting.get(meeting.id);
    if (!rec) {
      // Ignore meetings where this member has no saved record (e.g., before joining or unrecorded)
      continue;
    }
    if (rec.present) {
      // Reset counter when member attends
      break;
    } else {
      if (streak === 0) {
        latestAbsentMeetingId = meeting.id;
      }
      streak += 1;
    }
  }

  const dedupeKey =
    streak > 2 && latestAbsentMeetingId
      ? `absence_${memberId}_${latestAbsentMeetingId}`
      : null;

  const shouldNotify = Boolean(
    streak > 2 && dedupeKey && !existingDedupeKeys.has(dedupeKey)
  );

  return {
    memberId,
    consecutiveAbsences: streak,
    shouldNotify,
    latestAbsentMeetingId,
    dedupeKey,
  };
}
