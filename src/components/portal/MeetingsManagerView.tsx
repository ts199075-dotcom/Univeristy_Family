import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit3,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  MapPin,
  Music,
  Plus,
  Quote,
  Trash2,
  Upload,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  AcademicYear,
  AttendanceRecord,
  CombinedUser,
  MediaType,
  Meeting,
  MeetingMedia,
} from '../../types/domain';
import { useAuth } from '../../contexts/AuthContext';
import { formatArabicDate, getFridaysInRange } from '../../utils/fridays';
import {
  deleteMeeting,
  deleteMeetingMedia,
  fetchAttendanceByMeeting,
  fetchMeetingMedia,
  fetchMeetingsByYear,
  logActivity,
  makeId,
  publishToPublicGallery,
  saveAcademicYear,
  saveMeeting,
  saveMeetingMedia,
  uploadMeetingFile,
} from '../../services/firestoreService';

interface MeetingsManagerViewProps {
  years: AcademicYear[];
  users?: CombinedUser[];
  onRefreshGlobal: () => Promise<void>;
}

interface PendingUploadItem {
  localId: string;
  file: File;
  type: MediaType;
  title: string;
  previewUrl?: string;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

export function MeetingsManagerView({
  years,
  users = [],
  onRefreshGlobal,
}: MeetingsManagerViewProps) {
  const { profile, isSecretary, hasPermission } = useAuth();
  const isApprovedServant =
    profile?.role === 'servant' && profile?.status === 'approved';

  // Both Service Secretary and Approved Servants can create/edit meetings and upload Photos/PDFs/Videos
  const canCreate =
    isSecretary || isApprovedServant || hasPermission('canCreateMeetings');
  const canEdit =
    isSecretary || isApprovedServant || hasPermission('canEditMeetings');
  const canUpload =
    isSecretary ||
    isApprovedServant ||
    hasPermission('canUploadFiles') ||
    canEdit;
  const canViewAttendanceSummary =
    isSecretary || isApprovedServant || hasPermission('canManageAttendance');
  const canDeleteMeeting =
    isSecretary || hasPermission('canDeleteMeetingContent');
  const canDeleteMediaItem = (m: MeetingMedia) =>
    isSecretary ||
    hasPermission('canDeleteMeetingContent') ||
    (isApprovedServant && m.uploadedBy === profile?.uid);

  const [showArchived, setShowArchived] = useState(false);
  const [selectedYearId, setSelectedYearId] = useState<string>('');
  const [yearMeetings, setYearMeetings] = useState<Meeting[]>([]);
  const [selectedFriday, setSelectedFriday] = useState<string | null>(null);
  const [activeMedia, setActiveMedia] = useState<MeetingMedia[]>([]);
  const [meetingAttendance, setMeetingAttendance] = useState<AttendanceRecord[]>([]);
  const [loadingMeetingAttendance, setLoadingMeetingAttendance] = useState(false);
  const [showAttendanceBreakdown, setShowAttendanceBreakdown] = useState(false);
  const [detailTab, setDetailTab] = useState<
    'lesson' | 'pdfs' | 'media' | 'notes'
  >('lesson');

  // Academic Year Modal
  const [showYearModal, setShowYearModal] = useState(false);
  const [yearLabel, setYearLabel] = useState('2026');
  const [yearNumber, setYearNumber] = useState(2026);
  const [yearStart, setYearStart] = useState('2026-01-01');
  const [yearEnd, setYearEnd] = useState('2026-12-31');

  // Meeting Edit / Create State
  const [isEditingMeeting, setIsEditingMeeting] = useState(false);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonDesc, setLessonDesc] = useState('');
  const [speakerName, setSpeakerName] = useState('');
  const [meetingTime, setMeetingTime] = useState('');
  const [location, setLocation] = useState('');
  const [bibleVerse, setBibleVerse] = useState('');
  const [hymns, setHymns] = useState('');
  const [spiritualContent, setSpiritualContent] = useState('');
  const [announcements, setAnnouncements] = useState('');
  const [notes, setNotes] = useState('');
  const [specialActivities, setSpecialActivities] = useState('');

  // Queued attachments inside Create / Edit Friday Form
  const [pendingUploads, setPendingUploads] = useState<PendingUploadItem[]>([]);
  const pendingRef = useRef<PendingUploadItem[]>([]);
  pendingRef.current = pendingUploads;

  const [savingForm, setSavingForm] = useState(false);
  const [saveStatusText, setSaveStatusText] = useState('');
  const [formError, setFormError] = useState('');

