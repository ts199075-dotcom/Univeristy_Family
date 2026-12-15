import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { formatArabicDate, getFridaysInRange } from '../src/utils/fridays';
import {
  CONSECUTIVE_ABSENCE_MESSAGE,
  evaluateConsecutiveAbsences,
} from '../src/utils/attendanceLogic';
import {
  calculateAgeFromBirthday,
  findUpcomingBirthdays,
  getCairoDateParts,
  getMsUntilNextCairoMidnight,
} from '../src/utils/birthdayLogic';
import {
  EGYPTIAN_FACULTIES,
  EGYPTIAN_JOBS,
  EGYPTIAN_UNIVERSITIES,
  OTHER_OPTION,
  resolveCustomSelectValue,
  splitSelectAndCustomValue,
  STUDY_YEAR_OPTIONS,
} from '../src/data/egyptianUniversities';
import {
  gradeExamMcqs,
  isExamWindowOpen,
  validateQuestionTotalMarks,
} from '../src/utils/examLogic';
import { AttendanceRecord, CombinedUser, Exam, ExamQuestion, Meeting } from '../src/types/domain';
import { HERO_BACKGROUND_IMAGE, INITIAL_PUBLIC_GALLERY } from '../src/data/publicGallerySeed';

describe('Calendar Friday Generator (اللقاءات والاجتماعات)', () => {
  it('generates every real calendar Friday in 2026 accurately', () => {
    const fridays2026 = getFridaysInRange('2026-01-01', '2026-12-31');
    expect(fridays2026.length).toBe(52);
    expect(fridays2026[0]).toBe('2026-01-02');
    expect(fridays2026[fridays2026.length - 1]).toBe('2026-12-25');

    for (const dateStr of fridays2026) {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      expect(dayOfWeek).toBe(5);
    }
  });

  it('returns empty array on inverted or invalid date range and formats Arabic dates cleanly', () => {
    expect(getFridaysInRange('2026-12-31', '2026-01-01')).toEqual([]);
    expect(getFridaysInRange('', '2026-12-31')).toEqual([]);
    expect(formatArabicDate('2026-01-02')).toContain('الجمعة');
  });
});

describe('Consecutive Absence Detection & Care Automation', () => {
  const mkMeeting = (id: string, date: string, finalized = true): Meeting => ({
    id,
    academicYearId: 'year_2026',
    date,
    lessonTitle: `لقاء ${date}`,
    attendanceFinalized: finalized,
    createdBy: 'sec_1',
    createdAt: date,
    updatedAt: date,
  });

  const mkRecord = (meetingId: string, meetingDate: string, present: boolean): AttendanceRecord => ({
    id: `${meetingId}_member_1`,
    meetingId,
    academicYearId: 'year_2026',
    meetingDate,
    memberId: 'member_1',
    present,
    recordedBy: 'sec_1',
    updatedAt: meetingDate,
  });

  it('triggers notification strictly when consecutive absences exceed 2 finalized meetings', () => {
    const meetings = [
      mkMeeting('m1', '2026-01-02', true),
      mkMeeting('m2', '2026-01-09', true),
      mkMeeting('m3', '2026-01-16', true),
      mkMeeting('m4', '2026-01-23', true),
    ];

    // Attended m1, absent m2, m3, m4 => 3 consecutive absences (> 2)
    const records = [
      mkRecord('m1', '2026-01-02', true),
      mkRecord('m2', '2026-01-09', false),
      mkRecord('m3', '2026-01-16', false),
      mkRecord('m4', '2026-01-23', false),
    ];

    const res = evaluateConsecutiveAbsences('member_1', meetings, records);
    expect(res.consecutiveAbsences).toBe(3);
    expect(res.shouldNotify).toBe(true);
    expect(res.latestAbsentMeetingId).toBe('m4');
    expect(res.dedupeKey).toBe('absence_member_1_m4');
    expect(CONSECUTIVE_ABSENCE_MESSAGE).toContain('وحشتنا ❤️');
  });

  it('does NOT trigger for 2 absences, unfinalized meetings, or duplicate streaks', () => {
    const meetings = [
      mkMeeting('m1', '2026-01-02', true),
      mkMeeting('m2', '2026-01-09', true),
      mkMeeting('m3', '2026-01-16', false), // Not finalized -> ignored!
    ];
    const records = [
      mkRecord('m1', '2026-01-02', false),
      mkRecord('m2', '2026-01-09', false),
      mkRecord('m3', '2026-01-16', false),
    ];

    const resTwo = evaluateConsecutiveAbsences('member_1', meetings, records);
    expect(resTwo.consecutiveAbsences).toBe(2);
    expect(resTwo.shouldNotify).toBe(false);

    // Finalized 3rd absence, but already notified (dedupeKey exists)
    const meetingsFinal = [...meetings.slice(0, 2), mkMeeting('m3', '2026-01-16', true)];
    const deduped = evaluateConsecutiveAbsences(
      'member_1',
      meetingsFinal,
      records,
      new Set(['absence_member_1_m3'])
    );
    expect(deduped.consecutiveAbsences).toBe(3);
    expect(deduped.shouldNotify).toBe(false);
  });

  it('resets consecutive absence streak immediately upon attending', () => {
    const meetings = [
      mkMeeting('m1', '2026-01-02', true),
      mkMeeting('m2', '2026-01-09', true),
      mkMeeting('m3', '2026-01-16', true),
      mkMeeting('m4', '2026-01-23', true),
    ];
    const records = [
      mkRecord('m1', '2026-01-02', false),
      mkRecord('m2', '2026-01-09', false),
      mkRecord('m3', '2026-01-16', true), // Attended!
      mkRecord('m4', '2026-01-23', false),
    ];

    const res = evaluateConsecutiveAbsences('member_1', meetings, records);
    expect(res.consecutiveAbsences).toBe(1);
    expect(res.shouldNotify).toBe(false);
  });
});

