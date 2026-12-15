import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : { projectId: '' };

const PROJECT_ID: string = firebaseConfig.projectId || '';
const DATABASE_ID: string = firebaseConfig.firestoreDatabaseId || '(default)';
const BOOTSTRAP_SECRETARY_EMAIL = 'ts199075@gmail.com';
const PORT = Number(process.env.PORT) || 3000;
const SIGNING_SECRET =
  process.env.EXAM_SIGNING_SECRET && process.env.EXAM_SIGNING_SECRET.length >= 16
    ? process.env.EXAM_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

// Cached Google securetoken x509 certs for zero-IAM Firebase ID Token verification
let cachedCerts: Record<string, string> = {};
let certsExpiresAtMs = 0;

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAtMs && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase token verification certificates');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAtMs = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified?: boolean;
}

async function verifyFirebaseBearerToken(authHeader?: string): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (!PROJECT_ID || payload.aud !== PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) return null;

    const certs = await getGoogleCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlDecode(parts[2]);
    if (!verifier.verify(cert, signature)) return null;

    return {
      uid: payload.sub,
      email: payload.email,
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

interface FirestoreFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
}

interface CallerAccessProfile {
  approved: boolean;
  isSecretary: boolean;
  isServant: boolean;
  canUploadFiles: boolean;
  canEditMeetings: boolean;
}

async function fetchCallerAccessProfile(
  authHeader: string | undefined,
  user: VerifiedFirebaseUser
): Promise<CallerAccessProfile> {
  // Verified bootstrap secretary email matches firestore.rules isSecretary()
  if (
    user.email?.toLowerCase() === BOOTSTRAP_SECRETARY_EMAIL &&
    user.emailVerified
  ) {
    return {
      approved: true,
      isSecretary: true,
      isServant: false,
      canUploadFiles: true,
      canEditMeetings: true,
    };
  }

  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !PROJECT_ID) {
    return {
      approved: false,
      isSecretary: false,
      isServant: false,
      canUploadFiles: false,
      canEditMeetings: false,
    };
  }

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
  const headers = { Authorization: `Bearer ${token}` };

  const [userRes, permRes] = await Promise.all([
    fetch(`${baseUrl}/users/${encodeURIComponent(user.uid)}`, { headers }).catch(() => null),
    fetch(`${baseUrl}/permissions/${encodeURIComponent(user.uid)}`, { headers }).catch(() => null),
  ]);

  let role = '';
  let status = '';
  if (userRes && userRes.ok) {
    const userJson = (await userRes.json()) as {
      fields?: Record<string, FirestoreFieldValue>;
    };
    role = userJson.fields?.role?.stringValue || '';
    status = userJson.fields?.status?.stringValue || '';
  }

  const approved = status === 'approved';
  const isSecretary = approved && role === 'secretary';
  const isServant = approved && role === 'servant';

  let canUploadFiles = false;
  let canEditMeetings = false;
  if (approved && permRes && permRes.ok) {
    const permJson = (await permRes.json()) as {
      fields?: Record<string, FirestoreFieldValue>;
    };
    canUploadFiles = Boolean(permJson.fields?.canUploadFiles?.booleanValue);
    canEditMeetings = Boolean(permJson.fields?.canEditMeetings?.booleanValue);
  }

  return {
    approved,
    isSecretary,
    isServant,
    canUploadFiles: isSecretary || isServant || canUploadFiles,
    canEditMeetings: isSecretary || isServant || canEditMeetings,
  };
}

