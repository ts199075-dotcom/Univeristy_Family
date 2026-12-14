import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Key,
  Plus,
  Search,
  Shield,
  Trash2,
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
  createManualUserRecord,
  deleteUserAccount,
  logActivity,
  makeId,
  reviewRegistrationRequest,
  saveUserPermissions,
  updateUserAccount,
} from '../../services/firestoreService';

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

  // Modal state for Add / Edit user
  const [editingUser, setEditingUser] = useState<CombinedUser | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [formFullName, setFormFullName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('student');
  const [formYear, setFormYear] = useState('2026');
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
        (u.privateInfo?.phone || '').includes(q)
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
    setFormYear('2026');
    setFormBirthday('');
    setFormConfessionFather('');
    setFormAssignedServantId('');
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusyId('saving');
    try {
      const now = new Date().toISOString();
      if (editingUser) {
        await updateUserAccount(
          editingUser.uid,
          {
            fullName: formFullName.trim(),
            role: formRole,
            category: formRole,
            academicYear: formYear,
            assignedServantId: formAssignedServantId,
          },
          {
            uid: editingUser.uid,
            email: formEmail.trim(),
            phone: formPhone.trim(),
            birthday: formBirthday,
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
            academicYear: formYear,
            ...(formAssignedServantId ? { assignedServantId: formAssignedServantId } : {}),
            createdAt: now,
            updatedAt: now,
          },
          {
            uid,
            email: formEmail.trim() || `${uid}@universityfamily.local`,
            phone: formPhone.trim(),
            birthday: formBirthday,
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
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSuspend = async (u: CombinedUser) => {
    if (!profile) return;
    const nextStatus = u.status === 'suspended' ? 'approved' : 'suspended';
    setBusyId(u.uid);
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
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (u: CombinedUser) => {
    if (!profile || u.uid === profile.uid) return;
    setBusyId(u.uid);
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
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePerm = async (targetUser: CombinedUser, key: PermissionKey) => {
    if (!profile) return;
    setBusyId(`${targetUser.uid}_${key}`);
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
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4" />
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

      {/* Sub-navigation Tabs */}
      {isSecretary && (
        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2ECE6] dark:bg-[#1B1422] rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] w-fit">
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
                placeholder="ابحث بالاسم أو البريد أو رقم الموبايل..."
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
                  <th className="py-3 px-4 font-semibold">الاسم</th>
                  <th className="py-3 px-4 font-semibold">الفئة / الدور</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold">الهاتف والبريد</th>
                  <th className="py-3 px-4 font-semibold">أب الاعتراف / السنة</th>
                  {isSecretary && <th className="py-3 px-4 font-semibold">إجراءات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-[#FAF8F5]/70 dark:hover:bg-[#24192E]">
                    <td className="py-3 px-4 font-bold text-[#1A1419] dark:text-[#F8F5F2]">{u.fullName}</td>
                    <td className="py-3 px-4 text-[#5C5057] dark:text-[#E5DDD5]">{ROLE_LABELS[u.role]}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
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
                    <td className="py-3 px-4 font-mono-num text-[#5C5057] dark:text-[#B5A7B0]">
                      <div>{u.privateInfo?.phone || '—'}</div>
                      <div className="text-[11px]">{u.privateInfo?.email || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-[#5C5057] dark:text-[#B5A7B0]">
                      <div>{u.privateInfo?.confessionFather || '—'}</div>
                      <div className="text-[11px]">{u.academicYear || '—'}</div>
                    </td>
                    {isSecretary && (
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            title="تعديل"
                            className="p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] hover:bg-[#F2ECE6] dark:hover:bg-[#2D1E38] text-[#6D1D3A] dark:text-amber-400 cursor-pointer"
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
                                className="p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] hover:bg-[#F2ECE6] dark:hover:bg-[#2D1E38] text-amber-700 dark:text-amber-400 cursor-pointer"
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
                                onClick={() => handleDeleteUser(u)}
                                title="حذف الحساب"
                                className="p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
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
            pendingRequests.map((req) => (
              <div
                key={req.uid}
                className="p-5 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                    <UserPlus className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                    <span>{req.fullName}</span>
                    <span className="text-xs font-medium text-[#B45309] dark:text-[#FBBF24]">
                      · {ROLE_LABELS[req.requestedRole]}
                    </span>
                  </div>
                  <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] flex flex-wrap gap-3">
                    <span>البريد: {req.email}</span>
                    {req.phone && <span className="font-mono-num">الموبايل: {req.phone}</span>}
                    {req.birthday && <span className="font-mono-num">الميلاد: {req.birthday}</span>}
                    {req.academicYear && <span>السنة: {req.academicYear}</span>}
                    {req.confessionFather && <span>أب الاعتراف: {req.confessionFather}</span>}
                  </div>
                  {req.notes && <p className="text-xs text-[#5C5057] dark:text-[#E5DDD5] pt-1">{req.notes}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === req.uid}
                    onClick={() => handleReviewRequest(req, 'approved')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors cursor-pointer"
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
            ))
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

      {/* Add / Edit Modal */}
      {(showAddModal || editingUser) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUser}
            className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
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
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">تاريخ الميلاد</label>
                <input
                  type="date"
                  value={formBirthday}
                  onChange={(e) => setFormBirthday(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs font-mono-num text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">السنة الدراسية / التخرج</label>
                <input
                  type="text"
                  value={formYear}
                  onChange={(e) => setFormYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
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
    </div>
  );
}
