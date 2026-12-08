export interface VersionRelease {
  version: string;
  codename: string;
  releaseDate: string;
  isLatest: boolean;
  status: 'LIVE_PRODUCTION' | 'STABLE' | 'ARCHIVED';
  summaryEn: string;
  summaryAr: string;
  highlightsEn: string[];
  highlightsAr: string[];
  tags: string[];
}

export const VERSION_RELEASES: VersionRelease[] = [
  {
    version: 'v2.6.0',
    codename: 'Universal 10-Currency Engine, Tajawal UI, Secure Admin, Post-Close Reports & Electron/APK',
    releaseDate: '2026-12-08',
    isLatest: true,
    status: 'LIVE_PRODUCTION',
    summaryEn:
      'Major platform expansion introducing universal 10-currency display conversion across all stocks, metals, oils, and calculators; global Tajawal typography and natural Arabic localization; verified Firebase profiles and session telemetry; server-hardened Admin Workspace; full post-market EN/AR closing reports; interactive guided tour; and turnkey Electron Desktop & Android APK release configurations.',
    summaryAr:
      'تحديث رئيسي يقدّم التحويل الفوري الشامل عبر 10 عملات عالمية لجميع الشركات والسلع والحاسبات، تطبيق خط Tajawal وتحسين التعريب والمسميات، حسابات المستخدمين وتتبع الجلسات عبر Firebase، لوحة إدارة محمية بتحقق مشفر، تقارير إغلاق السوق باللغتين العربية والإنجليزية شاملة جميع الأسهم والمعادن والنفط والأخبار، دليل تفاعلي قابل للتخطي، وتجهيز إصدارات سطح المكتب Electron وتطبيق أندرويد APK.',
    highlightsEn: [
      'Universal 10-Currency Engine: Price any company, metal, oil, portfolio, calculator, or closing report in EGP, USD, SAR, AED, EUR, GBP, JPY, CNY, INR, or HKD.',
      'Global Tajawal Typography & Refined Arabic Copy: Unified font styling across desktop, mobile, charts, and exported reports with natural Arabic terminology.',
      'Verified Accounts, Profiles & Usage Tracking: Email/Password + Google registration, custom investor profiles, and live Firestore session analytics.',
      'Hardened Admin Workspace & Site Settings: Server-side scrypt passcode verification, verified Firebase Admin governance, real server telemetry, and live maintenance/banner controls.',
      'Post-Market Closing Reports (Standalone EN & AR): Complete all-stocks tables, live metals & oils, sector flows, and region-isolated news downloadable as standalone LTR English and RTL Arabic reports.',
      'Electron Desktop & Android APK Release Packaging: Ready desktop wrapper (electron/main.cjs), Capacitor & Bubblewrap TWA APK configurations, plus interactive onboarding & updates guider.',
    ],
    highlightsAr: [
      'تحويل العملات الشامل (10 عملات): عرض أسعار أي شركة أو معدن أو نفط أو محفظة أو حاسبة بالجنيه أو الدولار أو الريال أو الدرهم أو اليورو أو الإسترليني أو الين أو اليوان أو الروبية أو دولار هونغ كونغ.',
      'تطبيق خط Tajawal وتحسين التعريب والمسميات: توحيد الخط في كافة الشاشات والرسوم البيانية والتقارير مع صياغة عربية واضحة وسهلة الاستخدام.',
      'حسابات المستخدمين وتتبع الجلسات: إنشاء حساب بالبريد الإلكتروني أو جوجل مع ملف شخصي متكامل ومزامنة الجلسات في Firebase.',
      'لوحة الإدارة المحمية وإعدادات الموقع: تحقق مشفر من الخادم، صلاحيات المشرف عبر Firebase، إحصائيات تشغيل حية، والتحكم في وضع الصيانة والدليل التفاعلي.',
      'تقارير ما بعد إغلاق السوق (إنجليزي وعربي مستقلان): تشمل جميع أسهم السوق بدون حد أقصى والمعادن والنفط وأخبار السوق الحصرية وجاهزة للتنزيل والطباعة.',
      'إصدارات سطح المكتب Electron والأندرويد APK: تجهيز ملفات تشغيل الحاسوب (Electron) وحزم بناء تطبيق أندرويد (Capacitor / TWA) مع جولة إرشادية تفاعلية قابلة للتخطي.',
    ],
    tags: ['10 Currencies', 'Tajawal Font', 'Admin Workspace', 'Post-Close Reports', 'Electron Desktop', 'Android APK', 'v2.6'],
  },
  {
    version: 'v2.5.0',
    codename: 'AAOIFI Shariah Engine, Merged Global Terminal & Automated Daily Reports',
    releaseDate: '2026-12-07',
    isLatest: false,
    status: 'STABLE',
    summaryEn:
      'Complete platform upgrade introducing the AAOIFI Shariah Standard No. 21 screening & dividend purification engine, crisp FMIP brand icons & global company logos, instant 3s stock/chart ticks, instant RSS news with full sort & multi-facet filtering, merged 9-market watchlists, live-recomputed sectors, and automated ECharts daily reports for every market.',
    summaryAr:
      'تحديث شامل للمنصة يضيف محرك التوافق الشرعي وفق معايير أيوفي (AAOIFI رقم 21) وحاسبة تطهير التوزيعات، شعار التطبيق الجديد وشعارات الشركات العالمية، تحديثات لحظية أسرع للأسهم والرسوم والأخبار مع الفرز والفلترة المتقدمة، قوائم متابعة مدمجة للأسواق التسعة، قطاعات محدثة لحظياً، وتقارير يومية آلية بالرسوم البيانية لكل سوق.',
    highlightsEn: [
      'AAOIFI Shariah Standard No. 21 Engine: Qualitative business-activity exclusions (including Islamic Bank approval) + Debt (<30%), Interest Cash (<30%), Impermissible Revenue (<5%), Illiquid Assets (>=33%) screening and Dividend Purification calculator across all 9 global markets.',
      'Merged 9-Market Watchlists & Global Search: Track EGX, US, Tadawul, UAE, China, Hong Kong, Tokyo, India, and London equities together in one live multi-currency table.',
      'Instant News Stream with Sort & Faceted Filters: Faster live RSS/GDELT refresh with sorting (Newest, Oldest, Bullish, Bearish, Symbols, Regulatory) plus Sector, Ticker, Source Type, Sentiment, and Time-Window filters.',
      'Live Sector Lists & Global Matrix: Real-time recalculation of weighted 1D% performance, turnover, and advancers/decliners directly from WebSocket stock ticks across all 9 countries.',
      'Automated Daily Reports for Every Market: Interactive ECharts breadth donuts, sector dispersion bars, and top-liquidity charts exported cleanly as CSV, JSON, HTML, or Print/PDF.',
      'Instant 3s Live Equity & Candlestick Sync + New App Icon & Multi-Market Company Logos.',
    ],
    highlightsAr: [
      'محرك التوافق الشرعي (AAOIFI المعيار 21): فحص النشاط التجاري (مع اعتماد البنوك الإسلامية) ونسب الديون (<30%) والنقدية الفائضية (<30%) والإيرادات غير المتوافقة (<5%) والأصول غير السائلة (>=33%) وحاسبة التطهير للأسواق التسعة.',
      'قوائم متابعة مدمجة لـ 9 أسواق عالمية: متابعة أسهم مصر وأمريكا والسعودية والإمارات والصين وهونغ كونغ وطوكيو والهند ولندن في جدول واحد مباشر.',
      'أخبار فورية مع فرز وفلترة متقدمة: تحديث أسرع مع الترتيب حسب الأحدث والأكثر إيجابية/سلبية والأكثر ذكراً للأسهم وفلترة حسب القطاع والسهم والزمن والمصدر.',
      'قوائم قطاعات محدثة لحظياً ومصفوفة الأسواق التسعة: إعادة احتساب فورية لأداء القطاعات والسيولة ونسبة الصعود والهبوط من التدفق اللحظي للأسهم.',
      'تقارير يومية آلية لكل سوق مالي: رسوم بيانية تفاعلية ECharts لاتساع السوق وأداء القطاعات وأعلى الأسهم سيولة مع تصدير CSV وJSON وHTML وPDF.',
      'تحديث أسرع للأسهم والشارت كل 3 ثوانٍ مع شعار FMIP الجديد وشعارات كافة الشركات.',
    ],
    tags: ['AAOIFI Shariah', 'Merged Watchlist', '9-Market Reports', 'Live Sectors', 'Instant News Filter', 'v2.5'],
  },
  {
    version: 'v2.4.0',
    codename: 'Wall Street & Multi-Feed Intelligence',
    releaseDate: '2026-12-05',
    isLatest: false,
    status: 'STABLE',
    summaryEn: 'Dedicated Wall Street (NYSE & NASDAQ) hub, 30+ multi-source regulatory/local news engine per market, bilingual second-by-second live news timeline, native push notifications, and full PWA app installability.',
    summaryAr: 'تخصيص مركز بورصة وول ستريت (نيويورك وناسداك)، محرك أخبار 30+ مصدراً حكومياً ومحلياً لكل سوق، خط زمني للأخبار ثانية بثانية، إشعارات المتصفح الفورية وتثبيت التطبيق PWA.',
    highlightsEn: [
      'Wall Street Dedicated Hub: Instant 1-click access to NYSE & NASDAQ, S&P 500, Dow Jones, and Nasdaq 100 tickers.',
      '30+ Verified News Sources per Country: Comprehensive registry covering Government & Regulators (SEC, Fed, CBE, FRA, CMA, SAMA, SCA, PBOC, HKMA, FSA, RBI, BoE), Local Financial Wires, and Global Media.',
      'Bilingual Live Timeline: Dynamic second-by-second chronological news feed with Arabic translations, sector tags, and sentiment analysis.',
      'Native Notification System: Web Notifications API with permission management, synthesized two-tone audio chimes, and instant test alert trigger.',
      'PWA App Installation: Service Worker precaching, install prompts, standalone mode, and guided modal for iOS and Desktop.',
    ],
    highlightsAr: [
      'مركز بورصة وول ستريت: وصول فوري بنقرة واحدة لأسهم ومؤشرات نيويورك وناسداك، وداو جونز وإس آند بي 500.',
      'أكثر من 30 مصدراً إخبارياً موثوقاً لكل دولة: تغطية شاملة للهيئات الحكومية والرقابية والبنوك المركزية والصحف المحلية والشبكات العالمية.',
      'خط زمني إخباري مباشر ثنائي اللغة: بث ثانية بثانية مع تصنيف القطاعات باللغتين العربية والإنجليزية وتحليل المشاعر.',
      'نظام إشعارات أصلي متكامل: تنبيهات المتصفح الفورية مع نغمة صوتية تفاعلية وزر تجربة فوري.',
      'تثبيت التطبيق كـ PWA: تخزين مؤقت للعمل بدون إنترنت، ونافذة إرشادية لتثبيت التطبيق على آيفون والكمبيوتر.',
    ],
    tags: ['Wall Street', '30+ News Feeds', 'Bilingual Timeline', 'PWA Install', 'Push Notifications'],
  },
  {
    version: 'v2.3.0',
    codename: '9 Global Market Capitals & Market Working Hours',
    releaseDate: '2026-12-01',
    isLatest: false,
    status: 'STABLE',
    summaryEn: 'Expansion to 9 world financial capitals with local exchange micro-breakdowns, market nature knowledge bases, open/close status countdowns, and price freezing.',
    summaryAr: 'التوسع إلى 9 عواصم مالية عالمية مع تفصيل البورصات المحلية، ساعات العمل، وموسوعة طبيعة عمل الأسواق.',
    highlightsEn: [
      '9 Global Regions: Egypt (EGX), US (NYSE/NASDAQ), Saudi Arabia (Tadawul), UAE (DFM/ADX), China (SSE/SZSE), Hong Kong (HKEX), Tokyo (TSE), India (NSE/BSE), and London (LSE).',
      'Market State Integrity: Real-time timezone checks, price change freezing when markets are closed, and next-session countdowns.',
      'Deep Market Nature Profiles: Auction mechanisms, settlement cycles (T+0 to T+2), benchmark weightings, and regulatory frameworks.',
    ],
    highlightsAr: [
      '9 أسواق مالية عالمية: مصر، أمريكا، السعودية، الإمارات، الصين، هونغ كونغ، طوكيو، الهند، ولندن.',
      'ضبط حالات الأسواق: التحقق اللحظي من التوقيت، تجميد الأسعار عند إغلاق السوق، والعد التنازلي للجلسة القادمة.',
      'ملفات طبيعة الأسواق: آليات المزادات، دورات التسوية، ومنهجيات احتساب المؤشرات الرئيسية.',
    ],
    tags: ['Global Markets', 'Tokyo TSE', 'Hong Kong HKEX', 'Market Calendars', 'Price Freezing'],
  },
  {
    version: 'v2.2.0',
    codename: 'Candlestick Telemetry & Quantitative Scanner',
    releaseDate: '2026-11-20',
    isLatest: false,
    status: 'STABLE',
    summaryEn: 'High-frequency WebSocket price telemetry, interactive Lightweight Charts with EMA overlays, and real-time market scanner.',
    summaryAr: 'بث البيانات اللحظية عبر WebSocket، رسوم الشموع اليابانية التفاعلية مع المتوسطات المتحركة، والماسح الكمي.',
    highlightsEn: [
      'Interactive Lightweight Price Chart: Synchronized candlesticks, bar volume, EMA 20/50/200, and crosshair tooltip telemetry.',
      'Quantitative Market Scanner: Multi-factor filters for relative volume breakouts, 52-week highs, and RSI oversold/overbought conditions.',
      'Dividend Tracking & Yield Engine: Full historical payout schedules and ex-dividend notifications.',
    ],
    highlightsAr: [
      'شارت الشموع اليابانية المتطور: تزامن لحظي، أحجام التداول، والمتوسطات المتحركة 20/50/200.',
      'ماسح السوق الكمي: فلاتر لاكتشاف اختراقات السيولة، قمم 52 أسبوعاً، ومؤشر القوة النسبية RSI.',
      'محرك التوزيعات النقدية: سجل التوزيعات التاريخية ومواعيد الاستحقاق والصرف.',
    ],
    tags: ['Lightweight Charts', 'Candlesticks', 'Market Scanner', 'WebSockets'],
  },
  {
    version: 'v2.1.0',
    codename: 'AI Quantitative Analyst & Risk Engine',
    releaseDate: '2026-11-05',
    isLatest: false,
    status: 'STABLE',
    summaryEn: 'Integrated AI analyst for instant multi-perspective financial synthesis, Monte Carlo risk simulation, and macroeconomic dashboards.',
    summaryAr: 'المحلل الذكي للتقارير الاستثمارية، محاكاة مخاطر مونت كارلو، ولوحات الاقتصاد الكلي.',
    highlightsEn: [
      'Gemini AI Analyst: Automated bull/bear fundamental synthesis, earnings interpretations, and news summaries.',
      'Portfolio Value at Risk (VaR): Historical simulation, parametric VaR, stress tests, and sector correlation matrices.',
      'Macro & Commodities Hub: Brent crude, gold prices, CBE policy rates, and sovereign FX tracking.',
    ],
    highlightsAr: [
      'المحلل المالي الذكي: تقييم الفرص الاستثمارية والسيناريوهات الصعودية والهبوطية وملخص الأخبار.',
      'محاكاة القيمة المعرضة للمخاطر (VaR): اختبارات الضغط ومصفوفة الارتباط بين القطاعات.',
      'مركز الذهب والسلع: خام برنت، أسعار الذهب، وأسعار الفائدة الصادرة عن البنوك المركزية.',
    ],
    tags: ['AI Analyst', 'Monte Carlo', 'Portfolio Risk', 'Commodities'],
  },
  {
    version: 'v2.0.0',
    codename: 'Next-Gen Fintech UI & Cairo Typography',
    releaseDate: '2026-10-15',
    isLatest: false,
    status: 'STABLE',
    summaryEn: 'Complete architectural overhaul with glassmorphism dark/light design system, bilingual Arabic/English Cairo font typography, and high-density terminal layout.',
    summaryAr: 'إعادة تصميم شاملة للواجهة بتصميم زجاجي، خط كايرو العربي الأنيق، وتخطيط منصة التداول الاحترافية.',
    highlightsEn: [
      'Bilingual Support: Seamless toggle between English (LTR) and Arabic (RTL) across all 20+ analytical screens.',
      'Fintech Terminal Design: High-contrast data grids, zero clutter, ergonomic color contrast for prolonged monitoring.',
      'Dynamic Currency Conversion: Real-time calculation across USD, EGP, SAR, AED, JPY, GBP, CNY, HKD, and INR.',
    ],
    highlightsAr: [
      'دعم كامل للغة العربية والإنجليزية عبر كافة شاشات المنصة والتحليلات.',
      'تصميم مالي احترافي: جداول بيانات عالية الوضوح وتباين مريح للعين أثناء جلسات التداول.',
      'محول عملات فوري متعدد العملات: الدولار، الجنيه، الريال، الدرهم، الين، والإسترليني.',
    ],
    tags: ['Fintech UI', 'Bilingual Arabic', 'Cairo Font', 'Dark Mode'],
  },
  {
    version: 'v1.0.0',
    codename: 'Genesis EGX Scraper & Terminal',
    releaseDate: '2026-09-01',
    isLatest: false,
    status: 'ARCHIVED',
    summaryEn: 'Foundation release delivering real-time scraping of Egyptian Exchange equities, EGX30 index tracking, and core reporting.',
    summaryAr: 'الإصدار التأسيسي الأول لرصد أسهم البورصة المصرية ومؤشر EGX30 والتقارير الأساسية.',
    highlightsEn: [
      'Real-time EGX order book and EOD settlement ingestion.',
      'Core financial ratios: P/E, P/B, Dividend Yield, and Market Cap.',
      'Basic news scraping from local Egyptian newspapers.',
    ],
    highlightsAr: [
      'رصد جلسات التداول والتسويات اليومية للبورصة المصرية.',
      'المؤشرات المالية الأساسية: مضاعف الربحية، القيمة الدفترية، وتوزيعات الأرباح.',
      'جمع الأخبار المالية من الصحف المصرية المحلية.',
    ],
    tags: ['Genesis', 'EGX30', 'Real-time Scraper'],
  },
];
