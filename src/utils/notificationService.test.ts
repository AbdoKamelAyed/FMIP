import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNotificationPayload, loadNotificationPrefs } from './notificationService.ts';

test('buildNotificationPayload resolves root base paths, silent mode, and icons cleanly', () => {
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
  assert.equal(payload.options.silent, true);
  assert.deepEqual(payload.options.vibrate, [140, 60, 140]);
  assert.equal((payload.options.data as { url: string }).url, '/reports');
  assert.equal(payload.options.renotify, true);
});

test('loadNotificationPrefs defaults to sound muted (soundEnabled: false)', () => {
  const prefs = loadNotificationPrefs();
  assert.equal(prefs.soundEnabled, false);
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

test('evaluateMarketTickSurges detects >3% moves and respects cooldown', async () => {
  const { evaluateMarketTickSurges } = await import('./notificationService.ts');
  const cooldownMap = new Map<string, number>();

  const stocks = [
    { symbol: 'COMI.EGX', code: 'COMI', name: 'CIB Egypt', changePercent: 4.25, close: 91.5, currency: 'EGP' },
    { symbol: 'EAST.EGX', code: 'EAST', name: 'Eastern Co', changePercent: -0.85, close: 32.1, currency: 'EGP' },
  ];

  const surge = evaluateMarketTickSurges(stocks, cooldownMap, 3.0, 5000);
  assert.ok(surge);
  assert.equal(surge?.symbol, 'COMI.EGX');
  assert.equal(surge?.isRally, true);
  assert.match(surge?.titleEn || '', /COMI Price Surge \(\+4\.25%\)/);

  // Second immediate run should be null due to cooldown
  const second = evaluateMarketTickSurges(stocks, cooldownMap, 3.0, 5000);
  assert.equal(second, null);
});

