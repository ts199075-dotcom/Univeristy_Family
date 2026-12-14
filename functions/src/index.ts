import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';

admin.initializeApp();
const db = admin.firestore();

/**
 * Scheduled daily birthday notification job (runs at 07:00 Africa/Cairo time).
 * Prevents duplicate notifications on the same birthday year via deterministic doc IDs.
 */
export const dailyBirthdayCheck = onSchedule(
  { schedule: '0 7 * * *', timeZone: 'Africa/Cairo' },
  async () => {
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const year = today.getFullYear();
    const monthDay = `${mm}-${dd}`;

    const usersSnap = await db.collection('users').where('status', '==', 'approved').get();
    const staffSnap = await db
      .collection('users')
      .where('status', '==', 'approved')
      .where('role', 'in', ['secretary', 'servant'])
      .get();

    const staffIds = staffSnap.docs.map((d) => d.id);

    for (const userDoc of usersSnap.docs) {
      const privSnap = await userDoc.ref.collection('private').doc('info').get();
      const birthday = privSnap.data()?.birthday as string | undefined;
      if (!birthday || birthday.length < 10) continue;

      if (birthday.slice(5, 10) === monthDay) {
        const memberName = (userDoc.data().fullName as string) || 'عضو بالأسرة';
        for (const recipientId of staffIds) {
          const notifId = `birthday_${userDoc.id}_${year}_${recipientId}`;
          const ref = db.collection('notifications').doc(notifId);
          const existing = await ref.get();
          if (existing.exists) continue;

          await ref.set({
            id: notifId,
            recipientId,
            senderId: 'system',
            senderName: 'أسرة الجامعة',
            type: 'birthday',
            title: `عيد ميلاد سعيد — ${memberName}`,
            body: `اليوم عيد ميلاد ${memberName} (${birthday}). لا تنسوا تهنئته ومشاركته الفرحة!`,
            read: false,
            dedupeKey: `birthday_${userDoc.id}_${year}`,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }
  }
);

/**
 * Automatic consecutive absence detector triggered when an attendance record is written.
 * Ignores meetings where attendanceFinalized != true and prevents duplicate notifications
 * for the same absence streak.
 */
export const onAttendanceWritten = onDocumentWritten('attendance/{recordId}', async (event) => {
  const after = event.data?.after?.data();
  if (!after) return;

  const memberId = after.memberId as string;
  const academicYearId = after.academicYearId as string;
  if (!memberId || !academicYearId) return;

  const finalizedMeetingsSnap = await db
    .collection('meetings')
    .where('academicYearId', '==', academicYearId)
    .where('attendanceFinalized', '==', true)
    .orderBy('date', 'desc')
    .limit(10)
    .get();

  if (finalizedMeetingsSnap.empty) return;

  const recordsSnap = await db
    .collection('attendance')
    .where('memberId', '==', memberId)
    .where('academicYearId', '==', academicYearId)
    .get();

  const recordByMeeting = new Map<string, boolean>();
  for (const doc of recordsSnap.docs) {
    const data = doc.data();
    recordByMeeting.set(data.meetingId as string, Boolean(data.present));
  }

  let streak = 0;
  let latestAbsentMeetingId = '';
  for (const mDoc of finalizedMeetingsSnap.docs) {
    if (!recordByMeeting.has(mDoc.id)) continue;
    const isPresent = recordByMeeting.get(mDoc.id);
    if (isPresent) {
      break; // Reset streak on attendance
    } else {
      if (streak === 0) latestAbsentMeetingId = mDoc.id;
      streak += 1;
    }
  }

  if (streak > 2 && latestAbsentMeetingId) {
    const notifId = `absence_${memberId}_${latestAbsentMeetingId}`;
    const notifRef = db.collection('notifications').doc(notifId);
    const existing = await notifRef.get();
    if (!existing.exists) {
      await notifRef.set({
        id: notifId,
        recipientId: memberId,
        senderId: 'system',
        senderName: 'خدمة أسرة الجامعة',
        type: 'absence',
        title: 'وحشتنا في أسرة الجامعة ❤️',
        body: 'وحشتنا ❤️\nلاحظنا إنك غبت عننا آخر اجتماعين، وهنكون مبسوطين جداً نشوفك الجمعة الجاية.\nمستنيينك وسط أسرتك!',
        read: false,
        dedupeKey: notifId,
        createdAt: new Date().toISOString(),
      });
    }
  }
});

/**
 * Server-authoritative callable to validate & submit an exam attempt.
 */
export const submitExamAttempt = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  const { examId, answers, reason } = request.data as {
    examId: string;
    answers: Record<string, string | number>;
    reason?: 'submitted' | 'locked';
  };
  const uid = request.auth.uid;
  const attemptId = `${examId}_${uid}`;
  const attemptRef = db.collection('examAttempts').doc(attemptId);
  const examRef = db.collection('exams').doc(examId);

  const [examSnap, attemptSnap] = await Promise.all([examRef.get(), attemptRef.get()]);
  if (!examSnap.exists || !attemptSnap.exists) {
    throw new HttpsError('not-found', 'Exam or attempt not found.');
  }
  const attempt = attemptSnap.data()!;
  if (attempt.status !== 'in_progress') {
    throw new HttpsError('failed-precondition', 'Attempt is already closed.');
  }

  const questionsSnap = await db.collection('examQuestions').where('examId', '==', examId).get();
  let mcqScore = 0;
  let hasEssay = false;
  for (const qDoc of questionsSnap.docs) {
    const q = qDoc.data();
    if (q.type === 'mcq') {
      if (answers && answers[qDoc.id] === q.correctOptionIndex) {
        mcqScore += Number(q.marks) || 0;
      }
    } else {
      hasEssay = true;
    }
  }

  const finalStatus = reason === 'locked' ? 'locked' : 'submitted';
  const nowIso = new Date().toISOString();

  await attemptRef.update({
    answers: answers || {},
    status: finalStatus,
    submittedAtMs: Date.now(),
    updatedAt: nowIso,
  });

  const examData = examSnap.data()!;
  const maxMarks = Number(examData.totalMarks) || 100;
  const passingMarks = Number(examData.passingMarks) || 50;

  await db.collection('examResults').doc(attemptId).set({
    id: attemptId,
    examId,
    examTitle: examData.title,
    userId: uid,
    userName: attempt.userName || '',
    mcqScore,
    essayScore: 0,
    totalScore: mcqScore,
    maxMarks,
    passed: mcqScore >= passingMarks,
    essayGraded: !hasEssay,
    approved: false,
    updatedAt: nowIso,
  });

  return { status: finalStatus, mcqScore };
});
