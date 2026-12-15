import React, { useMemo, useState } from 'react';
import { Bell, Cake, CheckCheck, Megaphone, Send, Sparkles, X } from 'lucide-react';
import {
  AnnouncementItem,
  CombinedUser,
  MessageCategory,
  MessageItem,
  NotificationItem,
} from '../../types/domain';
import { useAuth } from '../../contexts/AuthContext';
import { calculateAgeFromBirthday, findUpcomingBirthdays } from '../../utils/birthdayLogic';
import { formatArabicDateTime } from '../../utils/fridays';
import {
  createNotification,
  logActivity,
  makeId,
  markMessageRead,
  markNotificationRead,
  saveAnnouncement,
  sendPersonalMessage,
} from '../../services/firestoreService';
import { enableWebPushNotifications } from '../../lib/fcm';

interface BirthdaysAndMessagingViewProps {
  mode: 'birthdays' | 'messages';
  users: CombinedUser[];
  notifications: NotificationItem[];
  messages: MessageItem[];
  announcements: AnnouncementItem[];
  onRefresh: () => Promise<void>;
}

const CATEGORY_LABELS: Record<MessageCategory, string> = {
  paragraph: 'تعيين فقرة بالاجتماع',
  participation: 'طلب مشاركة',
  reminder: 'تذكير بالموعد',
  encouragement: 'رسالة تشجيع وافتقاد',
  responsibility: 'مسؤولية خدمة بالاجتماع',
};

const NOTIF_TYPE_LABELS: Record<NotificationItem['type'], string> = {
  personal: 'رسالة شخصية',
  announcement: 'إعلان',
  registration: 'طلب انضمام',
  birthday: 'عيد ميلاد',
  absence: 'افتقاد غياب',
  exam: 'امتحان',
};

