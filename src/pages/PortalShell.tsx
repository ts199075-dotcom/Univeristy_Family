import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  BookOpen,
  Cake,
  CalendarCheck2,
  GraduationCap,
  Home,
  Images,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  AcademicYear,
  ActivityLog,
  AnnouncementItem,
  AttendanceRecord,
  CombinedUser,
  Exam,
  ExamResult,
  Meeting,
  MessageItem,
  NotificationItem,
  RegistrationRequest,
  UserPermissions,
} from '../types/domain';
import {
  fetchAcademicYears,
  fetchActivityLogs,
  fetchAllMeetings,
  fetchAllPermissions,
  fetchAllUsersWithPrivate,
  fetchAnnouncements,
  fetchAttendanceByMember,
  fetchAttendanceByYear,
  fetchExamResults,
  fetchExams,
  fetchRegistrationRequests,
  fetchUserMessages,
  saveAcademicYear,
  syncAutomaticBirthdayAlertsForSecretaries,
} from '../services/firestoreService';
import { getMsUntilNextCairoMidnight } from '../utils/birthdayLogic';
import { showBrowserBirthdayNotification } from '../lib/fcm';
import { DashboardOverview } from '../components/portal/DashboardOverview';
import { UserManagementView } from '../components/portal/UserManagementView';
import { MeetingsManagerView } from '../components/portal/MeetingsManagerView';
import { AttendanceView } from '../components/portal/AttendanceView';
import { BirthdaysAndMessagingView } from '../components/portal/BirthdaysAndMessagingView';
import { ExamsSystemView } from '../components/portal/ExamsSystemView';
import { ActivityLogAndSearchView } from '../components/portal/ActivityLogAndSearchView';
import { PublicGalleryAdminView } from '../components/portal/PublicGalleryAdminView';
import { PasswordSettingsModal } from '../components/portal/PasswordSettingsModal';
import { ThemeToggle } from '../components/ThemeToggle';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface PortalShellProps {
  onViewLanding: () => void;
}

