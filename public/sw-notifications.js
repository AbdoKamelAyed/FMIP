/* FMIP Service Worker Notification & Push Handler (Android + Desktop PWA) */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || './';
  let targetUrl;
  try {
    targetUrl = new URL(rawUrl, self.registration.scope).href;
  } catch {
    targetUrl = self.registration.scope;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && client.url !== targetUrl) {
            return client.navigate(targetUrl).catch(() => client);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const scope = (self.registration && self.registration.scope) || '/';
  const title = payload.title || 'FMIP Live Market Update';
  const body =
    payload.body || 'Real-time market quote, breaking wire, or daily session update available.';
  const icon = payload.icon || `${scope}pwa-192x192.png`;
  const badge = payload.badge || `${scope}favicon-32x32.png`;
  const url = payload.url || './';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag: payload.tag || `fmip-push-${Date.now()}`,
      renotify: true,
      vibrate: [140, 60, 140],
      data: { url },
      actions: [{ action: 'open', title: 'Open FMIP' }],
    }),
  );
});

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg) return;
  if (msg.type === 'SKIP_WAITING' && typeof self.skipWaiting === 'function') {
    self.skipWaiting();
    return;
  }
  if (msg.type !== 'FMIP_SHOW_NOTIFICATION' || !msg.payload) return;
  const p = msg.payload;
  const scope = (self.registration && self.registration.scope) || '/';
  event.waitUntil(
    self.registration.showNotification(p.title || 'FMIP Update', {
      body: p.body || '',
      icon: p.icon || `${scope}pwa-192x192.png`,
      badge: p.badge || `${scope}favicon-32x32.png`,
      tag: p.tag || `fmip-msg-${Date.now()}`,
      renotify: true,
      vibrate: [140, 60, 140],
      data: { url: p.url || './' },
    }),
  );
});
