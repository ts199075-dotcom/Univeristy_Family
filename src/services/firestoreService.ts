import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, db, storage } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import {
  AcademicYear,
  ActivityLog,
  AnnouncementItem,
  AttendanceRecord,
  CombinedUser,
  Exam,
  ExamAttempt,
  ExamQuestion,
  ExamResult,
  Meeting,
  MeetingMedia,
  MessageItem,
  NotificationItem,
  PublicGalleryItem,
  RegistrationRequest,
  UserPermissions,
  UserPrivateInfo,
  UserProfile,
} from '../types/domain';
import {
  CONSECUTIVE_ABSENCE_MESSAGE,
  evaluateConsecutiveAbsences,
} from '../utils/attendanceLogic';
import { findUpcomingBirthdays, getCairoDateParts } from '../utils/birthdayLogic';

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function logActivity(entry: Omit<ActivityLog, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('log');
  try {
    const payload: ActivityLog = {
      id,
      actorId: entry.actorId,
      actorName: entry.actorName.slice(0, 118),
      action: entry.action.slice(0, 118),
      targetCollection: entry.targetCollection,
      targetId: entry.targetId,
      ...(entry.details ? { details: entry.details.slice(0, 990) } : {}),
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'activityLogs', id), payload);
  } catch (err) {
    console.warn('Activity log skipped:', err);
  }
}

// ---------------------------------------------------------------------------
// Public Gallery
// ---------------------------------------------------------------------------
export async function fetchPublicGallery(): Promise<PublicGalleryItem[]> {
  try {
    const q = query(
      collection(db, 'publicGallery'),
      where('published', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PublicGalleryItem)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    // Public visitors may read before Firestore is seeded; return empty gracefully if unseeded
    console.warn('Public gallery fetch info:', error);
    return [];
  }
}

export async function publishToPublicGallery(item: PublicGalleryItem): Promise<void> {
  try {
    await setDoc(doc(db, 'publicGallery', item.id), item);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicGallery/${item.id}`);
  }
}

export async function removePublicGalleryItem(photoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'publicGallery', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publicGallery/${photoId}`);
  }
}

