import { Exam, ExamQuestion } from '../types/domain';

export interface McqGradingSummary {
  mcqScore: number;
  maxMcqMarks: number;
  hasEssay: boolean;
  correctCount: number;
  totalMcqCount: number;
}

export function gradeExamMcqs(
  questions: ExamQuestion[],
  answers: Record<string, string | number>
): McqGradingSummary {
  let mcqScore = 0;
  let maxMcqMarks = 0;
  let hasEssay = false;
  let correctCount = 0;
  let totalMcqCount = 0;

  for (const q of questions) {
    if (q.type === 'mcq') {
      totalMcqCount += 1;
      maxMcqMarks += q.marks;
      const ans = answers[q.id];
      if (typeof ans === 'number' && ans === q.correctOptionIndex) {
        mcqScore += q.marks;
        correctCount += 1;
      }
    } else {
      hasEssay = true;
    }
  }

  return {
    mcqScore,
    maxMcqMarks,
    hasEssay,
    correctCount,
    totalMcqCount,
  };
}

export function validateQuestionTotalMarks(
  examTotalMarks: number,
  questions: ExamQuestion[]
): { valid: boolean; currentTotal: number; diff: number } {
  const currentTotal = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const diff = examTotalMarks - currentTotal;
  return {
    valid: Math.abs(diff) < 0.001,
    currentTotal,
    diff,
  };
}

export function isExamWindowOpen(exam: Exam, nowMs: number = Date.now()): {
  open: boolean;
  reason?: 'not_available' | 'not_started' | 'ended';
} {
  if (!exam.available) return { open: false, reason: 'not_available' };
  const startMs = new Date(exam.startAt).getTime();
  const endMs = new Date(exam.endAt).getTime();
  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return { open: false, reason: 'not_started' };
  }
  if (!Number.isNaN(endMs) && nowMs > endMs) {
    return { open: false, reason: 'ended' };
  }
  return { open: true };
}
