/* eslint-disable no-undef */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'أسرة الجامعة', body: event.data.text() } };
  }
  const title = payload?.notification?.title || 'أسرة الجامعة';
  const body = payload?.notification?.body || '';
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      dir: 'rtl',
      lang: 'ar',
    })
  );
});