// ---------------------------------------------------------------------------
// Users, Registration Requests & Permissions
// ---------------------------------------------------------------------------
export async function fetchAllUsersWithPrivate(
  canReadPii: boolean,
  options?: { canListAll?: boolean; servantUid?: string }
): Promise<CombinedUser[]> {
  try {
    const canListAll = options?.canListAll ?? true;
    const servantUid = options?.servantUid;

    if (!canListAll && !servantUid) {
      return [];
    }

    const q = canListAll
      ? query(collection(db, 'users'), limit(300))
      : query(collection(db, 'users'), where('assignedServantId', '==', servantUid), limit(200));

    const snap = await getDocs(q);
    const users = snap.docs.map((d) => d.data() as UserProfile);

    if (!canReadPii && !servantUid) {
      return users;
    }

    const combined = await Promise.all(
      users.map(async (u) => {
        try {
          const privSnap = await getDoc(doc(db, 'users', u.uid, 'private', 'info'));
          return {
            ...u,
            privateInfo: privSnap.exists() ? (privSnap.data() as UserPrivateInfo) : undefined,
          };
        } catch {
          return u;
        }
      })
    );
    return combined;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchRegistrationRequests(): Promise<RegistrationRequest[]> {
  try {
    const q = query(collection(db, 'registrationRequests'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RegistrationRequest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'registrationRequests');
  }
}

export async function updateUserAccount(
  uid: string,
  profilePatch: Partial<UserProfile>,
  privatePatch?: Partial<UserPrivateInfo>
): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...profilePatch,
      updatedAt: now,
    });
    if (profilePatch.role === 'secretary') {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email: privatePatch?.email || '',
        createdAt: now,
      });
    } else if (profilePatch.role) {
      await deleteDoc(doc(db, 'admins', uid)).catch(() => {});
    }
    if (privatePatch) {
      const privRef = doc(db, 'users', uid, 'private', 'info');
      const existing = await getDoc(privRef);
      if (existing.exists()) {
        await updateDoc(privRef, { ...privatePatch, updatedAt: now });
      } else {
        await setDoc(privRef, {
          uid,
          email: privatePatch.email || '',
          ...privatePatch,
          updatedAt: now,
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createManualUserRecord(
  profile: UserProfile,
  privateInfo: UserPrivateInfo
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', profile.uid), profile);
    batch.set(doc(db, 'users', profile.uid, 'private', 'info'), privateInfo);
    if (profile.role === 'secretary') {
      batch.set(doc(db, 'admins', profile.uid), {
        uid: profile.uid,
        email: privateInfo.email,
        createdAt: profile.createdAt,
      });
    } else if (profile.role === 'servant') {
      batch.set(doc(db, 'permissions', profile.uid), {
        uid: profile.uid,
        canCreateMeetings: true,
        canEditMeetings: true,
        canDeleteMeetingContent: false,
        canUploadFiles: true,
        canPublishAnnouncements: true,
        canManageAttendance: true,
        canAccessMemberInfo: true,
        canManageExams: false,
        updatedBy: profile.uid,
        updatedAt: profile.createdAt,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${profile.uid}`);
  }
}

export async function deleteUserAccount(uid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'private', 'info'));
    batch.delete(doc(db, 'users', uid));
    batch.delete(doc(db, 'registrationRequests', uid));
    batch.delete(doc(db, 'permissions', uid));
    batch.delete(doc(db, 'admins', uid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function reviewRegistrationRequest(
  req: RegistrationRequest,
  decision: 'approved' | 'rejected',
  reviewerUid: string,
  assignedRole?: 'servant' | 'student' | 'graduate'
): Promise<void> {
  const now = new Date().toISOString();
  const finalRole = assignedRole || req.requestedRole;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'registrationRequests', req.uid), {
      status: decision,
      reviewedBy: reviewerUid,
      updatedAt: now,
    });
    batch.update(doc(db, 'users', req.uid), {
      status: decision,
      role: finalRole,
      category: finalRole,
      updatedAt: now,
    });

    if (decision === 'approved' && finalRole === 'servant') {
      batch.set(doc(db, 'permissions', req.uid), {
        uid: req.uid,
        canCreateMeetings: true,
        canEditMeetings: true,
        canDeleteMeetingContent: false,
        canUploadFiles: true,
        canPublishAnnouncements: true,
        canManageAttendance: true,
        canAccessMemberInfo: true,
        canManageExams: false,
        updatedBy: reviewerUid,
        updatedAt: now,
      });
    }

    const notifId = makeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      recipientId: req.uid,
      senderId: reviewerUid,
      senderName: 'أمين الخدمة',
      type: 'registration',
      title: decision === 'approved' ? 'تم قبول عضويتك في أسرة الجامعة' : 'تحديث بخصوص طلب الانضمام',
      body:
        decision === 'approved'
          ? 'مبروك! تم اعتماد حسابك في منصة أسرة الجامعة ويمكنك الآن الوصول للقاءات والخدمات.'
          : 'نعتذر، لم يتم قبول طلب الانضمام في الوقت الحالي. يرجى التواصل مع أمين الخدمة.',
      read: false,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `registrationRequests/${req.uid}`);
  }
}

export async function approveUserAccount(
  user: CombinedUser,
  reviewerUid: string
): Promise<void> {
  const now = new Date().toISOString();
  try {
    const reqRef = doc(db, 'registrationRequests', user.uid);
    const reqSnap = await getDoc(reqRef);
    const permRef = doc(db, 'permissions', user.uid);
    const permSnap = user.role === 'servant' ? await getDoc(permRef) : null;

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', user.uid), {
      status: 'approved',
      updatedAt: now,
    });

    if (reqSnap.exists()) {
      batch.update(reqRef, {
        status: 'approved',
        reviewedBy: reviewerUid,
        updatedAt: now,
      });
    }

    if (user.role === 'servant' && (!permSnap || !permSnap.exists())) {
      batch.set(permRef, {
        uid: user.uid,
        canCreateMeetings: true,
        canEditMeetings: true,
        canDeleteMeetingContent: false,
        canUploadFiles: true,
        canPublishAnnouncements: true,
        canManageAttendance: true,
        canAccessMemberInfo: true,
        canManageExams: false,
        updatedBy: reviewerUid,
        updatedAt: now,
      });
    }

    const notifId = makeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      recipientId: user.uid,
      senderId: reviewerUid,
      senderName: 'أمين الخدمة',
      type: 'registration',
      title: 'تم قبول عضويتك في أسرة الجامعة',
      body: 'مبروك! تم اعتماد حسابك في منصة أسرة الجامعة ويمكنك الآن الوصول للقاءات والخدمات.',
      read: false,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export async function fetchAllPermissions(): Promise<Record<string, UserPermissions>> {
  try {
    const snap = await getDocs(query(collection(db, 'permissions'), limit(200)));
    const map: Record<string, UserPermissions> = {};
    for (const d of snap.docs) {
      map[d.id] = d.data() as UserPermissions;
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'permissions');
  }
}

export async function saveUserPermissions(perms: UserPermissions): Promise<void> {
  try {
    await setDoc(doc(db, 'permissions', perms.uid), perms);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `permissions/${perms.uid}`);
  }
}

// ---------------------------------------------------------------------------
// Academic Years & Meetings
// ---------------------------------------------------------------------------
export async function fetchAcademicYears(): Promise<AcademicYear[]> {
  try {
    const snap = await getDocs(query(collection(db, 'academicYears'), limit(50)));
    return snap.docs
      .map((d) => d.data() as AcademicYear)
      .sort((a, b) => b.yearNumber - a.yearNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'academicYears');
  }
}

export async function saveAcademicYear(year: AcademicYear): Promise<void> {
  try {
    await setDoc(doc(db, 'academicYears', year.id), year);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `academicYears/${year.id}`);
  }
}

export async function fetchMeetingsByYear(academicYearId: string): Promise<Meeting[]> {
  try {
    const q = query(
      collection(db, 'meetings'),
      where('academicYearId', '==', academicYearId),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Meeting)
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'meetings');
  }
}

export async function fetchAllMeetings(): Promise<Meeting[]> {
  try {
    const snap = await getDocs(query(collection(db, 'meetings'), limit(200)));
    return snap.docs
      .map((d) => d.data() as Meeting)
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'meetings');
  }
}

export async function saveMeeting(meeting: Meeting): Promise<void> {
  try {
    await setDoc(doc(db, 'meetings', meeting.id), meeting);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `meetings/${meeting.id}`);
  }
}

export async function deleteMeeting(meetingId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'meetings', meetingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `meetings/${meetingId}`);
  }
}

// ---------------------------------------------------------------------------
// Meeting Media & Uploads
// ---------------------------------------------------------------------------
export async function fetchMeetingMedia(meetingId: string): Promise<MeetingMedia[]> {
  try {
    const q = query(
      collection(db, 'meetingMedia'),
      where('meetingId', '==', meetingId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MeetingMedia)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'meetingMedia');
  }
}

async function uploadMeetingFileViaServer(
  meetingId: string,
  file: File,
  onProgress: (pct: number) => void
): Promise<{ url: string; storagePath: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('يجب تسجيل الدخول لرفع الملفات.');
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/meeting-upload');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('x-meeting-id', meetingId);
    xhr.setRequestHeader('x-file-name', encodeURIComponent(file.name));

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          url?: string;
          storagePath?: string;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.url) {
          onProgress(100);
          resolve({
            url: parsed.url,
            storagePath: parsed.storagePath || `local:${parsed.url}`,
          });
        } else {
          reject(new Error(parsed.error || `فشل رفع الملف (${xhr.status})`));
        }
      } catch {
        reject(new Error(`فشل رفع الملف (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('تعذر الاتصال بالخادم لرفع الملف.'));
    xhr.send(file);
  });
}

export async function uploadMeetingFile(
  meetingId: string,
  file: File,
  onProgress: (pct: number) => void
): Promise<{ url: string; storagePath: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `meetingMedia/${meetingId}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  const tryFirebaseStorage = () =>
    new Promise<{ url: string; storagePath: string }>((resolve, reject) => {
      let settled = false;
      const task = uploadBytesResumable(storageRef, file);
      const stallTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            task.cancel();
          } catch {
            // ignore
          }
          reject(new Error('Firebase Storage timeout'));
        }
      }, 2000);

      task.on(
        'state_changed',
        (snap) => {
          if (snap.bytesTransferred > 0) {
            window.clearTimeout(stallTimer);
          }
          if (snap.totalBytes > 0) {
            const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
            onProgress(pct);
          }
        },
        (err) => {
          window.clearTimeout(stallTimer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        },
        async () => {
          window.clearTimeout(stallTimer);
          if (!settled) {
            settled = true;
            const url = await getDownloadURL(task.snapshot.ref);
            resolve({ url, storagePath });
          }
        }
      );
    });

  try {
    return await tryFirebaseStorage();
  } catch {
    // Fallback cleanly to authenticated Express upload endpoint when Storage bucket/CORS is unavailable
    return await uploadMeetingFileViaServer(meetingId, file, onProgress);
  }
}

export async function uploadPublicGalleryImage(
  photoId: string,
  file: File,
  onProgress: (pct: number) => void
): Promise<{ url: string; storagePath: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `publicGallery/${photoId}_${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  const tryFirebaseStorage = () =>
    new Promise<{ url: string; storagePath: string }>((resolve, reject) => {
      let settled = false;
      const task = uploadBytesResumable(storageRef, file);
      const stallTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            task.cancel();
          } catch {
            // ignore
          }
          reject(new Error('Firebase Storage timeout'));
        }
      }, 2000);

      task.on(
        'state_changed',
        (snap) => {
          if (snap.bytesTransferred > 0) window.clearTimeout(stallTimer);
          if (snap.totalBytes > 0) {
            onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => {
          window.clearTimeout(stallTimer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        },
        async () => {
          window.clearTimeout(stallTimer);
          if (!settled) {
            settled = true;
            const url = await getDownloadURL(task.snapshot.ref);
            resolve({ url, storagePath });
          }
        }
      );
    });

  try {
    return await tryFirebaseStorage();
  } catch {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error('يجب تسجيل الدخول لرفع الصور.');

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/public-gallery-upload');
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.setRequestHeader('x-file-name', encodeURIComponent(file.name));

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        }
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as {
            url?: string;
            storagePath?: string;
            error?: string;
          };
          if (xhr.status >= 200 && xhr.status < 300 && parsed.url) {
            onProgress(100);
            resolve({
              url: parsed.url,
              storagePath: parsed.storagePath || `local:${parsed.url}`,
            });
          } else {
            reject(new Error(parsed.error || `فشل رفع الصورة (${xhr.status})`));
          }
        } catch {
          reject(new Error(`فشل رفع الصورة (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('تعذر الاتصال بالخادم لرفع الصورة.'));
      xhr.send(file);
    });
  }
}

export async function saveMeetingMedia(media: MeetingMedia): Promise<void> {
  try {
    await setDoc(doc(db, 'meetingMedia', media.id), media);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `meetingMedia/${media.id}`);
  }
}

export async function deleteMeetingMedia(mediaId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'meetingMedia', mediaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `meetingMedia/${mediaId}`);
  }
}

// ---------------------------------------------------------------------------
// Attendance & Consecutive Absence Evaluation
// ---------------------------------------------------------------------------
export async function fetchAttendanceByYear(academicYearId: string): Promise<AttendanceRecord[]> {
  try {
    const q = query(
      collection(db, 'attendance'),
      where('academicYearId', '==', academicYearId),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AttendanceRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attendance');
  }
}

export async function fetchAttendanceByMember(memberId: string): Promise<AttendanceRecord[]> {
  try {
    const q = query(
      collection(db, 'attendance'),
      where('memberId', '==', memberId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AttendanceRecord)
      .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attendance');
  }
}

export async function fetchAttendanceByMeeting(meetingId: string): Promise<AttendanceRecord[]> {
  try {
    const q = query(
      collection(db, 'attendance'),
      where('meetingId', '==', meetingId),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AttendanceRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attendance');
  }
}

export async function saveAttendanceBatch(
  meeting: Meeting,
  entries: Array<{ memberId: string; memberName: string; present: boolean }>,
  recorderUid: string
): Promise<{ savedCount: number; absenceAlertsSent: number }> {
  const now = new Date().toISOString();
  try {
    // Ensure meeting exists and mark finalized
    const finalizedMeeting: Meeting = {
      ...meeting,
      attendanceFinalized: true,
      updatedBy: recorderUid,
      updatedAt: now,
    };
    await setDoc(doc(db, 'meetings', meeting.id), finalizedMeeting);

    const batch = writeBatch(db);
    for (const item of entries) {
      const recordId = `${meeting.id}_${item.memberId}`;
      const record: AttendanceRecord = {
        id: recordId,
        meetingId: meeting.id,
        academicYearId: meeting.academicYearId,
        meetingDate: meeting.date,
        memberId: item.memberId,
        memberName: item.memberName,
        present: item.present,
        recordedBy: recorderUid,
        updatedAt: now,
      };
      batch.set(doc(db, 'attendance', recordId), record);
    }
    await batch.commit();

    // Evaluate consecutive absences on finalized meetings
    const [yearMeetings, yearRecords] = await Promise.all([
      fetchMeetingsByYear(meeting.academicYearId),
      fetchAttendanceByYear(meeting.academicYearId),
    ]);

    let absenceAlertsSent = 0;
    for (const item of entries) {
      if (item.present) continue;
      const evalRes = evaluateConsecutiveAbsences(item.memberId, yearMeetings, yearRecords);
      if (evalRes.shouldNotify && evalRes.dedupeKey) {
        const notifRef = doc(db, 'notifications', evalRes.dedupeKey);
        const existingNotif = await getDoc(notifRef);
        if (!existingNotif.exists()) {
          await setDoc(notifRef, {
            id: evalRes.dedupeKey,
            recipientId: item.memberId,
            senderId: recorderUid,
            senderName: 'خدمة أسرة الجامعة',
            type: 'absence',
            title: 'وحشتنا في أسرة الجامعة ❤️',
            body: CONSECUTIVE_ABSENCE_MESSAGE,
            read: false,
            dedupeKey: evalRes.dedupeKey,
            createdAt: now,
          });
          absenceAlertsSent += 1;
        }
      }
    }

    return { savedCount: entries.length, absenceAlertsSent };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'attendance');
  }
}

// ---------------------------------------------------------------------------
// Notifications, Messages & Announcements
// ---------------------------------------------------------------------------
export async function fetchUserNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as NotificationItem);
  } catch (error) {
    // Fallback without orderBy if composite index is still building
    try {
      const q2 = query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(100));
      const snap = await getDocs(q2);
      return snap.docs
        .map((d) => d.data() as NotificationItem)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, 'notifications');
    }
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function createNotification(notif: NotificationItem): Promise<void> {
  try {
    await setDoc(doc(db, 'notifications', notif.id), notif);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notifications/${notif.id}`);
  }
}

/**
 * Automatically dispatches today's Cairo-midnight birthday alerts to the Service Secretary
 * without any manual trigger, using a deterministic yearly dedupeKey so alerts never duplicate.
 */
export async function syncAutomaticBirthdayAlertsForSecretaries(
  users: CombinedUser[],
  actorProfile: UserProfile,
  existingNotifications: NotificationItem[]
): Promise<Array<{ memberName: string; turningAge: number | null }>> {
  const now = new Date();
  const cairo = getCairoDateParts(now);
  const todaysBirthdays = findUpcomingBirthdays(users, now, 0).filter((b) => b.isToday);
  if (todaysBirthdays.length === 0) return [];

  const secretaries = users.filter(
    (u) => u.status === 'approved' && u.role === 'secretary'
  );
  if (secretaries.length === 0 && actorProfile.role === 'secretary') {
    secretaries.push(actorProfile);
  }
  if (secretaries.length === 0) return [];

  const existingKeys = new Set(
    existingNotifications.map((n) => n.dedupeKey || n.id).filter(Boolean)
  );
  const createdAlerts: Array<{ memberName: string; turningAge: number | null }> = [];

  for (const b of todaysBirthdays) {
    let createdForMember = false;
    for (const sec of secretaries) {
      const notifId = `bday_midnight_${b.uid}_${cairo.year}_${sec.uid}`;
      if (existingKeys.has(notifId)) continue;

      const notifRef = doc(db, 'notifications', notifId);
      const snap = await getDoc(notifRef).catch(() => null);
      if (snap?.exists()) continue;

      const payload: NotificationItem = {
        id: notifId,
        recipientId: sec.uid,
        senderId: actorProfile.uid,
        senderName: 'تنبيه أعياد الميلاد التلقائي',
        type: 'birthday',
        title: `النهارده عيد ميلاد ${b.fullName}`,
        body: `بدأ اليوم (${cairo.dateStr}) عيد ميلاد ${b.fullName}${
          b.turningAge ? ` (يتم ${b.turningAge} سنة)` : ''
        }. كل سنة وهو طيب وبخير!`,
        read: false,
        dedupeKey: notifId,
        createdAt: now.toISOString(),
      };
      await setDoc(notifRef, payload);
      existingKeys.add(notifId);
      createdForMember = true;
    }
    if (createdForMember) {
      createdAlerts.push({ memberName: b.fullName, turningAge: b.turningAge });
    }
  }

  return createdAlerts;
}

export async function fetchUserMessages(uid: string, isSecretary: boolean): Promise<MessageItem[]> {
  try {
    const q = isSecretary
      ? query(collection(db, 'messages'), limit(150))
      : query(collection(db, 'messages'), where('recipientId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as MessageItem);
    if (!isSecretary) {
      // Also include messages sent by this user (e.g. servant)
      const sentQ = query(collection(db, 'messages'), where('senderId', '==', uid), limit(100));
      const sentSnap = await getDocs(sentQ);
      const seen = new Set(list.map((m) => m.id));
      for (const d of sentSnap.docs) {
        const m = d.data() as MessageItem;
        if (!seen.has(m.id)) list.push(m);
      }
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'messages');
  }
}

export async function sendPersonalMessage(msg: MessageItem): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'messages', msg.id), msg);
    const notifId = makeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      recipientId: msg.recipientId,
      senderId: msg.senderId,
      senderName: msg.senderName || 'خادم الأسرة',
      type: 'personal',
      title: msg.subject,
      body: msg.body,
      read: false,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `messages/${msg.id}`);
  }
}

export async function markMessageRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'messages', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `messages/${id}`);
  }
}