export function BirthdaysAndMessagingView({
  mode,
  users,
  notifications,
  messages,
  announcements,
  onRefresh,
}: BirthdaysAndMessagingViewProps) {
  const { profile, privateInfo, isSecretary, hasPermission } = useAuth();
  const canViewBirthdays = isSecretary || hasPermission('canAccessMemberInfo');
  const canSendPersonal = isSecretary || profile?.role === 'servant';
  const canPublishAnn = isSecretary || hasPermission('canPublishAnnouncements');

  // Personal Message Form
  const [recipientId, setRecipientId] = useState('');
  const [msgCategory, setMsgCategory] = useState<MessageCategory>('encouragement');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');

  // Announcement Form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const upcomingBirthdays = useMemo(
    () => (canViewBirthdays ? findUpcomingBirthdays(users, new Date(), 30) : []),
    [users, canViewBirthdays]
  );

  const approvedMembers = useMemo(
    () => users.filter((u) => u.status === 'approved' && u.uid !== profile?.uid),
    [users, profile?.uid]
  );

  const handleTriggerBirthdayAlerts = async () => {
    if (!profile || !canViewBirthdays) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const existingKeys = new Set(
        notifications.map((n) => n.dedupeKey).filter(Boolean) as string[]
      );
      let sent = 0;
      const staff = users.filter(
        (u) => u.status === 'approved' && (u.role === 'secretary' || u.role === 'servant')
      );

      for (const b of upcomingBirthdays.filter((x) => x.daysUntil <= 3)) {
        for (const s of staff) {
          const id = `${b.dedupeKey}_${s.uid}`;
          if (existingKeys.has(id)) continue;
          await createNotification({
            id,
            recipientId: s.uid,
            senderId: profile.uid,
            senderName: profile.fullName,
            type: 'birthday',
            title: `عيد ميلاد ${b.isToday ? 'اليوم' : `بعد ${b.daysUntil} أيام`} — ${b.fullName}`,
            body: `تاريخ الميلاد: ${b.birthday}${
              b.turningAge ? ` (يتم ${b.turningAge} عاماً)` : ''
            }. تذكروا تهنئته ومشاركته فرحة الأسرة!`,
            read: false,
            dedupeKey: id,
            createdAt: new Date().toISOString(),
          });
          sent += 1;
        }
      }
      setFeedback(
        sent > 0
          ? `تم إرسال ${sent} إشعار تذكير بأعياد الميلاد دون تكرار.`
          : 'جميع إشعارات أعياد الميلاد القريبة مرسلة بالفعل.'
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال تذكيرات أعياد الميلاد.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !recipientId || !msgSubject.trim() || !msgBody.trim()) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const recipient = users.find((u) => u.uid === recipientId);
      const id = makeId('msg');
      await sendPersonalMessage({
        id,
        senderId: profile.uid,
        senderName: profile.fullName,
        recipientId,
        recipientName: recipient?.fullName || '',
        category: msgCategory,
        subject: msgSubject.trim(),
        body: msgBody.trim(),
        read: false,
        createdAt: new Date().toISOString(),
      });
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `إرسال رسالة شخصية (${msgSubject.trim()}) إلى ${recipient?.fullName || recipientId}`,
        targetCollection: 'messages',
        targetId: id,
      });
      setMsgSubject('');
      setMsgBody('');
      setFeedback('تم إرسال الرسالة والإشعار بنجاح.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال الرسالة.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !annTitle.trim() || !annBody.trim()) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const id = makeId('ann');
      await saveAnnouncement({
        id,
        title: annTitle.trim(),
        body: annBody.trim(),
        publishedBy: profile.uid,
        publishedByName: profile.fullName,
        createdAt: new Date().toISOString(),
      });
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `نشر إعلان عام: ${annTitle.trim()}`,
        targetCollection: 'announcements',
        targetId: id,
      });
      setAnnTitle('');
      setAnnBody('');
      setFeedback('تم نشر الإعلان العام لجميع أعضاء الأسرة.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر نشر الإعلان.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'birthdays') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              تقويم أعياد ميلاد الأسرة
            </h1>
            <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
              كشف تلقائي لأعياد الميلاد خلال ٣٠ يوماً قادمة مع منع تكرار الإشعارات لنفس المناسبة.
            </p>
          </div>
          {canViewBirthdays && (
            <button
              type="button"
              disabled={busy}
              onClick={handleTriggerBirthdayAlerts}
              className="btn-luxury group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer whitespace-nowrap self-start"
            >
              <Sparkles className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
              <span>إرسال تذكيرات أعياد الميلاد القريبة</span>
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

        {!canViewBirthdays ? (
          <div className="p-8 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
            بيانات أعياد الميلاد متاحة لأمين الخدمة والخدام المصرح لهم فقط.
          </div>
        ) : upcomingBirthdays.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
            لا توجد أعياد ميلاد مسجلة خلال ٣٠ يوماً قادمة.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {upcomingBirthdays.map((b) => {
              const currentAge = calculateAgeFromBirthday(b.birthday);
              return (
                <div
                  key={b.uid}
                  className={`card-elevated p-5 rounded-2xl border ${
                    b.isToday
                      ? 'bg-[#FAF2EC] dark:bg-[#24192E] border-[#6D1D3A]/40 dark:border-amber-400/40'
                      : 'bg-white dark:bg-[#140F1A] border-[#E5DDD5] dark:border-[#2C2033]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Cake className="w-5 h-5 text-[#B45309] dark:text-[#FBBF24]" />
                    <span className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400">
                      {b.isToday ? 'اليوم 🎉' : `بعد ${b.daysUntil} يوم`}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">{b.fullName}</h3>
                  <div className="text-xs text-[#5C5057] dark:text-[#B5A7B0] font-mono-num mt-1">
                    {b.birthday}
                    {currentAge !== undefined ? ` · العمر الحالي: ${currentAge}` : ''}
                    {b.turningAge ? ` · يتم ${b.turningAge} سنة` : ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const displayedNotifs =
    notifFilter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
          مركز الرسائل والإشعارات والإعلانات
        </h1>
        <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
          الرسائل الشخصية، توزيع الفقرات، إشعارات الافتقاد، والإعلانات العامة للأسرة.
        </p>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Notifications + Inbox */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">الإشعارات</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {profile && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setErrorMsg('');
                      try {
                        const res = await enableWebPushNotifications(
                          profile.uid,
                          privateInfo?.email || ''
                        );
                        setFeedback(res.message);
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'تعذر تفعيل إشعارات المتصفح.'
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="btn-ghost-lift px-2.5 py-1.5 rounded-lg border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-[11px] font-semibold text-[#6D1D3A] dark:text-amber-400 hover:bg-[#F2ECE6] dark:hover:bg-[#2D1E38] cursor-pointer"
                  >
                    تفعيل إشعارات المتصفح
                  </button>
                )}
                <div className="flex items-center gap-1 p-1 bg-[#F2ECE6] dark:bg-[#1B1422] rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setNotifFilter('all')}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      notifFilter === 'all'
                        ? 'bg-white dark:bg-[#24192E] text-[#1A1419] dark:text-[#F8F5F2]'
                        : 'text-[#5C5057] dark:text-[#B5A7B0]'
                    }`}
                  >
                    الكل ({notifications.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifFilter('unread')}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      notifFilter === 'unread'
                        ? 'bg-white dark:bg-[#24192E] text-[#1A1419] dark:text-[#F8F5F2]'
                        : 'text-[#5C5057] dark:text-[#B5A7B0]'
                    }`}
                  >
                    غير مقروء ({notifications.filter((n) => !n.read).length})
                  </button>
                </div>
              </div>
            </div>

            {displayedNotifs.length === 0 ? (
              <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] py-6 text-center">لا توجد إشعارات.</p>
            ) : (
              <div className="space-y-2.5 max-h-[400px] overflow-y-auto">
                {displayedNotifs.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 rounded-xl border text-xs ${
                      n.read
                        ? 'bg-[#FAF8F5] dark:bg-[#1B1422] border-[#E5DDD5] dark:border-[#2C2033]'
                        : 'bg-[#FAF2EC] dark:bg-[#24192E] border-[#6D1D3A]/30 dark:border-amber-400/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">{n.title}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-[#B45309] dark:text-[#FBBF24]">
                          {NOTIF_TYPE_LABELS[n.type]}
                        </span>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await markNotificationRead(n.id);
                                await onRefresh();
                              } catch (err) {
                                setErrorMsg(
                                  err instanceof Error ? err.message : 'تعذر تحديث حالة الإشعار.'
                                );
                              }
                            }}
                            title="تحديد كمقروء"
                            className="text-[#6D1D3A] dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            <CheckCheck className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[#5C5057] dark:text-[#E5DDD5] whitespace-pre-line leading-relaxed">{n.body}</p>
                    <div className="text-[10px] text-[#7A6A73] dark:text-[#B5A7B0] mt-2">
                      {n.senderName ? `${n.senderName} · ` : ''}
                      {formatArabicDateTime(n.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Direct Messages List */}
          <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">الرسائل الشخصية والمهام</h2>
            {messages.length === 0 ? (
              <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] py-4">لا توجد رسائل متبادلة بعد.</p>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">{m.subject}</span>
                      <span className="text-[11px] text-[#B45309] dark:text-[#FBBF24]">
                        {CATEGORY_LABELS[m.category]}
                      </span>
                    </div>
                    <p className="text-[#5C5057] dark:text-[#E5DDD5] whitespace-pre-line">{m.body}</p>
                    <div className="flex items-center justify-between text-[11px] text-[#7A6A73] dark:text-[#B5A7B0] pt-1">
                      <span>
                        من: {m.senderName || m.senderId} إلى: {m.recipientName || m.recipientId}
                      </span>
                      {!m.read && m.recipientId === profile?.uid && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await markMessageRead(m.id);
                              await onRefresh();
                            } catch (err) {
                              setErrorMsg(
                                err instanceof Error ? err.message : 'تعذر تحديث حالة الرسالة.'
                              );
                            }
                          }}
                          className="text-[#6D1D3A] dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                        >
                          تحديد كمقروء
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Compose Forms & Announcements */}
        <div className="lg:col-span-5 space-y-6">
          {canSendPersonal && (
            <form
              onSubmit={handleSendMessage}
              className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                <Send className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                <span>إرسال رسالة شخصية أو تكليف لعضو</span>
              </div>
              <select
                required
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
              >
                <option value="">اختر العضو المستلم...</option>
                {approvedMembers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName}
                  </option>
                ))}
              </select>
              <select
                value={msgCategory}
                onChange={(e) => setMsgCategory(e.target.value as MessageCategory)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={msgSubject}
                onChange={(e) => setMsgSubject(e.target.value)}
                placeholder="عنوان الرسالة (مثال: فقرة القراءة للجمعة القادمة)"
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73]"
              />
              <textarea
                required
                rows={3}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="نص الرسالة..."
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73]"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn-luxury w-full py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
              >
                إرسال الرسالة
              </button>
            </form>
          )}

          {canPublishAnn && (
            <form
              onSubmit={handlePublishAnnouncement}
              className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                <Megaphone className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24]" />
                <span>نشر إعلان عام للأسرة</span>
              </div>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="عنوان الإعلان"
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73]"
              />
              <textarea
                required
                rows={3}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="تفاصيل الإعلان..."
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-[#7A6A73] dark:placeholder:text-[#7A6A73]"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn-luxury w-full py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#09070C] text-xs font-bold cursor-pointer"
              >
                نشر الإعلان
              </button>
            </form>
          )}

          <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-3">
            <h2 className="text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">الإعلانات المنشورة</h2>
            {announcements.length === 0 ? (
              <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0]">لا توجد إعلانات منشورة بعد.</p>
            ) : (
              <div className="space-y-2.5">
                {announcements.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] text-xs">
                    <div className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">{a.title}</div>
                    <p className="text-[#5C5057] dark:text-[#E5DDD5] mt-1">{a.body}</p>
                    <div className="text-[10px] text-[#7A6A73] dark:text-[#B5A7B0] mt-1.5">
                      {a.publishedByName} · {formatArabicDateTime(a.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
