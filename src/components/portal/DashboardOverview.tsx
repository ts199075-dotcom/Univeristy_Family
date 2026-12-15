import { useMemo } from 'react';
import {
  Bell,
  BookOpen,
  Cake,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  AcademicYear,
  ActivityLog,
  AnnouncementItem,
  AttendanceRecord,
  CombinedUser,
  Exam,
  ExamResult,
  Meeting,
  NotificationItem,
  RegistrationRequest,
} from '../../types/domain';
import { useAuth } from '../../contexts/AuthContext';
import { findUpcomingBirthdays, getCairoDateParts } from '../../utils/birthdayLogic';
import { formatArabicDate, formatArabicDateTime } from '../../utils/fridays';

interface DashboardOverviewProps {
  users: CombinedUser[];
  requests: RegistrationRequest[];
  years: AcademicYear[];
  meetings: Meeting[];
  attendance: AttendanceRecord[];
  exams: Exam[];
  results: ExamResult[];
  notifications: NotificationItem[];
  announcements: AnnouncementItem[];
  logs: ActivityLog[];
  onNavigateTab: (tab: string) => void;
}

export function DashboardOverview({
  users,
  requests,
  meetings,
  attendance,
  exams,
  results,
  notifications,
  announcements,
  logs,
  onNavigateTab,
}: DashboardOverviewProps) {
  const { profile, isSecretary, hasPermission } = useAuth();

  const stats = useMemo(() => {
    const approved = users.filter((u) => u.status === 'approved');
    const servants = approved.filter((u) => u.role === 'servant').length;
    const students = approved.filter((u) => u.role === 'student').length;
    const graduates = approved.filter((u) => u.role === 'graduate').length;
    const pendingCount = requests.filter((r) => r.status === 'pending').length;

    const totalAttendance = attendance.length;
    const presentAttendance = attendance.filter((a) => a.present).length;
    const attendanceRate =
      totalAttendance > 0 ? Math.round((presentAttendance / totalAttendance) * 100) : 0;

    const todayStr = getCairoDateParts().dateStr;
    const upcomingMeetings = meetings
      .filter((m) => m.date >= todayStr)
      .sort((a, b) => a.date.localeCompare(b.date));

    const activeExams = exams.filter((e) => e.available);

    return {
      totalApproved: approved.length,
      servants,
      membersTotal: students + graduates,
      students,
      graduates,
      pendingCount,
      attendanceRate,
      upcomingMeetings,
      activeExams,
    };
  }, [users, requests, attendance, meetings, exams]);

  const upcomingBirthdays = useMemo(() => {
    if (!isSecretary && !hasPermission('canAccessMemberInfo')) return [];
    return findUpcomingBirthdays(users, new Date(), 14);
  }, [users, isSecretary, hasPermission]);

  const myAttendance = useMemo(() => {
    if (!profile) return { rate: 0, present: 0, total: 0 };
    const mine = attendance.filter((a) => a.memberId === profile.uid);
    const present = mine.filter((a) => a.present).length;
    return {
      total: mine.length,
      present,
      rate: mine.length > 0 ? Math.round((present / mine.length) * 100) : 0,
    };
  }, [attendance, profile]);

  // Monthly attendance bars for interactive chart
  const meetingChartData = useMemo(() => {
    const byMeeting = new Map<string, { date: string; present: number; total: number }>();
    for (const rec of attendance) {
      const curr = byMeeting.get(rec.meetingId) || {
        date: rec.meetingDate,
        present: 0,
        total: 0,
      };
      curr.total += 1;
      if (rec.present) curr.present += 1;
      byMeeting.set(rec.meetingId, curr);
    }
    return Array.from(byMeeting.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-8);
  }, [attendance]);

  return (
    <div className="space-y-8">
      {/* Header Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5DDD5] dark:border-[#2C2033] pb-5">
        <div>
          <p className="text-xs font-semibold text-[#B45309] dark:text-[#FBBF24] mb-1">
            {isSecretary
              ? 'لوحة إدارة أمين الخدمة'
              : profile?.role === 'servant'
              ? 'لوحة متابعة الخادم'
              : profile?.role === 'graduate'
              ? 'بوابة الخريجين'
              : 'بوابة شباب الجامعة'}
          </p>
          <h1 className="font-display-ar text-2xl sm:text-3xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
            سلام ونعمة يا {profile?.fullName || 'عضو الأسرة'}
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#5C5057] dark:text-[#B5A7B0]">
          <span>كنيسة رئيس الملائكة ميخائيل والأمير تادرس الشطبي</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num tabular-nums">
            {new Date().toLocaleDateString('ar-EG')}
          </span>
        </div>
      </div>

      {/* Role-Specific KPIs */}
      {isSecretary || profile?.role === 'servant' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab(isSecretary ? 'users' : 'attendance')}
            className="card-elevated group text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
          >
            <div className="flex items-center justify-between text-[#5C5057] dark:text-[#B5A7B0] mb-2">
              <span className="text-xs font-medium">إجمالي الخدام</span>
              <ShieldCheck className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 transition-transform duration-200 group-hover:scale-110" />
            </div>
            <div className="text-2xl font-bold font-mono-num tabular-nums text-[#1A1419] dark:text-[#F8F5F2]">
              {stats.servants}
            </div>
            <div className="mt-1 text-xs text-[#5C5057] dark:text-[#B5A7B0]">
              الخدام المعتمدون بالخدمة
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab(isSecretary ? 'users' : 'attendance')}
            className="card-elevated group text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
          >
            <div className="flex items-center justify-between text-[#5C5057] dark:text-[#B5A7B0] mb-2">
              <span className="text-xs font-medium">إجمالي المخدومين</span>
              <Users className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 transition-transform duration-200 group-hover:scale-110" />
            </div>
            <div className="text-2xl font-bold font-mono-num tabular-nums text-[#1A1419] dark:text-[#F8F5F2]">
              {stats.membersTotal}
            </div>
            <div className="mt-1 text-xs text-[#5C5057] dark:text-[#B5A7B0]">
              <span>{stats.students} شاب جامعة</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{stats.graduates} خريج</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('attendance')}
            className="card-elevated group text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
          >
            <div className="flex items-center justify-between text-[#5C5057] dark:text-[#B5A7B0] mb-2">
              <span className="text-xs font-medium">متوسط نسبة الحضور</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 transition-transform duration-200 group-hover:scale-110" />
            </div>
            <div className="text-2xl font-bold font-mono-num tabular-nums text-[#1A1419] dark:text-[#F8F5F2]">
              {stats.attendanceRate}%
            </div>
            <div className="mt-1 text-xs text-[#5C5057] dark:text-[#B5A7B0]">
              إجمالي السجلات المسجلة: {attendance.length}
            </div>
          </button>

          {isSecretary ? (
            <button
              type="button"
              onClick={() => onNavigateTab('users')}
              className="card-elevated group text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#5C5057] dark:text-[#B5A7B0] mb-2">
                <span className="text-xs font-medium">طلبات انضمام معلقة</span>
                <Clock className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24] transition-transform duration-200 group-hover:scale-110" />
              </div>
              <div className="text-2xl font-bold font-mono-num tabular-nums text-[#1A1419] dark:text-[#F8F5F2]">
                {stats.pendingCount}
              </div>
              <div className="mt-1 text-xs text-[#5C5057] dark:text-[#B5A7B0]">
                بانتظار المراجعة والاعتماد
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateTab('meetings')}
              className="card-elevated group text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#5C5057] dark:text-[#B5A7B0] mb-2">
                <span className="text-xs font-medium">اللقاءات المسجلة</span>
                <Calendar className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 transition-transform duration-200 group-hover:scale-110" />
              </div>
              <div className="text-2xl font-bold font-mono-num tabular-nums text-[#1A1419] dark:text-[#F8F5F2]">
                {meetings.length}
              </div>
              <div className="mt-1 text-xs text-[#5C5057] dark:text-[#B5A7B0]">
                {stats.upcomingMeetings.length} لقاءات قادمة
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab('exams')}
            className="card-elevated group text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
          >
            <div className="flex items-center justify-between text-[#5C5057] dark:text-[#B5A7B0] mb-2">
              <span className="text-xs font-medium">الامتحانات النشطة</span>
              <GraduationCap className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24] transition-transform duration-200 group-hover:scale-110" />
            </div>
            <div className="text-2xl font-bold font-mono-num tabular-nums text-[#1A1419] dark:text-[#F8F5F2]">
              {stats.activeExams.length}
            </div>
            <div className="mt-1 text-xs text-[#5C5057] dark:text-[#B5A7B0]">
              إجمالي الامتحانات: {exams.length}
            </div>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('attendance')}
            className="card-elevated text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
          >
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mb-1">نسبة حضوري</div>
            <div className="text-2xl font-bold font-mono-num tabular-nums text-[#6D1D3A] dark:text-amber-400">
              {myAttendance.rate}%
            </div>
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
              {myAttendance.present} من {myAttendance.total} لقاء
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('exams')}
            className="card-elevated text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
          >
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mb-1">الامتحانات المتاحة</div>
            <div className="text-2xl font-bold font-mono-num tabular-nums text-[#1A1419] dark:text-[#F8F5F2]">
              {stats.activeExams.length}
            </div>
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
              نتائجي المعتمدة: {results.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('messages')}
            className="card-elevated text-right p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/50 dark:hover:border-amber-400/50 cursor-pointer"
          >
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mb-1">إشعارات غير مقروءة</div>
            <div className="text-2xl font-bold font-mono-num tabular-nums text-[#B45309] dark:text-[#FBBF24]">
              {notifications.filter((n) => !n.read).length}
            </div>
            <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">رسائل وتنبيهات الأسرة</div>
          </button>
        </div>
      )}

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left / Primary Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Interactive Attendance Chart (Secretary & Servants) */}
          {(isSecretary || profile?.role === 'servant') && (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                    إحصائيات حضور اللقاءات الأخيرة
                  </h2>
                  <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-0.5">
                    تطور عدد الحاضرين عبر آخر الاجتماعات المسجلة
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('attendance')}
                  className="text-xs font-semibold text-[#6D1D3A] dark:text-amber-400 hover:underline cursor-pointer"
                >
                  عرض التقارير
                </button>
              </div>

              {meetingChartData.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
                  لا توجد بيانات حضور مسجلة بعد. ابدأ بتسجيل حضور أول جمعة من قسم الحضور.
                </div>
              ) : (
                <div className="space-y-3">
                  {meetingChartData.map((row) => {
                    const pct = row.total > 0 ? Math.round((row.present / row.total) * 100) : 0;
                    return (
                      <div key={row.date} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#1A1419] dark:text-[#F8F5F2]">
                            {formatArabicDate(row.date)}
                          </span>
                          <span className="font-mono-num tabular-nums text-[#5C5057] dark:text-[#B5A7B0]">
                            {row.present} / {row.total} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[#F2ECE6] dark:bg-[#24192E] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#6D1D3A] dark:bg-[#9F1239] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Upcoming Meetings */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">اللقاءات والاجتماعات</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('meetings')}
                className="text-xs font-semibold text-[#6D1D3A] dark:text-amber-400 hover:underline cursor-pointer"
              >
                فتح الأرشيف
              </button>
            </div>
            {meetings.length === 0 ? (
              <p className="text-sm text-[#5C5057] dark:text-[#B5A7B0] py-4">
                لم يتم تسجيل لقاءات بعد. يمكنك اختيار السنة الدراسية وإنشاء لقاءات يوم الجمعة.
              </p>
            ) : (
              <div className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
                {meetings.slice(0, 4).map((m) => (
                  <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">{m.lessonTitle}</div>
                      <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-0.5">
                        {formatArabicDate(m.date)}
                        {m.lessonDescription ? ` · ${m.lessonDescription.slice(0, 60)}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('meetings')}
                      className="btn-ghost-lift px-3 py-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] text-xs font-semibold text-[#6D1D3A] dark:text-amber-400 hover:bg-[#F2ECE6] dark:hover:bg-[#2D1E38] whitespace-nowrap cursor-pointer"
                    >
                      التفاصيل
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right / Secondary Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Birthdays */}
          {(isSecretary || hasPermission('canAccessMemberInfo')) && (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Cake className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24]" />
                  <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">أعياد الميلاد القادمة</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('birthdays')}
                  className="text-xs font-semibold text-[#6D1D3A] dark:text-amber-400 hover:underline cursor-pointer"
                >
                  عرض الكل
                </button>
              </div>
              {upcomingBirthdays.length === 0 ? (
                <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0]">
                  لا توجد أعياد ميلاد خلال الأسبوعين القادمين.
                </p>
              ) : (
                <div className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
                  {upcomingBirthdays.slice(0, 5).map((b) => (
                    <div key={b.uid} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">{b.fullName}</div>
                        <div className="text-[#5C5057] dark:text-[#B5A7B0] font-mono-num">{b.birthday}</div>
                      </div>
                      <div className="font-semibold text-[#B45309] dark:text-[#FBBF24]">
                        {b.isToday ? 'اليوم' : `بعد ${b.daysUntil} يوم`}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Announcements & Notifications */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">آخر الإشعارات والإعلانات</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('messages')}
                className="text-xs font-semibold text-[#6D1D3A] dark:text-amber-400 hover:underline cursor-pointer"
              >
                مركز الرسائل
              </button>
            </div>
            {notifications.length === 0 && announcements.length === 0 ? (
              <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0]">لا توجد إشعارات أو إعلانات حالياً.</p>
            ) : (
              <div className="space-y-3">
                {notifications.slice(0, 3).map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-xl border text-xs ${
                      n.read
                        ? 'bg-[#FAF8F5] dark:bg-[#1B1422] border-[#E5DDD5] dark:border-[#2C2033]'
                        : 'bg-[#FAF2EC] dark:bg-[#24192E] border-[#6D1D3A]/30 dark:border-amber-400/30'
                    }`}
                  >
                    <div className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">{n.title}</div>
                    <p className="text-[#5C5057] dark:text-[#B5A7B0] mt-1 line-clamp-2 whitespace-pre-line">{n.body}</p>
                  </div>
                ))}
                {announcements.slice(0, 2).map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] text-xs">
                    <div className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">{a.title}</div>
                    <p className="text-[#5C5057] dark:text-[#B5A7B0] mt-1 line-clamp-2">{a.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Activity Log (Secretary Only) */}
          {isSecretary && (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                  <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">آخر أنشطة الأسرة</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('audit')}
                  className="text-xs font-semibold text-[#6D1D3A] dark:text-amber-400 hover:underline cursor-pointer"
                >
                  السجل الكامل
                </button>
              </div>
              {logs.length === 0 ? (
                <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0]">لم تُسجل أحداث إدارية بعد.</p>
              ) : (
                <div className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033] text-xs">
                  {logs.slice(0, 4).map((l) => (
                    <div key={l.id} className="py-2.5">
                      <div className="font-semibold text-[#1A1419] dark:text-[#F8F5F2]">{l.action}</div>
                      <div className="text-[#5C5057] dark:text-[#B5A7B0] mt-0.5">
                        {l.actorName} · {formatArabicDateTime(l.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