describe('Birthday Detection, Auto-Age Calculation & University/College Catalogs', () => {
  const mkUser = (
    uid: string,
    fullName: string,
    birthday: string,
    status: CombinedUser['status'] = 'approved'
  ): CombinedUser => ({
    uid,
    fullName,
    role: 'student',
    category: 'student',
    status,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    privateInfo: {
      uid,
      email: `${uid}@example.com`,
      birthday,
      updatedAt: '2026-01-01',
    },
  });

  it('detects today and upcoming birthdays across year boundaries and skips unapproved users', () => {
    const users = [
      mkUser('u1', 'مينا عادل', '2004-12-28', 'approved'),
      mkUser('u2', 'مارينا ناجي', '2003-01-04', 'approved'),
      mkUser('u3', 'بولا سمير', '2005-12-29', 'pending'),
      mkUser('u4', 'كيرلس مجدي', '2002-05-10', 'approved'),
    ];
    const ref = new Date(2026, 11, 28); // Dec 28, 2026 local
    const upcoming = findUpcomingBirthdays(users, ref, 14);

    expect(upcoming.map((b) => b.uid)).toEqual(['u1', 'u2']);
    expect(upcoming[0].isToday).toBe(true);
    expect(upcoming[0].turningAge).toBe(22);
    expect(upcoming[0].dedupeKey).toBe('birthday_u1_2026');

    expect(upcoming[1].daysUntil).toBe(7);
    expect(upcoming[1].turningAge).toBe(24);
    expect(upcoming[1].dedupeKey).toBe('birthday_u2_2027');
  });

  it('calculates exact current age from birthday including month/day boundary and rejects invalid dates', () => {
    const ref = new Date(2026, 5, 15); // June 15, 2026
    expect(calculateAgeFromBirthday('2004-06-15', ref)).toBe(22);
    expect(calculateAgeFromBirthday('2004-06-16', ref)).toBe(21);
    expect(calculateAgeFromBirthday('2004-02-30', ref)).toBeUndefined();
    expect(calculateAgeFromBirthday('2025-01-01', ref)).toBeUndefined(); // < 5 yrs
    expect(calculateAgeFromBirthday('', ref)).toBeUndefined();
  });

  it('lists Egyptian universities, faculties & jobs ending with أخرى and resolves custom entries accurately', () => {
    expect(EGYPTIAN_UNIVERSITIES.length).toBeGreaterThan(50);
    expect(EGYPTIAN_FACULTIES.length).toBeGreaterThan(35);
    expect(EGYPTIAN_JOBS.length).toBeGreaterThan(25);
    expect(EGYPTIAN_UNIVERSITIES[EGYPTIAN_UNIVERSITIES.length - 1]).toBe(OTHER_OPTION);
    expect(EGYPTIAN_FACULTIES[EGYPTIAN_FACULTIES.length - 1]).toBe(OTHER_OPTION);
    expect(EGYPTIAN_JOBS[EGYPTIAN_JOBS.length - 1]).toBe(OTHER_OPTION);
    expect(STUDY_YEAR_OPTIONS).toContain('الفرقة الأولى');
    expect(STUDY_YEAR_OPTIONS).toContain('الفرقة الرابعة');

    expect(resolveCustomSelectValue('جامعة القاهرة', 'anything')).toBe('جامعة القاهرة');
    expect(resolveCustomSelectValue(OTHER_OPTION, '  جامعة خاصة جديدة  ')).toBe('جامعة خاصة جديدة');
    expect(resolveCustomSelectValue(OTHER_OPTION, '  مستشار تطوير أعمال  ')).toBe('مستشار تطوير أعمال');

    expect(splitSelectAndCustomValue('جامعة عين شمس', EGYPTIAN_UNIVERSITIES)).toEqual({
      selected: 'جامعة عين شمس',
      custom: '',
    });
    expect(splitSelectAndCustomValue('أكاديمية مخصصة', EGYPTIAN_UNIVERSITIES)).toEqual({
      selected: OTHER_OPTION,
      custom: 'أكاديمية مخصصة',
    });
    expect(splitSelectAndCustomValue('صيدلي', EGYPTIAN_JOBS)).toEqual({
      selected: 'صيدلي',
      custom: '',
    });
    expect(splitSelectAndCustomValue('مهنة مخصصة نادرة', EGYPTIAN_JOBS)).toEqual({
      selected: OTHER_OPTION,
      custom: 'مهنة مخصصة نادرة',
    });
  });

  it('computes Cairo calendar parts and milliseconds until next Cairo midnight cleanly', () => {
    const sampleUtc = new Date(Date.UTC(2026, 5, 15, 20, 59, 58)); // 23:59:58 Cairo (UTC+3 DST) or 22:59:58
    const parts = getCairoDateParts(sampleUtc);
    expect(parts.year).toBe(2026);
    expect(parts.month).toBe(6);
    expect(parts.day).toBe(15);
    const msLeft = getMsUntilNextCairoMidnight(sampleUtc);
    expect(msLeft).toBeGreaterThanOrEqual(2000);
    expect(msLeft).toBeLessThanOrEqual(24 * 60 * 60 * 1000 + 2000);
  });
});

