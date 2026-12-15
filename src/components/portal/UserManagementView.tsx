import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Edit3,
  GraduationCap,
  Key,
  Mail,
  Phone,
  Plus,
  Search,
  Shield,
  Trash2,
  University,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CombinedUser,
  PermissionKey,
  RegistrationRequest,
  UserPermissions,
  UserRole,
} from '../../types/domain';
import { useAuth } from '../../contexts/AuthContext';
import {
  approveUserAccount,
  createManualUserRecord,
  deleteUserAccount,
  logActivity,
  makeId,
  reviewRegistrationRequest,
  saveUserPermissions,
  updateUserAccount,
} from '../../services/firestoreService';
import { AcademicAndCareerFields } from '../common/AcademicAndCareerFields';
import {
  EGYPTIAN_FACULTIES,
  EGYPTIAN_UNIVERSITIES,
  OTHER_OPTION,
  resolveCustomSelectValue,
  splitSelectAndCustomValue,
  STUDY_YEAR_OPTIONS,
} from '../../data/egyptianUniversities';
import { calculateAgeFromBirthday } from '../../utils/birthdayLogic';

interface UserManagementViewProps {
  users: CombinedUser[];
  requests: RegistrationRequest[];
  permissionsMap: Record<string, UserPermissions>;
  onRefresh: () => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, string> = {
  secretary: 'أمين الخدمة',
  servant: 'خادم',
  student: 'شاب جامعة',
  graduate: 'خريج',
};

const STATUS_LABELS: Record<string, string> = {
  approved: 'معتمد',
  pending: 'قيد الانتظار',
  rejected: 'مرفوض',
  suspended: 'موقوف',
};

const PERMISSION_OPTIONS: Array<{ key: PermissionKey; label: string }> = [
  { key: 'canCreateMeetings', label: 'إنشاء لقاءات جديدة' },
  { key: 'canEditMeetings', label: 'تعديل محتوى اللقاءات' },
  { key: 'canDeleteMeetingContent', label: 'حذف محتوى أو ملفات اللقاء' },
  { key: 'canUploadFiles', label: 'رفع ملفات وصور وفيديوهات' },
  { key: 'canPublishAnnouncements', label: 'نشر الإعلانات العامة' },
  { key: 'canManageAttendance', label: 'تسجيل وتعديل الحضور' },
  { key: 'canAccessMemberInfo', label: 'الاطلاع على بيانات الأعضاء' },
  { key: 'canManageExams', label: 'إدارة وتصحيح الامتحانات' },
];

export function UserManagementView({
  users,
  requests,
  permissionsMap,
  onRefresh,
}: UserManagementViewProps) {
  const { profile, isSecretary } = useAuth();
  const [subTab, setSubTab] = useState<'directory' | 'requests' | 'permissions'>('directory');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Modal state for Add / Edit user, Member Profile detail view, and Delete confirmation
  const [selectedMember, setSelectedMember] = useState<CombinedUser | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<CombinedUser | null>(null);
  const [editingUser, setEditingUser] = useState<CombinedUser | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [formFullName, setFormFullName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('student');
  const [formYear, setFormYear] = useState('خريج 2025');
  const [formStudyYear, setFormStudyYear] = useState<string>(STUDY_YEAR_OPTIONS[0]);
  const [formUnivSelect, setFormUnivSelect] = useState('');
  const [formUnivCustom, setFormUnivCustom] = useState('');
  const [formCollegeSelect, setFormCollegeSelect] = useState('');
  const [formCollegeCustom, setFormCollegeCustom] = useState('');
  const [formJobTitle, setFormJobTitle] = useState('');
  const [formBirthday, setFormBirthday] = useState('');
  const [formConfessionFather, setFormConfessionFather] = useState('');
  const [formAssignedServantId, setFormAssignedServantId] = useState('');

  const servants = useMemo(
    () => users.filter((u) => (u.role === 'servant' || u.role === 'secretary') && u.status === 'approved'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        (u.privateInfo?.email || '').toLowerCase().includes(q) ||
        (u.privateInfo?.phone || '').includes(q) ||
        (u.university || '').toLowerCase().includes(q) ||
        (u.college || '').toLowerCase().includes(q) ||
        (u.privateInfo?.jobTitle || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests]
  );

  const openEdit = (u: CombinedUser) => {
    setEditingUser(u);
    setFormFullName(u.fullName);
    setFormEmail(u.privateInfo?.email || '');
    setFormPhone(u.privateInfo?.phone || '');
    setFormRole(u.role);
    setFormYear(u.academicYear || '2026');
    setFormStudyYear(u.studyYear || STUDY_YEAR_OPTIONS[0]);

    const uni = splitSelectAndCustomValue(u.university, EGYPTIAN_UNIVERSITIES);
    setFormUnivSelect(uni.selected);
    setFormUnivCustom(uni.custom);

    const col = splitSelectAndCustomValue(u.college, EGYPTIAN_FACULTIES);
    setFormCollegeSelect(col.selected);
    setFormCollegeCustom(col.custom);

    setFormJobTitle(u.privateInfo?.jobTitle || '');
    setFormBirthday(u.privateInfo?.birthday || '');
    setFormConfessionFather(u.privateInfo?.confessionFather || '');
    setFormAssignedServantId(u.assignedServantId || '');
  };

  const openAdd = () => {
    setShowAddModal(true);
    setFormFullName('');
    setFormEmail('');
    setFormPhone('');
    setFormRole('student');
    setFormYear('خريج 2025');
    setFormStudyYear(STUDY_YEAR_OPTIONS[0]);
    setFormUnivSelect('');
    setFormUnivCustom('');
    setFormCollegeSelect('');
    setFormCollegeCustom('');
    setFormJobTitle('');
    setFormBirthday('');
    setFormConfessionFather('');
    setFormAssignedServantId('');
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusyId('saving');
    setErrorMsg('');
    try {
      const now = new Date().toISOString();
      const isServantOrSecretary = formRole === 'servant' || formRole === 'secretary';
      const university = isServantOrSecretary
        ? ''
        : resolveCustomSelectValue(formUnivSelect, formUnivCustom);
      const college = isServantOrSecretary
        ? ''
        : resolveCustomSelectValue(formCollegeSelect, formCollegeCustom);
      const sanitizedJobTitle =
        formJobTitle.trim() === OTHER_OPTION ? '' : formJobTitle.trim();
      const computedAge = calculateAgeFromBirthday(formBirthday);
      const effectiveAcademicYear =
        formRole === 'student'
          ? formStudyYear
          : isServantOrSecretary
          ? ''
          : formYear.trim();

      if (editingUser) {
        await updateUserAccount(
          editingUser.uid,
          {
            fullName: formFullName.trim(),
            role: formRole,
            category: formRole,
            academicYear: effectiveAcademicYear,
            university,
            college,
            studyYear: formRole === 'student' ? formStudyYear : '',
            assignedServantId: formAssignedServantId,
          },
          {
            uid: editingUser.uid,
            email: formEmail.trim(),
            phone: formPhone.trim(),
            birthday: formBirthday,
            ...(computedAge !== undefined ? { age: computedAge } : {}),
            jobTitle: sanitizedJobTitle,
            confessionFather: formConfessionFather.trim(),
            updatedAt: now,
          }
        );
        await logActivity({
          actorId: profile.uid,
          actorName: profile.fullName,
          action: `تعديل بيانات المستخدم (${formFullName.trim()})`,
          targetCollection: 'users',
          targetId: editingUser.uid,
        });
        setEditingUser(null);
        setFeedback('تم تحديث بيانات العضو بنجاح.');
      } else {
        const uid = makeId('member');
        await createManualUserRecord(
          {
            uid,
            fullName: formFullName.trim(),
            role: formRole,
            category: formRole,
            status: 'approved',
            ...(effectiveAcademicYear ? { academicYear: effectiveAcademicYear } : {}),
            ...(university ? { university } : {}),
            ...(college ? { college } : {}),
            ...(formRole === 'student' ? { studyYear: formStudyYear } : {}),
            ...(formAssignedServantId ? { assignedServantId: formAssignedServantId } : {}),
            createdAt: now,
            updatedAt: now,
          },
          {
            uid,
            email: formEmail.trim() || `${uid}@universityfamily.local`,
            phone: formPhone.trim(),
            birthday: formBirthday,
            ...(computedAge !== undefined ? { age: computedAge } : {}),
            ...(sanitizedJobTitle ? { jobTitle: sanitizedJobTitle } : {}),
            confessionFather: formConfessionFather.trim(),
            updatedAt: now,
          }
        );
        await logActivity({
          actorId: profile.uid,
          actorName: profile.fullName,
          action: `إضافة ${ROLE_LABELS[formRole]} جديد (${formFullName.trim()})`,
          targetCollection: 'users',
          targetId: uid,
        });
        setShowAddModal(false);
        setFeedback('تمت إضافة الحساب واعتماده بنجاح.');
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? `تعذر حفظ بيانات الحساب: ${err.message}` : 'تعذر حفظ بيانات الحساب.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickApproveUser = async (u: CombinedUser) => {
    if (!profile || u.status === 'approved' || u.uid === profile.uid) return;
    setBusyId(u.uid);
    setErrorMsg('');
    try {
      await approveUserAccount(u, profile.uid);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `قبول واعتماد حساب (${u.fullName})`,
        targetCollection: 'users',
        targetId: u.uid,
      });
      setFeedback(`تم قبول واعتماد حساب ${u.fullName} وإرسال إشعار له بنجاح.`);
      if (selectedMember?.uid === u.uid) {
        setSelectedMember({ ...u, status: 'approved' });
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر اعتماد الحساب.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewRequest = async (
    req: RegistrationRequest,
    decision: 'approved' | 'rejected'
  ) => {
    if (!profile) return;
    setBusyId(req.uid);
    setErrorMsg('');
    try {
      await reviewRegistrationRequest(req, decision, profile.uid);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action:
          decision === 'approved'
            ? `قبول طلب انضمام (${req.fullName})`
            : `رفض طلب انضمام (${req.fullName})`,
        targetCollection: 'registrationRequests',
        targetId: req.uid,
      });
      setFeedback(
        decision === 'approved' ? `تم قبول ${req.fullName} وإرسال إشعار له.` : `تم رفض طلب ${req.fullName}.`
      );
      if (selectedMember?.uid === req.uid) {
        setSelectedMember(null);
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر مراجعة طلب الانضمام.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSuspend = async (u: CombinedUser) => {
    if (!profile) return;
    const nextStatus = u.status === 'suspended' ? 'approved' : 'suspended';
    setBusyId(u.uid);
    setErrorMsg('');
    try {
      await updateUserAccount(u.uid, { status: nextStatus });
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action:
          nextStatus === 'suspended'
            ? `إيقاف حساب (${u.fullName})`
            : `استعادة حساب (${u.fullName})`,
        targetCollection: 'users',
        targetId: u.uid,
      });
      setFeedback(
        nextStatus === 'suspended' ? `تم إيقاف حساب ${u.fullName}.` : `تم استعادة حساب ${u.fullName}.`
      );
      if (selectedMember?.uid === u.uid) {
        setSelectedMember({ ...u, status: nextStatus });
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تغيير حالة الحساب.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (u: CombinedUser) => {
    if (!profile || u.uid === profile.uid) return;
    setBusyId(u.uid);
    setErrorMsg('');
    try {
      await deleteUserAccount(u.uid);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `حذف حساب (${u.fullName})`,
        targetCollection: 'users',
        targetId: u.uid,
      });
      setFeedback(`تم حذف حساب ${u.fullName}.`);
      setConfirmDeleteUser(null);
      if (selectedMember?.uid === u.uid) {
        setSelectedMember(null);
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف الحساب.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePerm = async (targetUser: CombinedUser, key: PermissionKey) => {
    if (!profile) return;
    setBusyId(`${targetUser.uid}_${key}`);
    setErrorMsg('');
    try {
      const existing: UserPermissions = permissionsMap[targetUser.uid] || {
        uid: targetUser.uid,
        canCreateMeetings: false,
        canEditMeetings: false,
        canDeleteMeetingContent: false,
        canUploadFiles: false,
        canPublishAnnouncements: false,
        canManageAttendance: false,
        canAccessMemberInfo: false,
        canManageExams: false,
        updatedAt: new Date().toISOString(),
      };
      const updated: UserPermissions = {
        ...existing,
        [key]: !existing[key],
        updatedBy: profile.uid,
        updatedAt: new Date().toISOString(),
      };
      await saveUserPermissions(updated);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `تعديل صلاحية (${key}) للمستخدم ${targetUser.fullName}`,
        targetCollection: 'permissions',
        targetId: targetUser.uid,
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث الصلاحيات.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
            إدارة الأعضاء والخدام والصلاحيات
          </h1>
          <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
            اعتماد الحسابات الجديدة، توزيع الأعضاء على الخدام، والتحكم الدقيق في الصلاحيات.
          </p>
        </div>

        {isSecretary && (
          <button
            type="button"
            onClick={openAdd}
            className="btn-luxury group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4 transition-transform duration-200 group-hover:rotate-90" />
            <span>إضافة عضو أو خادم</span>
          </button>
        )}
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

      {/* Sub-navigation Tabs */}
      {isSecretary && (
        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2ECE6] dark:bg-[#1B1422] rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] w-fit">
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`btn-ghost-lift px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'directory'
                ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                : 'text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#1A1419] dark:hover:text-white'
            }`}
          >
            دليل الأسرة ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`btn-ghost-lift px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'requests'
                ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                : 'text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#1A1419] dark:hover:text-white'
            }`}
          >
            طلبات الانضمام المعلقة ({pendingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('permissions')}
            className={`btn-ghost-lift px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              subTab === 'permissions'
                ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                : 'text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#1A1419] dark:hover:text-white'
            }`}
          >
            مصفوفة الصلاحيات
          </button>
        </div>
      )}

      {/* DIRECTORY TAB */}
      {subTab === 'directory' && (
        <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E5DDD5] dark:border-[#2C2033] flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5C5057] dark:text-[#B5A7B0] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث بالاسم، الجامعة، الكلية، الوظيفة، أو الهاتف..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73] focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
            >
              <option value="all">جميع الفئات</option>
              <option value="secretary">أمين الخدمة</option>
              <option value="servant">الخدام</option>
              <option value="student">شباب الجامعة</option>
              <option value="graduate">الخريجين</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F5] dark:bg-[#1B1422] border-b border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">الاسم والعمر</th>
                  <th className="py-3 px-4 font-semibold">الفئة / الحالة</th>
                  <th className="py-3 px-4 font-semibold">الجامعة والكلية والسنة / الوظيفة</th>
                  <th className="py-3 px-4 font-semibold">الهاتف والبريد</th>
                  <th className="py-3 px-4 font-semibold">أب الاعتراف</th>
                  {isSecretary && <th className="py-3 px-4 font-semibold">إجراءات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
                {filteredUsers.map((u) => {
                  const displayAge =
                    u.privateInfo?.age ?? calculateAgeFromBirthday(u.privateInfo?.birthday);
                  return (
                    <tr key={u.uid} className="hover:bg-[#FAF8F5]/70 dark:hover:bg-[#24192E]">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedMember(u)}
                          title="عرض صفحة بيانات العضو"
                          className="font-bold text-right text-[#6D1D3A] dark:text-amber-300 hover:underline cursor-pointer"
                        >
                          {u.fullName}
                        </button>
                        {displayAge !== undefined && (
                          <div className="text-[11px] font-mono-num text-[#5C5057] dark:text-[#B5A7B0] mt-0.5">
                            العمر: {displayAge} سنة
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[#5C5057] dark:text-[#E5DDD5]">{ROLE_LABELS[u.role]}</div>
                        <span
                          className={`text-[11px] font-semibold ${
                            u.status === 'approved'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : u.status === 'pending'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {STATUS_LABELS[u.status] || u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#5C5057] dark:text-[#B5A7B0]">
                        {u.role === 'servant' || u.role === 'secretary' ? (
                          <div>{u.privateInfo?.jobTitle ? `الوظيفة: ${u.privateInfo.jobTitle}` : '—'}</div>
                        ) : (
                          <>
                            <div>{u.university || '—'}</div>
                            <div className="text-[11px]">
                              {u.college || '—'}
                              {(u.studyYear || u.academicYear) ? ` · ${u.studyYear || u.academicYear}` : ''}
                            </div>
                            {u.privateInfo?.jobTitle && (
                              <div className="text-[11px] font-semibold text-[#B45309] dark:text-amber-300">
                                الوظيفة: {u.privateInfo.jobTitle}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-[#5C5057] dark:text-[#B5A7B0]">
                        <div>{u.privateInfo?.phone || '—'}</div>
                        <div className="text-[11px]">{u.privateInfo?.email || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-[#5C5057] dark:text-[#B5A7B0]">
                        {u.privateInfo?.confessionFather || '—'}
                      </td>
                      {isSecretary && (
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            {u.status !== 'approved' && u.uid !== profile?.uid && (
                              <button
                                type="button"
                                disabled={busyId === u.uid}
                                onClick={() => handleQuickApproveUser(u)}
                                title="قبول الحساب"
                                aria-label="قبول الحساب"
                                className="btn-ghost-lift p-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(u)}
                              title="تعديل"
                              className="btn-ghost-lift p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] hover:bg-[#F2ECE6] dark:hover:bg-[#2D1E38] text-[#6D1D3A] dark:text-amber-400 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {u.uid !== profile?.uid && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === u.uid}
                                  onClick={() => handleToggleSuspend(u)}
                                  title={u.status === 'suspended' ? 'استعادة الحساب' : 'إيقاف الحساب'}
                                  className="btn-ghost-lift p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] hover:bg-[#F2ECE6] dark:hover:bg-[#2D1E38] text-amber-700 dark:text-amber-400 cursor-pointer"
                                >
                                  {u.status === 'suspended' ? (
                                    <UserCheck className="w-3.5 h-3.5" />
                                  ) : (
                                    <UserMinus className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === u.uid}
                                  onClick={() => setConfirmDeleteUser(u)}
                                  title="حذف الحساب"
                                  className="btn-ghost-lift p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-[#5C5057] dark:text-[#B5A7B0]">
                      لا توجد نتائج مطابقة للبحث.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PENDING REQUESTS TAB */}
      {subTab === 'requests' && isSecretary && (
        <div className="space-y-3">
          {pendingRequests.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
              لا توجد طلبات انضمام معلقة في الوقت الحالي.
            </div>
          ) : (
            pendingRequests.map((req) => {
              const reqAge = req.age ?? calculateAgeFromBirthday(req.birthday);
              return (
                <div
                  key={req.uid}
                  className="card-elevated p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                      <UserPlus className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                      <button
                        type="button"
                        onClick={() => {
                          const matched = users.find((u) => u.uid === req.uid);
                          setSelectedMember(
                            matched || {
                              uid: req.uid,
                              fullName: req.fullName,
                              role: req.requestedRole,
                              category: req.requestedRole,
                              status: req.status,
                              academicYear: req.academicYear,
                              university: req.university,
                              college: req.college,
                              studyYear: req.studyYear,
                              createdAt: req.createdAt,
                              updatedAt: req.updatedAt,
                              privateInfo: {
                                uid: req.uid,
                                email: req.email,
                                phone: req.phone,
                                birthday: req.birthday,
                                age: req.age,
                                jobTitle: req.jobTitle,
                                confessionFather: req.confessionFather,
                                updatedAt: req.updatedAt,
                              },
                            }
                          );
                        }}
                        className="text-[#6D1D3A] dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        {req.fullName}
                      </button>
                      <span className="text-xs font-medium text-[#B45309] dark:text-[#FBBF24]">
                        · {ROLE_LABELS[req.requestedRole]}
                      </span>
                      {reqAge !== undefined && (
                        <span className="text-xs font-mono-num text-[#6D1D3A] dark:text-amber-300">
                          · {reqAge} سنة
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] flex flex-wrap gap-3">
                      <span>البريد: {req.email}</span>
                      {req.phone && <span className="font-mono-num">الموبايل: {req.phone}</span>}
                      {req.birthday && <span className="font-mono-num">الميلاد: {req.birthday}</span>}
                      {req.university && <span>الجامعة: {req.university}</span>}
                      {req.college && <span>الكلية: {req.college}</span>}
                      {(req.studyYear || req.academicYear) && (
                        <span>السنة: {req.studyYear || req.academicYear}</span>
                      )}
                      {req.jobTitle && <span>الوظيفة: {req.jobTitle}</span>}
                      {req.confessionFather && <span>أب الاعتراف: {req.confessionFather}</span>}
                    </div>
                    {req.notes && <p className="text-xs text-[#5C5057] dark:text-[#E5DDD5] pt-1">{req.notes}</p>}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === req.uid}
                      onClick={() => handleReviewRequest(req, 'approved')}
                      className="btn-luxury inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>اعتماد وقبول</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.uid}
                      onClick={() => handleReviewRequest(req, 'rejected')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* PERMISSIONS MATRIX TAB */}
      {subTab === 'permissions' && isSecretary && (
        <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E5DDD5] dark:border-[#2C2033] flex items-center gap-2 text-xs text-[#5C5057] dark:text-[#B5A7B0]">
            <Shield className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
            <span>
              تحكم في صلاحيات الخدام والأعضاء المختارين للمشاركة في إدارة الاجتماعات أو الامتحانات أو الحضور.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F5] dark:bg-[#1B1422] border-b border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">العضو / الخادم</th>
                  {PERMISSION_OPTIONS.map((p) => (
                    <th key={p.key} className="py-3 px-2 font-semibold text-center whitespace-nowrap">
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
                {users
                  .filter((u) => u.status === 'approved' && u.role !== 'secretary')
                  .map((u) => {
                    const perms = permissionsMap[u.uid];
                    return (
                      <tr key={u.uid} className="hover:bg-[#FAF8F5]/70 dark:hover:bg-[#24192E]">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">{u.fullName}</div>
                          <div className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">{ROLE_LABELS[u.role]}</div>
                        </td>
                        {PERMISSION_OPTIONS.map((p) => {
                          const enabled = Boolean(perms?.[p.key]);
                          return (
                            <td key={p.key} className="py-3 px-2 text-center">
                              <button
                                type="button"
                                disabled={busyId === `${u.uid}_${p.key}`}
                                onClick={() => handleTogglePerm(u, p.key)}
                                aria-pressed={enabled}
                                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${
                                  enabled
                                    ? 'bg-[#6D1D3A] dark:bg-[#9F1239] border-[#6D1D3A] dark:border-[#9F1239] text-white'
                                    : 'bg-white dark:bg-[#1B1422] border-[#DFD5CA] dark:border-[#382843] text-[#7A6A73] hover:border-[#6D1D3A] dark:hover:border-amber-400'
                                }`}
                              >
                                {enabled ? <Check className="w-4 h-4" /> : <Key className="w-3.5 h-3.5" />}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Member Full Profile Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5DDD5] dark:border-[#2C2033] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display-ar text-xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                    {selectedMember.fullName}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                      selectedMember.status === 'approved'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : selectedMember.status === 'pending'
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                        : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {STATUS_LABELS[selectedMember.status] || selectedMember.status}
                  </span>
                </div>
                <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
                  {ROLE_LABELS[selectedMember.role]}
                  {(() => {
                    const ageVal =
                      selectedMember.privateInfo?.age ??
                      calculateAgeFromBirthday(selectedMember.privateInfo?.birthday);
                    return ageVal !== undefined ? ` · العمر: ${ageVal} سنة` : '';
                  })()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="p-1.5 rounded-lg hover:bg-[#F2ECE6] dark:hover:bg-[#24192E] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5 text-[#5C5057] dark:text-[#B5A7B0]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">البريد الإلكتروني</div>
                  <div className="font-mono-num font-semibold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                    {selectedMember.privateInfo?.email || '—'}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">رقم الهاتف</div>
                  <div className="font-mono-num font-semibold text-[#1A1419] dark:text-[#F8F5F2]">
                    {selectedMember.privateInfo?.phone || '—'}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">تاريخ الميلاد</div>
                  <div className="font-mono-num font-semibold text-[#1A1419] dark:text-[#F8F5F2]">
                    {selectedMember.privateInfo?.birthday || '—'}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] flex items-center gap-2.5">
                <Briefcase className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">الوظيفة / المهنة</div>
                  <div className="font-semibold text-[#1A1419] dark:text-[#F8F5F2]">
                    {selectedMember.privateInfo?.jobTitle || '—'}
                  </div>
                </div>
              </div>

              {(selectedMember.role === 'student' || selectedMember.role === 'graduate') && (
                <>
                  <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] flex items-center gap-2.5">
                    <University className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">الجامعة</div>
                      <div className="font-semibold text-[#1A1419] dark:text-[#F8F5F2]">
                        {selectedMember.university || '—'}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] flex items-center gap-2.5">
                    <GraduationCap className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">الكلية والسنة</div>
                      <div className="font-semibold text-[#1A1419] dark:text-[#F8F5F2]">
                        {selectedMember.college || '—'}
                        {selectedMember.studyYear || selectedMember.academicYear
                          ? ` · ${selectedMember.studyYear || selectedMember.academicYear}`
                          : ''}
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">أب الاعتراف</div>
                <div className="font-semibold text-[#1A1419] dark:text-[#F8F5F2] mt-0.5">
                  {selectedMember.privateInfo?.confessionFather || '—'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">الخادم المسؤول (الافتقاد)</div>
                <div className="font-semibold text-[#1A1419] dark:text-[#F8F5F2] mt-0.5">
                  {servants.find((s) => s.uid === selectedMember.assignedServantId)?.fullName || 'غير محدد'}
                </div>
              </div>
            </div>

            {(() => {
              const reqNotes = requests.find((r) => r.uid === selectedMember.uid)?.notes;
              if (!reqNotes) return null;
              return (
                <div className="p-3.5 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] text-xs">
                  <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0] mb-1">ملاحظات</div>
                  <p className="text-[#1A1419] dark:text-[#E5DDD5] whitespace-pre-line">
                    {reqNotes}
                  </p>
                </div>
              );
            })()}

            {isSecretary && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E5DDD5] dark:border-[#2C2033]">
                {selectedMember.status !== 'approved' && selectedMember.uid !== profile?.uid && (
                  <button
                    type="button"
                    disabled={busyId === selectedMember.uid}
                    onClick={() => handleQuickApproveUser(selectedMember)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>قبول الحساب</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedMember;
                    setSelectedMember(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-xs font-bold text-[#6D1D3A] dark:text-amber-300 hover:bg-[#F2ECE6] dark:hover:bg-[#24192E] cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>تعديل البيانات</span>
                </button>
                {selectedMember.uid !== profile?.uid && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === selectedMember.uid}
                      onClick={() => handleToggleSuspend(selectedMember)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                    >
                      {selectedMember.status === 'suspended' ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>استعادة الحساب</span>
                        </>
                      ) : (
                        <>
                          <UserMinus className="w-3.5 h-3.5" />
                          <span>إيقاف الحساب</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === selectedMember.uid}
                      onClick={() => setConfirmDeleteUser(selectedMember)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف الحساب</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {(showAddModal || editingUser) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUser}
            className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E5DDD5] dark:border-[#2C2033] pb-3">
              <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                {editingUser ? `تعديل حساب: ${editingUser.fullName}` : 'إضافة عضو أو خادم جديد'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingUser(null);
                  setShowAddModal(false);
                }}
                className="cursor-pointer"
              >
                <X className="w-5 h-5 text-[#5C5057] dark:text-[#B5A7B0]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">الاسم الكامل *</label>
                <input
                  type="text"
                  required
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">الفئة / الدور *</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                >
                  <option value="student">شاب جامعة</option>
                  <option value="graduate">خريج</option>
                  <option value="servant">خادم</option>
                  <option value="secretary">أمين الخدمة</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">البريد الإلكتروني</label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">رقم الهاتف</label>
                <input
                  type="tel"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs font-mono-num text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">أب الاعتراف</label>
                <input
                  type="text"
                  value={formConfessionFather}
                  onChange={(e) => setFormConfessionFather(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">الخادم المسؤول (الافتقاد)</label>
                <select
                  value={formAssignedServantId}
                  onChange={(e) => setFormAssignedServantId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                >
                  <option value="">غير محدد</option>
                  {servants.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <AcademicAndCareerFields
              role={formRole}
              birthday={formBirthday}
              onBirthdayChange={setFormBirthday}
              birthdayRequired={false}
              universitySelect={formUnivSelect}
              onUniversitySelectChange={setFormUnivSelect}
              universityCustom={formUnivCustom}
              onUniversityCustomChange={setFormUnivCustom}
              collegeSelect={formCollegeSelect}
              onCollegeSelectChange={setFormCollegeSelect}
              collegeCustom={formCollegeCustom}
              onCollegeCustomChange={setFormCollegeCustom}
              studyYear={formStudyYear}
              onStudyYearChange={setFormStudyYear}
              graduationYear={formYear}
              onGraduationYearChange={setFormYear}
              jobTitle={formJobTitle}
              onJobTitleChange={setFormJobTitle}
              requireAcademicFields={false}
              compact
            />

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5DDD5] dark:border-[#2C2033]">
              <button
                type="button"
                onClick={() => {
                  setEditingUser(null);
                  setShowAddModal(false);
                }}
                className="px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-xs font-semibold text-[#1A1419] dark:text-[#F8F5F2] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyId === 'saving'}
                className="px-5 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
              >
                {busyId === 'saving' ? 'جاري الحفظ...' : 'حفظ البيانات'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {confirmDeleteUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد حذف الحساب"
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              تأكيد حذف الحساب
            </h2>
            <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] leading-relaxed">
              هل أنت متأكد من رغبتك في حذف حساب{' '}
              <span className="font-bold text-[#6D1D3A] dark:text-amber-300">
                {confirmDeleteUser.fullName}
              </span>{' '}
              نهائياً من دليل الأسرة؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-xs font-semibold text-[#1A1419] dark:text-[#F8F5F2] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busyId === confirmDeleteUser.uid}
                onClick={() => handleDeleteUser(confirmDeleteUser)}
                className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold disabled:opacity-60 cursor-pointer transition-colors"
              >
                {busyId === confirmDeleteUser.uid ? 'جاري الحذف...' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
