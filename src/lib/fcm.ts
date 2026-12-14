import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Requests browser notification permission and registers a Firebase Cloud Messaging
 * token into /users/{uid}/private/info when VITE_FIREBASE_VAPID_KEY is configured.
 */
export async function enableWebPushNotifications(
  uid: string,
  email: string
): Promise<{ ok: boolean; message: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, message: 'هذا المتصفح لا يدعم إشعارات الدفع الفورية.' };
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
  if (!vapidKey || !vapidKey.trim()) {
    return {
      ok: false,
      message: 'الإشعارات الفورية داخل صفحة الأسرة مفعلة وتعمل بالفعل.',
    };
  }

  const supported = await isSupported();
  if (!supported) {
    return { ok: false, message: 'إشعارات المتصفح الخارجية غير مدعومة على هذا الجهاز.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, message: 'لم يتم منح صلاحية عرض الإشعارات في المتصفح.' };
  }

  const messaging = getMessaging();
  const registration =
    'serviceWorker' in navigator
      ? await navigator.serviceWorker.register('/firebase-messaging-sw.js')
      : undefined;

  const token = await getToken(messaging, {
    vapidKey: vapidKey.trim(),
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    return { ok: false, message: 'تعذر الحصول على رمز الإشعارات من المتصفح.' };
  }

  await setDoc(
    doc(db, 'users', uid, 'private', 'info'),
    {
      uid,
      email,
      fcmToken: token,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  return { ok: true, message: 'تم تفعيل إشعارات المتصفح الفورية بنجاح.' };
}
