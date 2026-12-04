import test from 'node:test';
import assert from 'node:assert/strict';
import { ProviderManager } from './providerManager.ts';

test('EGX Session Schedule: Friday weekend correctly targets Sunday 10:00 Cairo open', () => {
  const pm = new ProviderManager();
  // Friday Dec 4, 2026 12:00 UTC = 14:00 Cairo (EET, UTC+2)
  const fridayUtc = new Date('2026-12-04T12:00:00Z');
  const sched = pm.computeEgxSessionSchedule(fridayUtc);

  assert.equal(sched.cairoDayName, 'Friday');
  assert.equal(sched.isTradingDay, false);
  assert.equal(sched.phase, 'CLOSED');
  assert.equal(sched.nextSessionDayName, 'Sunday');
  assert.equal(sched.nextSessionDate, '2026-12-06');
  // From Friday 14:00 to Sunday 10:00 = 44 hours = 2640 minutes
  assert.equal(sched.minutesUntilNextOpen, 2640);
});

test('EGX Session Schedule: Sunday pre-open, continuous trading, and closing auction phases', () => {
  const pm = new ProviderManager();

  // Sunday Dec 6, 2026 07:45 UTC = 09:45 Cairo -> PRE_OPEN_AUCTION, opens in 15 mins
  const preOpen = pm.computeEgxSessionSchedule(new Date('2026-12-06T07:45:00Z'));
  assert.equal(preOpen.cairoDayName, 'Sunday');
  assert.equal(preOpen.isTradingDay, true);
  assert.equal(preOpen.phase, 'PRE_OPEN_AUCTION');
  assert.equal(preOpen.nextSessionDate, '2026-12-06');
  assert.equal(preOpen.minutesUntilNextOpen, 15);

  // Sunday Dec 6, 2026 09:30 UTC = 11:30 Cairo -> CONTINUOUS_TRADING
  const continuous = pm.computeEgxSessionSchedule(new Date('2026-12-06T09:30:00Z'));
  assert.equal(continuous.phase, 'CONTINUOUS_TRADING');
  assert.equal(continuous.nextSessionDayName, 'Monday');
  assert.equal(continuous.nextSessionDate, '2026-12-07');

  // Thursday Dec 3, 2026 12:20 UTC = 14:20 Cairo -> CLOSING_AUCTION, next open Sunday Dec 6
  const closing = pm.computeEgxSessionSchedule(new Date('2026-12-03T12:20:00Z'));
  assert.equal(closing.cairoDayName, 'Thursday');
  assert.equal(closing.phase, 'CLOSING_AUCTION');
  assert.equal(closing.nextSessionDayName, 'Sunday');
  assert.equal(closing.nextSessionDate, '2026-12-06');
});

test('ProviderManager: rejects invalid TradingView logo IDs to prevent SSRF or path traversal', async () => {
  const pm = new ProviderManager();
  assert.equal(await pm.fetchTradingViewLogoSvg('../etc/passwd'), null);
  assert.equal(await pm.fetchTradingViewLogoSvg('https://evil.example/logo'), null);
  assert.equal(await pm.fetchTradingViewLogoSvg(''), null);
});