describe('Online Examination Grading, Marks Validation & Scheduling', () => {
  const questions: ExamQuestion[] = [
    {
      id: 'q1',
      examId: 'ex1',
      order: 0,
      type: 'mcq',
      prompt: 'سؤال ١',
      options: ['أ', 'ب', 'ج'],
      correctOptionIndex: 1,
      marks: 30,
    },
    {
      id: 'q2',
      examId: 'ex1',
      order: 1,
      type: 'mcq',
      prompt: 'سؤال ٢',
      options: ['صح', 'خطأ'],
      correctOptionIndex: 0,
      marks: 20,
    },
    {
      id: 'q3',
      examId: 'ex1',
      order: 2,
      type: 'essay',
      prompt: 'اشرح الآية',
      marks: 50,
    },
  ];

  it('auto-grades MCQ questions accurately and flags essay presence', () => {
    const summary = gradeExamMcqs(questions, { q1: 1, q2: 1, q3: 'إجابة مقالية' });
    expect(summary.mcqScore).toBe(30);
    expect(summary.maxMcqMarks).toBe(50);
    expect(summary.correctCount).toBe(1);
    expect(summary.totalMcqCount).toBe(2);
    expect(summary.hasEssay).toBe(true);
  });

  it('validates sum of question marks against total exam marks', () => {
    expect(validateQuestionTotalMarks(100, questions)).toEqual({
      valid: true,
      currentTotal: 100,
      diff: 0,
    });
    expect(validateQuestionTotalMarks(120, questions)).toEqual({
      valid: false,
      currentTotal: 100,
      diff: 20,
    });
  });

  it('enforces exam availability window accurately', () => {
    const baseExam: Exam = {
      id: 'ex1',
      title: 'امتحان روحي',
      academicYearId: 'year_2026',
      startAt: '2026-06-01T10:00:00.000Z',
      endAt: '2026-06-01T12:00:00.000Z',
      durationMinutes: 30,
      totalMarks: 100,
      passingMarks: 50,
      available: true,
      resultsPublished: false,
      createdBy: 'sec_1',
      createdAt: '2026-05-01T00:00:00.000Z',
      updatedAt: '2026-05-01T00:00:00.000Z',
    };

    expect(
      isExamWindowOpen({ ...baseExam, available: false }, new Date('2026-06-01T11:00:00.000Z').getTime())
    ).toEqual({ open: false, reason: 'not_available' });

    expect(
      isExamWindowOpen(baseExam, new Date('2026-06-01T09:30:00.000Z').getTime())
    ).toEqual({ open: false, reason: 'not_started' });

    expect(
      isExamWindowOpen(baseExam, new Date('2026-06-01T11:00:00.000Z').getTime())
    ).toEqual({ open: true });

    expect(
      isExamWindowOpen(baseExam, new Date('2026-06-01T12:05:00.000Z').getTime())
    ).toEqual({ open: false, reason: 'ended' });
  });
});