export function PortalShell({ onViewLanding }: PortalShellProps) {
  const { profile, isSecretary, hasPermission, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [users, setUsers] = useState<CombinedUser[]>([]);
  const [requests, setRequests] = useState<RegistrationRequest[]>([]);
  const [permissionsMap, setPermissionsMap] = useState<Record<string, UserPermissions>>({});
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  const canManageUsers = isSecretary || hasPermission('canAccessMemberInfo');
  const canManageAttendance = isSecretary || hasPermission('canManageAttendance');
  const canManageExams = isSecretary || hasPermission('canManageExams');

  const loadPortalData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [yList, mList, exList, resList, msgList, annList] = await Promise.all([
        fetchAcademicYears(),
        fetchAllMeetings(),
        fetchExams(canManageExams),
        fetchExamResults(profile.uid, canManageExams),
        fetchUserMessages(profile.uid, isSecretary),
        fetchAnnouncements(),
      ]);

      if (yList.length === 0 && isSecretary) {
        const now = new Date().toISOString();
        const default2026: AcademicYear = {
          id: 'year_2026',
          label: '2026',
          yearNumber: 2026,
          startDate: '2026-01-01',
          endDate: '2026-12-31',
          archived: false,
          createdBy: profile.uid,
          createdAt: now,
          updatedAt: now,
        };
        await saveAcademicYear(default2026);
        yList.push(default2026);
      }

      setYears(yList);
      setMeetings(mList);
      setExams(exList);
      setResults(resList);
      setMessages(msgList);
      setAnnouncements(annList);

      const canListAllUsers = canManageUsers || canManageAttendance;
      if (canListAllUsers || profile.role === 'servant') {
        const uList = await fetchAllUsersWithPrivate(
          canManageUsers,
          {
            canListAll: canListAllUsers,
            servantUid: profile.role === 'servant' ? profile.uid : undefined,
          }
        );
        setUsers(uList);
      } else {
        setUsers([]);
      }

      if (canManageAttendance && yList[0]) {
        setAttendance(await fetchAttendanceByYear(yList[0].id));
      } else {
        setAttendance(await fetchAttendanceByMember(profile.uid));
      }

      if (isSecretary) {
        const [reqs, perms, actLogs] = await Promise.all([
          fetchRegistrationRequests(),
          fetchAllPermissions(),
          fetchActivityLogs(),
        ]);
        setRequests(reqs);
        setPermissionsMap(perms);
        setLogs(actLogs);
      }
    } catch (err) {
      console.error('Portal load error:', err);
    } finally {
      setLoading(false);
    }
  }, [profile, isSecretary, canManageUsers, canManageAttendance, canManageExams, hasPermission]);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  useEffect(() => {
    if (!profile) return;
    const q = query(
      collection(db, 'notifications'),
      where('recipientId', '==', profile.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as NotificationItem)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setNotifications(list);
      },
      (err) => console.warn('Notifications listener:', err)
    );
    return unsub;
  }, [profile]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const navItems = useMemo(() => {
    const items: Array<{ id: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { id: 'overview', label: 'لوحة التحكم', icon: LayoutDashboard },
      { id: 'meetings', label: 'اللقاءات والاجتماعات', icon: BookOpen },
      { id: 'attendance', label: canManageAttendance ? 'الحضور والافتقاد' : 'سجل حضوري', icon: CalendarCheck2 },
      { id: 'exams', label: 'الامتحانات', icon: GraduationCap },
      { id: 'messages', label: 'الرسائل والإشعارات', icon: Bell },
    ];

    if (isSecretary || hasPermission('canAccessMemberInfo')) {
      items.push({ id: 'birthdays', label: 'أعياد الميلاد', icon: Cake });
    }
    if (isSecretary || hasPermission('canAccessMemberInfo')) {
      items.push({
        id: 'users',
        label: isSecretary ? 'الأعضاء والطلبات والصلاحيات' : 'دليل الأعضاء',
        icon: Users,
      });
    }
    if (isSecretary) {
      items.push({ id: 'gallery_admin', label: 'إدارة صور الاجتماع', icon: Images });
      items.push({ id: 'audit', label: 'سجل متابعة الخدمة', icon: ShieldCheck });
    }
    if (isSecretary || profile?.role === 'servant') {
      items.push({ id: 'search', label: 'البحث الشامل', icon: Search });
    }
    return items;
  }, [isSecretary, profile?.role, canManageAttendance, hasPermission]);

  useEffect(() => {
    if (activeTab === 'search' && !isSecretary && profile?.role !== 'servant') {
      setActiveTab('overview');
    }
  }, [activeTab, isSecretary, profile?.role]);

  // Automatic Cairo-midnight birthday notification dispatcher (runs immediately on portal load and schedules 12:00 AM Cairo timer)
  const latestUsersRef = useRef<CombinedUser[]>([]);
  const latestNotificationsRef = useRef<NotificationItem[]>([]);
  latestUsersRef.current = users;
  latestNotificationsRef.current = notifications;

  useEffect(() => {
    if (!profile || (!isSecretary && profile.role !== 'servant')) return;
    if (users.length === 0) return;

    let cancelled = false;
    let timerId: number | undefined;

    const runCheckAndScheduleNext = async () => {
      if (cancelled) return;
      try {
        const created = await syncAutomaticBirthdayAlertsForSecretaries(
          latestUsersRef.current,
          profile,
          latestNotificationsRef.current
        );
        if (created.length > 0 && isSecretary) {
          const namesText = created.map((c) => c.memberName).join(' و ');
          showBrowserBirthdayNotification(
            'عيد ميلاد في أسرة الجامعة 🎂',
            `النهارده عيد ميلاد ${namesText}`
          );
        }
      } catch (err) {
        console.warn('Auto birthday alert sync skipped:', err);
      }

      if (!cancelled) {
        const delayMs = getMsUntilNextCairoMidnight();
        timerId = window.setTimeout(runCheckAndScheduleNext, delayMs);
      }
    };

    void runCheckAndScheduleNext();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [profile, isSecretary, users.length]);

  const activeNavLabel =
    navItems.find((n) => n.id === activeTab)?.label || 'لوحة التحكم';

  return (
    <div dir="rtl" className="min-h-screen bg-[#FAF8F5] dark:bg-[#09070C] text-[#1A1419] dark:text-[#F8F5F2] flex transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-gradient-to-b from-[#3B0D20] via-[#220915] to-[#12070D] text-white shrink-0 border-l border-[#3D1628]">
        <div className="p-6 border-b border-amber-300/15 flex items-center gap-3">
          <img src="/icon.svg" alt="شعار أسرة الجامعة" className="w-9 h-9 rounded-xl shadow-sm shrink-0" />
          <div className="min-w-0">
            <div className="font-display-ar text-lg font-extrabold text-white truncate">أسرة الجامعة</div>
            <div className="text-[11px] text-amber-300 mt-0.5 font-medium truncate">
              {isSecretary
                ? 'أمين الخدمة'
                : profile?.role === 'servant'
                ? 'خادم بالأسرة'
                : profile?.role === 'graduate'
                ? 'خريج'
                : 'شاب جامعة'}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`group w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#9F1239] text-white font-bold shadow-sm border border-amber-300/25'
                    : 'text-rose-100/80 hover:bg-white/10 hover:text-white hover:-translate-x-0.5'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-110" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'messages' && unreadCount > 0 && (
                  <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-[#1A0A12]">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-amber-300/15 space-y-1">
          <button
            type="button"
            onClick={() => setPwdModalOpen(true)}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs text-amber-200 hover:bg-white/10 hover:text-amber-100 hover:-translate-x-0.5 transition-all duration-150 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>كلمة المرور</span>
          </button>
          <button
            type="button"
            onClick={onViewLanding}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs text-rose-100/80 hover:bg-white/10 hover:text-white hover:-translate-x-0.5 transition-all duration-150 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>الصفحة الرئيسية العامة</span>
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs text-rose-300 hover:bg-rose-500/15 hover:-translate-x-0.5 transition-all duration-150 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-gradient-to-b from-[#3B0D20] via-[#220915] to-[#12070D] text-white flex flex-col h-full p-4 border-l border-[#3D1628]">
            <div className="flex items-center justify-between pb-4 border-b border-amber-300/15">
              <span className="font-display-ar font-bold">أسرة الجامعة</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      active ? 'bg-[#9F1239] text-white font-bold' : 'text-rose-100/80'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="pt-3 border-t border-amber-300/15 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPwdModalOpen(true);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-amber-200 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>كلمة المرور</span>
              </button>
              <button
                type="button"
                onClick={onViewLanding}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-100/80 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>الصفحة العامة</span>
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-300 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>خروج</span>
              </button>
            </div>
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white/90 dark:bg-[#140F1A]/90 backdrop-blur-md border-b border-[#E5DDD5] dark:border-[#2C2033] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 transition-colors duration-200">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden p-2 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] text-[#1A1419] dark:text-[#F8F5F2] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#5C5057] dark:text-stone-400 truncate">
              <span>أسرة الجامعة</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <ThemeToggle variant="surface" />
            <button
              type="button"
              onClick={() => setPwdModalOpen(true)}
              title="كلمة المرور"
              aria-label="إعدادات كلمة المرور"
              className="btn-ghost-lift group p-2 rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] hover:bg-[#F2ECE6] dark:hover:bg-[#1F1729] cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 transition-transform duration-150 group-hover:scale-110" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className="btn-ghost-lift group relative p-2 rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] hover:bg-[#F2ECE6] dark:hover:bg-[#1F1729] cursor-pointer"
              aria-label="الإشعارات"
            >
              <Bell className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 transition-transform duration-150 group-hover:scale-110" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -left-1 px-1.5 py-0.5 leading-none rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-bold">
                  {unreadCount}
                </span>
              )}
            </button>
            <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] hidden sm:block truncate max-w-[160px]">
              {profile?.fullName}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="space-y-4">
              <div className="h-24 rounded-2xl bg-[#EFE8E0] dark:bg-[#1A1322] animate-pulse" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="h-32 rounded-2xl bg-[#EFE8E0] dark:bg-[#1A1322] animate-pulse" />
                <div className="h-32 rounded-2xl bg-[#EFE8E0] dark:bg-[#1A1322] animate-pulse" />
                <div className="h-32 rounded-2xl bg-[#EFE8E0] dark:bg-[#1A1322] animate-pulse" />
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeTab === 'overview' && (
                  <DashboardOverview
                    users={users}
                    requests={requests}
                    years={years}
                    meetings={meetings}
                    attendance={attendance}
                    exams={exams}
                    results={results}
                    notifications={notifications}
                    announcements={announcements}
                    logs={logs}
                    onNavigateTab={setActiveTab}
                  />
                )}

                {activeTab === 'users' && (
                  <UserManagementView
                    users={users}
                    requests={requests}
                    permissionsMap={permissionsMap}
                    onRefresh={loadPortalData}
                  />
                )}

                {activeTab === 'meetings' && (
                  <MeetingsManagerView
                    years={years}
                    users={users}
                    onRefreshGlobal={loadPortalData}
                  />
                )}

                {activeTab === 'attendance' && (
                  <AttendanceView
                    users={users}
                    years={years}
                    onRefreshGlobal={loadPortalData}
                  />
                )}

                {activeTab === 'birthdays' && (
                  <BirthdaysAndMessagingView
                    mode="birthdays"
                    users={users}
                    notifications={notifications}
                    messages={messages}
                    announcements={announcements}
                    onRefresh={loadPortalData}
                  />
                )}

                {activeTab === 'messages' && (
                  <BirthdaysAndMessagingView
                    mode="messages"
                    users={users}
                    notifications={notifications}
                    messages={messages}
                    announcements={announcements}
                    onRefresh={loadPortalData}
                  />
                )}

                {activeTab === 'exams' && (
                  <ExamsSystemView
                    exams={exams}
                    results={results}
                    years={years}
                    onRefresh={loadPortalData}
                  />
                )}

                {activeTab === 'gallery_admin' && <PublicGalleryAdminView />}

                {((activeTab === 'search' && (isSecretary || profile?.role === 'servant')) ||
                  activeTab === 'audit') && (
                  <ActivityLogAndSearchView
                    mode={activeTab === 'audit' ? 'audit' : 'search'}
                    users={users}
                    years={years}
                    meetings={meetings}
                    announcements={announcements}
                    exams={exams}
                    logs={logs}
                    onNavigateTab={setActiveTab}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>

      <PasswordSettingsModal
        open={pwdModalOpen}
        onClose={() => setPwdModalOpen(false)}
      />
    </div>
  );
}
