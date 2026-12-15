import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Requests browser notification permission so both local midnight birthday alerts
 * and Firebase Cloud Messaging (when VITE_FIREBASE_VAPID_KEY is configured) work.
 */
export async function enableWebPushNotifications(
  uid: string,
  email: string
): Promise<{ ok: boolean; message: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, message: 'هذا المتصفح لا يدعم إشعارات الدفع الفورية.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, message: 'لم يتم منح صلاحية عرض الإشعارات في المتصفح.' };
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
  if (!vapidKey || !vapidKey.trim()) {
    return {
      ok: true,
      message: 'تم تفعيل إشعارات المتصفح والتنبيهات التلقائية بنجاح.',
    };
  }

  const supported = await isSupported();
  if (!supported) {
    return {
      ok: true,
      message: 'تم تفعيل إشعارات المتصفح الأساسية، وإشعارات الصفحة تعمل بنجاح.',
    };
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
    return {
      ok: true,
      message: 'تم تفعيل إشعارات المتصفح الفورية بنجاح.',
    };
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

/**
 * Shows a native browser/PWA notification when permission is already granted.
 */
export function showBrowserBirthdayNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => {
        if (typeof reg.showNotification === 'function') {
          return reg.showNotification(title, {
            body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
          });
        }
        new Notification(title, { body, icon: '/pwa-192x192.png' });
        return undefined;
      })
      .catch(() => {
        try {
          new Notification(title, { body, icon: '/pwa-192x192.png' });
        } catch {
          // ignore
        }
      });
  } else {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png' });
    } catch {
      // ignore
    }
  }
}
