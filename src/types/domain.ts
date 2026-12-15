export type UserRole = 'secretary' | 'servant' | 'student' | 'graduate';
export type AccountStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface UserProfile {
  uid: string;
  fullName: string;
  role: UserRole;
  category: UserRole;
  status: AccountStatus;
  academicYear?: string;
  university?: string;
  college?: string;
  studyYear?: string;
  assignedServantId?: string;
  photoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  birthday?: string; // YYYY-MM-DD
  age?: number;
  jobTitle?: string;
  confessionFather?: string;
  serviceNotes?: string;
  fcmToken?: string;
  updatedAt: string;
}

export interface CombinedUser extends UserProfile {
  privateInfo?: UserPrivateInfo;
}

export interface RegistrationRequest {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  requestedRole: 'servant' | 'student' | 'graduate';
  academicYear?: string;
  university?: string;
  college?: string;
  studyYear?: string;
  jobTitle?: string;
  birthday?: string;
  age?: number;
  confessionFather?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserPermissions {
  uid: string;
  canCreateMeetings: boolean;
  canEditMeetings: boolean;
  canDeleteMeetingContent: boolean;
  canUploadFiles: boolean;
  canPublishAnnouncements: boolean;
  canManageAttendance: boolean;
  canAccessMemberInfo: boolean;
  canManageExams: boolean;
  updatedBy?: string;
  updatedAt: string;
}

export type PermissionKey = keyof Omit<UserPermissions, 'uid' | 'updatedBy' | 'updatedAt'>;

export interface AcademicYear {
  id: string;
  label: string;
  yearNumber: number;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Meeting {
  id: string;
  academicYearId: string;
  date: string; // YYYY-MM-DD (Friday)
  lessonTitle: string;
  lessonDescription?: string;
  speakerName?: string;
  meetingTime?: string;
  location?: string;
  bibleVerse?: string;
  hymns?: string;
  spiritualContent?: string;
  announcements?: string;
  notes?: string;
  specialActivities?: string;
  attendanceFinalized: boolean;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type MediaType = 'photo' | 'video' | 'pdf' | 'document';

export interface MeetingMedia {
  id: string;
  meetingId: string;
  academicYearId?: string;
  type: MediaType;
  title: string;
  url: string;
  storagePath?: string;
  mimeType?: string;
  sizeBytes?: number;
  isPublic: boolean;
  uploadedBy: string;
  createdAt: string;
}

export interface PublicGalleryItem {
  id: string;
  title: string;
  album: string;
  dateLabel?: string;
  url: string;
  published: boolean;
  publishedBy: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string; // `${meetingId}_${memberId}`
  meetingId: string;
  academicYearId: string;
  meetingDate: string;
  memberId: string;
  memberName?: string;
  present: boolean;
  recordedBy: string;
  updatedAt: string;
}

export interface Exam {
  id: string;
  title: string;
  description?: string;
  instructions?: string;
  academicYearId: string;
  startAt: string; // ISO datetime
  endAt: string;   // ISO datetime
  durationMinutes: number;
  totalMarks: number;
  passingMarks: number;
  available: boolean;
  resultsPublished: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExamQuestion {
  id: string;
  examId: string;
  order: number;
  type: 'mcq' | 'essay';
  prompt: string;
  options?: string[];
  correctOptionIndex?: number;
  marks: number;
  explanation?: string;
}

export interface ExamAttempt {
  id: string; // `${examId}_${userId}`
  examId: string;
  userId: string;
  userName?: string;
  status: 'in_progress' | 'submitted' | 'locked';
  violations: number;
  startedAtMs: number;
  expiresAtMs: number;
  submittedAtMs?: number;
  answers?: Record<string, string | number>;
  serverReceipt?: string;
  updatedAt: string;
}

export interface ExamResult {
  id: string; // `${examId}_${userId}`
  examId: string;
  examTitle?: string;
  userId: string;
  userName?: string;
  mcqScore: number;
  essayScore: number;
  totalScore: number;
  maxMarks: number;
  passed: boolean;
  essayGraded: boolean;
  approved: boolean;
  gradedBy?: string;
  updatedAt: string;
}

export type NotificationType =
  | 'personal'
  | 'announcement'
  | 'registration'
  | 'birthday'
  | 'absence'
  | 'exam';

export interface NotificationItem {
  id: string;
  recipientId: string;
  senderId?: string;
  senderName?: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  dedupeKey?: string;
  createdAt: string;
}

export type MessageCategory =
  | 'paragraph'
  | 'participation'
  | 'reminder'
  | 'encouragement'
  | 'responsibility';

export interface MessageItem {
  id: string;
  senderId: string;
  senderName?: string;
  recipientId: string;
  recipientName?: string;
  category: MessageCategory;
  subject: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  meetingId?: string;
  publishedBy: string;
  publishedByName?: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details?: string;
  createdAt: string;
}
