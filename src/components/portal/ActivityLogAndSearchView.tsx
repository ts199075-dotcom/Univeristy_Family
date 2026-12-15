import { useMemo, useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import {
  AcademicYear,
  ActivityLog,
  AnnouncementItem,
  CombinedUser,
  Exam,
  Meeting,
} from '../../types/domain';
import { useAuth } from '../../contexts/AuthContext';
import { formatArabicDateTime } from '../../utils/fridays';

interface ActivityLogAndSearchViewProps {
  mode: 'search' | 'audit';
  users: CombinedUser[];
  years: AcademicYear[];
  meetings: Meeting[];
  announcements: AnnouncementItem[];
  exams: Exam[];
  logs: ActivityLog[];
  onNavigateTab: (tab: string) => void;
}

export function ActivityLogAndSearchView({
  mode,
  users,
  years,
  meetings,
  announcements,
  exams,
  logs,
  onNavigateTab,
}: ActivityLogAndSearchViewProps) {
  const { isSecretary, hasPermission } = useAuth();
  const [queryText, setQueryText] = useState('');

  const canSeeUsers = isSecretary || hasPermission('canAccessMemberInfo');

  const searchResults = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return null;
    return {
      users: canSeeUsers
        ? users.filter(
            (u) =>
              u.fullName.toLowerCase().includes(q) ||
              (u.privateInfo?.email || '').toLowerCase().includes(q) ||
              (u.university || '').toLowerCase().includes(q) ||
              (u.college || '').toLowerCase().includes(q) ||
              (u.privateInfo?.jobTitle || '').toLowerCase().includes(q)
          )
        : [],
      meetings: meetings.filter(
        (m) =>
          m.lessonTitle.toLowerCase().includes(q) ||
          m.date.includes(q) ||
          (m.lessonDescription || '').toLowerCase().includes(q)
      ),
      years: years.filter((y) => y.label.toLowerCase().includes(q)),
      announcements: announcements.filter(
        (a) => a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q)
      ),
      exams: exams.filter((e) => e.title.toLowerCase().includes(q)),
    };
  }, [queryText, users, meetings, years, announcements, exams, canSeeUsers]);

  if (mode === 'audit') {
    if (!isSecretary) {
      return (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
          سجل متابعة الخدمة متاح لأمين الخدمة فقط.
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#6D1D3A] dark:text-amber-400" />
          <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
            سجل متابعة الخدمة
          </h1>
        </div>

        <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#FAF8F5] dark:bg-[#1B1422] border-b border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0]">
              <tr>
                <th className="py-3 px-4 font-semibold">الإجراء</th>
                <th className="py-3 px-4 font-semibold">القائم بالإجراء</th>
                <th className="py-3 px-4 font-semibold">السجل المستهدف</th>
                <th className="py-3 px-4 font-semibold">التاريخ والوقت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-[#FAF8F5] dark:hover:bg-[#24192E]">
                  <td className="py-3 px-4 font-bold text-[#1A1419] dark:text-[#F8F5F2]">{l.action}</td>
                  <td className="py-3 px-4 text-[#5C5057] dark:text-[#E5DDD5]">{l.actorName}</td>
                  <td className="py-3 px-4 font-mono-num text-[#5C5057] dark:text-[#B5A7B0]">
                    {l.targetCollection}/{l.targetId}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-[#5C5057] dark:text-[#B5A7B0]">
                    {formatArabicDateTime(l.createdAt)}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#5C5057] dark:text-[#B5A7B0]">
                    لا توجد سجلات نشاط مسجلة بعد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">البحث الشامل في المنصة</h1>
        <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
          ابحث في الأعضاء، اللقاءات، السنوات الدراسية، الإعلانات، والامتحانات وفق صلاحياتك.
        </p>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[#5C5057] dark:text-[#B5A7B0] absolute right-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="اكتب كلمة البحث هنا..."
          className="w-full pr-11 pl-4 py-3.5 rounded-2xl border border-[#DFD5CA] dark:border-[#382843] bg-white dark:bg-[#140F1A] text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73] text-sm focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
        />
      </div>

      {searchResults && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {canSeeUsers && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] space-y-2">
              <div className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400">
                الأعضاء والخدام ({searchResults.users.length})
              </div>
              {searchResults.users.slice(0, 6).map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onNavigateTab('users')}
                  className="w-full text-right text-xs text-[#1A1419] dark:text-[#F8F5F2] py-1.5 hover:underline block cursor-pointer"
                >
                  {u.fullName} ({u.role})
                </button>
              ))}
            </div>
          )}

          <div className="p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] space-y-2">
            <div className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400">
              اللقاءات ({searchResults.meetings.length})
            </div>
            {searchResults.meetings.slice(0, 6).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onNavigateTab('meetings')}
                className="w-full text-right text-xs text-[#1A1419] dark:text-[#F8F5F2] py-1.5 hover:underline block cursor-pointer"
              >
                {m.lessonTitle} · {m.date}
              </button>
            ))}
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] space-y-2">
            <div className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400">
              الامتحانات ({searchResults.exams.length})
            </div>
            {searchResults.exams.slice(0, 6).map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => onNavigateTab('exams')}
                className="w-full text-right text-xs text-[#1A1419] dark:text-[#F8F5F2] py-1.5 hover:underline block cursor-pointer"
              >
                {ex.title}
              </button>
            ))}
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] space-y-2">
            <div className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400">
              الإعلانات ({searchResults.announcements.length})
            </div>
            {searchResults.announcements.slice(0, 6).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onNavigateTab('messages')}
                className="w-full text-right text-xs text-[#1A1419] dark:text-[#F8F5F2] py-1.5 hover:underline block cursor-pointer"
              >
                {a.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
