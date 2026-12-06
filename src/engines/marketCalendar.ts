import type {
  EgxSessionPhase,
  EgxSessionSchedule,
  MarketCalendarHoliday,
  MarketPhaseCode,
  MarketRegion,
  MarketScheduleInfo,
  MarketSessionWindow,
} from '../shared/types.ts';

interface WindowDef {
  id: string;
  labelEn: string;
  labelAr: string;
  startMin: number;
  endMin: number;
  phase: MarketPhaseCode;
}

interface ExchangeScheduleConfig {
  region: MarketRegion;
  exchangeName: string;
  timezone: string;
  timezoneShort: string;
  tradingDays: number[]; // 0=Sun..6=Sat
  tradingDaysLabel: string;
  tradingDaysLabelAr: string;
  tradingHoursLabel: string;
  openStartMin: number;
  closeEndMin: number;
  windows: WindowDef[];
  holidays: MarketCalendarHoliday[];
}

const EXCHANGE_CONFIGS: Record<MarketRegion, ExchangeScheduleConfig> = {
  EGX: {
    region: 'EGX',
    exchangeName: 'The Egyptian Exchange (EGX)',
    timezone: 'Africa/Cairo',
    timezoneShort: 'EET',
    tradingDays: [0, 1, 2, 3, 4], // Sun-Thu
    tradingDaysLabel: 'Sun – Thu',
    tradingDaysLabelAr: 'الأحد – الخميس',
    tradingHoursLabel: '10:00 – 14:30 EET',
    openStartMin: 10 * 60,
    closeEndMin: 14 * 60 + 30,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Pre-Open Discovery', labelAr: 'جلسة ما قبل الافتتاح', startMin: 9 * 60 + 30, endMin: 10 * 60, phase: 'PRE_OPEN' },
      { id: 'OPEN', labelEn: 'Continuous Trading', labelAr: 'التداول المستمر', startMin: 10 * 60, endMin: 14 * 60 + 15, phase: 'OPEN' },
      { id: 'CLOSING_AUCTION', labelEn: 'Closing Auction', labelAr: 'مزاد الإغلاق', startMin: 14 * 60 + 15, endMin: 14 * 60 + 30, phase: 'CLOSING_AUCTION' },
      { id: 'POST_CLOSE', labelEn: 'Trading at Last / Settlement', labelAr: 'التسوية وما بعد الإغلاق', startMin: 14 * 60 + 30, endMin: 15 * 60, phase: 'CLOSED' },
    ],
    holidays: [
      { date: '2026-01-01', name: 'Bank Holiday / New Year', nameAr: 'إجازة البنوك / رأس السنة' },
      { date: '2026-01-07', name: 'Coptic Christmas Day', nameAr: 'عيد الميلاد المجيد' },
      { date: '2026-01-25', name: 'Jan 25 Revolution / Police Day', nameAr: 'عيد الشرطة وثورة 25 يناير' },
      { date: '2026-03-20', name: 'Eid al-Fitr Holiday', nameAr: 'إجازة عيد الفطر المبارك' },
      { date: '2026-03-21', name: 'Eid al-Fitr Holiday', nameAr: 'إجازة عيد الفطر المبارك' },
      { date: '2026-04-13', name: 'Sham El Nessim', nameAr: 'شم النسيم' },
      { date: '2026-04-25', name: 'Sinai Liberation Day', nameAr: 'عيد تحرير سيناء' },
      { date: '2026-05-01', name: 'Labor Day', nameAr: 'عيد العمال' },
      { date: '2026-05-26', name: 'Arafat Day (Eid al-Adha)', nameAr: 'وقفة عرفات' },
      { date: '2026-05-27', name: 'Eid al-Adha Holiday', nameAr: 'عيد الأضحى المبارك' },
      { date: '2026-06-16', name: 'Islamic New Year', nameAr: 'رأس السنة الهجرية' },
      { date: '2026-06-30', name: 'June 30 Revolution', nameAr: 'ذكرى ثورة 30 يونيو' },
      { date: '2026-07-23', name: 'July 23 Revolution', nameAr: 'ذكرى ثورة 23 يوليو' },
      { date: '2026-08-26', name: 'Prophet Birthday (Mawlid)', nameAr: 'المولد النبوي الشريف' },
      { date: '2026-10-06', name: 'Armed Forces Day', nameAr: 'عيد القوات المسلحة (6 أكتوبر)' },
      { date: '2027-01-01', name: 'Bank Holiday / New Year', nameAr: 'إجازة البنوك / رأس السنة' },
      { date: '2027-01-07', name: 'Coptic Christmas Day', nameAr: 'عيد الميلاد المجيد' },
      { date: '2027-01-25', name: 'Police Day', nameAr: 'عيد الشرطة' },
      { date: '2027-03-09', name: 'Eid al-Fitr Holiday', nameAr: 'إجازة عيد الفطر' },
    ],
  },
  US: {
    region: 'US',
    exchangeName: 'NYSE & NASDAQ (Wall Street)',
    timezone: 'America/New_York',
    timezoneShort: 'ET',
    tradingDays: [1, 2, 3, 4, 5], // Mon-Fri
    tradingDaysLabel: 'Mon – Fri',
    tradingDaysLabelAr: 'الإثنين – الجمعة',
    tradingHoursLabel: '09:30 – 16:00 ET',
    openStartMin: 9 * 60 + 30,
    closeEndMin: 16 * 60,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Pre-Market Session', labelAr: 'تداولات ما قبل السوق', startMin: 4 * 60, endMin: 9 * 60 + 30, phase: 'PRE_OPEN' },
      { id: 'OPEN', labelEn: 'Regular Cash Session', labelAr: 'الجلسة الرسمية (وول ستريت)', startMin: 9 * 60 + 30, endMin: 16 * 60, phase: 'OPEN' },
      { id: 'POST_CLOSE', labelEn: 'After-Hours Extended', labelAr: 'تداولات ما بعد الإغلاق', startMin: 16 * 60, endMin: 20 * 60, phase: 'CLOSED' },
    ],
    holidays: [
      { date: '2026-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
      { date: '2026-01-19', name: 'Martin Luther King Jr. Day', nameAr: 'يوم مارتن لوثر كينغ' },
      { date: '2026-02-16', name: 'Presidents’ Day', nameAr: 'يوم الرؤساء' },
      { date: '2026-04-03', name: 'Good Friday', nameAr: 'الجمعة العظيمة' },
      { date: '2026-05-25', name: 'Memorial Day', nameAr: 'يوم الذكرى' },
      { date: '2026-06-19', name: 'Juneteenth National Independence Day', nameAr: 'عيد التحرير الوطني' },
      { date: '2026-07-03', name: 'Independence Day (Observed)', nameAr: 'عيد الاستقلال الأمريكي' },
      { date: '2026-09-07', name: 'Labor Day', nameAr: 'عيد العمال الأمريكي' },
      { date: '2026-11-26', name: 'Thanksgiving Day', nameAr: 'عيد الشكر' },
      { date: '2026-12-25', name: 'Christmas Day', nameAr: 'عيد الميلاد' },
      { date: '2027-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
      { date: '2027-01-18', name: 'Martin Luther King Jr. Day', nameAr: 'يوم مارتن لوثر كينغ' },
    ],
  },
  SA: {
    region: 'SA',
    exchangeName: 'Saudi Exchange (Tadawul)',
    timezone: 'Asia/Riyadh',
    timezoneShort: 'AST',
    tradingDays: [0, 1, 2, 3, 4], // Sun-Thu
    tradingDaysLabel: 'Sun – Thu',
    tradingDaysLabelAr: 'الأحد – الخميس',
    tradingHoursLabel: '10:00 – 15:10 AST',
    openStartMin: 10 * 60,
    closeEndMin: 15 * 60 + 10,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Opening Auction', labelAr: 'مزاد الافتتاح', startMin: 9 * 60 + 30, endMin: 10 * 60, phase: 'PRE_OPEN' },
      { id: 'OPEN', labelEn: 'Continuous Trading', labelAr: 'التداول المستمر', startMin: 10 * 60, endMin: 15 * 60, phase: 'OPEN' },
      { id: 'CLOSING_AUCTION', labelEn: 'Closing Auction', labelAr: 'مزاد الإغلاق', startMin: 15 * 60, endMin: 15 * 60 + 10, phase: 'CLOSING_AUCTION' },
      { id: 'POST_CLOSE', labelEn: 'Trade-at-Last', labelAr: 'التداول على سعر الإغلاق', startMin: 15 * 60 + 10, endMin: 15 * 60 + 20, phase: 'CLOSED' },
    ],
    holidays: [
      { date: '2026-02-22', name: 'Saudi Founding Day', nameAr: 'يوم التأسيس السعودي' },
      { date: '2026-03-19', name: 'Eid al-Fitr Holiday', nameAr: 'إجازة عيد الفطر' },
      { date: '2026-03-22', name: 'Eid al-Fitr Holiday', nameAr: 'إجازة عيد الفطر' },
      { date: '2026-05-26', name: 'Eid al-Adha Holiday', nameAr: 'إجازة عيد الأضحى' },
      { date: '2026-05-27', name: 'Eid al-Adha Holiday', nameAr: 'إجازة عيد الأضحى' },
      { date: '2026-09-23', name: 'Saudi National Day', nameAr: 'اليوم الوطني السعودي' },
      { date: '2027-02-22', name: 'Saudi Founding Day', nameAr: 'يوم التأسيس السعودي' },
      { date: '2027-03-09', name: 'Eid al-Fitr Holiday', nameAr: 'إجازة عيد الفطر' },
    ],
  },
  UAE: {
    region: 'UAE',
    exchangeName: 'DFM & ADX (Dubai / Abu Dhabi)',
    timezone: 'Asia/Dubai',
    timezoneShort: 'GST',
    tradingDays: [1, 2, 3, 4, 5], // Mon-Fri
    tradingDaysLabel: 'Mon – Fri',
    tradingDaysLabelAr: 'الإثنين – الجمعة',
    tradingHoursLabel: '10:00 – 15:00 GST',
    openStartMin: 10 * 60,
    closeEndMin: 15 * 60,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Pre-Open Auction', labelAr: 'ما قبل الافتتاح', startMin: 9 * 60 + 30, endMin: 10 * 60, phase: 'PRE_OPEN' },
      { id: 'OPEN', labelEn: 'Continuous Session', labelAr: 'التداول المستمر', startMin: 10 * 60, endMin: 14 * 60 + 45, phase: 'OPEN' },
      { id: 'CLOSING_AUCTION', labelEn: 'Closing Auction', labelAr: 'مزاد الإغلاق', startMin: 14 * 60 + 45, endMin: 15 * 60, phase: 'CLOSING_AUCTION' },
    ],
    holidays: [
      { date: '2026-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
      { date: '2026-03-20', name: 'Eid al-Fitr Holiday', nameAr: 'إجازة عيد الفطر' },
      { date: '2026-05-26', name: 'Arafat Day', nameAr: 'وقفة عرفة' },
      { date: '2026-05-27', name: 'Eid al-Adha', nameAr: 'عيد الأضحى' },
      { date: '2026-06-16', name: 'Islamic New Year', nameAr: 'رأس السنة الهجرية' },
      { date: '2026-12-02', name: 'UAE National Day', nameAr: 'اليوم الوطني الإماراتي' },
      { date: '2026-12-03', name: 'UAE National Day Holiday', nameAr: 'إجازة اليوم الوطني الإماراتي' },
      { date: '2027-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
    ],
  },
  CN: {
    region: 'CN',
    exchangeName: 'SSE & SZSE (Shanghai / Shenzhen)',
    timezone: 'Asia/Shanghai',
    timezoneShort: 'CST',
    tradingDays: [1, 2, 3, 4, 5], // Mon-Fri
    tradingDaysLabel: 'Mon – Fri',
    tradingDaysLabelAr: 'الإثنين – الجمعة',
    tradingHoursLabel: '09:30–11:30 · 13:00–15:00 CST',
    openStartMin: 9 * 60 + 30,
    closeEndMin: 15 * 60,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Call Auction', labelAr: 'مزاد ما قبل الافتتاح', startMin: 9 * 60 + 15, endMin: 9 * 60 + 30, phase: 'PRE_OPEN' },
      { id: 'AM_OPEN', labelEn: 'Morning Session', labelAr: 'الجلسة الصباحية', startMin: 9 * 60 + 30, endMin: 11 * 60 + 30, phase: 'OPEN' },
      { id: 'LUNCH_BREAK', labelEn: 'Midday Break', labelAr: 'استراحة منتصف اليوم', startMin: 11 * 60 + 30, endMin: 13 * 60, phase: 'LUNCH_BREAK' },
      { id: 'PM_OPEN', labelEn: 'Afternoon Session', labelAr: 'الجلسة المسائية', startMin: 13 * 60, endMin: 15 * 60, phase: 'OPEN' },
    ],
    holidays: [
      { date: '2026-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
      { date: '2026-02-17', name: 'Chinese New Year (Spring Festival)', nameAr: 'السنة الصينية الجديدة' },
      { date: '2026-02-18', name: 'Spring Festival Holiday', nameAr: 'إجازة عيد الربيع' },
      { date: '2026-04-06', name: 'Qingming Festival', nameAr: 'مهرجان تشينغ مينغ' },
      { date: '2026-05-01', name: 'Labor Day Holiday', nameAr: 'عيد العمال الصيني' },
      { date: '2026-06-19', name: 'Dragon Boat Festival', nameAr: 'مهرجان قوارب التنين' },
      { date: '2026-09-25', name: 'Mid-Autumn Festival', nameAr: 'مهرجان منتصف الخريف' },
      { date: '2026-10-01', name: 'China National Day (Golden Week)', nameAr: 'العيد الوطني الصيني' },
      { date: '2027-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
      { date: '2027-02-06', name: 'Chinese New Year', nameAr: 'السنة الصينية الجديدة' },
    ],
  },
  HK: {
    region: 'HK',
    exchangeName: 'Hong Kong Exchanges (HKEX)',
    timezone: 'Asia/Hong_Kong',
    timezoneShort: 'HKT',
    tradingDays: [1, 2, 3, 4, 5], // Mon-Fri
    tradingDaysLabel: 'Mon – Fri',
    tradingDaysLabelAr: 'الإثنين – الجمعة',
    tradingHoursLabel: '09:30–12:00 · 13:00–16:00 HKT',
    openStartMin: 9 * 60 + 30,
    closeEndMin: 16 * 60,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Pre-Opening Session', labelAr: 'مزاد ما قبل الافتتاح', startMin: 9 * 60, endMin: 9 * 60 + 30, phase: 'PRE_OPEN' },
      { id: 'AM_OPEN', labelEn: 'Morning Session', labelAr: 'الجلسة الصباحية', startMin: 9 * 60 + 30, endMin: 12 * 60, phase: 'OPEN' },
      { id: 'LUNCH_BREAK', labelEn: 'Midday Lunch Break', labelAr: 'استراحة منتصف اليوم', startMin: 12 * 60, endMin: 13 * 60, phase: 'LUNCH_BREAK' },
      { id: 'PM_OPEN', labelEn: 'Afternoon Session', labelAr: 'الجلسة المسائية', startMin: 13 * 60, endMin: 16 * 60, phase: 'OPEN' },
      { id: 'CLOSING_AUCTION', labelEn: 'Closing Auction (CAS)', labelAr: 'مزاد الإغلاق', startMin: 16 * 60, endMin: 16 * 60 + 10, phase: 'CLOSING_AUCTION' },
    ],
    holidays: [
      { date: '2026-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
      { date: '2026-02-17', name: 'Lunar New Year', nameAr: 'رأس السنة القمرية' },
      { date: '2026-02-18', name: 'Lunar New Year (Day 2)', nameAr: 'إجازة السنة القمرية' },
      { date: '2026-04-03', name: 'Good Friday', nameAr: 'الجمعة العظيمة' },
      { date: '2026-04-06', name: 'Easter Monday & Ching Ming', nameAr: 'عطلة الفصح وتشينغ مينغ' },
      { date: '2026-05-01', name: 'Labour Day', nameAr: 'عيد العمال' },
      { date: '2026-05-25', name: 'Buddha’s Birthday', nameAr: 'إجازة رسمية بهونغ كونغ' },
      { date: '2026-07-01', name: 'HKSAR Establishment Day', nameAr: 'يوم تأسيس هونغ كونغ' },
      { date: '2026-10-01', name: 'National Day', nameAr: 'العيد الوطني' },
      { date: '2026-12-25', name: 'Christmas Day', nameAr: 'عيد الميلاد' },
      { date: '2027-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
    ],
  },
  JP: {
    region: 'JP',
    exchangeName: 'Tokyo Stock Exchange (TSE)',
    timezone: 'Asia/Tokyo',
    timezoneShort: 'JST',
    tradingDays: [1, 2, 3, 4, 5], // Mon-Fri
    tradingDaysLabel: 'Mon – Fri',
    tradingDaysLabelAr: 'الإثنين – الجمعة',
    tradingHoursLabel: '09:00–11:30 · 12:30–15:30 JST',
    openStartMin: 9 * 60,
    closeEndMin: 15 * 60 + 30,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Morning Itayose Auction', labelAr: 'مزاد الافتتاح الصباحي', startMin: 8 * 60, endMin: 9 * 60, phase: 'PRE_OPEN' },
      { id: 'AM_OPEN', labelEn: 'Morning Session (Zenba)', labelAr: 'الجلسة الصباحية (زينبا)', startMin: 9 * 60, endMin: 11 * 60 + 30, phase: 'OPEN' },
      { id: 'LUNCH_BREAK', labelEn: 'Midday Lunch Break', labelAr: 'استراحة الغداء (طوكيو)', startMin: 11 * 60 + 30, endMin: 12 * 60 + 30, phase: 'LUNCH_BREAK' },
      { id: 'PM_OPEN', labelEn: 'Afternoon Session (Goba)', labelAr: 'الجلسة المسائية (غوبا)', startMin: 12 * 60 + 30, endMin: 15 * 60 + 25, phase: 'OPEN' },
      { id: 'CLOSING_AUCTION', labelEn: 'Closing Auction (5-Min)', labelAr: 'مزاد الإغلاق (5 دقائق)', startMin: 15 * 60 + 25, endMin: 15 * 60 + 30, phase: 'CLOSING_AUCTION' },
    ],
    holidays: [
      { date: '2026-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
      { date: '2026-01-02', name: 'Market Holiday', nameAr: 'إجازة البورصة اليابانية' },
      { date: '2026-01-12', name: 'Coming of Age Day', nameAr: 'يوم البلوغ الياباني' },
      { date: '2026-02-11', name: 'National Foundation Day', nameAr: 'يوم تأسيس اليابان' },
      { date: '2026-02-23', name: 'Emperor’s Birthday', nameAr: 'عيد ميلاد الإمبراطور' },
      { date: '2026-03-20', name: 'Vernal Equinox Day', nameAr: 'يوم الاعتدال الربيعي' },
      { date: '2026-04-29', name: 'Showa Day (Golden Week)', nameAr: 'يوم شوا (الأسبوع الذهبي)' },
      { date: '2026-05-04', name: 'Greenery Day', nameAr: 'يوم الخضرة' },
      { date: '2026-05-05', name: 'Children’s Day', nameAr: 'يوم الطفل الياباني' },
      { date: '2026-07-20', name: 'Marine Day', nameAr: 'يوم البحر' },
      { date: '2026-09-21', name: 'Respect for the Aged Day', nameAr: 'يوم احترام المسنين' },
      { date: '2026-11-03', name: 'Culture Day', nameAr: 'يوم الثقافة' },
      { date: '2026-11-23', name: 'Labor Thanksgiving Day', nameAr: 'عيد شكر العمال' },
      { date: '2026-12-31', name: 'Exchange Holiday', nameAr: 'عطلة نهاية العام بطوكيو' },
      { date: '2027-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
    ],
  },
  IN: {
    region: 'IN',
    exchangeName: 'NSE & BSE (Mumbai)',
    timezone: 'Asia/Kolkata',
    timezoneShort: 'IST',
    tradingDays: [1, 2, 3, 4, 5], // Mon-Fri
    tradingDaysLabel: 'Mon – Fri',
    tradingDaysLabelAr: 'الإثنين – الجمعة',
    tradingHoursLabel: '09:15 – 15:30 IST',
    openStartMin: 9 * 60 + 15,
    closeEndMin: 15 * 60 + 30,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Pre-Open Order Entry', labelAr: 'ما قبل الافتتاح', startMin: 9 * 60, endMin: 9 * 60 + 15, phase: 'PRE_OPEN' },
      { id: 'OPEN', labelEn: 'Continuous Equity Trading', labelAr: 'التداول المستمر', startMin: 9 * 60 + 15, endMin: 15 * 60 + 30, phase: 'OPEN' },
      { id: 'POST_CLOSE', labelEn: 'Closing Session', labelAr: 'جلسة ما بعد الإغلاق', startMin: 15 * 60 + 40, endMin: 16 * 60, phase: 'CLOSED' },
    ],
    holidays: [
      { date: '2026-01-26', name: 'Republic Day', nameAr: 'يوم الجمهورية الهندي' },
      { date: '2026-03-03', name: 'Holi Festival', nameAr: 'مهرجان هولي' },
      { date: '2026-03-31', name: 'Ram Navami / Eid', nameAr: 'إجازة رسمية بالبورصة الهندية' },
      { date: '2026-04-03', name: 'Good Friday', nameAr: 'الجمعة العظيمة' },
      { date: '2026-05-01', name: 'Maharashtra Day', nameAr: 'يوم ماهاراشترا' },
      { date: '2026-08-15', name: 'Independence Day', nameAr: 'عيد الاستقلال الهندي' },
      { date: '2026-10-02', name: 'Mahatma Gandhi Jayanti', nameAr: 'ذكرى غاندي' },
      { date: '2026-11-08', name: 'Diwali (Laxmi Pujan)', nameAr: 'عيد ديوالي' },
      { date: '2026-12-25', name: 'Christmas Day', nameAr: 'عيد الميلاد' },
      { date: '2027-01-26', name: 'Republic Day', nameAr: 'يوم الجمهورية' },
    ],
  },
  UK: {
    region: 'UK',
    exchangeName: 'London Stock Exchange (LSE)',
    timezone: 'Europe/London',
    timezoneShort: 'LON',
    tradingDays: [1, 2, 3, 4, 5], // Mon-Fri
    tradingDaysLabel: 'Mon – Fri',
    tradingDaysLabelAr: 'الإثنين – الجمعة',
    tradingHoursLabel: '08:00 – 16:30 LON',
    openStartMin: 8 * 60,
    closeEndMin: 16 * 60 + 30,
    windows: [
      { id: 'PRE_OPEN', labelEn: 'Opening Auction Call', labelAr: 'مزاد افتتاح لندن', startMin: 7 * 60 + 50, endMin: 8 * 60, phase: 'PRE_OPEN' },
      { id: 'OPEN', labelEn: 'Continuous SETS Trading', labelAr: 'التداول المستمر (SETS)', startMin: 8 * 60, endMin: 16 * 60 + 30, phase: 'OPEN' },
      { id: 'CLOSING_AUCTION', labelEn: 'Closing Auction Call', labelAr: 'مزاد إغلاق لندن', startMin: 16 * 60 + 30, endMin: 16 * 60 + 35, phase: 'CLOSING_AUCTION' },
    ],
    holidays: [
      { date: '2026-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
      { date: '2026-04-03', name: 'Good Friday', nameAr: 'الجمعة العظيمة' },
      { date: '2026-04-06', name: 'Easter Monday', nameAr: 'إثنين الفصح' },
      { date: '2026-05-04', name: 'Early May Bank Holiday', nameAr: 'عطلة مايو المصرفية' },
      { date: '2026-05-25', name: 'Spring Bank Holiday', nameAr: 'عطلة الربيع المصرفية' },
      { date: '2026-08-31', name: 'Summer Bank Holiday', nameAr: 'عطلة الصيف المصرفية' },
      { date: '2026-12-25', name: 'Christmas Day', nameAr: 'عيد الميلاد' },
      { date: '2026-12-28', name: 'Boxing Day (Observed)', nameAr: 'إجازة البوكسينغ داي' },
      { date: '2027-01-01', name: 'New Year’s Day', nameAr: 'رأس السنة الميلادية' },
    ],
  },
};

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function getLocalParts(now: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const hourRaw = Number(get('hour'));
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  const weekdayShort = get('weekday').slice(0, 3);
  const weekday = WEEKDAY_MAP[weekdayShort] ?? now.getUTCDay();

  const localDateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const localTimeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday,
    localDayName: WEEKDAY_NAMES[weekday] ?? 'Unknown',
    localDateStr,
    localTimeStr,
    totalMinutes: hour * 60 + minute,
    totalSeconds: hour * 3600 + minute * 60 + second,
  };
}

function minToHhMm(totalMins: number): string {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function addDaysToYmd(ymd: string, deltaDays: number): { dateStr: string; weekday: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return {
    dateStr: `${yy}-${mm}-${dd}`,
    weekday: utc.getUTCDay(),
  };
}

export function formatSecondsCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeMarketSchedule(region: MarketRegion, now = new Date()): MarketScheduleInfo {
  const cfg = EXCHANGE_CONFIGS[region] ?? EXCHANGE_CONFIGS.EGX;
  const local = getLocalParts(now, cfg.timezone);
  const holidayMap = new Map(cfg.holidays.map((h) => [h.date, h]));
  const todayHoliday = holidayMap.get(local.localDateStr) ?? null;
  const isWeekdayTrading = cfg.tradingDays.includes(local.weekday);
  const isTradingDay = isWeekdayTrading && !todayHoliday;

  let phase: MarketPhaseCode = 'CLOSED';
  let isOpen = false;
  let activeWindowEndSec = 0;

  if (!isWeekdayTrading) {
    phase = 'WEEKEND';
  } else if (todayHoliday) {
    phase = 'HOLIDAY';
  } else {
    for (const w of cfg.windows) {
      if (local.totalMinutes >= w.startMin && local.totalMinutes < w.endMin) {
        phase = w.phase;
        isOpen = w.phase === 'OPEN' || w.phase === 'CLOSING_AUCTION';
        activeWindowEndSec = w.endMin * 60;
        break;
      }
    }
  }

  // Compute windows status
  const windows: MarketSessionWindow[] = cfg.windows.map((w) => {
    let status: MarketSessionWindow['status'] = 'CLOSED';
    if (!isTradingDay) {
      status = 'CLOSED';
    } else if (local.totalMinutes >= w.endMin) {
      status = 'COMPLETED';
    } else if (local.totalMinutes >= w.startMin && local.totalMinutes < w.endMin) {
      status = 'ACTIVE';
    } else {
      status = 'UPCOMING';
    }
    return {
      id: w.id,
      labelEn: w.labelEn,
      labelAr: w.labelAr,
      startLocal: minToHhMm(w.startMin),
      endLocal: minToHhMm(w.endMin),
      status,
    };
  });

  // Compute next trading session day (start searching from today if before openStartMin, else tomorrow)
  let nextOffset = isTradingDay && local.totalSeconds < cfg.openStartMin * 60 ? 0 : 1;
  let nextDateInfo = addDaysToYmd(local.localDateStr, nextOffset);
  for (let guard = 0; guard < 14; guard++) {
    const validDay =
      cfg.tradingDays.includes(nextDateInfo.weekday) && !holidayMap.has(nextDateInfo.dateStr);
    if (validDay) break;
    nextOffset++;
    nextDateInfo = addDaysToYmd(local.localDateStr, nextOffset);
  }

  let countdownSeconds = 0;
  let nextEventLabelEn = '';
  let nextEventLabelAr = '';

  if (isOpen) {
    const closeSec = cfg.closeEndMin * 60;
    countdownSeconds = Math.max(0, closeSec - local.totalSeconds);
    if (phase === 'LUNCH_BREAK') {
      countdownSeconds = Math.max(0, activeWindowEndSec - local.totalSeconds);
      nextEventLabelEn = `Afternoon session resumes in ${formatSecondsCountdown(countdownSeconds)}`;
      nextEventLabelAr = `تستأنف الجلسة المسائية خلال ${formatSecondsCountdown(countdownSeconds)}`;
    } else {
      nextEventLabelEn = `Closes in ${formatSecondsCountdown(countdownSeconds)}`;
      nextEventLabelAr = `يغلق السوق خلال ${formatSecondsCountdown(countdownSeconds)}`;
    }
  } else if (phase === 'LUNCH_BREAK') {
    countdownSeconds = Math.max(0, activeWindowEndSec - local.totalSeconds);
    nextEventLabelEn = `Afternoon resumes in ${formatSecondsCountdown(countdownSeconds)}`;
    nextEventLabelAr = `تستأنف الجلسة خلال ${formatSecondsCountdown(countdownSeconds)}`;
  } else {
    countdownSeconds = Math.max(
      0,
      nextOffset * 86400 + cfg.openStartMin * 60 - local.totalSeconds,
    );
    const nextDayShort = WEEKDAY_NAMES[nextDateInfo.weekday]?.slice(0, 3) ?? '';
    nextEventLabelEn = `Opens ${nextDayShort} in ${formatSecondsCountdown(countdownSeconds)}`;
    nextEventLabelAr = `يفتح ${nextDateInfo.dateStr} خلال ${formatSecondsCountdown(countdownSeconds)}`;
  }

  const statusLabels: Record<MarketPhaseCode, { en: string; ar: string }> = {
    OPEN: { en: 'MARKET OPEN', ar: 'السوق مفتوح' },
    CLOSING_AUCTION: { en: 'CLOSING AUCTION', ar: 'مزاد الإغلاق' },
    PRE_OPEN: { en: 'PRE-OPEN AUCTION', ar: 'ما قبل الافتتاح' },
    LUNCH_BREAK: { en: 'MIDDAY BREAK', ar: 'استراحة منتصف اليوم' },
    CLOSED: { en: 'MARKET CLOSED', ar: 'السوق مغلق' },
    WEEKEND: { en: 'WEEKEND CLOSED', ar: 'عطلة نهاية الأسبوع' },
    HOLIDAY: { en: 'EXCHANGE HOLIDAY', ar: 'عطلة رسمية' },
  };

  let sessionProgressPct = 0;
  if (isTradingDay) {
    const span = Math.max(1, cfg.closeEndMin - cfg.openStartMin);
    if (local.totalMinutes >= cfg.closeEndMin) sessionProgressPct = 100;
    else if (local.totalMinutes > cfg.openStartMin) {
      sessionProgressPct = Math.round(((local.totalMinutes - cfg.openStartMin) / span) * 100);
    }
  }

  const upcomingHolidays = cfg.holidays
    .filter((h) => h.date >= local.localDateStr)
    .slice(0, 6);

  return {
    region: cfg.region,
    exchangeName: cfg.exchangeName,
    timezone: cfg.timezone,
    timezoneShort: cfg.timezoneShort,
    localTimeStr: local.localTimeStr,
    localDateStr: local.localDateStr,
    localDayName: local.localDayName,
    tradingDaysLabel: cfg.tradingDaysLabel,
    tradingDaysLabelAr: cfg.tradingDaysLabelAr,
    tradingHoursLabel: cfg.tradingHoursLabel,
    isTradingDay,
    isHoliday: Boolean(todayHoliday),
    holidayName: todayHoliday?.name ?? null,
    isOpen,
    phase,
    statusLabelEn: statusLabels[phase].en,
    statusLabelAr: statusLabels[phase].ar,
    nextEventLabelEn,
    nextEventLabelAr,
    countdownSeconds,
    nextSessionDate: nextDateInfo.dateStr,
    nextSessionDayName: WEEKDAY_NAMES[nextDateInfo.weekday] ?? 'Monday',
    sessionProgressPct,
    windows,
    upcomingHolidays,
  };
}

export function getAllMarketSchedules(now = new Date()): Record<MarketRegion, MarketScheduleInfo> {
  return {
    EGX: computeMarketSchedule('EGX', now),
    US: computeMarketSchedule('US', now),
    SA: computeMarketSchedule('SA', now),
    UAE: computeMarketSchedule('UAE', now),
    CN: computeMarketSchedule('CN', now),
    HK: computeMarketSchedule('HK', now),
    JP: computeMarketSchedule('JP', now),
    IN: computeMarketSchedule('IN', now),
    UK: computeMarketSchedule('UK', now),
  };
}

export const COUNTRY_EXCHANGES: Record<
  MarketRegion,
  { id: string; name: string; nameAr: string; description: string }[]
> = {
  EGX: [
    { id: 'EGX', name: 'EGX Main Market', nameAr: 'السوق الرئيسي (EGX)', description: 'EGX30, EGX70 EWI & Shariah Main Board' },
    { id: 'NILEX', name: 'NileX SMEs Market', nameAr: 'بورصة النيل للمشروعات الصغيرة', description: 'Small & Medium Growth Enterprises' },
  ],
  US: [
    { id: 'NASDAQ', name: 'NASDAQ Global Select', nameAr: 'بورصة ناسداك (NASDAQ)', description: 'NASDAQ 100, US Tech, AI Chips & Biotech' },
    { id: 'NYSE', name: 'New York Stock Exchange', nameAr: 'بورصة نيويورك (NYSE)', description: 'S&P 500 & Blue-Chip Industrials/Financials' },
    { id: 'AMEX', name: 'NYSE American (AMEX)', nameAr: 'بورصة أمريكان (AMEX)', description: 'Mid/Small-Cap Equities & Specialized ETFs' },
  ],
  SA: [
    { id: 'TADAWUL', name: 'Tadawul Main Market (TASI)', nameAr: 'السوق الرئيسية (تداول)', description: 'Primary Saudi Equities, Energy, Banks & REITs' },
    { id: 'NOMU', name: 'Nomu Parallel Market', nameAr: 'السوق الموازية (نمو)', description: 'Qualified Growth & Emerging Saudi Listings' },
  ],
  UAE: [
    { id: 'DFM', name: 'Dubai Financial Market', nameAr: 'سوق دبي المالي (DFM)', description: 'Dubai Banking, Real Estate & Transport Leaders' },
    { id: 'ADX', name: 'Abu Dhabi Securities Exchange', nameAr: 'سوق أبوظبي للأوراق المالية', description: 'Abu Dhabi Energy, Sovereign Holdings & Banks' },
    { id: 'NASDAQDUBAI', name: 'Nasdaq Dubai', nameAr: 'ناسداك دبي', description: 'DIFC International Equities & Sukuk' },
  ],
  CN: [
    { id: 'SSE', name: 'Shanghai Stock Exchange', nameAr: 'بورصة شنغهاي (SSE)', description: 'A-Shares, CSI 300 & ±20% STAR Tech Market' },
    { id: 'SZSE', name: 'Shenzhen Stock Exchange', nameAr: 'بورصة شينزن (SZSE)', description: 'ChiNext Innovation, EV & Advanced Manufacturing' },
  ],
  HK: [
    { id: 'HKEX', name: 'HKEX Main Board', nameAr: 'بورصة هونغ كونغ الرئيسية (HKEX)', description: 'Hang Seng Index, China Tech & Global Financials' },
    { id: 'GEM', name: 'HKEX GEM Growth Board', nameAr: 'سوق النمو (GEM)', description: 'Emerging Hong Kong & Asian Growth Equities' },
  ],
  JP: [
    { id: 'TSE', name: 'Tokyo Stock Exchange (TSE)', nameAr: 'بورصة طوكيو للأوراق المالية (TSE)', description: 'Prime, Standard & Growth — Nikkei 225 & TOPIX' },
    { id: 'NAG', name: 'Nagoya Stock Exchange', nameAr: 'بورصة ناغويا (NSE)', description: 'Chubu Auto Supply Chain & Industrial Makers' },
    { id: 'FSE', name: 'Fukuoka Stock Exchange', nameAr: 'بورصة فوكوكا (FSE)', description: 'Kyushu Regional Corporates & Q-Board' },
    { id: 'SAP', name: 'Sapporo Securities Exchange', nameAr: 'بورصة سابورو (SAP)', description: 'Hokkaido Equities & Ambitious Growth' },
  ],
  IN: [
    { id: 'NSE', name: 'National Stock Exchange of India', nameAr: 'البورصة الوطنية الهندية (NSE)', description: 'Nifty 50, Bank Nifty & National Liquid Stocks' },
    { id: 'BSE', name: 'Bombay Stock Exchange (BSE)', nameAr: 'بورصة بومباي (BSE)', description: 'Sensex Constituents & Broad Indian Equities' },
  ],
  UK: [
    { id: 'LSE', name: 'London Stock Exchange (Main & AIM)', nameAr: 'بورصة لندن (LSE)', description: 'FTSE 100 Multinationals, Mining, Energy & AIM' },
  ],
};

/**
 * Global CME/COMEX Futures & Interbank FX spot markets trade continuously
 * from Sunday 23:00 UTC through Friday 22:00 UTC, and freeze strictly on weekends.
 */
export function isGlobalCommoditiesMarketOpen(now = new Date()): boolean {
  const day = now.getUTCDay(); // 0=Sun..6=Sat
  const hour = now.getUTCHours();
  if (day === 6) return false; // Saturday UTC: always closed
  if (day === 0) return hour >= 23; // Sunday UTC: opens at 23:00 UTC
  if (day === 5) return hour < 22; // Friday UTC: closes at 22:00 UTC
  return true; // Mon-Thu UTC: open 24h
}

/**
 * Ensures equity & index prices remain strictly frozen at their last official
 * closing value whenever an exchange is closed (WEEKEND / HOLIDAY / CLOSED / LUNCH_BREAK).
 */
export function mergeLiveQuoteIfMarketOpen<T>(previous: T, incoming: T, isMarketOpen: boolean): T {
  return isMarketOpen ? incoming : previous;
}

export function computeEgxSessionSchedule(now = new Date()): EgxSessionSchedule {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const year = Number(getPart('year'));
  const month = Number(getPart('month'));
  const day = Number(getPart('day'));
  const weekdayName = getPart('weekday');
  const hour = Number(getPart('hour')) % 24;
  const minute = Number(getPart('minute'));

  const dayIndexMap: Record<string, number> = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
  };
  const dow = dayIndexMap[weekdayName] ?? 0;
  const minsOfDay = hour * 60 + minute;
  const isTradingDay = dow >= 0 && dow <= 4; // Sun-Thu on EGX

  let phase: EgxSessionPhase = 'CLOSED';
  if (isTradingDay) {
    if (minsOfDay >= 570 && minsOfDay < 600) phase = 'PRE_OPEN_AUCTION';
    else if (minsOfDay >= 600 && minsOfDay < 855) phase = 'CONTINUOUS_TRADING';
    else if (minsOfDay >= 855 && minsOfDay <= 870) phase = 'CLOSING_AUCTION';
  }

  let daysOffset = 0;
  if (!isTradingDay || minsOfDay >= 600) {
    daysOffset = 1;
    while ((dow + daysOffset) % 7 > 4) {
      daysOffset++;
    }
  }

  const nextCairoDateUtc = new Date(Date.UTC(year, month - 1, day + daysOffset));
  const nextSessionDate = nextCairoDateUtc.toISOString().slice(0, 10);
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const nextSessionDayName = dayNames[(dow + daysOffset) % 7];

  const minutesUntilNextOpen =
    daysOffset === 0
      ? Math.max(0, 600 - minsOfDay)
      : daysOffset * 1440 + (600 - minsOfDay);

  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    cairoNowIso: `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+02:00`,
    cairoDisplayTime: `${pad(hour)}:${pad(minute)} Cairo (EET)`,
    cairoDayName: weekdayName,
    phase,
    isTradingDay,
    nextSessionDate,
    nextSessionDayName,
    preOpenTimeCairo: '09:30 Cairo (EET)',
    marketOpenTimeCairo: '10:00 Cairo (EET)',
    marketCloseTimeCairo: '14:30 Cairo (EET)',
    minutesUntilNextOpen,
  };
}

