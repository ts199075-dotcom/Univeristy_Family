import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User as FirebaseUser,
  EmailAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  updatePassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, writeBatch } from 'firebase/firestore';
import { auth, authPersistenceReady, db, googleProvider } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { calculateAgeFromBirthday } from '../utils/birthdayLogic';
import { OTHER_OPTION } from '../data/egyptianUniversities';
import {
  PermissionKey,
  RegistrationRequest,
  UserPermissions,
  UserPrivateInfo,
  UserProfile,
} from '../types/domain';

const BOOTSTRAP_SECRETARY_EMAIL = 'ts199075@gmail.com';

function sanitizeOptionalText(val?: string): string {
  const trimmed = (val || '').trim();
  if (!trimmed || trimmed === OTHER_OPTION) return '';
  return trimmed;
}

export interface RegisterMemberPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  academicYear: string;
  university: string;
  college: string;
  studyYear?: string;
  jobTitle?: string;
  birthday: string;
  confessionFather: string;
  category: 'student' | 'graduate';
}

export interface RegisterServantPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  birthday: string;
  jobTitle?: string;
  notes: string;
}

export interface PendingProfileCompletionPayload {
  fullName?: string;
  phone?: string;
  category?: 'student' | 'graduate' | 'servant';
  academicYear?: string;
  university?: string;
  college?: string;
  studyYear?: string;
  jobTitle?: string;
  birthday?: string;
  confessionFather?: string;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  permissions: UserPermissions | null;
  authReady: boolean;
  isSecretary: boolean;
  isApproved: boolean;
  hasPasswordProvider: boolean;
  hasGoogleProvider: boolean;
  hasPermission: (key: PermissionKey) => boolean;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (
    roleIfNew?: 'student' | 'graduate' | 'servant',
    extraData?: {
      phone?: string;
      academicYear?: string;
      university?: string;
      college?: string;
      studyYear?: string;
      jobTitle?: string;
      birthday?: string;
      confessionFather?: string;
      notes?: string;
    }
  ) => Promise<{ isNewPending: boolean }>;
  registerMember: (payload: RegisterMemberPayload) => Promise<void>;
  registerServant: (payload: RegisterServantPayload) => Promise<void>;
  updatePendingProfile: (payload: PendingProfileCompletionPayload) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  setOrChangePassword: (
    newPassword: string,
    currentPassword?: string,
    reauthWithGoogle?: boolean
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [permissions, setPermissions] = useState<UserPermissions | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const ensureBootstrapSecretary = useCallback(async (user: FirebaseUser) => {
    const isBootstrap =
      user.email?.toLowerCase() === BOOTSTRAP_SECRETARY_EMAIL && user.emailVerified;
    if (!isBootstrap) return false;

    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const now = new Date().toISOString();
    if (!snap.exists()) {
      const batch = writeBatch(db);
      const newProfile: UserProfile = {
        uid: user.uid,
        fullName: user.displayName || 'أمين الخدمة',
        role: 'secretary',
        category: 'secretary',
        status: 'approved',
        photoUrl: user.photoURL || '',
        createdAt: now,
        updatedAt: now,
      };
      const priv: UserPrivateInfo = {
        uid: user.uid,
        email: user.email || '',
        updatedAt: now,
      };
      batch.set(userRef, newProfile);
      batch.set(doc(db, 'users', user.uid, 'private', 'info'), priv);
      batch.set(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: user.email || '',
        createdAt: now,
      });
      await batch.commit();
    }
    return true;
  }, []);