export async function fetchAnnouncements(): Promise<AnnouncementItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'announcements'), limit(80)));
    return snap.docs
      .map((d) => d.data() as AnnouncementItem)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }
}

export async function saveAnnouncement(item: AnnouncementItem): Promise<void> {
  try {
    await setDoc(doc(db, 'announcements', item.id), item);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `announcements/${item.id}`);
  }
}

// ---------------------------------------------------------------------------
// Examinations
// ---------------------------------------------------------------------------
export async function fetchExams(canManage: boolean): Promise<Exam[]> {
  try {
    const q = canManage
      ? query(collection(db, 'exams'), limit(100))
      : query(collection(db, 'exams'), where('available', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Exam)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'exams');
  }
}

export async function saveExam(exam: Exam): Promise<void> {
  try {
    await setDoc(doc(db, 'exams', exam.id), exam);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `exams/${exam.id}`);
  }
}

export async function deleteExam(examId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'exams', examId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `exams/${examId}`);
  }
}

export async function fetchExamQuestions(examId: string): Promise<ExamQuestion[]> {
  try {
    const q = query(collection(db, 'examQuestions'), where('examId', '==', examId), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ExamQuestion)
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'examQuestions');
  }
}

export async function saveExamQuestion(question: ExamQuestion): Promise<void> {
  try {
    await setDoc(doc(db, 'examQuestions', question.id), question);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `examQuestions/${question.id}`);
  }
}