describe('Security Rules, Auth Session Exit & Server RBAC Invariants', () => {
  const rulesText = fs.readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf-8');
  const storageRulesText = fs.readFileSync(path.resolve(__dirname, '../storage.rules'), 'utf-8');
  const firebaseLibText = fs.readFileSync(path.resolve(__dirname, '../src/lib/firebase.ts'), 'utf-8');
  const authCtxText = fs.readFileSync(path.resolve(__dirname, '../src/contexts/AuthContext.tsx'), 'utf-8');
  const serverText = fs.readFileSync(path.resolve(__dirname, '../server.ts'), 'utf-8');

  it('enforces default-deny safety net and strict approval checks across private collections', () => {
    expect(rulesText).toContain('match /{document=**} {\n      allow read, write: if false;\n    }');
    expect(rulesText).toContain("incoming().status == 'pending'");
    expect(rulesText).toContain('match /private/{docId}');
    expect(rulesText).toContain("existing().status == 'in_progress'");
    expect(rulesText).toContain('existing().approved == true');
    expect(rulesText).toContain('existing().published == true || isSecretary()');
  });

  it('keeps Firebase Storage meetingMedia restricted to authenticated users and blocks unauthenticated reads', () => {
    expect(storageRulesText).toContain('match /meetingMedia/{meetingId}/{fileName}');
    expect(storageRulesText).toContain('request.auth != null');
    expect(storageRulesText).toContain('allow read: if isSignedIn();');
    expect(storageRulesText).toContain('allow read, write: if false;');
  });

  it('enforces in-memory auth persistence, exit session clearing, and server-side RBAC checks', () => {
    expect(firebaseLibText).toContain('inMemoryPersistence');
    expect(authCtxText).toContain("window.addEventListener('pagehide'");
    expect(authCtxText).toContain("window.addEventListener('pageshow'");
    expect(serverText).toContain('fetchCallerAccessProfile');
    expect(serverText).toContain('!access.approved');
    expect(serverText).toContain('/api/public-gallery-upload');
    expect(serverText).toContain('!access.isSecretary');
    expect(rulesText).toContain('isApprovedServant()');
  });

  it('verifies all seeded hero, gallery, and PWA static assets exist on disk', () => {
    const publicDir = path.resolve(__dirname, '../public');
    const heroFile = path.join(publicDir, HERO_BACKGROUND_IMAGE.replace(/^\//, ''));
    expect(fs.existsSync(heroFile)).toBe(true);

    for (const item of INITIAL_PUBLIC_GALLERY) {
      const assetPath = path.join(publicDir, item.url.replace(/^\//, ''));
      expect(fs.existsSync(assetPath)).toBe(true);
    }

    expect(fs.existsSync(path.join(publicDir, 'icon.svg'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'apple-touch-icon.png'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'pwa-192x192.png'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'pwa-512x512.png'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'pwa-maskable-512x512.png'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'firebase-messaging-sw.js'))).toBe(true);

    const viteConfigText = fs.readFileSync(path.resolve(__dirname, '../vite.config.ts'), 'utf-8');
    expect(viteConfigText).toContain('VitePWA');
    expect(viteConfigText).toContain('manifest:');
  });
});
