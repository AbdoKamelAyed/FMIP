import type { LanguageCode } from '../shared/types.ts';

export const TRANSLATIONS: Record<
  LanguageCode,
  {
    brandTitle: string;
    brandSubtitle: string;
    sections: {
      monitoring: string;
      quantitative: string;
      intelligence: string;
      governance: string;
    };
    nav: Record<string, string>;
    topBar: {
      executive: string;
      research: string;
      signIn: string;
      signOut: string;
      guestMode: string;
      light: string;
      dark: string;
      currencyLabel: string;
      marketMode: string;
      tour: string;
      profile: string;
      admin: string;
    };
    disclaimer: string;
    common: {
      symbol: string;
      name: string;
      sector: string;
      close: string;
      change1d: string;
      change5d: string;
      volume: string;
      turnover: string;
      relVol: string;
      peRatio: string;
      yieldPct: string;
      beta: string;
      asOf: string;
      loading: string;
      noData: string;
      searchPlaceholder: string;
      exportCsv: string;
      exportJson: string;
      exportHtml: string;
      printPdf: string;
    };
  }
> = {
  en: {
    brandTitle: 'FMIP',
    brandSubtitle: 'Global Markets & Metals Platform',
    sections: {
      monitoring: 'Markets & Watchlists',
      quantitative: 'Stock & Metal Research',
      intelligence: 'Portfolio & Risk Tools',
      governance: 'Reports, Admin & System',
    },
    nav: {
      overview: 'Market Overview',
      markets: 'Global Exchanges',
      stocks: 'Stocks Directory',
      watchlists: 'My Watchlists',
      sectors: 'Sectors & Industries',
      technical: 'Price Charts & Technicals',
      fundamental: 'Company Financials',
      shariah: 'Halal Screening (AAOIFI)',
      economic: 'Economy & Currencies',
      news: 'Market News',
      scanner: 'Stock Screener',
      recommendations: 'Analyst Ratings & Targets',
      statistical: 'Market Correlations',
      forecasting: 'Price Outlook & Forecasts',
      portfolio: 'My Portfolio',
      risk: 'Risk & Volatility',
      visualizations: 'Interactive Charts',
      ai: 'Smart Market Briefs',
      reports: 'Closing Reports (EN / AR)',
      disclosures: 'Rules & Disclosures',
      updates: 'Release Notes & APK',
      gold: 'Gold, Metals & Oil',
      calculators: 'Financial Calculators',
      admin: 'Admin Workspace',
      settings: 'Account & Settings',
    },
    topBar: {
      executive: 'Simple View',
      research: 'Pro View',
      signIn: 'Sign In',
      signOut: 'Sign Out',
      guestMode: 'Local Workspace',
      light: 'Light',
      dark: 'Dark',
      currencyLabel: 'Currency',
      marketMode: 'Active Market',
      tour: 'App Tour',
      profile: 'Profile',
      admin: 'Admin',
    },
    disclaimer:
      'For market tracking and educational research only. Does not constitute personalized financial advice.',
    common: {
      symbol: 'Ticker',
      name: 'Company / Asset',
      sector: 'Sector',
      close: 'Price',
      change1d: '1D Change %',
      change5d: '5D Change %',
      volume: 'Volume',
      turnover: 'Turnover',
      relVol: 'Rel. Volume',
      peRatio: 'P/E Ratio',
      yieldPct: 'Dividend %',
      beta: 'Beta',
      asOf: 'Updated',
      loading: 'Loading live market data...',
      noData: 'No matching results found.',
      searchPlaceholder: 'Search by ticker, company name, or sector...',
      exportCsv: 'Download CSV',
      exportJson: 'Download JSON',
      exportHtml: 'Download Web Report',
      printPdf: 'Print / Save PDF',
    },
  },
  ar: {
    brandTitle: 'FMIP',
    brandSubtitle: 'منصة الأسواق العالمية والذهب والمعادن',
    sections: {
      monitoring: 'متابعة الأسواق والأسهم',
      quantitative: 'أبحاث الأسهم والمعادن',
      intelligence: 'المحفظة وإدارة المخاطر',
      governance: 'التقارير والإدارة والإعدادات',
    },
    nav: {
      overview: 'ملخص السوق',
      markets: 'البورصات العالمية',
      stocks: 'دليل الأسهم',
      watchlists: 'قائمة المتابعة',
      sectors: 'القطاعات الاقتصادية',
      technical: 'الرسوم البيانية والمؤشرات',
      fundamental: 'البيانات المالية للشركات',
      shariah: 'الأسهم المتوافقة شرعياً',
      economic: 'الاقتصاد وأسعار الصرف',
      news: 'أخبار الأسواق',
      scanner: 'فلتر وباحث الأسهم',
      recommendations: 'تقييمات المحللين والأهداف',
      statistical: 'تحليل الارتباط والأداء',
      forecasting: 'توقعات الأسعار المستقبلية',
      portfolio: 'محفظتي الاستثمارية',
      risk: 'تحليل المخاطر والتقلبات',
      visualizations: 'المخططات التفاعلية',
      ai: 'ملخصات السوق الذكية',
      reports: 'تقارير الإغلاق (عربي / إنجليزي)',
      disclosures: 'القواعد والإفصاحات',
      updates: 'التحديثات وإصدار APK',
      gold: 'الذهب والمعادن والنفط',
      calculators: 'حاسبات الاقتصاد والذهب',
      admin: 'لوحة تحكم الإدارة',
      settings: 'الحساب والإعدادات',
    },
    topBar: {
      executive: 'عرض مبسّط',
      research: 'عرض متقدّم',
      signIn: 'تسجيل الدخول',
      signOut: 'تسجيل الخروج',
      guestMode: 'حفظ محلي',
      light: 'نهاري',
      dark: 'ليلي',
      currencyLabel: 'العملة',
      marketMode: 'السوق النشط',
      tour: 'جولة المنصة',
      profile: 'حسابي',
      admin: 'الإدارة',
    },
    disclaimer:
      'منصة متابعة وبحث مالي للأغراض المعرفية فقط، ولا تُعد توصية استثمارية ملزمة أو ضماناً للعوائد.',
    common: {
      symbol: 'الرمز',
      name: 'الشركة / الأصل',
      sector: 'القطاع',
      close: 'السعر',
      change1d: 'التغير اليومي %',
      change5d: 'تغير 5 أيام %',
      volume: 'حجم التداول',
      turnover: 'سيولة التداول',
      relVol: 'السيولة النسبية',
      peRatio: 'مكرر الربحية',
      yieldPct: 'عائد التوزيع %',
      beta: 'معامل بيتا',
      asOf: 'تاريخ التحديث',
      loading: 'جارٍ تحميل بيانات السوق المباشرة...',
      noData: 'لا توجد نتائج مطابقة لبحثك.',
      searchPlaceholder: 'ابحث برمز السهم أو اسم الشركة أو القطاع...',
      exportCsv: 'تنزيل CSV',
      exportJson: 'تنزيل JSON',
      exportHtml: 'تنزيل تقرير HTML',
      printPdf: 'طباعة / حفظ PDF',
    },
  },
};