  // Direct Upload State (in detail tabs)
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [previewMedia, setPreviewMedia] = useState<MeetingMedia | null>(null);
  const [confirmDeleteMeeting, setConfirmDeleteMeeting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return () => {
      for (const item of pendingRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const visibleYears = useMemo(
    () => years.filter((y) => (showArchived ? true : !y.archived)),
    [years, showArchived]
  );

  useEffect(() => {
    if (!selectedYearId && visibleYears.length > 0) {
      setSelectedYearId(visibleYears[0].id);
    }
  }, [visibleYears, selectedYearId]);

  const selectedYear = useMemo(
    () => years.find((y) => y.id === selectedYearId) || null,
    [years, selectedYearId]
  );

  const loadYearMeetings = async (yId: string) => {
    if (!yId) return;
    try {
      const list = await fetchMeetingsByYear(yId);
      setYearMeetings(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل اللقاءات.');
    }
  };

  useEffect(() => {
    if (selectedYearId) {
      loadYearMeetings(selectedYearId);
      setSelectedFriday(null);
    }
  }, [selectedYearId]);

  const fridaysInYear = useMemo(() => {
    if (!selectedYear) return [];
    return getFridaysInRange(selectedYear.startDate, selectedYear.endDate);
  }, [selectedYear]);

  const publishedMeetingsSorted = useMemo(() => {
    return [...yearMeetings].sort((a, b) => b.date.localeCompare(a.date));
  }, [yearMeetings]);

  const meetingByDate = useMemo(() => {
    const map = new Map<string, Meeting>();
    for (const m of yearMeetings) {
      map.set(m.date, m);
    }
    return map;
  }, [yearMeetings]);

  const currentMeeting = useMemo(() => {
    if (!selectedFriday) return null;
    return meetingByDate.get(selectedFriday) || null;
  }, [selectedFriday, meetingByDate]);

  useEffect(() => {
    if (
      !canCreate &&
      !canEdit &&
      publishedMeetingsSorted.length > 0 &&
      (!selectedFriday || !meetingByDate.has(selectedFriday))
    ) {
      setSelectedFriday(publishedMeetingsSorted[0].date);
    }
  }, [canCreate, canEdit, publishedMeetingsSorted, selectedFriday, meetingByDate]);

  const attendanceSummary = useMemo(() => {
    const presentRecords = meetingAttendance.filter((r) => r.present);
    const absentRecords = meetingAttendance.filter((r) => !r.present);
    const recordedTotal = meetingAttendance.length;
    const approvedMembers = users.filter(
      (u) => u.status === 'approved' && (u.role === 'student' || u.role === 'graduate')
    );
    const rate =
      recordedTotal > 0 ? Math.round((presentRecords.length / recordedTotal) * 100) : 0;

    return {
      recordedTotal,
      presentRecords,
      absentRecords,
      approvedMembersCount: approvedMembers.length,
      rate,
    };
  }, [meetingAttendance, users]);

  const clearPendingUploads = () => {
    setPendingUploads((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
  };

  useEffect(() => {
    clearPendingUploads();
    setFormError('');
    setUploadError('');
    setSaveStatusText('');
    setShowAttendanceBreakdown(false);

    if (currentMeeting) {
      setLessonTitle(currentMeeting.lessonTitle || '');
      setLessonDesc(currentMeeting.lessonDescription || '');
      setSpeakerName(currentMeeting.speakerName || '');
      setMeetingTime(currentMeeting.meetingTime || '');
      setLocation(currentMeeting.location || '');
      setBibleVerse(currentMeeting.bibleVerse || '');
      setHymns(currentMeeting.hymns || '');
      setSpiritualContent(currentMeeting.spiritualContent || '');
      setAnnouncements(currentMeeting.announcements || '');
      setNotes(currentMeeting.notes || '');
      setSpecialActivities(currentMeeting.specialActivities || '');
      setIsEditingMeeting(false);
      fetchMeetingMedia(currentMeeting.id).then(setActiveMedia);
      if (canViewAttendanceSummary) {
        setLoadingMeetingAttendance(true);
        fetchAttendanceByMeeting(currentMeeting.id)
          .then(setMeetingAttendance)
          .catch(() => setMeetingAttendance([]))
          .finally(() => setLoadingMeetingAttendance(false));
      } else {
        setMeetingAttendance([]);
      }
    } else if (selectedFriday) {
      setLessonTitle(`لقاء الجمعة — ${formatArabicDate(selectedFriday)}`);
      setLessonDesc('');
      setSpeakerName('');
      setMeetingTime('كل جمعة الساعة 6:00 مساءً');
      setLocation('كنيسة الأمير');
      setBibleVerse('');
      setHymns('');
      setSpiritualContent('');
      setAnnouncements('');
      setNotes('');
      setSpecialActivities('');
      setActiveMedia([]);
      setMeetingAttendance([]);
      setIsEditingMeeting(canCreate);
    }
  }, [currentMeeting, selectedFriday, canCreate, canViewAttendanceSummary]);

  const handleQueueFiles = (
    type: MediaType,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFormError('');

    const nextItems: PendingUploadItem[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 60 * 1024 * 1024) {
        setFormError(
          `الملف "${file.name}" يتجاوز الحد الأقصى المسموح (60 ميجابايت).`
        );
        continue;
      }
      const previewUrl =
        type === 'photo' || type === 'video'
          ? URL.createObjectURL(file)
          : undefined;
      nextItems.push({
        localId: `pending_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        type,
        title: file.name.replace(/\.[^.]+$/, ''),
        previewUrl,
      });
    }

    if (nextItems.length > 0) {
      setPendingUploads((prev) => [...prev, ...nextItems]);
    }
    e.target.value = '';
  };

  const handleRemovePendingItem = (localId: string) => {
    setPendingUploads((prev) => {
      const target = prev.find((p) => p.localId === localId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.localId !== localId);
    });
  };

  const handleUpdatePendingTitle = (localId: string, newTitle: string) => {
    setPendingUploads((prev) =>
      prev.map((p) => (p.localId === localId ? { ...p, title: newTitle } : p))
    );
  };

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isSecretary) return;
    setErrorMsg('');
    try {
      const now = new Date().toISOString();
      const id = `year_${yearNumber}_${Date.now().toString(36)}`;
      const newYear: AcademicYear = {
        id,
        label: yearLabel.trim(),
        yearNumber: Number(yearNumber),
        startDate: yearStart,
        endDate: yearEnd,
        archived: false,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      };
      await saveAcademicYear(newYear);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `إنشاء سنة دراسية جديدة (${newYear.label})`,
        targetCollection: 'academicYears',
        targetId: id,
      });
      setShowYearModal(false);
      setSelectedYearId(id);
      setFeedback(`تم إنشاء السنة الدراسية ${newYear.label} بنجاح.`);
      await onRefreshGlobal();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إنشاء السنة الدراسية.');
    }
  };

  const handleToggleArchiveYear = async (yr: AcademicYear) => {
    if (!profile || !isSecretary) return;
    setErrorMsg('');
    try {
      await saveAcademicYear({
        ...yr,
        archived: !yr.archived,
        updatedAt: new Date().toISOString(),
      });
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: yr.archived
          ? `إلغاء أرشفة عام ${yr.label}`
          : `أرشفة عام ${yr.label}`,
        targetCollection: 'academicYears',
        targetId: yr.id,
      });
      await onRefreshGlobal();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث حالة أرشفة السنة.');
    }
  };

  const handleSaveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedYear || !selectedFriday) return;
    setSavingForm(true);
    setFormError('');
    setSaveStatusText('جاري حفظ تفاصيل اللقاء...');

    try {
      const now = new Date().toISOString();
      const id = currentMeeting?.id || `meet_${selectedYear.id}_${selectedFriday}`;
      const payload: Meeting = {
        id,
        academicYearId: selectedYear.id,
        date: selectedFriday,
        lessonTitle: lessonTitle.trim() || `لقاء ${selectedFriday}`,
        ...(lessonDesc.trim() ? { lessonDescription: lessonDesc.trim() } : {}),
        ...(speakerName.trim() ? { speakerName: speakerName.trim() } : {}),
        ...(meetingTime.trim() ? { meetingTime: meetingTime.trim() } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(bibleVerse.trim() ? { bibleVerse: bibleVerse.trim() } : {}),
        ...(hymns.trim() ? { hymns: hymns.trim() } : {}),
        ...(spiritualContent.trim()
          ? { spiritualContent: spiritualContent.trim() }
          : {}),
        ...(announcements.trim() ? { announcements: announcements.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(specialActivities.trim()
          ? { specialActivities: specialActivities.trim() }
          : {}),
        attendanceFinalized: currentMeeting?.attendanceFinalized || false,
        createdBy: currentMeeting?.createdBy || profile.uid,
        updatedBy: profile.uid,
        createdAt: currentMeeting?.createdAt || now,
        updatedAt: now,
      };

      await saveMeeting(payload);

      let uploadedCount = 0;
      const totalQueue = pendingUploads.length;
      for (let i = 0; i < totalQueue; i++) {
        const item = pendingUploads[i];
        setSaveStatusText(
          `جاري رفع الملف ${i + 1} من ${totalQueue} (${item.file.name})...`
        );
        const { url, storagePath } = await uploadMeetingFile(
          id,
          item.file,
          (pct) => {
            setSaveStatusText(
              `جاري رفع الملف ${i + 1} من ${totalQueue}: ${pct}%`
            );
          }
        );
        const mediaItem: MeetingMedia = {
          id: makeId('media'),
          meetingId: id,
          academicYearId: selectedYear.id,
          type: item.type,
          title: item.title.trim() || item.file.name,
          url,
          storagePath,
          mimeType: item.file.type || 'application/octet-stream',
          sizeBytes: item.file.size,
          isPublic: false,
          uploadedBy: profile.uid,
          createdAt: new Date().toISOString(),
        };
        await saveMeetingMedia(mediaItem);
        uploadedCount += 1;
      }

      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: currentMeeting
          ? `تعديل لقاء يوم ${selectedFriday}${
              uploadedCount > 0 ? ` (+${uploadedCount} مرفق)` : ''
            }`
          : `إنشاء لقاء جديد ليوم ${selectedFriday}${
              uploadedCount > 0 ? ` (+${uploadedCount} مرفق)` : ''
            }`,
        targetCollection: 'meetings',
        targetId: id,
      });

      clearPendingUploads();
      setIsEditingMeeting(false);
      setDetailTab('lesson');
      setFeedback(
        uploadedCount > 0
          ? `تم حفظ بيانات اللقاء ورفع ${uploadedCount} ملفات داخل هذا اليوم بنجاح.`
          : 'تم حفظ بيانات اللقاء بنجاح.'
      );
      await Promise.all([
        loadYearMeetings(selectedYear.id),
        fetchMeetingMedia(id).then(setActiveMedia),
      ]);
      await onRefreshGlobal();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? `تعذر حفظ اللقاء أو رفع المرفقات: ${err.message}`
          : 'حدث خطأ أثناء حفظ اللقاء.'
      );
    } finally {
      setSavingForm(false);
      setSaveStatusText('');
    }
  };

  const handleDeleteMeeting = async () => {
    if (!profile || !currentMeeting || !canDeleteMeeting) return;
    setErrorMsg('');
    try {
      await deleteMeeting(currentMeeting.id);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `حذف سجل لقاء ${currentMeeting.date}`,
        targetCollection: 'meetings',
        targetId: currentMeeting.id,
      });
      setConfirmDeleteMeeting(false);
      setSelectedFriday(null);
      setFeedback('تم حذف سجل اللقاء بنجاح.');
      if (selectedYear) await loadYearMeetings(selectedYear.id);
      await onRefreshGlobal();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف سجل اللقاء.');
    }
  };

  const handleDirectUpload = async (
    targetType: MediaType,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !profile || !currentMeeting) return;
    setUploadError('');

    const fileArr = Array.from(files);
    let successCount = 0;

    for (let i = 0; i < fileArr.length; i++) {
      const file = fileArr[i];
      if (file.size > 60 * 1024 * 1024) {
        setUploadError(
          `الملف "${file.name}" يتجاوز الحد الأقصى المسموح (60 ميجابايت).`
        );
        continue;
      }
      try {
        setUploadProgress(5);
        const { url, storagePath } = await uploadMeetingFile(
          currentMeeting.id,
          file,
          (pct) => setUploadProgress(pct)
        );
        const baseCustomTitle = uploadTitle.trim();
        const computedTitle = baseCustomTitle
          ? fileArr.length > 1
            ? `${baseCustomTitle} (${i + 1})`
            : baseCustomTitle
          : file.name.replace(/\.[^.]+$/, '');

        const mediaItem: MeetingMedia = {
          id: makeId('media'),
          meetingId: currentMeeting.id,
          academicYearId: currentMeeting.academicYearId,
          type: targetType,
          title: computedTitle,
          url,
          storagePath,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          isPublic: false,
          uploadedBy: profile.uid,
          createdAt: new Date().toISOString(),
        };
        await saveMeetingMedia(mediaItem);
        await logActivity({
          actorId: profile.uid,
          actorName: profile.fullName,
          action: `رفع ملف (${mediaItem.title}) في لقاء ${currentMeeting.date}`,
          targetCollection: 'meetingMedia',
          targetId: mediaItem.id,
        });
        successCount += 1;
      } catch (err) {
        setUploadError(
          err instanceof Error
            ? `تعذر رفع الملف: ${err.message}`
            : 'حدث خطأ أثناء رفع الملف.'
        );
      }
    }
    e.target.value = '';
    setUploadProgress(null);
    setUploadTitle('');
    setActiveMedia(await fetchMeetingMedia(currentMeeting.id));
    if (successCount > 0) {
      setFeedback(`تم رفع وحفظ ${successCount} ملفات داخل اللقاء بنجاح.`);
    }
  };

  const handlePublishPhotoToPublic = async (media: MeetingMedia) => {
    if (!profile || !isSecretary || media.type !== 'photo') return;
    setErrorMsg('');
    try {
      await saveMeetingMedia({ ...media, isPublic: true });
      await publishToPublicGallery({
        id: `pub_${media.id}`,
        title: media.title,
        album: 'اللقاءات الأسبوعية',
        dateLabel: currentMeeting?.date || '',
        url: media.url,
        published: true,
        publishedBy: profile.uid,
        createdAt: new Date().toISOString(),
      });
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `نشر صورة من لقاء ${currentMeeting?.date || ''} إلى المعرض العام`,
        targetCollection: 'publicGallery',
        targetId: `pub_${media.id}`,
      });
      setActiveMedia(await fetchMeetingMedia(media.meetingId));
      setFeedback('تم نشر الصورة في معرض «صور الاجتماع» العام بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر نشر الصورة في المعرض العام.');
    }
  };

  const handleDeleteMediaItem = async (media: MeetingMedia) => {
    if (!profile || !canDeleteMediaItem(media)) return;
    setErrorMsg('');
    try {
      await deleteMeetingMedia(media.id);
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `حذف وسائط (${media.title})`,
        targetCollection: 'meetingMedia',
        targetId: media.id,
      });
      setActiveMedia(await fetchMeetingMedia(media.meetingId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف المرفق.');
    }
  };

  const pdfMedia = useMemo(
    () => activeMedia.filter((m) => m.type === 'pdf' || m.type === 'document'),
    [activeMedia]
  );
  const photoMedia = useMemo(
    () => activeMedia.filter((m) => m.type === 'photo'),
    [activeMedia]
  );
  const videoMedia = useMemo(
    () => activeMedia.filter((m) => m.type === 'video'),
    [activeMedia]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
            اللقاءات والاجتماعات والأرشيف السنوي
          </h1>
          <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
            اختر السنة الدراسية لعرض أيام الجمعة الفعلية، وإدارة تفاصيل الدرس الروحي ورفع الصور وملفات PDF والفيديو داخل كل يوم.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowArchived((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              showArchived
                ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white border-[#6D1D3A] dark:border-[#9F1239]'
                : 'bg-white dark:bg-[#140F1A] text-[#1A1419] dark:text-[#F8F5F2] border-[#DFD5CA] dark:border-[#382843]'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{showArchived ? 'إخفاء المؤرشف' : 'عرض الأرشيف'}</span>
          </button>

          {isSecretary && (
            <button
              type="button"
              onClick={() => setShowYearModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>سنة دراسية جديدة</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-900 dark:text-red-200 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Academic Year Selector Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {visibleYears.map((yr) => {
          const active = yr.id === selectedYearId;
          return (
            <div key={yr.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedYearId(yr.id)}
                className={`btn-ghost-lift px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  active
                    ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white border-[#6D1D3A] dark:border-[#9F1239]'
                    : 'bg-white dark:bg-[#140F1A] text-[#1A1419] dark:text-[#F8F5F2] border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A] dark:hover:border-amber-400'
                }`}
              >
                {yr.label} {yr.archived ? '(مؤرشف)' : ''}
              </button>
              {isSecretary && active && (
                <button
                  type="button"
                  onClick={() => handleToggleArchiveYear(yr)}
                  title={yr.archived ? 'إلغاء الأرشفة' : 'أرشفة السنة'}
                  className="btn-ghost-lift p-2 rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] bg-white dark:bg-[#140F1A] text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#6D1D3A] dark:hover:text-amber-300 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {!selectedYear ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
          لا توجد سنوات دراسية مضافة.{' '}
          {isSecretary ? 'أضف أول سنة دراسية (مثل 2026) للبدء.' : ''}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Fridays / Published Meetings List */}
          <div className="lg:col-span-4 bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#E5DDD5] dark:border-[#2C2033] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                  {canCreate || canEdit
                    ? `اجتماعات يوم الجمعة (${selectedYear.label})`
                    : `اللقاءات المنشورة (${selectedYear.label})`}
                </h2>
                <p className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0] font-mono-num">
                  {canCreate || canEdit
                    ? `${fridaysInYear.length} جمعة فعلية في العام`
                    : `${publishedMeetingsSorted.length} لقاءات منشورة`}
                </p>
              </div>
              <Calendar className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24]" />
            </div>

            <div className="max-h-[600px] overflow-y-auto divide-y divide-[#E5DDD5] dark:divide-[#2C2033]">
              {canCreate || canEdit ? (
                fridaysInYear.map((friday) => {
                  const rec = meetingByDate.get(friday);
                  const selected = selectedFriday === friday;
                  return (
                    <button
                      key={friday}
                      type="button"
                      onClick={() => setSelectedFriday(friday)}
                      className={`w-full text-right p-3.5 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-[#FAF2EC] dark:bg-[#24192E]'
                          : 'hover:bg-[#FAF8F5] dark:hover:bg-[#24192E]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                          {rec ? rec.lessonTitle : formatArabicDate(friday)}
                        </div>
                        <div className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0] font-mono-num mt-0.5 flex items-center gap-2">
                          <span>{friday}</span>
                          {rec?.speakerName && (
                            <span className="font-sans text-[#6D1D3A] dark:text-amber-300 truncate">
                              · {rec.speakerName}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          rec
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[#7A6A73]'
                        }`}
                      >
                        {rec ? 'مسجل' : 'إنشاء'}
                      </span>
                    </button>
                  );
                })
              ) : publishedMeetingsSorted.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5C5057] dark:text-[#B5A7B0]">
                  لم يتم نشر لقاءات في هذه السنة الدراسية بعد.
                </div>
              ) : (
                publishedMeetingsSorted.map((rec) => {
                  const selected = selectedFriday === rec.date;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedFriday(rec.date)}
                      className={`w-full text-right p-3.5 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-[#FAF2EC] dark:bg-[#24192E]'
                          : 'hover:bg-[#FAF8F5] dark:hover:bg-[#24192E]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                          {rec.lessonTitle}
                        </div>
                        <div className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0] font-mono-num mt-0.5 flex items-center gap-2">
                          <span>{rec.date}</span>
                          {rec.speakerName && (
                            <span className="font-sans text-[#6D1D3A] dark:text-amber-300 truncate">
                              · {rec.speakerName}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        منشور
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Meeting Details & Media Pane */}
          <div className="lg:col-span-8 bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6">
            {!selectedFriday ? (
              <div className="py-20 text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
                {canCreate || canEdit
                  ? 'اختر أي يوم جمعة من القائمة لعرض تفاصيل الدرس والصور والـ PDF والفيديو أو إنشاء لقاء جديد.'
                  : 'اختر أي لقاء منشور من القائمة لعرض الدرس الروحي والمرفقات.'}
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5DDD5] dark:border-[#2C2033] pb-4">
                  <div>
                    <div className="text-xs font-mono-num text-[#B45309] dark:text-[#FBBF24] font-semibold">
                      {formatArabicDate(selectedFriday)} · {selectedFriday}
                    </div>
                    <h2 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2] mt-1">
                      {currentMeeting
                        ? currentMeeting.lessonTitle
                        : 'لقاء جمعة جديد'}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    {((currentMeeting && canEdit) ||
                      (!currentMeeting && canCreate)) && (
                      <button
                        type="button"
                        onClick={() => setIsEditingMeeting((v) => !v)}
                        className="btn-ghost-lift inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-xs font-bold text-[#6D1D3A] dark:text-amber-400 hover:bg-[#F2ECE6] dark:hover:bg-[#2D1E38] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>
                          {isEditingMeeting
                            ? 'عرض تفاصيل اليوم'
                            : currentMeeting
                            ? 'تعديل وإضافة وسائط'
                            : 'إعداد اللقاء'}
                        </span>
                      </button>
                    )}
                    {currentMeeting && canDeleteMeeting && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMeeting(true)}
                        className="btn-ghost-lift p-2 rounded-xl border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        title="حذف سجل اللقاء"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditingMeeting ? (
                  <form onSubmit={handleSaveMeeting} className="space-y-5">
                    {formError && (
                      <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200">
                        {formError}
                      </div>
                    )}

                    {/* Basic Lesson Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                          عنوان الدرس الروحي *
                        </label>
                        <input
                          type="text"
                          required
                          value={lessonTitle}
                          onChange={(e) => setLessonTitle(e.target.value)}
                          placeholder="مثال: الثبات في المسيح وسط تحديات الجامعة"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-[#1A1419] dark:text-[#F8F5F2]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                          المتكلم / الخادم أو أبونا
                        </label>
                        <input
                          type="text"
                          value={speakerName}
                          onChange={(e) => setSpeakerName(e.target.value)}
                          placeholder="مثال: القس ... / الخادم ..."
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                          ميعاد اللقاء
                        </label>
                        <input
                          type="text"
                          value={meetingTime}
                          onChange={(e) => setMeetingTime(e.target.value)}
                          placeholder="كل جمعة الساعة 6:00 مساءً"
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                          المكان
                        </label>
                        <input
                          type="text"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="كنيسة الأمير"
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                          الشاهد الإنجيلي / آية اليوم
                        </label>
                        <input
                          type="text"
                          value={bibleVerse}
                          onChange={(e) => setBibleVerse(e.target.value)}
                          placeholder="مثال: يوحنا 15: 5 — أنا الكرمة وأنتم الأغصان"
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                          وصف مختصر للقاء
                        </label>
                        <input
                          type="text"
                          value={lessonDesc}
                          onChange={(e) => setLessonDesc(e.target.value)}
                          placeholder="ملخص سريع لمحور اللقاء"
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-[#1A1419] dark:text-[#F8F5F2]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                        محتوى الدرس الروحي
                      </label>
                      <textarea
                        rows={5}
                        value={spiritualContent}
                        onChange={(e) => setSpiritualContent(e.target.value)}
                        placeholder="نقاط الدرس الروحي، الشواهد، والتأمل..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-[#1A1419] dark:text-[#F8F5F2]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                        الألحان والتسابيح والترانيم
                      </label>
                      <textarea
                        rows={2}
                        value={hymns}
                        onChange={(e) => setHymns(e.target.value)}
                        placeholder="أسماء الألحان أو الترانيم المقدمة في الاجتماع"
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                          إعلانات اللقاء
                        </label>
                        <textarea
                          rows={3}
                          value={announcements}
                          onChange={(e) => setAnnouncements(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                          الأنشطة الخاصة
                        </label>
                        <textarea
                          rows={3}
                          value={specialActivities}
                          onChange={(e) => setSpecialActivities(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                        ملاحظات الخدام
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                      />
                    </div>

                    {/* Direct Upload Inside Day Form (Photos, PDFs, Videos) */}
                    {canUpload && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#382843] space-y-4">
                        <div>
                          <h3 className="text-xs font-bold text-[#6D1D3A] dark:text-amber-300">
                            رفع صور متعددة وفيديوهات وملفات PDF خاصة بهذا اليوم
                          </h3>
                          <p className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0] mt-0.5">
                            يمكنك تحديد أكثر من صورة وأكثر من فيديو معاً أو إضافتها على دفعات، وستُحفظ كلها مباشرة داخل هذا اللقاء.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <label className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-xl border border-dashed border-[#6D1D3A]/40 dark:border-amber-400/40 bg-white dark:bg-[#140F1A] hover:border-[#6D1D3A] dark:hover:border-amber-400 transition-colors cursor-pointer text-center">
                            <ImageIcon className="w-5 h-5 text-[#6D1D3A] dark:text-amber-400" />
                            <span className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                              إضافة صور (متعددة)
                            </span>
                            <span className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">
                              JPG, PNG, WEBP
                            </span>
                            <input
                              type="file"
                              multiple
                              accept="image/*"
                              onChange={(ev) => handleQueueFiles('photo', ev)}
                              className="hidden"
                            />
                          </label>

                          <label className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-xl border border-dashed border-[#6D1D3A]/40 dark:border-amber-400/40 bg-white dark:bg-[#140F1A] hover:border-[#6D1D3A] dark:hover:border-amber-400 transition-colors cursor-pointer text-center">
                            <Film className="w-5 h-5 text-[#6D1D3A] dark:text-amber-400" />
                            <span className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                              إضافة فيديوهات (متعددة)
                            </span>
                            <span className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">
                              MP4, MOV, WEBM
                            </span>
                            <input
                              type="file"
                              multiple
                              accept="video/*"
                              onChange={(ev) => handleQueueFiles('video', ev)}
                              className="hidden"
                            />
                          </label>

                          <label className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-xl border border-dashed border-[#6D1D3A]/40 dark:border-amber-400/40 bg-white dark:bg-[#140F1A] hover:border-[#6D1D3A] dark:hover:border-amber-400 transition-colors cursor-pointer text-center">
                            <FileText className="w-5 h-5 text-[#6D1D3A] dark:text-amber-400" />
                            <span className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                              إضافة ملفات PDF ومستندات
                            </span>
                            <span className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">
                              PDF, DOC, DOCX
                            </span>
                            <input
                              type="file"
                              multiple
                              accept=".pdf,.doc,.docx,application/pdf"
                              onChange={(ev) => handleQueueFiles('pdf', ev)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        {pendingUploads.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-[#E5DDD5] dark:border-[#2C2033]">
                            <div className="text-[11px] font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                              جاهز للرفع والحفظ ({pendingUploads.length}) — {pendingUploads.filter((p) => p.type === 'photo').length} صور · {pendingUploads.filter((p) => p.type === 'video').length} فيديو · {pendingUploads.filter((p) => p.type === 'pdf' || p.type === 'document').length} مستند:
                            </div>
                            <div className="space-y-2">
                              {pendingUploads.map((item) => (
                                <div
                                  key={item.localId}
                                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]"
                                >
                                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                    {item.previewUrl && item.type === 'photo' ? (
                                      <img
                                        src={item.previewUrl}
                                        alt={item.title}
                                        className="w-12 h-12 rounded-lg object-cover shrink-0"
                                      />
                                    ) : item.previewUrl && item.type === 'video' ? (
                                      <video
                                        src={item.previewUrl}
                                        muted
                                        className="w-12 h-12 rounded-lg object-cover bg-black shrink-0"
                                      />
                                    ) : item.type === 'video' ? (
                                      <div className="w-12 h-12 rounded-lg bg-[#FAF2EC] dark:bg-[#24192E] flex items-center justify-center shrink-0">
                                        <Film className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                                      </div>
                                    ) : (
                                      <div className="w-12 h-12 rounded-lg bg-[#FAF2EC] dark:bg-[#24192E] flex items-center justify-center shrink-0">
                                        <FileText className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                                      </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <input
                                        type="text"
                                        value={item.title}
                                        onChange={(ev) =>
                                          handleUpdatePendingTitle(
                                            item.localId,
                                            ev.target.value
                                          )
                                        }
                                        className="w-full px-2.5 py-1 rounded-lg border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs font-semibold text-[#1A1419] dark:text-[#F8F5F2]"
                                        placeholder="عنوان المرفق"
                                      />
                                      <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0] mt-0.5 font-mono-num">
                                        {item.type === 'photo'
                                          ? 'صورة'
                                          : item.type === 'video'
                                          ? 'فيديو'
                                          : 'PDF / مستند'}{' '}
                                        · {formatFileSize(item.file.size)}
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemovePendingItem(item.localId)
                                    }
                                    className="self-end sm:self-center p-1.5 rounded-lg text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                    title="إزالة من القائمة"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {currentMeeting && activeMedia.length > 0 && (
                          <div className="pt-2 border-t border-[#E5DDD5] dark:border-[#2C2033]">
                            <div className="text-[11px] font-bold text-[#5C5057] dark:text-[#B5A7B0] mb-1.5">
                              مرفقات محفوظة مسبقاً في هذا اليوم ({activeMedia.length}):
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {activeMedia.map((m) => (
                                <span
                                  key={m.id}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-[11px] text-[#1A1419] dark:text-[#F8F5F2]"
                                >
                                  <span>{m.title}</span>
                                  {canDeleteMediaItem(m) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMediaItem(m)}
                                      className="text-red-600 dark:text-red-400 cursor-pointer"
                                      title="حذف"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-1">
                      {saveStatusText && (
                        <span className="text-xs font-medium text-[#6D1D3A] dark:text-amber-300">
                          {saveStatusText}
                        </span>
                      )}
                      <button
                        type="submit"
                        disabled={savingForm}
                        className="btn-luxury px-6 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] disabled:opacity-60 dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
                      >
                        {savingForm
                          ? 'جاري الحفظ...'
                          : pendingUploads.length > 0
                          ? `حفظ اللقاء ورفع (${pendingUploads.length}) مرفقات`
                          : 'حفظ اللقاء'}
                      </button>
                    </div>
                  </form>
                ) : !currentMeeting ? (
                  <p className="text-sm text-[#5C5057] dark:text-[#B5A7B0] py-8">
                    لم يتم تسجيل محتوى لهذا التاريخ بعد.
                  </p>
                ) : (
                  <>
                    {/* Quick Metadata Grid for the Meeting Day */}
                    {(currentMeeting.speakerName ||
                      currentMeeting.meetingTime ||
                      currentMeeting.location ||
                      currentMeeting.bibleVerse) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {currentMeeting.speakerName && (
                          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                            <UserCheck className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">
                                المتكلم
                              </div>
                              <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                                {currentMeeting.speakerName}
                              </div>
                            </div>
                          </div>
                        )}
                        {currentMeeting.meetingTime && (
                          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                            <Clock className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">
                                الميعاد
                              </div>
                              <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                                {currentMeeting.meetingTime}
                              </div>
                            </div>
                          </div>
                        )}
                        {currentMeeting.location && (
                          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                            <MapPin className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">
                                المكان
                              </div>
                              <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                                {currentMeeting.location}
                              </div>
                            </div>
                          </div>
                        )}
                        {currentMeeting.bibleVerse && (
                          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                            <Quote className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24] shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[10px] text-[#5C5057] dark:text-[#B5A7B0]">
                                الشاهد الإنجيلي
                              </div>
                              <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                                {currentMeeting.bibleVerse}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Weekly Meeting Attendance Dashboard (Secretary & Approved Servants) */}
                    {canViewAttendanceSummary && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Users className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                            <h3 className="text-xs sm:text-sm font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                              لوحة حضور وغياب هذا اللقاء الأسبوعي
                            </h3>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                              currentMeeting.attendanceFinalized
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {currentMeeting.attendanceFinalized
                              ? 'تم اعتماد الحضور'
                              : 'بانتظار تسجيل/اعتماد الحضور'}
                          </span>
                        </div>

                        {loadingMeetingAttendance ? (
                          <div className="h-16 rounded-xl bg-[#EFE8E0] dark:bg-[#24192E] animate-pulse" />
                        ) : attendanceSummary.recordedTotal === 0 ? (
                          <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0]">
                            لم يتم تسجيل حضور أو غياب لهذا اللقاء بعد من تبويب «الحضور والافتقاد».
                          </p>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <div className="p-3 rounded-xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
                                <div className="flex items-center justify-between text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">
                                  <span>إجمالي الحضور</span>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                </div>
                                <div className="text-xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400 mt-1">
                                  {attendanceSummary.presentRecords.length}
                                </div>
                              </div>

                              <div className="p-3 rounded-xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
                                <div className="flex items-center justify-between text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">
                                  <span>إجمالي الغياب</span>
                                  <UserX className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                </div>
                                <div className="text-xl font-bold font-mono-num text-rose-700 dark:text-rose-400 mt-1">
                                  {attendanceSummary.absentRecords.length}
                                </div>
                              </div>

                              <div className="p-3 rounded-xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
                                <div className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">
                                  نسبة الحضور
                                </div>
                                <div className="text-xl font-bold font-mono-num text-[#6D1D3A] dark:text-amber-400 mt-1">
                                  {attendanceSummary.rate}%
                                </div>
                              </div>

                              <div className="p-3 rounded-xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033]">
                                <div className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">
                                  إجمالي المسجلين
                                </div>
                                <div className="text-xl font-bold font-mono-num text-[#1A1419] dark:text-[#F8F5F2] mt-1">
                                  {attendanceSummary.recordedTotal}
                                  {attendanceSummary.approvedMembersCount > 0 && (
                                    <span className="text-xs font-normal text-[#5C5057] dark:text-[#B5A7B0]">
                                      {' '}
                                      / {attendanceSummary.approvedMembersCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <div className="h-2.5 rounded-full bg-[#E9E0D7] dark:bg-[#2A1E35] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                                  style={{ width: `${attendanceSummary.rate}%` }}
                                />
                              </div>

                              <div className="flex items-center justify-between pt-1">
                                <button
                                  type="button"
                                  onClick={() => setShowAttendanceBreakdown((v) => !v)}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D1D3A] dark:text-amber-400 hover:underline cursor-pointer"
                                >
                                  {showAttendanceBreakdown ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {showAttendanceBreakdown
                                      ? 'إخفاء قائمة الحاضرين والغائبين'
                                      : 'عرض قائمة الحضور والغياب بالتفصيل'}
                                  </span>
                                </button>
                              </div>
                            </div>

                            {showAttendanceBreakdown && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5DDD5] dark:border-[#2C2033]">
                                <div className="p-3 rounded-xl bg-white dark:bg-[#140F1A] border border-emerald-200/70 dark:border-emerald-900/50">
                                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-2">
                                    الحاضرون ({attendanceSummary.presentRecords.length})
                                  </div>
                                  {attendanceSummary.presentRecords.length === 0 ? (
                                    <p className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">
                                      لا يوجد حاضرون مسجلون.
                                    </p>
                                  ) : (
                                    <ul className="space-y-1 max-h-40 overflow-y-auto text-xs text-[#1A1419] dark:text-[#E5DDD5]">
                                      {attendanceSummary.presentRecords.map((r) => (
                                        <li key={r.id} className="truncate">
                                          • {r.memberName || r.memberId}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>

                                <div className="p-3 rounded-xl bg-white dark:bg-[#140F1A] border border-rose-200/70 dark:border-rose-900/50">
                                  <div className="text-xs font-bold text-rose-700 dark:text-rose-400 mb-2">
                                    الغائبون ({attendanceSummary.absentRecords.length})
                                  </div>
                                  {attendanceSummary.absentRecords.length === 0 ? (
                                    <p className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">
                                      لا يوجد غياب مسجل في هذا اللقاء.
                                    </p>
                                  ) : (
                                    <ul className="space-y-1 max-h-40 overflow-y-auto text-xs text-[#1A1419] dark:text-[#E5DDD5]">
                                      {attendanceSummary.absentRecords.map((r) => (
                                        <li key={r.id} className="truncate">
                                          • {r.memberName || r.memberId}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* Section Tabs */}
                    <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2ECE6] dark:bg-[#1B1422] rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] w-fit">
                      <button
                        type="button"
                        onClick={() => setDetailTab('lesson')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          detailTab === 'lesson'
                            ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                            : 'text-[#5C5057] dark:text-[#B5A7B0]'
                        }`}
                      >
                        تفاصيل اللقاء والوسائط
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailTab('pdfs')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          detailTab === 'pdfs'
                            ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                            : 'text-[#5C5057] dark:text-[#B5A7B0]'
                        }`}
                      >
                        المستندات و PDF ({pdfMedia.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailTab('media')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          detailTab === 'media'
                            ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                            : 'text-[#5C5057] dark:text-[#B5A7B0]'
                        }`}
                      >
                        الصور والفيديوهات ({photoMedia.length + videoMedia.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailTab('notes')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          detailTab === 'notes'
                            ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white'
                            : 'text-[#5C5057] dark:text-[#B5A7B0]'
                        }`}
                      >
                        الإعلانات والأنشطة
                      </button>
                    </div>

                    {detailTab === 'lesson' && (
                      <div className="space-y-4">
                        {currentMeeting.lessonDescription && (
                          <p className="text-sm font-medium text-[#6D1D3A] dark:text-amber-400">
                            {currentMeeting.lessonDescription}
                          </p>
                        )}
                        <div className="p-5 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] text-sm text-[#1A1419] dark:text-[#E5DDD5] leading-relaxed whitespace-pre-line">
                          {currentMeeting.spiritualContent ||
                            'لا يوجد نص روحي مضاف لهذا اللقاء بعد.'}
                        </div>

                        {currentMeeting.hymns && (
                          <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-[#6D1D3A] dark:text-amber-400 mb-1.5">
                              <Music className="w-3.5 h-3.5" />
                              <span>الألحان والتسابيح والترانيم</span>
                            </div>
                            <p className="text-xs text-[#1A1419] dark:text-[#E5DDD5] whitespace-pre-line">
                              {currentMeeting.hymns}
                            </p>
                          </div>
                        )}

                        {/* Day Attachments Summary right inside the Overview tab */}
                        {activeMedia.length > 0 && (
                          <div className="space-y-3 pt-2 border-t border-[#E5DDD5] dark:border-[#2C2033]">
                            <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                              ملفات ووسائط هذا اليوم ({activeMedia.length})
                            </div>

                            {pdfMedia.length > 0 && (
                              <div className="space-y-2">
                                {pdfMedia.map((m) => (
                                  <div
                                    key={m.id}
                                    className="p-3 rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] bg-[#FAF8F5] dark:bg-[#1B1422] flex items-center justify-between gap-3"
                                  >
                                    <div className="flex items-center gap-2 text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] min-w-0">
                                      <FileText className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                                      <span className="truncate">{m.title}</span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setPreviewMedia(m)}
                                        className="px-3 py-1 rounded-lg bg-[#FAF2EC] dark:bg-[#24192E] text-[#6D1D3A] dark:text-amber-400 text-xs font-semibold cursor-pointer"
                                      >
                                        عرض
                                      </button>
                                      <a
                                        href={m.url}
                                        download
                                        target="_blank"
                                        rel="noreferrer"
                                        className="p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#6D1D3A] dark:hover:text-amber-400"
                                        title="تحميل"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </a>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {(photoMedia.length > 0 || videoMedia.length > 0) && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {photoMedia.map((m) => (
                                  <div
                                    key={m.id}
                                    className="rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] overflow-hidden bg-[#FAF8F5] dark:bg-[#1B1422]"
                                  >
                                    <img
                                      src={m.url}
                                      alt={m.title}
                                      onClick={() => setPreviewMedia(m)}
                                      className="w-full h-40 object-cover cursor-pointer"
                                    />
                                    <div className="p-2.5 text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                                      {m.title}
                                    </div>
                                  </div>
                                ))}
                                {videoMedia.map((m) => (
                                  <div
                                    key={m.id}
                                    className="rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] overflow-hidden bg-[#FAF8F5] dark:bg-[#1B1422]"
                                  >
                                    <video
                                      src={m.url}
                                      controls
                                      className="w-full h-40 bg-black"
                                    />
                                    <div className="p-2.5 text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                                      {m.title}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {(detailTab === 'pdfs' || detailTab === 'media') && (
                      <div className="space-y-5">
                        {canUpload && (
                          <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] space-y-3">
                            <div className="text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2]">
                              إضافة صور متعددة أو فيديوهات أو ملفات PDF داخل هذا اليوم (متاح لأمين الخدمة والخدام)
                            </div>
                            <input
                              type="text"
                              value={uploadTitle}
                              onChange={(e) => setUploadTitle(e.target.value)}
                              placeholder="عنوان اختياري للملفات المرفوعة (أو يُستخدم اسم كل ملف تلقائياً)"
                              className="w-full px-3 py-2 rounded-lg border border-[#DFD5CA] dark:border-[#382843] bg-white dark:bg-[#140F1A] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <label className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold transition-colors cursor-pointer">
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>رفع صور (متعددة)</span>
                                <input
                                  type="file"
                                  multiple
                                  accept="image/*"
                                  onChange={(ev) => handleDirectUpload('photo', ev)}
                                  className="hidden"
                                />
                              </label>
                              <label className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold transition-colors cursor-pointer">
                                <Film className="w-3.5 h-3.5" />
                                <span>رفع فيديوهات (متعددة)</span>
                                <input
                                  type="file"
                                  multiple
                                  accept="video/*"
                                  onChange={(ev) => handleDirectUpload('video', ev)}
                                  className="hidden"
                                />
                              </label>
                              <label className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-[#6D1D3A] dark:border-amber-400/50 bg-white dark:bg-[#140F1A] text-[#6D1D3A] dark:text-amber-300 hover:bg-[#FAF2EC] dark:hover:bg-[#24192E] text-xs font-bold transition-colors cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                <span>رفع ملفات PDF</span>
                                <input
                                  type="file"
                                  multiple
                                  accept=".pdf,.doc,.docx,application/pdf"
                                  onChange={(ev) => handleDirectUpload('pdf', ev)}
                                  className="hidden"
                                />
                              </label>
                            </div>
                            {uploadProgress !== null && (
                              <div className="text-xs font-mono-num text-[#6D1D3A] dark:text-amber-400">
                                جاري الرفع: {uploadProgress}%
                              </div>
                            )}
                            {uploadError && (
                              <div className="text-xs text-red-700 dark:text-red-400">
                                {uploadError}
                              </div>
                            )}
                          </div>
                        )}

                        {detailTab === 'pdfs' ? (
                          <div className="space-y-2">
                            {pdfMedia.map((m) => (
                              <div
                                key={m.id}
                                className="p-3.5 rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] bg-[#FAF8F5] dark:bg-[#1B1422] flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-2.5 text-xs font-bold text-[#1A1419] dark:text-[#F8F5F2] min-w-0">
                                  <FileText className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                                  <span className="truncate">{m.title}</span>
                                  {m.sizeBytes ? (
                                    <span className="text-[10px] font-normal font-mono-num text-[#5C5057] dark:text-[#B5A7B0] shrink-0">
                                      ({formatFileSize(m.sizeBytes)})
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewMedia(m)}
                                    className="px-3 py-1.5 rounded-lg bg-[#FAF2EC] dark:bg-[#24192E] text-[#6D1D3A] dark:text-amber-400 text-xs font-semibold cursor-pointer"
                                  >
                                    عرض
                                  </button>
                                  <a
                                    href={m.url}
                                    download
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#2C2033] text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#6D1D3A] dark:hover:text-amber-400"
                                    title="تحميل الملف"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                  {canDeleteMediaItem(m) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMediaItem(m)}
                                      className="p-1.5 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                            {pdfMedia.length === 0 && (
                              <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] py-4">
                                لا توجد مستندات PDF مرفقة بهذا اللقاء.
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {[...photoMedia, ...videoMedia].map((m) => (
                              <div
                                key={m.id}
                                className="rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] overflow-hidden bg-[#FAF8F5] dark:bg-[#1B1422]"
                              >
                                {m.type === 'photo' ? (
                                  <img
                                    src={m.url}
                                    alt={m.title}
                                    onClick={() => setPreviewMedia(m)}
                                    className="w-full h-44 object-cover cursor-pointer"
                                  />
                                ) : (
                                  <video
                                    src={m.url}
                                    controls
                                    className="w-full h-44 bg-black"
                                  />
                                )}
                                <div className="p-3 flex items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-1.5 font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                                    {m.type === 'photo' ? (
                                      <ImageIcon className="w-3.5 h-3.5 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                                    ) : (
                                      <Film className="w-3.5 h-3.5 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                                    )}
                                    <span className="truncate">{m.title}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <a
                                      href={m.url}
                                      download
                                      target="_blank"
                                      rel="noreferrer"
                                      className="p-1 text-[#5C5057] dark:text-[#B5A7B0] hover:text-[#6D1D3A] dark:hover:text-amber-400"
                                      title="تحميل"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </a>
                                    {isSecretary &&
                                      m.type === 'photo' &&
                                      !m.isPublic && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handlePublishPhotoToPublic(m)
                                          }
                                          title="نشر في المعرض العام"
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#6D1D3A] dark:bg-[#9F1239] text-white text-[10px] font-semibold cursor-pointer"
                                        >
                                          <Globe className="w-3 h-3" />
                                          <span>نشر عام</span>
                                        </button>
                                      )}
                                    {canDeleteMediaItem(m) && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteMediaItem(m)}
                                        className="p-1 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                            {photoMedia.length + videoMedia.length === 0 && (
                              <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] py-4 col-span-2">
                                لا توجد صور أو فيديوهات مرفوعة لهذا اللقاء.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {detailTab === 'notes' && (
                      <div className="space-y-4 text-sm">
                        <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                          <div className="text-xs font-bold text-[#B45309] dark:text-[#FBBF24] mb-1">
                            إعلانات اللقاء
                          </div>
                          <p className="text-[#1A1419] dark:text-[#E5DDD5] whitespace-pre-line">
                            {currentMeeting.announcements ||
                              'لا توجد إعلانات مسجلة.'}
                          </p>
                        </div>
                        <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                          <div className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400 mb-1">
                            الأنشطة الخاصة
                          </div>
                          <p className="text-[#1A1419] dark:text-[#E5DDD5] whitespace-pre-line">
                            {currentMeeting.specialActivities ||
                              'لا توجد أنشطة خاصة مسجلة.'}
                          </p>
                        </div>
                        <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
                          <div className="text-xs font-bold text-[#5C5057] dark:text-[#B5A7B0] mb-1">
                            ملاحظات الخدام
                          </div>
                          <p className="text-[#1A1419] dark:text-[#E5DDD5] whitespace-pre-line">
                            {currentMeeting.notes ||
                              'لا توجد ملاحظات إضافية.'}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Academic Year Modal */}
      {showYearModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateYear}
            className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E5DDD5] dark:border-[#2C2033] pb-3">
              <div className="flex items-center gap-2 font-bold text-sm text-[#1A1419] dark:text-[#F8F5F2]">
                <BookOpen className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
                <span>إنشاء سنة دراسية</span>
              </div>
              <button
                type="button"
                onClick={() => setShowYearModal(false)}
                className="cursor-pointer text-[#5C5057] dark:text-[#B5A7B0]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                  اسم السنة *
                </label>
                <input
                  type="text"
                  required
                  value={yearLabel}
                  onChange={(e) => setYearLabel(e.target.value)}
                  placeholder="2026"
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                  السنة الرقمية *
                </label>
                <input
                  type="number"
                  required
                  value={yearNumber}
                  onChange={(e) => setYearNumber(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs font-mono-num text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                    تاريخ البداية *
                  </label>
                  <input
                    type="date"
                    required
                    value={yearStart}
                    onChange={(e) => setYearStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs font-mono-num text-[#1A1419] dark:text-[#F8F5F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
                    تاريخ النهاية *
                  </label>
                  <input
                    type="date"
                    required
                    value={yearEnd}
                    onChange={(e) => setYearEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs font-mono-num text-[#1A1419] dark:text-[#F8F5F2]"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowYearModal(false)}
                className="px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-xs text-[#1A1419] dark:text-[#F8F5F2] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
              >
                حفظ السنة
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Media Preview Modal (PDF / Photo / Video) */}
      {previewMedia && (
        <div className="fixed inset-0 z-50 bg-[#09070C]/90 flex flex-col p-4 sm:p-8">
          <div className="flex items-center justify-between text-white mb-4 gap-3">
            <span className="text-sm font-bold truncate">{previewMedia.title}</span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={previewMedia.url}
                download
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold"
              >
                <Download className="w-4 h-4" />
                <span>تحميل</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewMedia(null)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 bg-white dark:bg-[#140F1A] rounded-xl overflow-hidden flex items-center justify-center">
            {previewMedia.type === 'photo' ? (
              <img
                src={previewMedia.url}
                alt={previewMedia.title}
                className="max-h-full max-w-full object-contain"
              />
            ) : previewMedia.type === 'video' ? (
              <video
                src={previewMedia.url}
                controls
                autoPlay
                className="max-h-full max-w-full bg-black"
              />
            ) : (
              <iframe
                src={previewMedia.url}
                title={previewMedia.title}
                className="w-full h-full border-0"
              />
            )}
          </div>
        </div>
      )}

      {/* Delete Meeting Confirmation Modal */}
      {confirmDeleteMeeting && currentMeeting && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد حذف سجل اللقاء"
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-[#1A1419] dark:text-[#F8F5F2]">
              تأكيد حذف اللقاء
            </h2>
            <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] leading-relaxed">
              هل تريد حذف سجل لقاء{' '}
              <span className="font-bold text-[#6D1D3A] dark:text-amber-300">
                {currentMeeting.lessonTitle}
              </span>{' '}
              بتاريخ {currentMeeting.date}؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteMeeting(false)}
                className="px-4 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] text-xs font-semibold text-[#1A1419] dark:text-[#F8F5F2] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeleteMeeting}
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
