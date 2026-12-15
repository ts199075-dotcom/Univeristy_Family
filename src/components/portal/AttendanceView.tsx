import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Search, UserCheck, X, XCircle } from 'lucide-react';
import {
  AcademicYear,
  AttendanceRecord,
  CombinedUser,
  Meeting,
} from '../../types/domain';
import { useAuth } from '../../contexts/AuthContext';
import { formatArabicDate, getFridaysInRange } from '../../utils/fridays';
import { getCairoDateParts } from '../../utils/birthdayLogic';
import { evaluateConsecutiveAbsences } from '../../utils/attendanceLogic';
import {
  fetchAttendanceByMember,
  fetchAttendanceByYear,
  fetchMeetingsByYear,
  logActivity,
  saveAttendanceBatch,
} from '../../services/firestoreService';

interface AttendanceViewProps {
  users: CombinedUser[];
  years: AcademicYear[];
  onRefreshGlobal: () => Promise<void>;
}

export function AttendanceView({ users, years, onRefreshGlobal }: AttendanceViewProps) {
  const { profile, isSecretary, hasPermission } = useAuth();
  const canManage = isSecretary || hasPermission('canManageAttendance');

  const [tab, setTab] = useState<'take' | 'members' | 'meetings'>('take');
  const [selectedYearId, setSelectedYearId] = useState('');
  const [selectedFriday, setSelectedFriday] = useState('');
  const [yearMeetings, setYearMeetings] = useState<Meeting[]>([]);
  const [yearRecords, setYearRecords] = useState<AttendanceRecord[]>([]);
  const [myRecords, setMyRecords] = useState<AttendanceRecord[]>([]);
  const [draftPresentMap, setDraftPresentMap] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!selectedYearId && years.length > 0) {
      setSelectedYearId(years[0].id);
    }
  }, [years, selectedYearId]);

  const selectedYear = useMemo(
    () => years.find((y) => y.id === selectedYearId) || null,
    [years, selectedYearId]
  );

  const fridays = useMemo(() => {
    if (!selectedYear) return [];
    return getFridaysInRange(selectedYear.startDate, selectedYear.endDate);
  }, [selectedYear]);

  useEffect(() => {
    if (fridays.length > 0 && !fridays.includes(selectedFriday)) {
      const today = getCairoDateParts().dateStr;
      const closestPast = [...fridays].reverse().find((f) => f <= today) || fridays[0];
      setSelectedFriday(closestPast);
    }
  }, [fridays, selectedFriday]);

  const loadYearData = async (yId: string) => {
    if (!yId) return;
    try {
      const [mList, aList] = await Promise.all([
        fetchMeetingsByYear(yId),
        fetchAttendanceByYear(yId),
      ]);
      setYearMeetings(mList);
      setYearRecords(aList);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل بيانات الحضور.');
    }
  };

  useEffect(() => {
    if (canManage && selectedYearId) {
      loadYearData(selectedYearId);
    } else if (profile) {
      fetchAttendanceByMember(profile.uid)
        .then(setMyRecords)
        .catch(() => setMyRecords([]));
    }
  }, [canManage, selectedYearId, profile]);

  const targetMembers = useMemo(() => {
    const approved = users.filter(
      (u) => u.status === 'approved' && (u.role === 'student' || u.role === 'graduate')
    );
    const assigned = isSecretary
      ? approved
      : approved.filter((u) => !u.assignedServantId || u.assignedServantId === profile?.uid);
    const q = search.trim().toLowerCase();
    if (!q) return assigned;
    return assigned.filter((u) => u.fullName.toLowerCase().includes(q));
  }, [users, isSecretary, profile?.uid, search]);

  const activeMeetingId = useMemo(() => {
    if (!selectedYear || !selectedFriday) return '';
    const existing = yearMeetings.find((m) => m.date === selectedFriday);
    return existing?.id || `meet_${selectedYear.id}_${selectedFriday}`;
  }, [selectedYear, selectedFriday, yearMeetings]);

  // Populate draft toggle state whenever activeMeetingId or records change
  useEffect(() => {
    if (!activeMeetingId) return;
    const map: Record<string, boolean> = {};
    for (const m of targetMembers) {
      const rec = yearRecords.find(
        (r) => r.meetingId === activeMeetingId && r.memberId === m.uid
      );
      map[m.uid] = rec ? rec.present : false;
    }
    setDraftPresentMap(map);
  }, [activeMeetingId, targetMembers, yearRecords]);

  const handleSaveAttendance = async () => {
    if (!profile || !selectedYear || !selectedFriday) return;
    setSaving(true);
    setFeedback('');
    setErrorMsg('');
    try {
      const existingMeeting = yearMeetings.find((m) => m.date === selectedFriday);
      const now = new Date().toISOString();
      const meetingObj: Meeting = existingMeeting || {
        id: activeMeetingId,
        academicYearId: selectedYear.id,
        date: selectedFriday,
        lessonTitle: `لقاء الجمعة — ${formatArabicDate(selectedFriday)}`,
        attendanceFinalized: true,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      };

      const entries = targetMembers.map((m) => ({
        memberId: m.uid,
        memberName: m.fullName,
        present: Boolean(draftPresentMap[m.uid]),
      }));

      const res = await saveAttendanceBatch(meetingObj, entries, profile.uid);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `تسجيل حضور يوم ${selectedFriday} (${res.savedCount} عضو)`,
        targetCollection: 'attendance',
        targetId: meetingObj.id,
        ...(res.absenceAlertsSent > 0
          ? { details: `تم إرسال ${res.absenceAlertsSent} إشعار افتقاد تلقائي للغياب المتتالي.` }
          : {}),
      });

      setFeedback(
        `تم حفظ سجل الحضور بنجاح (${res.savedCount} عضو).${
          res.absenceAlertsSent > 0
            ? ` تم إرسال ${res.absenceAlertsSent} رسالة افتقاد تلقائية للغياب المتتالي أكثر من اجتماعين.`
            : ''
        }`
      );
      await loadYearData(selectedYear.id);
      await onRefreshGlobal();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `تعذر حفظ سجل الحضور: ${err.message}`
          : 'حدث خطأ أثناء حفظ سجل الحضور.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Individual member statistics
  const memberStats = useMemo(() => {
    return targetMembers.map((m) => {
      const recs = yearRecords.filter((r) => r.memberId === m.uid);
      const presentCount = recs.filter((r) => r.present).length;
      const absentCount = recs.length - presentCount;
      const pct = recs.length > 0 ? Math.round((presentCount / recs.length) * 100) : 0;
      const evalRes = evaluateConsecutiveAbsences(m.uid, yearMeetings, recs);
      return {
        member: m,
        total: recs.length,
        presentCount,
        absentCount,
        pct,
        consecutiveAbsences: evalRes.consecutiveAbsences,
      };
    });
  }, [targetMembers, yearRecords, yearMeetings]);

  // Student / Graduate Personal View
  if (!canManage) {
    const presentCount = myRecords.filter((r) => r.present).length;
    const rate = myRecords.length > 0 ? Math.round((presentCount / myRecords.length) * 100) : 0;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">سجل حضوري</h1>
          <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
            متابعة حضورك في لقاءات أسرة الجامعة الأسبوعية.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0]">نسبة الحضور</div>
            <div className="text-2xl font-bold font-mono-num text-[#6D1D3A] dark:text-amber-400 mt-1">{rate}%</div>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0]">مرات الحضور</div>
            <div className="text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400 mt-1">
              {presentCount}
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0]">مرات الغياب</div>
            <div className="text-2xl font-bold font-mono-num text-red-700 dark:text-red-400 mt-1">
              {myRecords.length - presentCount}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl overflow-hidden">
          {myRecords.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
              لا توجد سجلات حضور مسجلة لك حتى الآن.
            </p>
          ) : (
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F5] dark:bg-[#1B1422] border-b border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">تاريخ الجمعة</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
                {myRecords.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-medium text-[#1A1419] dark:text-[#F8F5F2]">{formatArabicDate(r.meetingDate)}</td>
                    <td className="py-3 px-4">
                      <span className={r.present ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-red-700 dark:text-red-400 font-bold'}>
                        {r.present ? 'حاضر' : 'غائب'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
            نظام الحضور والافتقاد
          </h1>
          <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
            تسجيل حضور كل جمعة، تقارير النسب، والتنبيه التلقائي للغياب المتتالي.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2ECE6] dark:bg-[#1B1422] rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] w-fit">
          <button
            type="button"
            onClick={() => setTab('take')}
            className={`btn-ghost-lift px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'take'
                ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                : 'text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#1A1419] dark:hover:text-white'
            }`}
          >
            تسجيل الحضور
          </button>
          <button
            type="button"
            onClick={() => setTab('members')}
            className={`btn-ghost-lift px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'members'
                ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                : 'text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#1A1419] dark:hover:text-white'
            }`}
          >
            تقارير الأعضاء
          </button>
          <button
            type="button"
            onClick={() => setTab('meetings')}
            className={`btn-ghost-lift px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'meetings'
                ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                : 'text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#1A1419] dark:hover:text-white'
            }`}
          >
            تقارير الاجتماعات
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-900 dark:text-red-200 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white dark:bg-[#140F1A] p-4 rounded-2xl border border-[#E5DDD5] dark:border-[#2C2033]">
        <div>
          <label className="block text-[11px] font-semibold text-[#5C5057] dark:text-[#B5A7B0] mb-1">
            السنة الدراسية
          </label>
          <select
            value={selectedYearId}
            onChange={(e) => setSelectedYearId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.label}
              </option>
            ))}
          </select>
        </div>

        {tab === 'take' && (
          <div>
            <label className="block text-[11px] font-semibold text-[#5C5057] dark:text-[#B5A7B0] mb-1">
              اجتماع يوم الجمعة
            </label>
            <select
              value={selectedFriday}
              onChange={(e) => setSelectedFriday(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs font-mono-num text-[#1A1419] dark:text-[#F8F5F2]"
            >
              {fridays.map((f) => (
                <option key={f} value={f}>
                  {f} — {formatArabicDate(f)}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={tab === 'take' ? '' : 'sm:col-span-2'}>
          <label className="block text-[11px] font-semibold text-[#5C5057] dark:text-[#B5A7B0] mb-1">
            بحث عن عضو
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-[#5C5057] dark:text-[#B5A7B0] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="اكتب اسم العضو..."
              className="w-full pr-9 pl-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73]"
            />
          </div>
        </div>
      </div>

      {tab === 'take' && (
        <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E5DDD5] dark:border-[#2C2033] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              قائمة الحضور ({targetMembers.length} عضو)
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const all: Record<string, boolean> = {};
                  targetMembers.forEach((m) => (all[m.uid] = true));
                  setDraftPresentMap(all);
                }}
                className="btn-ghost-lift px-3 py-1.5 rounded-lg border border-[#DFD5CA] dark:border-[#382843] text-xs font-semibold text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#F2ECE6] dark:hover:bg-[#2D1E38] cursor-pointer"
              >
                تحديد الكل حاضر
              </button>
              <button
                type="button"
                disabled={saving || targetMembers.length === 0 || !selectedFriday}
                onClick={handleSaveAttendance}
                className="btn-luxury inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                <span>{saving ? 'جاري الحفظ...' : 'حفظ الحضور النهائي'}</span>
              </button>
            </div>
          </div>

          {targetMembers.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
              لا يوجد أعضاء معتمدون في هذه القائمة بعد.
            </p>
          ) : (
            <div className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
              {targetMembers.map((m) => {
                const isPresent = Boolean(draftPresentMap[m.uid]);
                return (
                  <div
                    key={m.uid}
                    className="p-3.5 px-5 flex items-center justify-between gap-4 hover:bg-[#FAF8F5] dark:hover:bg-[#24192E]"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">{m.fullName}</div>
                      <div className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">
                        {m.role === 'graduate' ? 'خريج' : 'شاب جامعة'}
                        {m.academicYear ? ` · ${m.academicYear}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftPresentMap((prev) => ({ ...prev, [m.uid]: true }))
                        }
                        className={`btn-ghost-lift inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          isPresent
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-[#1B1422] text-[#5C5057] dark:text-[#B5A7B0] border-[#DFD5CA] dark:border-[#382843]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>حاضر</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftPresentMap((prev) => ({ ...prev, [m.uid]: false }))
                        }
                        className={`btn-ghost-lift inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          !isPresent
                            ? 'bg-red-700 text-white border-red-700'
                            : 'bg-white dark:bg-[#1B1422] text-[#5C5057] dark:text-[#B5A7B0] border-[#DFD5CA] dark:border-[#382843]'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>غائب</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'members' && (
        <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#FAF8F5] dark:bg-[#1B1422] border-b border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0]">
              <tr>
                <th className="py-3 px-4 font-semibold">الاسم</th>
                <th className="py-3 px-4 font-semibold">حضر</th>
                <th className="py-3 px-4 font-semibold">غاب</th>
                <th className="py-3 px-4 font-semibold">نسبة الحضور</th>
                <th className="py-3 px-4 font-semibold">الغياب المتتالي الحالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
              {memberStats.map((st) => (
                <tr key={st.member.uid} className="hover:bg-[#FAF8F5] dark:hover:bg-[#24192E]">
                  <td className="py-3 px-4 font-bold text-[#1A1419] dark:text-[#F8F5F2]">{st.member.fullName}</td>
                  <td className="py-3 px-4 font-mono-num text-emerald-700 dark:text-emerald-400 font-bold">
                    {st.presentCount}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-red-700 dark:text-red-400 font-bold">
                    {st.absentCount}
                  </td>
                  <td className="py-3 px-4 font-mono-num font-bold text-[#6D1D3A] dark:text-amber-400">{st.pct}%</td>
                  <td className="py-3 px-4 font-mono-num">
                    <span
                      className={
                        st.consecutiveAbsences > 2
                          ? 'text-red-700 dark:text-red-400 font-bold'
                          : 'text-[#5C5057] dark:text-[#B5A7B0]'
                      }
                    >
                      {st.consecutiveAbsences} لقاءات
                      {st.consecutiveAbsences > 2 ? ' (تم تنبيه الافتقاد)' : ''}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'meetings' && (
        <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#FAF8F5] dark:bg-[#1B1422] border-b border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0]">
              <tr>
                <th className="py-3 px-4 font-semibold">اللقاء</th>
                <th className="py-3 px-4 font-semibold">التاريخ</th>
                <th className="py-3 px-4 font-semibold">الحاضرون</th>
                <th className="py-3 px-4 font-semibold">الغائبون</th>
                <th className="py-3 px-4 font-semibold">النسبة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
              {yearMeetings
                .filter((m) => m.attendanceFinalized)
                .map((m) => {
                  const recs = yearRecords.filter((r) => r.meetingId === m.id);
                  const present = recs.filter((r) => r.present).length;
                  const absent = recs.length - present;
                  const pct = recs.length > 0 ? Math.round((present / recs.length) * 100) : 0;
                  return (
                    <tr key={m.id} className="hover:bg-[#FAF8F5] dark:hover:bg-[#24192E]">
                      <td className="py-3 px-4 font-bold text-[#1A1419] dark:text-[#F8F5F2]">{m.lessonTitle}</td>
                      <td className="py-3 px-4 font-mono-num text-[#5C5057] dark:text-[#B5A7B0]">{m.date}</td>
                      <td className="py-3 px-4 font-mono-num text-emerald-700 dark:text-emerald-400 font-bold">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {present}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-red-700 dark:text-red-400 font-bold">
                        <span className="inline-flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5" /> {absent}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-num font-bold text-[#6D1D3A] dark:text-amber-400">{pct}%</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