  const loadUserDocs = useCallback(
    async (user: FirebaseUser) => {
      try {
        await ensureBootstrapSecretary(user);
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (userSnap.exists()) {
          setProfile(userSnap.data() as UserProfile);
        } else {
          setProfile(null);
        }

        const privSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'info'));
        if (privSnap.exists()) {
          setPrivateInfo(privSnap.data() as UserPrivateInfo);
        } else {
          setPrivateInfo(null);
        }

        const permSnap = await getDoc(doc(db, 'permissions', user.uid));
        if (permSnap.exists()) {
          setPermissions(permSnap.data() as UserPermissions);
        } else {
          setPermissions(null);
        }
      } catch (err) {
        console.error('Error loading user docs:', err);
      }
    },
    [ensureBootstrapSecretary]
  );

  useEffect(() => {
    let active = true;
    let unsub: (() => void) | undefined;

    authPersistenceReady.finally(() => {
      if (!active) return;
      unsub = onAuthStateChanged(auth, async (user) => {
        if (!active) return;
        setFirebaseUser(user);
        if (user) {
          await loadUserDocs(user);
        } else {
          setProfile(null);
          setPrivateInfo(null);
          setPermissions(null);
        }
        if (active) setAuthReady(true);
      });
    });

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [loadUserDocs]);

  // Strict exit / reload / bfcache enforcement:
  // Any time the user leaves or closes the page, clear auth session so next open requires re-login.
  // (Deliberately avoids window.blur/visibilitychange so Google Sign-In popups & file pickers still work.)
  useEffect(() => {
    const clearSessionOnExit = () => {
      if (auth.currentUser) {
        signOut(auth).catch(() => {});
      }
    };
    const handlePageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) {
        signOut(auth).catch(() => {});
        setFirebaseUser(null);
        setProfile(null);
        setPrivateInfo(null);
        setPermissions(null);
      }
    };
    window.addEventListener('pagehide', clearSessionOnExit);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pagehide', clearSessionOnExit);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  // Live listener for profile & permission updates while logged in
  useEffect(() => {
    if (!firebaseUser) return;
    const unsubProfile = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) setProfile(snap.data() as UserProfile);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`)
    );
    const unsubPerm = onSnapshot(
      doc(db, 'permissions', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) setPermissions(snap.data() as UserPermissions);
        else setPermissions(null);
      },
      () => {
        // Ignore if not yet created
      }
    );
    return () => {
      unsubProfile();
      unsubPerm();
    };
  }, [firebaseUser]);

  const isSecretary = Boolean(
    profile?.role === 'secretary' && profile?.status === 'approved'
  );
  const isApproved = Boolean(profile?.status === 'approved');

  const hasPermission = useCallback(
    (key: PermissionKey): boolean => {
      if (isSecretary) return true;
      if (!isApproved) return false;
      return Boolean(permissions?.[key]);
    },
    [isSecretary, isApproved, permissions]
  );

  /**
   * Creates or attaches a Firebase Auth user cleanly even when the email already existed
   * in the shared Firebase project (e.g. from an earlier app or previously removed Firestore doc)
   * as long as they don't already have a profile in THIS Firestore database.
   */
  const acquireAuthUserForNewRegistration = async (
    email: string,
    password: string,
    displayName: string
  ): Promise<FirebaseUser> => {
    const cleanEmail = email.trim();
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName });
      return cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('auth/email-already-in-use')) {
        throw err;
      }

      // Check if user can authenticate with their existing Firebase Auth credentials
      let signedInUser: FirebaseUser;
      try {
        const signInCred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        signedInUser = signInCred.user;
      } catch {
        throw new Error(
          'هذا البريد مسجل مسبقاً في نظام الدخول الموحد (من حساب أو مشروع سابق على نفس الخادم). يمكنك الضغط على «تسجيل الدخول» بنفس كلمة المرور أو «المتابعة بحساب Google» أو «نسيت كلمة المرور؟» لإنشاء ملفك داخل أسرة الجامعة.'
        );
      }

      const existingProfile = await getDoc(doc(db, 'users', signedInUser.uid));
      if (existingProfile.exists()) {
        await signOut(auth).catch(() => {});
        throw new Error(
          'هذا البريد الإلكتروني مسجل بالفعل في أسرة الجامعة. يمكنك تسجيل الدخول مباشرة.'
        );
      }

      // Existing Firebase Auth user has NO profile in this database -> attach cleanly!
      if (displayName && signedInUser.displayName !== displayName) {
        await updateProfile(signedInUser, { displayName }).catch(() => {});
      }
      return signedInUser;
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    await authPersistenceReady;
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const loginWithGoogle = async (
    roleIfNew: 'student' | 'graduate' | 'servant' = 'student',
    extraData?: {
      phone?: string;
      academicYear?: string;
      university?: string;
      college?: string;
      studyYear?: string;
      jobTitle?: string;
      birthday?: string;
      confessionFather?: string;
      notes?: string;
    }
  ): Promise<{ isNewPending: boolean }> => {
    await authPersistenceReady;
    const cred = await signInWithPopup(auth, googleProvider);
    const user = cred.user;
    const isBoot = await ensureBootstrapSecretary(user);
    if (isBoot) {
      await loadUserDocs(user);
      return { isNewPending: false };
    }

    const userRef = doc(db, 'users', user.uid);
    const existing = await getDoc(userRef);
    if (!existing.exists()) {
      const now = new Date().toISOString();
      const computedAge = calculateAgeFromBirthday(extraData?.birthday);
      const isServantRole = roleIfNew === 'servant';
      const cleanUniv = isServantRole ? '' : sanitizeOptionalText(extraData?.university);
      const cleanCol = isServantRole ? '' : sanitizeOptionalText(extraData?.college);
      const cleanJob = sanitizeOptionalText(extraData?.jobTitle);

      const newProfile: UserProfile = {
        uid: user.uid,
        fullName: user.displayName || 'عضو جديد',
        role: roleIfNew,
        category: roleIfNew,
        status: 'pending',
        ...(!isServantRole && extraData?.academicYear
          ? { academicYear: extraData.academicYear }
          : {}),
        ...(cleanUniv ? { university: cleanUniv } : {}),
        ...(cleanCol ? { college: cleanCol } : {}),
        ...(!isServantRole && extraData?.studyYear
          ? { studyYear: extraData.studyYear.trim() }
          : {}),
        photoUrl: user.photoURL || '',
        createdAt: now,
        updatedAt: now,
      };
      const priv: UserPrivateInfo = {
        uid: user.uid,
        email: user.email || '',
        phone: extraData?.phone?.trim() || '',
        birthday: extraData?.birthday || '',
        ...(computedAge !== undefined ? { age: computedAge } : {}),
        ...(cleanJob ? { jobTitle: cleanJob } : {}),
        confessionFather: extraData?.confessionFather?.trim() || '',
        ...(extraData?.notes ? { serviceNotes: extraData.notes.trim() } : {}),
        updatedAt: now,
      };
      const reqDoc: RegistrationRequest = {
        uid: user.uid,
        fullName: newProfile.fullName,
        email: user.email || '',
        phone: extraData?.phone?.trim() || '',
        requestedRole: roleIfNew,
        ...(!isServantRole && extraData?.academicYear
          ? { academicYear: extraData.academicYear }
          : {}),
        ...(cleanUniv ? { university: cleanUniv } : {}),
        ...(cleanCol ? { college: cleanCol } : {}),
        ...(!isServantRole && extraData?.studyYear
          ? { studyYear: extraData.studyYear.trim() }
          : {}),
        ...(cleanJob ? { jobTitle: cleanJob } : {}),
        birthday: extraData?.birthday || '',
        ...(computedAge !== undefined ? { age: computedAge } : {}),
        confessionFather: extraData?.confessionFather?.trim() || '',
        ...(extraData?.notes ? { notes: extraData.notes.trim() } : {}),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      const batch = writeBatch(db);
      batch.set(userRef, newProfile);
      batch.set(doc(db, 'users', user.uid, 'private', 'info'), priv);
      batch.set(doc(db, 'registrationRequests', user.uid), reqDoc);
      await batch.commit();
      setProfile(newProfile);
      setPrivateInfo(priv);
      return { isNewPending: true };
    }

    await loadUserDocs(user);
    const st = (existing.data() as UserProfile).status;
    return { isNewPending: st === 'pending' };
  };

  const registerMember = async (payload: RegisterMemberPayload) => {
    await authPersistenceReady;
    const authUser = await acquireAuthUserForNewRegistration(
      payload.email,
      payload.password,
      payload.fullName.trim()
    );
    const now = new Date().toISOString();
    const uid = authUser.uid;
    const computedAge = calculateAgeFromBirthday(payload.birthday);
    const cleanUniv = sanitizeOptionalText(payload.university);
    const cleanCol = sanitizeOptionalText(payload.college);
    const cleanJob = sanitizeOptionalText(payload.jobTitle);

    const effectiveAcademicYear =
      payload.category === 'student'
        ? payload.studyYear?.trim() || payload.academicYear.trim()
        : payload.academicYear.trim();

    const newProfile: UserProfile = {
      uid,
      fullName: payload.fullName.trim(),
      role: payload.category,
      category: payload.category,
      status: 'pending',
      academicYear: effectiveAcademicYear,
      ...(cleanUniv ? { university: cleanUniv } : {}),
      ...(cleanCol ? { college: cleanCol } : {}),
      ...(payload.studyYear?.trim() ? { studyYear: payload.studyYear.trim() } : {}),
      createdAt: now,
      updatedAt: now,
    };
    const priv: UserPrivateInfo = {
      uid,
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      birthday: payload.birthday,
      ...(computedAge !== undefined ? { age: computedAge } : {}),
      ...(cleanJob ? { jobTitle: cleanJob } : {}),
      confessionFather: payload.confessionFather.trim(),
      updatedAt: now,
    };
    const reqDoc: RegistrationRequest = {
      uid,
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      requestedRole: payload.category,
      academicYear: effectiveAcademicYear,
      ...(cleanUniv ? { university: cleanUniv } : {}),
      ...(cleanCol ? { college: cleanCol } : {}),
      ...(payload.studyYear?.trim() ? { studyYear: payload.studyYear.trim() } : {}),
      ...(cleanJob ? { jobTitle: cleanJob } : {}),
      birthday: payload.birthday,
      ...(computedAge !== undefined ? { age: computedAge } : {}),
      confessionFather: payload.confessionFather.trim(),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), newProfile);
      batch.set(doc(db, 'users', uid, 'private', 'info'), priv);
      batch.set(doc(db, 'registrationRequests', uid), reqDoc);
      await batch.commit();
      setProfile(newProfile);
      setPrivateInfo(priv);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  };

  const registerServant = async (payload: RegisterServantPayload) => {
    await authPersistenceReady;
    const authUser = await acquireAuthUserForNewRegistration(
      payload.email,
      payload.password,
      payload.fullName.trim()
    );
    const now = new Date().toISOString();
    const uid = authUser.uid;
    const computedAge = calculateAgeFromBirthday(payload.birthday);
    const cleanJob = sanitizeOptionalText(payload.jobTitle);

    const newProfile: UserProfile = {
      uid,
      fullName: payload.fullName.trim(),
      role: 'servant',
      category: 'servant',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    const priv: UserPrivateInfo = {
      uid,
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      birthday: payload.birthday,
      ...(computedAge !== undefined ? { age: computedAge } : {}),
      ...(cleanJob ? { jobTitle: cleanJob } : {}),
      serviceNotes: payload.notes.trim(),
      updatedAt: now,
    };
    const reqDoc: RegistrationRequest = {
      uid,
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      requestedRole: 'servant',
      ...(cleanJob ? { jobTitle: cleanJob } : {}),
      birthday: payload.birthday,
      ...(computedAge !== undefined ? { age: computedAge } : {}),
      notes: payload.notes.trim(),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), newProfile);
      batch.set(doc(db, 'users', uid, 'private', 'info'), priv);
      batch.set(doc(db, 'registrationRequests', uid), reqDoc);
      await batch.commit();
      setProfile(newProfile);
      setPrivateInfo(priv);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  };

  const updatePendingProfile = async (payload: PendingProfileCompletionPayload) => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('يجب تسجيل الدخول أولاً.');
    }
    const now = new Date().toISOString();
    const computedAge = calculateAgeFromBirthday(payload.birthday);
    const targetCategory = payload.category || (profile?.role as 'student' | 'graduate' | 'servant') || 'student';
    const isServantRole = targetCategory === 'servant';
    const cleanUniv = isServantRole ? '' : sanitizeOptionalText(payload.university);
    const cleanCol = isServantRole ? '' : sanitizeOptionalText(payload.college);
    const cleanJob = sanitizeOptionalText(payload.jobTitle);

    // If user authenticated via existing Firebase Auth from another app without a Firestore doc yet
    if (!profile) {
      const newProfile: UserProfile = {
        uid: user.uid,
        fullName: payload.fullName?.trim() || user.displayName || 'عضو جديد',
        role: targetCategory,
        category: targetCategory,
        status: 'pending',
        ...(!isServantRole && payload.academicYear?.trim()
          ? { academicYear: payload.academicYear.trim() }
          : {}),
        ...(cleanUniv ? { university: cleanUniv } : {}),
        ...(cleanCol ? { college: cleanCol } : {}),
        ...(!isServantRole && payload.studyYear?.trim()
          ? { studyYear: payload.studyYear.trim() }
          : {}),
        photoUrl: user.photoURL || '',
        createdAt: now,
        updatedAt: now,
      };
      const priv: UserPrivateInfo = {
        uid: user.uid,
        email: user.email || '',
        phone: payload.phone?.trim() || '',
        birthday: payload.birthday || '',
        ...(computedAge !== undefined ? { age: computedAge } : {}),
        ...(cleanJob ? { jobTitle: cleanJob } : {}),
        confessionFather: payload.confessionFather?.trim() || '',
        updatedAt: now,
      };
      const reqDoc: RegistrationRequest = {
        uid: user.uid,
        fullName: newProfile.fullName,
        email: user.email || '',
        phone: payload.phone?.trim() || '',
        requestedRole: targetCategory,
        ...(!isServantRole && payload.academicYear?.trim()
          ? { academicYear: payload.academicYear.trim() }
          : {}),
        ...(cleanUniv ? { university: cleanUniv } : {}),
        ...(cleanCol ? { college: cleanCol } : {}),
        ...(!isServantRole && payload.studyYear?.trim()
          ? { studyYear: payload.studyYear.trim() }
          : {}),
        ...(cleanJob ? { jobTitle: cleanJob } : {}),
        birthday: payload.birthday || '',
        ...(computedAge !== undefined ? { age: computedAge } : {}),
        confessionFather: payload.confessionFather?.trim() || '',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', user.uid), newProfile);
      batch.set(doc(db, 'users', user.uid, 'private', 'info'), priv);
      batch.set(doc(db, 'registrationRequests', user.uid), reqDoc);
      await batch.commit();
      await loadUserDocs(user);
      return;
    }

    const reqRef = doc(db, 'registrationRequests', user.uid);
    const reqSnap = await getDoc(reqRef);

    const batch = writeBatch(db);

    const userUpdate: Record<string, string> = {
      updatedAt: now,
    };
    if (payload.fullName?.trim()) userUpdate.fullName = payload.fullName.trim();
    if (!isServantRole && payload.academicYear?.trim()) {
      userUpdate.academicYear = payload.academicYear.trim();
    }
    if (!isServantRole && payload.university !== undefined) userUpdate.university = cleanUniv;
    if (!isServantRole && payload.college !== undefined) userUpdate.college = cleanCol;
    if (!isServantRole && payload.studyYear !== undefined) {
      userUpdate.studyYear = payload.studyYear.trim();
    }

    batch.update(doc(db, 'users', user.uid), userUpdate);

    const privUpdate: Record<string, string | number> = {
      updatedAt: now,
    };
    if (payload.phone !== undefined) privUpdate.phone = payload.phone.trim();
    if (payload.birthday !== undefined) privUpdate.birthday = payload.birthday;
    if (computedAge !== undefined) privUpdate.age = computedAge;
    if (payload.jobTitle !== undefined) privUpdate.jobTitle = cleanJob;
    if (payload.confessionFather !== undefined) {
      privUpdate.confessionFather = payload.confessionFather.trim();
    }

    batch.update(doc(db, 'users', user.uid, 'private', 'info'), privUpdate);

    if (reqSnap.exists() && reqSnap.data().status === 'pending') {
      const reqUpdate: Record<string, string | number> = {
        updatedAt: now,
      };
      if (payload.fullName?.trim()) reqUpdate.fullName = payload.fullName.trim();
      if (payload.phone !== undefined) reqUpdate.phone = payload.phone.trim();
      if (payload.category) reqUpdate.requestedRole = payload.category;
      if (!isServantRole && payload.academicYear?.trim()) {
        reqUpdate.academicYear = payload.academicYear.trim();
      }
      if (!isServantRole && payload.university !== undefined) reqUpdate.university = cleanUniv;
      if (!isServantRole && payload.college !== undefined) reqUpdate.college = cleanCol;
      if (!isServantRole && payload.studyYear !== undefined) {
        reqUpdate.studyYear = payload.studyYear.trim();
      }
      if (payload.jobTitle !== undefined) reqUpdate.jobTitle = cleanJob;
      if (payload.birthday !== undefined) reqUpdate.birthday = payload.birthday;
      if (computedAge !== undefined) reqUpdate.age = computedAge;
      if (payload.confessionFather !== undefined) {
        reqUpdate.confessionFather = payload.confessionFather.trim();
      }
      batch.update(reqRef, reqUpdate);
    }

    try {
      await batch.commit();
      await loadUserDocs(user);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const resendVerificationEmail = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('يجب تسجيل الدخول أولاً.');
    await sendEmailVerification(user);
  };

  const requestPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );
  const hasGoogleProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'google.com')
  );

  const setOrChangePassword = async (
    newPassword: string,
    currentPassword?: string,
    reauthWithGoogle?: boolean
  ) => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('يجب تسجيل الدخول أولاً.');
    }
    const alreadyHasPwd = user.providerData.some((p) => p.providerId === 'password');
    if (alreadyHasPwd) {
      if (reauthWithGoogle) {
        await reauthenticateWithPopup(user, googleProvider);
      } else if (currentPassword) {
        const cred = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, cred);
      }
      await updatePassword(user, newPassword);
    } else {
      const cred = EmailAuthProvider.credential(user.email, newPassword);
      await linkWithCredential(user, cred);
    }
    await user.reload();
    setFirebaseUser(auth.currentUser);
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setPrivateInfo(null);
    setPermissions(null);
  };

  const refreshProfile = async () => {
    if (firebaseUser) {
      await firebaseUser.reload().catch(() => {});
      await loadUserDocs(firebaseUser);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        privateInfo,
        permissions,
        authReady,
        isSecretary,
        isApproved,
        hasPasswordProvider,
        hasGoogleProvider,
        hasPermission,
        loginWithEmail,
        loginWithGoogle,
        registerMember,
        registerServant,
        updatePendingProfile,
        resendVerificationEmail,
        requestPasswordReset,
        setOrChangePassword,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
