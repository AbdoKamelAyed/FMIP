import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMarketSchedule,
  COUNTRY_EXCHANGES,
  formatSecondsCountdown,
  getAllMarketSchedules,
  isGlobalCommoditiesMarketOpen,
  mergeLiveQuoteIfMarketOpen,
} from './marketCalendar.ts';

test('EGX and Saudi Tadawul follow Sun-Thu trading days while US/UAE/CN/IN follow Mon-Fri', () => {
  // Saturday Dec 5, 2026 09:00 UTC -> Weekend in all 6 markets
  const sat = new Date('2026-12-05T09:00:00Z');
  const allSat = getAllMarketSchedules(sat);

  assert.equal(allSat.EGX.isOpen, false);
  assert.equal(allSat.EGX.phase, 'WEEKEND');
  assert.equal(allSat.EGX.nextSessionDayName, 'Sunday');
  assert.equal(allSat.SA.nextSessionDayName, 'Sunday');

  // UAE/US/CN/HK/JP/IN/UK next session from Saturday should be Monday
  assert.equal(allSat.US.phase, 'WEEKEND');
  assert.equal(allSat.US.nextSessionDayName, 'Monday');
  assert.equal(allSat.UAE.nextSessionDayName, 'Monday');
  assert.equal(allSat.CN.nextSessionDayName, 'Monday');
  assert.equal(allSat.HK.nextSessionDayName, 'Monday');
  assert.equal(allSat.JP.nextSessionDayName, 'Monday');
  assert.equal(allSat.IN.nextSessionDayName, 'Monday');
  assert.equal(allSat.UK.nextSessionDayName, 'Monday');
});

test('Sunday mid-day shows EGX & SA OPEN while US/UAE/CN/HK/JP/IN/UK remain WEEKEND', () => {
  // Sunday Dec 6, 2026 09:00 UTC = 11:00 Cairo (EET) / 12:00 Riyadh (AST)
  const sun = new Date('2026-12-06T09:00:00Z');
  const scheds = getAllMarketSchedules(sun);

  assert.equal(scheds.EGX.isOpen, true);
  assert.equal(scheds.EGX.phase, 'OPEN');
  assert.equal(scheds.SA.isOpen, true);
  assert.equal(scheds.SA.phase, 'OPEN');
  assert.equal(scheds.US.isOpen, false);
  assert.equal(scheds.US.phase, 'WEEKEND');
  assert.equal(scheds.JP.phase, 'WEEKEND');
  assert.equal(scheds.HK.phase, 'WEEKEND');
  assert.equal(scheds.UK.phase, 'WEEKEND');
});

test('China, Hong Kong, and Tokyo exchanges handle midday lunch breaks accurately', () => {
  // Monday Dec 7, 2026 04:15 UTC = 12:15 HKT / 12:15 CST / 13:15 JST
  const lunch = new Date('2026-12-07T04:15:00Z');
  const cn = computeMarketSchedule('CN', lunch);
  const hk = computeMarketSchedule('HK', lunch);
  const jpAfternoon = computeMarketSchedule('JP', lunch);
  assert.equal(cn.phase, 'LUNCH_BREAK');
  assert.equal(cn.isOpen, false);
  assert.equal(hk.phase, 'LUNCH_BREAK');
  assert.equal(hk.isOpen, false);
  assert.equal(jpAfternoon.phase, 'OPEN');
  assert.equal(jpAfternoon.isOpen, true);

  // Monday Dec 7, 2026 03:00 UTC = 12:00 Asia/Tokyo (TSE Lunch Break 11:30-12:30 JST)
  const tokyoLunch = new Date('2026-12-07T03:00:00Z');
  const jpLunch = computeMarketSchedule('JP', tokyoLunch);
  assert.equal(jpLunch.phase, 'LUNCH_BREAK');
  assert.equal(jpLunch.isOpen, false);

  // Monday Dec 7, 2026 05:30 UTC = 13:30 Asia/Shanghai & HKT
  const afternoon = new Date('2026-12-07T05:30:00Z');
  assert.equal(computeMarketSchedule('CN', afternoon).isOpen, true);
  assert.equal(computeMarketSchedule('HK', afternoon).isOpen, true);

  // Monday Dec 7, 2026 09:00 UTC = 09:00 Europe/London
  assert.equal(computeMarketSchedule('UK', new Date('2026-12-07T09:00:00Z')).isOpen, true);
});

test('Official exchange holiday overrides weekday session as HOLIDAY', () => {
  // Dec 25, 2026 15:00 UTC = 10:00 ET (Friday) -> Christmas Day in US & UK
  const xmas = new Date('2026-12-25T15:00:00Z');
  const us = computeMarketSchedule('US', xmas);
  const uk = computeMarketSchedule('UK', xmas);
  assert.equal(us.isHoliday, true);
  assert.equal(us.isOpen, false);
  assert.equal(us.phase, 'HOLIDAY');
  assert.equal(uk.isHoliday, true);
  assert.equal(uk.phase, 'HOLIDAY');
});

test('formatSecondsCountdown renders HH:MM:SS and multi-day countdowns cleanly', () => {
  assert.equal(formatSecondsCountdown(3665), '01:01:05');
  assert.equal(formatSecondsCountdown(90061), '1d 01h 01m 01s');
});

test('Closed markets strictly freeze prices and every country lists all its exchanges', () => {
  assert.equal(mergeLiveQuoteIfMarketOpen(100.5, 101.2, false), 100.5);
  assert.equal(mergeLiveQuoteIfMarketOpen(100.5, 101.2, true), 101.2);
  assert.equal(isGlobalCommoditiesMarketOpen(new Date('2026-12-05T12:00:00Z')), false); // Saturday
  assert.equal(isGlobalCommoditiesMarketOpen(new Date('2026-12-07T12:00:00Z')), true); // Monday

  assert.deepEqual(COUNTRY_EXCHANGES.EGX.map((e) => e.id), ['EGX', 'NILEX']);
  assert.deepEqual(COUNTRY_EXCHANGES.US.map((e) => e.id), ['NASDAQ', 'NYSE', 'AMEX']);
  assert.deepEqual(COUNTRY_EXCHANGES.SA.map((e) => e.id), ['TADAWUL', 'NOMU']);
  assert.deepEqual(COUNTRY_EXCHANGES.UAE.map((e) => e.id), ['DFM', 'ADX', 'NASDAQDUBAI']);
  assert.deepEqual(COUNTRY_EXCHANGES.CN.map((e) => e.id), ['SSE', 'SZSE']);
  assert.deepEqual(COUNTRY_EXCHANGES.HK.map((e) => e.id), ['HKEX', 'GEM']);
  assert.deepEqual(COUNTRY_EXCHANGES.JP.map((e) => e.id), ['TSE', 'NAG', 'FSE', 'SAP']);
  assert.deepEqual(COUNTRY_EXCHANGES.IN.map((e) => e.id), ['NSE', 'BSE']);
  assert.deepEqual(COUNTRY_EXCHANGES.UK.map((e) => e.id), ['LSE']);
});
