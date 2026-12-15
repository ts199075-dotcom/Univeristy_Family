import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Edit3,
  GraduationCap,
  Lock,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  AcademicYear,
  Exam,
  ExamAttempt,
  ExamQuestion,
  ExamResult,
} from '../../types/domain';
import { useAuth } from '../../contexts/AuthContext';
import {
  gradeExamMcqs,
  isExamWindowOpen,
  validateQuestionTotalMarks,
} from '../../utils/examLogic';
import {
  deleteExam,
  deleteExamQuestion,
  fetchExamAttempt,
  fetchExamAttemptsByExam,
  fetchExamQuestions,
  logActivity,
  makeId,
  saveExam,
  saveExamAttempt,
  saveExamQuestion,
  saveExamResult,
} from '../../services/firestoreService';

interface ExamsSystemViewProps {
  exams: Exam[];
  results: ExamResult[];
  years: AcademicYear[];
  onRefresh: () => Promise<void>;
}

export function ExamsSystemView({
  exams,
  results,
  years,
  onRefresh,
}: ExamsSystemViewProps) {
  const { firebaseUser, profile, isSecretary, hasPermission } = useAuth();
  const canManage = isSecretary || hasPermission('canManageExams');

  const [viewMode, setViewMode] = useState<'list' | 'manage' | 'take' | 'grading'>('list');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteExam, setConfirmDeleteExam] = useState<Exam | null>(null);

  // Create / Edit Exam Form
  const [showExamForm, setShowExamForm] = useState(false);
  const [exTitle, setExTitle] = useState('');
  const [exDesc, setExDesc] = useState('');
  const [exInstructions, setExInstructions] = useState('اقرأ كل سؤال بعناية. يمنع مغادرة نافذة الامتحان.');
  const [exYearId, setExYearId] = useState('');
  const [exStartAt, setExStartAt] = useState('');
  const [exEndAt, setExEndAt] = useState('');
  const [exDuration, setExDuration] = useState(30);
  const [exTotalMarks, setExTotalMarks] = useState(100);
  const [exPassingMarks, setExPassingMarks] = useState(50);
  const [exAvailable, setExAvailable] = useState(true);

  // Question Builder Form
  const [qType, setQType] = useState<'mcq' | 'essay'>('mcq');
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qMarks, setQMarks] = useState(10);
  const [qExplanation, setQExplanation] = useState('');
  const [editingQId, setEditingQId] = useState<string | null>(null);

  // Active Exam Runner State
  const [activeAttempt, setActiveAttempt] = useState<ExamAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [violationWarning, setViolationWarning] = useState<string | null>(null);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  // Grading State
  const [examAttempts, setExamAttempts] = useState<ExamAttempt[]>([]);
  const [essayScores, setEssayScores] = useState<Record<string, number>>({});

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const activeAttemptRef = useRef(activeAttempt);
  activeAttemptRef.current = activeAttempt;
  const questionsRef = useRef(questions);
  questionsRef.current = questions;

  useEffect(() => {
    if (!exYearId && years.length > 0) setExYearId(years[0].id);
  }, [years, exYearId]);

  const marksValidation = useMemo(() => {
    if (!selectedExam) return { valid: true, currentTotal: 0, diff: 0 };
    return validateQuestionTotalMarks(selectedExam.totalMarks, questions);
  }, [selectedExam, questions]);

  const getBearerHeader = async () => {
    const token = firebaseUser ? await firebaseUser.getIdToken() : '';
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  };

  // -------------------------------------------------------------------------
  // Exam Management Handlers
  // -------------------------------------------------------------------------
  const toLocalDateTimeInput = (d: Date) => {
    const tzOffsetMs = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffsetMs).toISOString().slice(0, 16);
  };

  const openCreateExam = () => {
    setSelectedExam(null);
    setExTitle('');
    setExDesc('');
    setExInstructions('اقرأ الأسئلة بعناية. تبديل التبويب أو الخروج من الشاشة أكثر من مرة يغلق الامتحان تلقائياً.');
    setExYearId(years[0]?.id || '');
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 86400000);
    setExStartAt(toLocalDateTimeInput(now));
    setExEndAt(toLocalDateTimeInput(nextWeek));
    setExDuration(30);
    setExTotalMarks(100);
    setExPassingMarks(50);
    setExAvailable(true);
    setShowExamForm(true);
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !exYearId) return;
    setErrorMsg('');
    try {
      const now = new Date().toISOString();
      const id = selectedExam?.id || makeId('exam');
      const examObj: Exam = {
        id,
        title: exTitle.trim(),
        description: exDesc.trim(),
        instructions: exInstructions.trim(),
        academicYearId: exYearId,
        startAt: new Date(exStartAt).toISOString(),
        endAt: new Date(exEndAt).toISOString(),
        durationMinutes: Number(exDuration),
        totalMarks: Number(exTotalMarks),
        passingMarks: Number(exPassingMarks),
        available: exAvailable,
        resultsPublished: selectedExam?.resultsPublished || false,
        createdBy: selectedExam?.createdBy || profile.uid,
        createdAt: selectedExam?.createdAt || now,
        updatedAt: now,
      };
      await saveExam(examObj);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: selectedExam ? `تعديل امتحان (${examObj.title})` : `إنشاء امتحان جديد (${examObj.title})`,
        targetCollection: 'exams',
        targetId: id,
      });
      setShowExamForm(false);
      setSelectedExam(examObj);
      setQuestions(await fetchExamQuestions(id));
      setViewMode('manage');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ الامتحان.');
    }
  };

  const openManageQuestions = async (ex: Exam) => {
    setErrorMsg('');
    try {
      setSelectedExam(ex);
      setQuestions(await fetchExamQuestions(ex.id));
      setViewMode('manage');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل أسئلة الامتحان.');
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam) return;
    setErrorMsg('');
    try {
      const qObj: ExamQuestion = {
        id: editingQId || makeId('q'),
        examId: selectedExam.id,
        order: editingQId
          ? questions.find((x) => x.id === editingQId)?.order ?? questions.length
          : questions.length,
        type: qType,
        prompt: qPrompt.trim(),
        marks: Number(qMarks),
        ...(qType === 'mcq'
          ? {
              options: qOptions.map((o) => o.trim()).filter(Boolean),
              correctOptionIndex: Number(qCorrectIdx),
              explanation: qExplanation.trim(),
            }
          : {}),
      };
      await saveExamQuestion(qObj);
      setQPrompt('');
      setQOptions(['', '', '', '']);
      setQCorrectIdx(0);
      setQExplanation('');
      setEditingQId(null);
      setQuestions(await fetchExamQuestions(selectedExam.id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ السؤال.');
    }
  };

  const handleReorderQuestion = async (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= questions.length || !selectedExam) return;
    setErrorMsg('');
    try {
      const a = { ...questions[idx], order: swapIdx };
      const b = { ...questions[swapIdx], order: idx };
      await Promise.all([saveExamQuestion(a), saveExamQuestion(b)]);
      setQuestions(await fetchExamQuestions(selectedExam.id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إعادة ترتيب الأسئلة.');
    }
  };

  // -------------------------------------------------------------------------
  // Authoritative Exam Runner + Anti-Cheating Enforcement
  // -------------------------------------------------------------------------
  const finalizeAttemptLocallyAndCloud = useCallback(
    async (
      exam: Exam,
      attempt: ExamAttempt,
      status: 'submitted' | 'locked',
      mcqScore: number,
      hasEssay: boolean,
      submittedAtMs: number,
      serverReceipt: string
    ) => {
      if (!profile) return;
      const nowIso = new Date().toISOString();
      const updatedAttempt: ExamAttempt = {
        ...attempt,
        status,
        answers: answersRef.current,
        submittedAtMs,
        serverReceipt,
        updatedAt: nowIso,
      };
      await saveExamAttempt(updatedAttempt);
      await saveExamResult({
        id: attempt.id,
        examId: exam.id,
        examTitle: exam.title,
        userId: profile.uid,
        userName: profile.fullName,
        mcqScore,
        essayScore: 0,
        totalScore: mcqScore,
        maxMarks: exam.totalMarks,
        passed: mcqScore >= exam.passingMarks,
        essayGraded: false,
        approved: false,
        updatedAt: nowIso,
      });
      setActiveAttempt(updatedAttempt);
      activeAttemptRef.current = updatedAttempt;
      await onRefresh();
    },
    [profile, onRefresh]
  );

  const startOrResumeExam = async (ex: Exam) => {
    if (!profile) return;
    setErrorMsg('');
    setLockedNotice(null);
    setViolationWarning(null);

    try {
      const [qs, existing] = await Promise.all([
        fetchExamQuestions(ex.id),
        fetchExamAttempt(ex.id, profile.uid),
      ]);

      if (qs.length === 0) {
        setErrorMsg('لا توجد أسئلة مضافة لهذا الامتحان بعد.');
        return;
      }

      if (existing && (existing.status === 'submitted' || existing.status === 'locked')) {
        setErrorMsg(
          existing.status === 'locked'
            ? 'تم إغلاق محاولتك في هذا الامتحان تلقائياً ولا يمكن إعادة فتحه.'
            : 'لقد قمت بتسليم هذا الامتحان بالفعل ولا يمكن إعادة فتحه.'
        );
        return;
      }

      const headers = await getBearerHeader();
      const resp = await fetch('/api/exams/start', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          examId: ex.id,
          startAt: ex.startAt,
          endAt: ex.endAt,
          durationMinutes: ex.durationMinutes,
          available: ex.available,
          existingAttempt: existing,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'تعذر بدء الامتحان.');
        return;
      }

      const attemptObj: ExamAttempt = {
        id: `${ex.id}_${profile.uid}`,
        examId: ex.id,
        userId: profile.uid,
        userName: profile.fullName,
        status: data.status,
        violations: data.violations || 0,
        startedAtMs: data.startedAtMs,
        expiresAtMs: data.expiresAtMs,
        answers: existing?.answers || data.answers || {},
        serverReceipt: data.serverReceipt,
        updatedAt: new Date().toISOString(),
      };

      await saveExamAttempt(attemptObj);
      setSelectedExam(ex);
      setQuestions(qs);
      setActiveAttempt(attemptObj);
      setAnswers(attemptObj.answers || {});
      setCurrentQIdx(0);
      setSecondsLeft(Math.max(0, Math.floor((attemptObj.expiresAtMs - Date.now()) / 1000)));
      setViewMode('take');

      // Request fullscreen if supported
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر بدء الامتحان.');
    }
  };

  const handleManualSubmit = useCallback(async () => {
    const attempt = activeAttemptRef.current;
    if (!selectedExam || !attempt || attempt.status !== 'in_progress') return;
    try {
      const headers = await getBearerHeader();
      const resp = await fetch('/api/exams/submit', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          examId: selectedExam.id,
          answers: answersRef.current,
          questions: questionsRef.current,
        }),
      });
      const data = await resp.json();
      if (resp.ok) {
        await finalizeAttemptLocallyAndCloud(
          selectedExam,
          attempt,
          'submitted',
          data.mcqScore,
          data.hasEssay,
          data.submittedAtMs,
          data.serverReceipt
        );
        setLockedNotice('تم تسليم الامتحان بنجاح وإغلاق المحاولة.');
      } else {
        setErrorMsg(data.error || 'تعذر تسليم الامتحان.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تسليم الامتحان.');
    }
  }, [selectedExam, finalizeAttemptLocallyAndCloud]);

  // Countdown Timer
  useEffect(() => {
    if (viewMode !== 'take' || !activeAttempt || activeAttempt.status !== 'in_progress') return;
    const timer = window.setInterval(() => {
      const rem = Math.max(0, Math.floor((activeAttempt.expiresAtMs - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem <= 0) {
        window.clearInterval(timer);
        handleManualSubmit();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [viewMode, activeAttempt, handleManualSubmit]);

  // Periodic Autosave (debounced on answer change, guarded against closed attempts)
  useEffect(() => {
    if (viewMode !== 'take' || !activeAttempt || activeAttempt.status !== 'in_progress' || !selectedExam)
      return;
    const timeout = window.setTimeout(async () => {
      const currentAttempt = activeAttemptRef.current;
      if (!currentAttempt || currentAttempt.status !== 'in_progress') return;
      setAutosaveStatus('saving');
      try {
        const headers = await getBearerHeader();
        await fetch('/api/exams/autosave', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            examId: selectedExam.id,
            answers: answersRef.current,
          }),
        });
        if (!activeAttemptRef.current || activeAttemptRef.current.status !== 'in_progress') return;
        await saveExamAttempt({
          ...currentAttempt,
          answers: answersRef.current,
          updatedAt: new Date().toISOString(),
        });
        setAutosaveStatus('saved');
      } catch {
        setAutosaveStatus('idle');
      }
    }, 1200);
    return () => window.clearTimeout(timeout);
  }, [answers, viewMode, activeAttempt, selectedExam]);

  // Anti-Cheating Detection: Tab visibility, window blur, fullscreen exit
  useEffect(() => {
    if (viewMode !== 'take' || !activeAttempt || activeAttempt.status !== 'in_progress' || !selectedExam)
      return;

    let handlingViolation = false;
    const triggerViolation = async () => {
      if (handlingViolation || !activeAttemptRef.current || activeAttemptRef.current.status !== 'in_progress')
        return;
      handlingViolation = true;
      try {
        const headers = await getBearerHeader();
        const resp = await fetch('/api/exams/violation', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            examId: selectedExam.id,
            answers: answersRef.current,
            questions: questionsRef.current,
          }),
        });
        const data = await resp.json();
        const nextAttempt: ExamAttempt = {
          ...activeAttemptRef.current,
          violations: data.violations,
          status: data.locked ? 'locked' : 'in_progress',
          updatedAt: new Date().toISOString(),
        };

        if (data.locked) {
          await finalizeAttemptLocallyAndCloud(
            selectedExam,
            nextAttempt,
            'locked',
            data.mcqScore ?? gradeExamMcqs(questionsRef.current, answersRef.current).mcqScore,
            Boolean(data.hasEssay),
            data.submittedAtMs || Date.now(),
            data.serverReceipt || ''
          );
          setViolationWarning(null);
          setLockedNotice(
            'تم إغلاق وتسليم الامتحان تلقائياً بسبب مخالفة قواعد المراقبة للمرة الثانية.'
          );
        } else {
          await saveExamAttempt(nextAttempt);
          setActiveAttempt(nextAttempt);
          activeAttemptRef.current = nextAttempt;
          setViolationWarning(
            data.warning ||
              'تحذير أول: تم رصد خروج من نافذة الامتحان! المخالفة الثانية ستُغلق الامتحان فوراً.'
          );
        }
      } finally {
        window.setTimeout(() => {
          handlingViolation = false;
        }, 1200);
      }
    };

    const onVisibility = () => {
      if (document.hidden) triggerViolation();
    };
    const onBlur = () => {
      triggerViolation();
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) triggerViolation();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, [viewMode, activeAttempt, selectedExam, finalizeAttemptLocallyAndCloud]);

  // -------------------------------------------------------------------------
  // Grading & Publishing Console
  // -------------------------------------------------------------------------
  const openGrading = async (ex: Exam) => {
    setErrorMsg('');
    try {
      setSelectedExam(ex);
      const [qs, atts] = await Promise.all([
        fetchExamQuestions(ex.id),
        fetchExamAttemptsByExam(ex.id),
      ]);
      setQuestions(qs);
      setExamAttempts(atts);
      setViewMode('grading');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر فتح شاشة التصحيح.');
    }
  };

  const handleSaveEssayAndApprove = async (resObj: ExamResult, approve: boolean) => {
    if (!profile || !selectedExam) return;
    setErrorMsg('');
    try {
      const essayScore = Number(essayScores[resObj.id] ?? resObj.essayScore);
      const totalScore = resObj.mcqScore + essayScore;
      const updated: ExamResult = {
        ...resObj,
        essayScore,
        totalScore,
        passed: totalScore >= selectedExam.passingMarks,
        essayGraded: true,
        approved: isSecretary ? approve : resObj.approved,
        gradedBy: profile.uid,
        updatedAt: new Date().toISOString(),
      };
      await saveExamResult(updated);
      if (isSecretary && approve) {
        await saveExam({ ...selectedExam, resultsPublished: true, updatedAt: new Date().toISOString() });
      }
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `تصحيح واعتماد نتيجة (${resObj.userName}) في ${selectedExam.title}`,
        targetCollection: 'examResults',
        targetId: resObj.id,
      });
      setFeedback(`تم حفظ درجة ${resObj.userName} (${totalScore}/${resObj.maxMarks}).`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ الدرجة.');
    }
  };

  // -------------------------------------------------------------------------
  // Exam Runner View
  // -------------------------------------------------------------------------
  if (viewMode === 'take' && selectedExam && activeAttempt) {
    const q = questions[currentQIdx];
    const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
    const secs = String(secondsLeft % 60).padStart(2, '0');
    const isClosed = activeAttempt.status !== 'in_progress';

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <div className="bg-[#220915] border border-[#2C2033] text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-[#FCD34D] font-semibold">الامتحان الإلكتروني المحمي</div>
            <h1 className="text-lg font-bold mt-0.5">{selectedExam.title}</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-xs text-white/75">
              {autosaveStatus === 'saving'
                ? 'جاري الحفظ...'
                : autosaveStatus === 'saved'
                ? 'تم الحفظ تلقائياً'
                : ''}
            </div>
            <div className="px-4 py-2 rounded-xl bg-white/10 font-mono-num text-lg font-bold tabular-nums flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#FCD34D]" />
              <span>
                {mins}:{secs}
              </span>
            </div>
          </div>
        </div>

        {violationWarning && !isClosed && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100 flex items-center justify-between gap-3 text-xs font-bold"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0" />
              <span>{violationWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setViolationWarning(null)}
              className="px-3 py-1 rounded-lg bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-100 cursor-pointer"
            >
              فهمت
            </button>
          </div>
        )}

        {isClosed || lockedNotice ? (
          <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-8 text-center space-y-4">
            <Lock className="w-10 h-10 text-[#6D1D3A] dark:text-amber-400 mx-auto" />
            <h2 className="text-xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              {activeAttempt.status === 'locked' ? 'تم إغلاق الامتحان تلقائياً' : 'تم تسليم الامتحان'}
            </h2>
            <p className="text-sm text-[#5C5057] dark:text-[#B5A7B0] max-w-md mx-auto">
              {lockedNotice ||
                'تم تسجيل إجاباتك وإغلاق المحاولة. ستظهر نتيجتك بعد اعتمادها من أمين الخدمة.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  document.exitFullscreen().catch(() => {});
                }
                setErrorMsg('');
                setViewMode('list');
              }}
              className="btn-luxury px-6 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
            >
              العودة لقائمة الامتحانات
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Question Navigation */}
            <div className="lg:col-span-4 bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-4 space-y-4">
              <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                خريطة الأسئلة ({Object.keys(answers).length} / {questions.length} مجاب)
              </div>
              <div className="grid grid-cols-5 gap-2">
                {questions.map((item, idx) => {
                  const answered =
                    answers[item.id] !== undefined && String(answers[item.id]).length > 0;
                  const active = idx === currentQIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCurrentQIdx(idx)}
                      className={`h-9 rounded-lg text-xs font-mono-num font-bold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white border-[#6D1D3A] dark:border-[#9F1239]'
                          : answered
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                          : 'bg-[#FAF8F5] dark:bg-[#1B1422] text-[#5C5057] dark:text-[#B5A7B0] border-[#DFD5CA] dark:border-[#382843]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
              <div className="pt-3 border-t border-[#E5DDD5] dark:border-[#2C2033] text-[11px] text-[#5C5057] dark:text-[#B5A7B0] flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>تنبيه: مغادرة التبويب مرتين تغلق الامتحان تلقائياً.</span>
              </div>
            </div>

            {/* Active Question Card */}
            {q && (
              <div className="lg:col-span-8 bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between text-xs text-[#5C5057] dark:text-[#B5A7B0]">
                  <span>
                    سؤال {currentQIdx + 1} من {questions.length} ·{' '}
                    {q.type === 'mcq' ? 'اختيار من متعدد' : 'سؤال مقالي'}
                  </span>
                  <span className="font-mono-num font-bold text-[#B45309] dark:text-[#FBBF24]">
                    {q.marks} درجات
                  </span>
                </div>

                <h2 className="text-base sm:text-lg font-bold text-[#1A1419] dark:text-[#F8F5F2] leading-relaxed">
                  {q.prompt}
                </h2>

                {q.type === 'mcq' && q.options ? (
                  <div className="space-y-2.5">
                    {q.options.map((opt, oIdx) => {
                      const chosen = answers[q.id] === oIdx;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                          }
                          className={`w-full text-right p-3.5 rounded-xl border text-sm transition-colors cursor-pointer ${
                            chosen
                              ? 'bg-[#FAF2EC] dark:bg-[#24192E] border-[#6D1D3A] dark:border-amber-400 font-bold text-[#6D1D3A] dark:text-amber-400'
                              : 'bg-[#FAF8F5] dark:bg-[#1B1422] border-[#E5DDD5] dark:border-[#2C2033] text-[#1A1419] dark:text-[#F8F5F2] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={6}
                    value={String(answers[q.id] || '')}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="اكتب إجابتك هنا..."
                    className="w-full p-3.5 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73] text-sm focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                  />
                )}

                <div className="flex items-center justify-between pt-4 border-t border-[#E5DDD5] dark:border-[#2C2033]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentQIdx === 0}
                      onClick={() => setCurrentQIdx((i) => Math.max(0, i - 1))}
                      className="btn-ghost-lift px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      السابق
                    </button>
                    <button
                      type="button"
                      disabled={currentQIdx === questions.length - 1}
                      onClick={() =>
                        setCurrentQIdx((i) => Math.min(questions.length - 1, i + 1))
                      }
                      className="btn-ghost-lift px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      التالي
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleManualSubmit}
                    className="btn-luxury px-6 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
                  >
                    تسليم الامتحان نهائياً
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Grading Console View
  // -------------------------------------------------------------------------
  if (viewMode === 'grading' && selectedExam && canManage) {
    const examResults = results.filter((r) => r.examId === selectedExam.id);
    const essayQs = questions.filter((q) => q.type === 'essay');
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              تصحيح واعتماد نتائج: {selectedExam.title}
            </h1>
            <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
              تصحيح الأسئلة المقالية واعتماد النتائج لنشرها للطلاب.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setViewMode('list');
            }}
            className="btn-ghost-lift px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] text-xs font-semibold cursor-pointer"
          >
            رجوع للامتحانات
          </button>
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100">
            {feedback}
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {examResults.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
            لم يسلم أي طالب هذا الامتحان بعد.
          </div>
        ) : (
          <div className="space-y-4">
            {examResults.map((resObj) => {
              const att = examAttempts.find((a) => a.id === resObj.id);
              return (
                <div
                  key={resObj.id}
                  className="p-6 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DDD5] dark:border-[#2C2033] pb-3">
                    <div>
                      <h3 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                        {resObj.userName || resObj.userId}
                      </h3>
                      <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] font-mono-num mt-0.5">
                        اختيار متعدد: {resObj.mcqScore} · مقالي: {resObj.essayScore} · الإجمالي:{' '}
                        {resObj.totalScore} / {resObj.maxMarks}
                        {att?.status === 'locked' ? ' · (أُغلق تلقائياً)' : ''}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        resObj.approved
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {resObj.approved ? 'النتيجة معتمدة ومنشورة' : 'بانتظار الاعتماد'}
                    </span>
                  </div>

                  {essayQs.length > 0 && att && (
                    <div className="space-y-2 bg-[#FAF8F5] dark:bg-[#1B1422] p-4 rounded-xl border border-[#E5DDD5] dark:border-[#2C2033]">
                      <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                        إجابات الأسئلة المقالية:
                      </div>
                      {essayQs.map((eq) => (
                        <div key={eq.id} className="text-xs space-y-1">
                          <div className="font-semibold text-[#6D1D3A] dark:text-amber-400">
                            {eq.prompt} ({eq.marks} درجة)
                          </div>
                          <p className="text-[#1A1419] dark:text-[#E5DDD5] bg-white dark:bg-[#140F1A] p-2.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033]">
                            {String(att.answers?.[eq.id] || 'لم يُجب')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5]">
                        درجة المقالي:
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={essayScores[resObj.id] ?? resObj.essayScore}
                        onChange={(e) =>
                          setEssayScores((prev) => ({
                            ...prev,
                            [resObj.id]: Number(e.target.value),
                          }))
                        }
                        className="w-24 px-3 py-1.5 rounded-lg border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-mono-num focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveEssayAndApprove(resObj, false)}
                        className="px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] text-xs font-bold cursor-pointer"
                      >
                        حفظ الدرجة
                      </button>
                      {isSecretary && (
                        <button
                          type="button"
                          onClick={() => handleSaveEssayAndApprove(resObj, true)}
                          className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          اعتماد ونشر النتيجة
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Manage Exam Questions View
  // -------------------------------------------------------------------------
  if (viewMode === 'manage' && selectedExam && canManage) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              أسئلة امتحان: {selectedExam.title}
            </h1>
            <div className="text-xs mt-1 font-mono-num text-[#5C5057] dark:text-[#B5A7B0]">
              مجموع درجات الأسئلة الحالية:{' '}
              <span
                className={
                  marksValidation.valid
                    ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                    : 'text-red-700 dark:text-red-400 font-bold'
                }
              >
                {marksValidation.currentTotal} / {selectedExam.totalMarks}
              </span>
              {!marksValidation.valid && (
                <span className="text-red-700 dark:text-red-400 mr-2">
                  (متبقي {marksValidation.diff} درجة لمطابقة إجمالي الامتحان)
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setViewMode('list');
            }}
            className="btn-ghost-lift px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] text-xs font-semibold cursor-pointer"
          >
            العودة لقائمة الامتحانات
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveQuestion}
            className="lg:col-span-5 bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              {editingQId ? 'تعديل السؤال' : 'إضافة سؤال جديد'}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                  نوع السؤال
                </label>
                <select
                  value={qType}
                  onChange={(e) => setQType(e.target.value as 'mcq' | 'essay')}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                >
                  <option value="mcq">اختيار من متعدد</option>
                  <option value="essay">سؤال مقالي</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                  الدرجة *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={qMarks}
                  onChange={(e) => setQMarks(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-mono-num focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                نص السؤال *
              </label>
              <textarea
                required
                rows={3}
                value={qPrompt}
                onChange={(e) => setQPrompt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
              />
            </div>

            {qType === 'mcq' && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5]">
                  الخيارات (حدد الإجابة الصحيحة)
                </label>
                {qOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOpt"
                      checked={qCorrectIdx === idx}
                      onChange={() => setQCorrectIdx(idx)}
                      className="accent-[#6D1D3A] dark:accent-[#F5B749]"
                    />
                    <input
                      type="text"
                      required={idx < 2}
                      value={opt}
                      onChange={(e) => {
                        const copy = [...qOptions];
                        copy[idx] = e.target.value;
                        setQOptions(copy);
                      }}
                      placeholder={`الاختيار ${idx + 1}`}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73] text-xs focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                    />
                  </div>
                ))}
                <input
                  type="text"
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  placeholder="توضيح اختياري للإجابة"
                  className="w-full px-3 py-1.5 rounded-lg border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73] text-xs focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                />
              </div>
            )}

            <button
              type="submit"
              className="btn-luxury w-full py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
            >
              {editingQId ? 'تحديث السؤال' : 'إضافة السؤال'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {questions.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-xs text-[#5C5057] dark:text-[#B5A7B0]">
                لم تُضف أسئلة لهذا الامتحان بعد.
              </div>
            ) : (
              questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="card-elevated p-4 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                      {idx + 1}. {q.prompt}
                    </div>
                    <div className="text-[#5C5057] dark:text-[#B5A7B0]">
                      {q.type === 'mcq' ? 'اختيار من متعدد' : 'مقالي'} ·{' '}
                      <span className="font-mono-num font-semibold text-[#B45309] dark:text-[#FBBF24]">
                        {q.marks} درجة
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReorderQuestion(idx, -1)}
                      className="btn-ghost-lift p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0] hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorderQuestion(idx, 1)}
                      className="btn-ghost-lift p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0] hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQId(q.id);
                        setQType(q.type);
                        setQPrompt(q.prompt);
                        setQMarks(q.marks);
                        setQOptions(q.options || ['', '', '', '']);
                        setQCorrectIdx(q.correctOptionIndex || 0);
                        setQExplanation(q.explanation || '');
                      }}
                      className="btn-ghost-lift p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] text-[#6D1D3A] dark:text-amber-400 hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setErrorMsg('');
                        try {
                          await deleteExamQuestion(q.id);
                          setQuestions(await fetchExamQuestions(selectedExam.id));
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف السؤال.');
                        }
                      }}
                      className="btn-ghost-lift p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Default List View (Management + Taking + Results)
  // -------------------------------------------------------------------------
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
            الامتحانات والمسابقات الروحية
          </h1>
          <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
            مسابقات وامتحانات روحية بوقت محدد وحفظ تلقائي للإجابات.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateExam}
            className="btn-luxury group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4 transition-transform duration-200 group-hover:rotate-90" />
            <span>إنشاء امتحان جديد</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {exams.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
          لا توجد امتحانات متاحة حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {exams.map((ex) => {
            const win = isExamWindowOpen(ex);
            const myResult = results.find(
              (r) => r.examId === ex.id && r.userId === profile?.uid && r.approved
            );
            return (
              <div
                key={ex.id}
                className="card-elevated p-6 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <GraduationCap className="w-5 h-5 text-[#6D1D3A] dark:text-amber-400" />
                    <span className="text-xs font-mono-num text-[#B45309] dark:text-[#FBBF24] font-semibold">
                      {ex.durationMinutes} دقيقة · {ex.totalMarks} درجة
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-[#1A1419] dark:text-[#F8F5F2]">{ex.title}</h2>
                  {ex.description && (
                    <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">{ex.description}</p>
                  )}
                  <div className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0] font-mono-num mt-3">
                    من {new Date(ex.startAt).toLocaleString('ar-EG')} إلى{' '}
                    {new Date(ex.endAt).toLocaleString('ar-EG')}
                  </div>
                </div>

                {myResult && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs flex items-center justify-between">
                    <span className="font-bold text-emerald-900 dark:text-emerald-200">
                      نتيجتك المعتمدة: {myResult.totalScore} / {myResult.maxMarks}
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {myResult.passed ? 'ناجح' : 'لم يحالفك التوفيق'}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5DDD5] dark:border-[#2C2033]">
                  <button
                    type="button"
                    disabled={!win.open}
                    onClick={() => startOrResumeExam(ex)}
                    className="btn-luxury px-4 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                  >
                    {win.open ? 'بدء / استئناف الامتحان' : 'غير متاح حالياً'}
                  </button>

                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => openManageQuestions(ex)}
                        className="btn-ghost-lift px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-semibold hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] cursor-pointer"
                      >
                        الأسئلة
                      </button>
                      <button
                        type="button"
                        onClick={() => openGrading(ex)}
                        className="btn-ghost-lift px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-semibold hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] cursor-pointer"
                      >
                        التصحيح والنتائج
                      </button>
                      {isSecretary && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteExam(ex)}
                          className="btn-ghost-lift p-2 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          title="حذف الامتحان"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Approved Results Table for Members */}
      {results.length > 0 && (
        <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>سجل النتائج المعتمدة</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F5] dark:bg-[#1B1422] border-b border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">الامتحان</th>
                  {canManage && <th className="py-2.5 px-3 font-semibold">الطالب</th>}
                  <th className="py-2.5 px-3 font-semibold">الدرجة</th>
                  <th className="py-2.5 px-3 font-semibold">التقييم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
                {results
                  .filter((r) => canManage || (r.userId === profile?.uid && r.approved))
                  .map((r) => (
                    <tr key={r.id} className="hover:bg-[#FAF8F5]/60 dark:hover:bg-[#24192E]/50">
                      <td className="py-2.5 px-3 font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                        {r.examTitle || r.examId}
                      </td>
                      {canManage && (
                        <td className="py-2.5 px-3 text-[#5C5057] dark:text-[#B5A7B0]">
                          {r.userName || r.userId}
                        </td>
                      )}
                      <td className="py-2.5 px-3 font-mono-num font-bold text-[#6D1D3A] dark:text-amber-400">
                        {r.totalScore} / {r.maxMarks}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            r.passed
                              ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                              : 'text-red-700 dark:text-red-400 font-bold'
                          }
                        >
                          {r.passed ? 'ناجح' : 'راسب'}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Exam Creation Modal */}
      {showExamForm && (
        <div className="fixed inset-0 z-50 bg-[#09070C]/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveExam}
            className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2] border-b border-[#E5DDD5] dark:border-[#2C2033] pb-3">
              إنشاء امتحان إلكتروني جديد
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                  عنوان الامتحان *
                </label>
                <input
                  type="text"
                  required
                  value={exTitle}
                  onChange={(e) => setExTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                  وصف الامتحان
                </label>
                <input
                  type="text"
                  value={exDesc}
                  onChange={(e) => setExDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                    السنة الدراسية *
                  </label>
                  <select
                    required
                    value={exYearId}
                    onChange={(e) => setExYearId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                  >
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                    المدة (دقائق) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={360}
                    value={exDuration}
                    onChange={(e) => setExDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-mono-num focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                    تاريخ ووقت البدء *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={exStartAt}
                    onChange={(e) => setExStartAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-mono-num focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                    تاريخ ووقت الانتهاء *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={exEndAt}
                    onChange={(e) => setExEndAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-mono-num focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                    الدرجة الكلية *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={exTotalMarks}
                    onChange={(e) => setExTotalMarks(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-mono-num focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                    درجة النجاح *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={exTotalMarks}
                    value={exPassingMarks}
                    onChange={(e) => setExPassingMarks(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[#1A1419] dark:text-[#F8F5F2] text-xs font-mono-num focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] pt-1">
                <input
                  type="checkbox"
                  checked={exAvailable}
                  onChange={(e) => setExAvailable(e.target.checked)}
                  className="accent-[#6D1D3A] dark:accent-[#F5B749]"
                />
                <span>إتاحة الامتحان للأعضاء فور الإنشاء</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5DDD5] dark:border-[#2C2033]">
              <button
                type="button"
                onClick={() => setShowExamForm(false)}
                className="px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#FAF8F5] dark:hover:bg-[#24192E] text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                حفظ وإضافة الأسئلة
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Exam Confirmation Modal */}
      {confirmDeleteExam && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد حذف الامتحان"
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              تأكيد حذف الامتحان
            </h2>
            <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] leading-relaxed">
              هل تريد حذف امتحان{' '}
              <span className="font-bold text-[#6D1D3A] dark:text-amber-300">
                {confirmDeleteExam.title}
              </span>
              ؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteExam(null)}
                className="px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-xs font-semibold text-[#1A1419] dark:text-[#F8F5F2] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await deleteExam(confirmDeleteExam.id);
                    setConfirmDeleteExam(null);
                    await onRefresh();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف الامتحان.');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
