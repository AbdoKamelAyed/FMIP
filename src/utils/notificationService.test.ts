import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNotificationPayload } from './notificationService.ts';

test('buildNotificationPayload resolves root base paths, Android vibration, and icons cleanly', () => {
  const payload = buildNotificationPayload(
    {
      title: 'EGX30 Rally Alert',
      body: 'EGX 30 rose +1.42% on heavy volume.',
      tag: 'egx-rally',
      url: '/reports',
    },
    '/',
  );
  assert.equal(payload.title, 'EGX30 Rally Alert');
  assert.equal(payload.options.icon, '/pwa-192x192.png');
  assert.equal(payload.options.badge, '/favicon-32x32.png');
  assert.deepEqual(payload.options.vibrate, [140, 60, 140]);
  assert.equal((payload.options.data as { url: string }).url, '/reports');
  assert.equal(payload.options.renotify, true);
});

test('buildNotificationPayload preserves /FMIP/ subpath for GitHub Pages static deployment', () => {
  const payload = buildNotificationPayload(
    {
      title: 'Wall Street Breaking Wire',
      body: 'Fed holds rates steady.',
      url: '/news',
    },
    '/FMIP/',
  );
  assert.equal(payload.options.icon, '/FMIP/pwa-192x192.png');
  assert.equal(payload.options.badge, '/FMIP/favicon-32x32.png');
  assert.equal((payload.options.data as { url: string }).url, '/FMIP/news');
});