function signExamReceipt(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

interface ServerExamAttempt {
  attemptId: string;
  examId: string;
  userId: string;
  status: 'in_progress' | 'submitted' | 'locked';
  violations: number;
  startedAtMs: number;
  expiresAtMs: number;
  submittedAtMs?: number;
  answers: Record<string, string | number>;
}

const serverExamAttempts = new Map<string, ServerExamAttempt>();

interface ExamQuestionPayload {
  id: string;
  type: 'mcq' | 'essay';
  marks: number;
  correctOptionIndex?: number;
}

function computeMcqScore(
  questions: ExamQuestionPayload[] | undefined,
  answers: Record<string, string | number>
): { mcqScore: number; hasEssay: boolean } {
  let mcqScore = 0;
  let hasEssay = false;
  if (!Array.isArray(questions)) return { mcqScore: 0, hasEssay: false };
  for (const q of questions) {
    if (q.type === 'mcq') {
      if (typeof answers[q.id] === 'number' && answers[q.id] === q.correctOptionIndex) {
        mcqScore += Number(q.marks) || 0;
      }
    } else {
      hasEssay = true;
    }
  }
  return { mcqScore, hasEssay };
}

const ALLOWED_UPLOAD_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.pdf',
  '.doc',
  '.docx',
  '.mp4',
  '.mov',
  '.webm',
  '.m4v',
  '.mp3',
  '.ogg',
]);

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  const uploadsDir = path.resolve(__dirname, 'public', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir));

  // Authenticated Meeting Media Upload (Photos, PDFs, Documents, Videos)
  app.post(
    '/api/meeting-upload',
    express.raw({ type: 'application/octet-stream', limit: '60mb' }),
    async (req, res) => {
      const user = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!user) {
        res.status(401).json({ error: 'غير مصرح بالدخول. يرجى تسجيل الدخول أولاً.' });
        return;
      }

      const access = await fetchCallerAccessProfile(req.headers.authorization, user);
      if (!access.approved || (!access.canUploadFiles && !access.canEditMeetings)) {
        res.status(403).json({ error: 'صلاحية رفع ملفات اللقاءات متاحة لأمين الخدمة والخدام المعتمدين فقط.' });
        return;
      }

      const rawMeetingId = String(req.headers['x-meeting-id'] || '').trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(rawMeetingId)) {
        res.status(400).json({ error: 'معرف اللقاء غير صالح.' });
        return;
      }

      let rawFileName = String(req.headers['x-file-name'] || 'file');
      try {
        rawFileName = decodeURIComponent(rawFileName);
      } catch {
        // Use raw header if malformed URI sequence
      }
      const baseName = path.basename(rawFileName);
      const ext = path.extname(baseName).toLowerCase();
      if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
        res.status(400).json({
          error: 'نوع الملف غير مدعوم. الأنواع المسموحة: صور، PDF، مستندات، وفيديو.',
        });
        return;
      }

      const bodyBuffer = req.body;
      if (!Buffer.isBuffer(bodyBuffer) || bodyBuffer.length === 0) {
        res.status(400).json({ error: 'لم يتم استلام بيانات الملف.' });
        return;
      }
      if (bodyBuffer.length > 60 * 1024 * 1024) {
        res.status(413).json({ error: 'الحد الأقصى لحجم الملف هو 60 ميجابايت.' });
        return;
      }

      const stem = path
        .basename(baseName, ext)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 60) || 'upload';
      const safeFile = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${stem}${ext}`;

      const meetingDir = path.resolve(uploadsDir, 'meetings', rawMeetingId);
      const targetPath = path.resolve(meetingDir, safeFile);
      if (!targetPath.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'مسار الملف غير صالح.' });
        return;
      }

      fs.mkdirSync(meetingDir, { recursive: true });
      fs.writeFileSync(targetPath, bodyBuffer);

      const url = `/uploads/meetings/${rawMeetingId}/${safeFile}`;
      res.json({
        url,
        storagePath: `local:${url}`,
        sizeBytes: bodyBuffer.length,
        uploadedBy: user.uid,
      });
    }
  );

  const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

  // Secretary-only Public Gallery Image Upload (from device / mobile)
  app.post(
    '/api/public-gallery-upload',
    express.raw({ type: 'application/octet-stream', limit: '20mb' }),
    async (req, res) => {
      const user = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!user) {
        res.status(401).json({ error: 'غير مصرح بالدخول. يرجى تسجيل الدخول أولاً.' });
        return;
      }

      const access = await fetchCallerAccessProfile(req.headers.authorization, user);
      if (!access.approved || !access.isSecretary) {
        res.status(403).json({ error: 'رفع صور المعرض العام متاح لأمين الخدمة فقط.' });
        return;
      }

      let rawFileName = String(req.headers['x-file-name'] || 'photo.jpg');
      try {
        rawFileName = decodeURIComponent(rawFileName);
      } catch {
        // Ignore malformed header sequence
      }
      const baseName = path.basename(rawFileName);
      const ext = path.extname(baseName).toLowerCase();
      if (!ALLOWED_IMAGE_EXTS.has(ext)) {
        res.status(400).json({ error: 'يرجى اختيار ملف صورة صالح (JPG, PNG, WEBP, GIF).' });
        return;
      }

      const bodyBuffer = req.body;
      if (!Buffer.isBuffer(bodyBuffer) || bodyBuffer.length === 0) {
        res.status(400).json({ error: 'لم يتم استلام بيانات الصورة.' });
        return;
      }
      if (bodyBuffer.length > 20 * 1024 * 1024) {
        res.status(413).json({ error: 'الحد الأقصى لحجم الصورة هو 20 ميجابايت.' });
        return;
      }

      const stem = path
        .basename(baseName, ext)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 60) || 'photo';
      const safeFile = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${stem}${ext}`;

      const galleryDir = path.resolve(uploadsDir, 'gallery');
      const targetPath = path.resolve(galleryDir, safeFile);
      if (!targetPath.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'مسار الملف غير صالح.' });
        return;
      }

      fs.mkdirSync(galleryDir, { recursive: true });
      fs.writeFileSync(targetPath, bodyBuffer);

      const url = `/uploads/gallery/${safeFile}`;
      res.json({
        url,
        storagePath: `local:${url}`,
        sizeBytes: bodyBuffer.length,
        uploadedBy: user.uid,
      });
    }
  );

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverTimeMs: Date.now() });
  });

  // Authoritative Exam Start / Resume Validation
  app.post('/api/exams/start', async (req, res) => {
    const user = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'غير مصرح بالدخول. يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const access = await fetchCallerAccessProfile(req.headers.authorization, user);
    if (!access.approved) {
      res.status(403).json({ error: 'يجب اعتماد الحساب من أمين الخدمة قبل دخول الامتحانات.' });
      return;
    }

    const { examId, startAt, endAt, durationMinutes, available, existingAttempt } = req.body as {
      examId?: string;
      startAt?: string;
      endAt?: string;
      durationMinutes?: number;
      available?: boolean;
      existingAttempt?: {
        status?: 'in_progress' | 'submitted' | 'locked';
        violations?: number;
        startedAtMs?: number;
        expiresAtMs?: number;
        answers?: Record<string, string | number>;
      } | null;
    };

    if (!examId || typeof examId !== 'string') {
      res.status(400).json({ error: 'معرف الامتحان غير صالح.' });
      return;
    }

    const attemptId = `${examId}_${user.uid}`;
    const nowMs = Date.now();

    // Hydrate from Firestore snapshot if server restarted, preserving locked/submitted terminal state
    let current = serverExamAttempts.get(attemptId);
    if (!current && existingAttempt && existingAttempt.startedAtMs && existingAttempt.expiresAtMs) {
      current = {
        attemptId,
        examId,
        userId: user.uid,
        status: existingAttempt.status || 'in_progress',
        violations: Number(existingAttempt.violations) || 0,
        startedAtMs: Number(existingAttempt.startedAtMs),
        expiresAtMs: Number(existingAttempt.expiresAtMs),
        answers: existingAttempt.answers || {},
      };
      serverExamAttempts.set(attemptId, current);
    }

    if (current) {
      if (current.status === 'submitted' || current.status === 'locked') {
        res.status(409).json({
          error:
            current.status === 'locked'
              ? 'تم إغلاق هذا الامتحان تلقائياً بسبب تجاوز قواعد المراقبة ولا يمكن إعادة فتحه.'
              : 'تم تسليم هذا الامتحان بالفعل ولا يمكن إعادة فتحه.',
          status: current.status,
          locked: current.status === 'locked',
        });
        return;
      }

      if (nowMs >= current.expiresAtMs) {
        current.status = 'locked';
        current.submittedAtMs = nowMs;
        res.status(409).json({
          error: 'انتهى الوقت المحدد للامتحان.',
          status: 'locked',
          locked: true,
        });
        return;
      }

      const receipt = signExamReceipt({
        attemptId,
        status: current.status,
        violations: current.violations,
        expiresAtMs: current.expiresAtMs,
        iat: nowMs,
      });
      res.json({
        attemptId,
        status: current.status,
        violations: current.violations,
        startedAtMs: current.startedAtMs,
        expiresAtMs: current.expiresAtMs,
        answers: current.answers,
        serverTimeMs: nowMs,
        serverReceipt: receipt,
      });
      return;
    }

    // Validate new attempt window
    if (!available) {
      res.status(403).json({ error: 'الامتحان غير متاح حالياً.' });
      return;
    }
    const startMs = startAt ? new Date(startAt).getTime() : nowMs;
    const endMs = endAt ? new Date(endAt).getTime() : nowMs + 86400000;
    if (!Number.isNaN(startMs) && nowMs < startMs) {
      res.status(403).json({ error: 'لم يحن موعد بدء الامتحان بعد.' });
      return;
    }
    if (!Number.isNaN(endMs) && nowMs > endMs) {
      res.status(403).json({ error: 'انتهى موعد إتاحة الامتحان.' });
      return;
    }

    const durMs = Math.max(1, Math.min(360, Number(durationMinutes) || 30)) * 60 * 1000;
    const expiresAtMs = Math.min(nowMs + durMs, Number.isNaN(endMs) ? nowMs + durMs : endMs);

    current = {
      attemptId,
      examId,
      userId: user.uid,
      status: 'in_progress',
      violations: 0,
      startedAtMs: nowMs,
      expiresAtMs,
      answers: {},
    };
    serverExamAttempts.set(attemptId, current);

    const receipt = signExamReceipt({
      attemptId,
      status: 'in_progress',
      violations: 0,
      expiresAtMs,
      iat: nowMs,
    });

    res.json({
      attemptId,
      status: current.status,
      violations: 0,
      startedAtMs: current.startedAtMs,
      expiresAtMs: current.expiresAtMs,
      answers: {},
      serverTimeMs: nowMs,
      serverReceipt: receipt,
    });
  });

  // Authoritative Autosave
  app.post('/api/exams/autosave', async (req, res) => {
    const user = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    const access = await fetchCallerAccessProfile(req.headers.authorization, user);
    if (!access.approved) {
      res.status(403).json({ error: 'الحساب غير معتمد.' });
      return;
    }
    const { examId, answers } = req.body as {
      examId?: string;
      answers?: Record<string, string | number>;
    };
    if (!examId) {
      res.status(400).json({ error: 'معرف الامتحان مطلوب.' });
      return;
    }
    const attemptId = `${examId}_${user.uid}`;
    const current = serverExamAttempts.get(attemptId);
    if (!current) {
      res.status(404).json({ error: 'لا توجد محاولة نشطة.' });
      return;
    }
    if (current.status !== 'in_progress') {
      res.status(409).json({ error: 'المحاولة مغلقة بالفعل.', status: current.status });
      return;
    }
    const nowMs = Date.now();
    if (nowMs > current.expiresAtMs + 5000) {
      current.status = 'locked';
      current.submittedAtMs = nowMs;
      res.status(403).json({ error: 'انتهى وقت الامتحان وتم إغلاقه.', status: 'locked' });
      return;
    }
    current.answers = answers || {};
    res.json({ saved: true, serverTimeMs: nowMs });
  });

  // Anti-Cheating Violation Handler (1st = Warning, 2nd = Lock & Auto-Submit)
  app.post('/api/exams/violation', async (req, res) => {
    const user = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    const access = await fetchCallerAccessProfile(req.headers.authorization, user);
    if (!access.approved) {
      res.status(403).json({ error: 'الحساب غير معتمد.' });
      return;
    }
    const { examId, answers, questions } = req.body as {
      examId?: string;
      answers?: Record<string, string | number>;
      questions?: ExamQuestionPayload[];
    };
    if (!examId) {
      res.status(400).json({ error: 'معرف الامتحان مطلوب.' });
      return;
    }

    const attemptId = `${examId}_${user.uid}`;
    const current = serverExamAttempts.get(attemptId);
    if (!current) {
      res.status(404).json({ error: 'لا توجد محاولة نشطة.' });
      return;
    }
    if (current.status !== 'in_progress') {
      res.json({
        violations: current.violations,
        locked: current.status === 'locked',
        status: current.status,
      });
      return;
    }

    if (answers) current.answers = answers;
    current.violations += 1;
    const nowMs = Date.now();

    if (current.violations >= 2) {
      current.status = 'locked';
      current.submittedAtMs = nowMs;
      const { mcqScore, hasEssay } = computeMcqScore(questions, current.answers);
      const receipt = signExamReceipt({
        attemptId,
        status: 'locked',
        violations: current.violations,
        mcqScore,
        submittedAtMs: nowMs,
      });
      res.json({
        violations: current.violations,
        locked: true,
        status: 'locked',
        mcqScore,
        hasEssay,
        submittedAtMs: nowMs,
        serverReceipt: receipt,
      });
      return;
    }

    res.json({
      violations: current.violations,
      locked: false,
      status: 'in_progress',
      warning: 'تحذير أول: يمنع الخروج من نافذة الامتحان أو تبديل التبويب. المخالفة القادمة ستغلق الامتحان وتُسلمه تلقائياً.',
    });
  });

  // Authoritative Exam Submission
  app.post('/api/exams/submit', async (req, res) => {
    const user = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    const access = await fetchCallerAccessProfile(req.headers.authorization, user);
    if (!access.approved) {
      res.status(403).json({ error: 'الحساب غير معتمد.' });
      return;
    }
    const { examId, answers, questions } = req.body as {
      examId?: string;
      answers?: Record<string, string | number>;
      questions?: ExamQuestionPayload[];
    };
    if (!examId) {
      res.status(400).json({ error: 'معرف الامتحان مطلوب.' });
      return;
    }

    const attemptId = `${examId}_${user.uid}`;
    const current = serverExamAttempts.get(attemptId);
    if (!current) {
      res.status(404).json({ error: 'لا توجد محاولة نشطة.' });
      return;
    }
    if (current.status !== 'in_progress') {
      res.status(409).json({
        error: 'تم تسليم أو إغلاق هذا الامتحان بالفعل.',
        status: current.status,
      });
      return;
    }

    const nowMs = Date.now();
    if (answers) current.answers = answers;
    current.status = 'submitted';
    current.submittedAtMs = nowMs;

    const { mcqScore, hasEssay } = computeMcqScore(questions, current.answers);
    const receipt = signExamReceipt({
      attemptId,
      status: 'submitted',
      violations: current.violations,
      mcqScore,
      submittedAtMs: nowMs,
    });

    res.json({
      status: 'submitted',
      mcqScore,
      hasEssay,
      submittedAtMs: nowMs,
      serverReceipt: receipt,
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'نقطة النهاية المطلوبة غير موجودة.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`University Family server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