export async function deleteExamQuestion(questionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'examQuestions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `examQuestions/${questionId}`);
  }
}

export async function fetchExamAttempt(examId: string, uid: string): Promise<ExamAttempt | null> {
  const id = `${examId}_${uid}`;
  try {
    const snap = await getDoc(doc(db, 'examAttempts', id));
    return snap.exists() ? (snap.data() as ExamAttempt) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `examAttempts/${id}`);
  }
}

export async function fetchExamAttemptsByExam(examId: string): Promise<ExamAttempt[]> {
  try {
    const q = query(collection(db, 'examAttempts'), where('examId', '==', examId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExamAttempt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'examAttempts');
  }
}

export async function saveExamAttempt(attempt: ExamAttempt): Promise<void> {
  try {
    await setDoc(doc(db, 'examAttempts', attempt.id), attempt);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `examAttempts/${attempt.id}`);
  }
}

export async function fetchExamResults(uid: string, canManage: boolean): Promise<ExamResult[]> {
  try {
    const q = canManage
      ? query(collection(db, 'examResults'), limit(200))
      : query(
          collection(db, 'examResults'),
          where('userId', '==', uid),
          where('approved', '==', true),
          limit(100)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ExamResult)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'examResults');
  }
}

export async function saveExamResult(result: ExamResult): Promise<void> {
  try {
    await setDoc(doc(db, 'examResults', result.id), result);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `examResults/${result.id}`);
  }
}

// ---------------------------------------------------------------------------
// Activity Logs
// ---------------------------------------------------------------------------
export async function fetchActivityLogs(): Promise<ActivityLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'activityLogs'), limit(150)));
    return snap.docs
      .map((d) => d.data() as ActivityLog)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activityLogs');
  }
}
