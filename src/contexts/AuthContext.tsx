import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User as FirebaseUser,
  EmailAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  linkWithCredential,
  reauthenticateWithCredential,
  updatePassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import {
  PermissionKey,
  RegistrationRequest,
  UserPermissions,
  UserPrivateInfo,
  UserProfile,
} from '../types/domain';

const BOOTSTRAP_SECRETARY_EMAIL = 'ts199075@gmail.com';

const DEFAULT_SERVANT_PERMS: Omit<UserPermissions, 'uid' | 'updatedAt'> = {
  canCreateMeetings: false,
  canEditMeetings: false,
  canDeleteMeetingContent: false,
  canUploadFiles: false,
  canPublishAnnouncements: false,
  canManageAttendance: false,
  canAccessMemberInfo: false,
  canManageExams: false,
};

export interface RegisterMemberPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  academicYear: string;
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
  notes: string;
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
  hasPermission: (key: PermissionKey) => boolean;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (
    roleIfNew?: 'student' | 'graduate' | 'servant',
    extraData?: { phone?: string; academicYear?: string; birthday?: string; confessionFather?: string }
  ) => Promise<{ isNewPending: boolean }>;
  registerMember: (payload: RegisterMemberPayload) => Promise<void>;
  registerServant: (payload: RegisterServantPayload) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  setOrChangePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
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
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await loadUserDocs(user);
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setPermissions(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserDocs]);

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

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const loginWithGoogle = async (
    roleIfNew: 'student' | 'graduate' | 'servant' = 'student',
    extraData?: { phone?: string; academicYear?: string; birthday?: string; confessionFather?: string }
  ): Promise<{ isNewPending: boolean }> => {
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
      const newProfile: UserProfile = {
        uid: user.uid,
        fullName: user.displayName || 'عضو جديد',
        role: roleIfNew,
        category: roleIfNew,
        status: 'pending',
        academicYear: extraData?.academicYear || '2026',
        photoUrl: user.photoURL || '',
        createdAt: now,
        updatedAt: now,
      };
      const priv: UserPrivateInfo = {
        uid: user.uid,
        email: user.email || '',
        phone: extraData?.phone || '',
        birthday: extraData?.birthday || '',
        confessionFather: extraData?.confessionFather || '',
        updatedAt: now,
      };
      const reqDoc: RegistrationRequest = {
        uid: user.uid,
        fullName: newProfile.fullName,
        email: user.email || '',
        phone: extraData?.phone || '',
        requestedRole: roleIfNew,
        academicYear: extraData?.academicYear || '2026',
        birthday: extraData?.birthday || '',
        confessionFather: extraData?.confessionFather || '',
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
    const cred = await createUserWithEmailAndPassword(auth, payload.email.trim(), payload.password);
    await updateProfile(cred.user, { displayName: payload.fullName.trim() });
    const now = new Date().toISOString();
    const uid = cred.user.uid;

    const newProfile: UserProfile = {
      uid,
      fullName: payload.fullName.trim(),
      role: payload.category,
      category: payload.category,
      status: 'pending',
      academicYear: payload.academicYear,
      createdAt: now,
      updatedAt: now,
    };
    const priv: UserPrivateInfo = {
      uid,
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      birthday: payload.birthday,
      confessionFather: payload.confessionFather.trim(),
      updatedAt: now,
    };
    const reqDoc: RegistrationRequest = {
      uid,
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      requestedRole: payload.category,
      academicYear: payload.academicYear,
      birthday: payload.birthday,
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
    const cred = await createUserWithEmailAndPassword(auth, payload.email.trim(), payload.password);
    await updateProfile(cred.user, { displayName: payload.fullName.trim() });
    const now = new Date().toISOString();
    const uid = cred.user.uid;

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
      serviceNotes: payload.notes.trim(),
      updatedAt: now,
    };
    const reqDoc: RegistrationRequest = {
      uid,
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      requestedRole: 'servant',
      birthday: payload.birthday,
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

  const requestPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );

  const setOrChangePassword = async (newPassword: string, currentPassword?: string) => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('يجب تسجيل الدخول أولاً.');
    }
    const alreadyHasPwd = user.providerData.some((p) => p.providerId === 'password');
    if (alreadyHasPwd) {
      if (currentPassword) {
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
      await loadUserDocs(firebaseUser);
    }
  };

  // Helper to silence unused import warning for DEFAULT_SERVANT_PERMS
  void DEFAULT_SERVANT_PERMS;
  void setDoc;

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
        hasPermission,
        loginWithEmail,
        loginWithGoogle,
        registerMember,
        registerServant,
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
