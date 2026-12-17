import type { LanguageCode } from '../shared/types.ts';

export const TRANSLATIONS: Record<
  LanguageCode,
  {
    brandTitle: string;
    brandSubtitle: string;
    sections: {
      overview: string;
      trading: string;
      analytics: string;
      research: string;
      intelligence: string;
      portfolio: string;
      economic: string;
      news: string;
      watchlists: string;
      alerts: string;
      system: string;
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
      workspace: string;
      density: string;
      compact: string;
      standard: string;
      expanded: string;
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
    brandSubtitle: 'Financial Intelligence Workstation',
    sections: {
      overview: 'Market Overview',
      trading: 'Trading Workstation',
      analytics: 'Analytics Workstation',
      research: 'Research Center',
      intelligence: 'Intelligence Center',
      portfolio: 'Portfolio & Risk',
      economic: 'Economic Data',
      news: 'Financial News',
      watchlists: 'Watchlists',
      alerts: 'Alerts & Signals',
      system: 'System & Governance',
    },
    nav: {
      overview: 'Market Overview',
      markets: 'Global Exchanges',
      stocks: 'Trading Workstation',
      watchlists: 'Watchlists',
      sectors: 'Sectors & Industries',
      technical: 'Technical Analysis',
      fundamental: 'Fundamental Valuation',
      shariah: 'AAOIFI Shariah Screen',
      economic: 'Macro & Central Banks',
      news: 'News Intelligence',
      scanner: 'Market Screener',
      recommendations: 'Analyst Coverage',
      statistical: 'Quantitative Lab',
      forecasting: 'Forecasting Models',
      portfolio: 'Portfolio Ledger',
      risk: 'Risk Analytics',
      visualizations: 'Visualization Lab',
      ai: 'AI Research Desk',
      reports: 'Executive Reports',
      disclosures: 'Filings & Disclosures',
      updates: 'Releases & APK',
      gold: 'Metals & Commodities',
      calculators: 'Financial Calculators',
      learning: 'Learning Academy',
      alerts: 'Intelligence & Alerts',
      admin: 'Admin Workspace',
      settings: 'System Settings',
    },
    topBar: {
      executive: 'Focus',
      research: 'Research',
      signIn: 'Sign In',
      signOut: 'Sign Out',
      guestMode: 'Local Workspace',
      light: 'Light',
      dark: 'Dark',
      currencyLabel: 'Currency',
      marketMode: 'Market',
      tour: 'Platform Guide',
      profile: 'Account',
      admin: 'Admin',
      workspace: 'Workspace',
      density: 'Density',
      compact: 'Compact',
      standard: 'Standard',
      expanded: 'Expanded',
    },
    disclaimer:
      'Institutional market intelligence and educational research workstation. Outputs do not constitute personalized financial advice or guaranteed predictions.',
    common: {
      symbol: 'Ticker',
      name: 'Instrument',
      sector: 'Sector',
      close: 'Price',
      change1d: '1D %',
      change5d: '5D %',
      volume: 'Volume',
      turnover: 'Turnover',
      relVol: 'Rel Vol',
      peRatio: 'P/E',
      yieldPct: 'Yield %',
      beta: 'Beta',
      asOf: 'As Of',
      loading: 'Synchronizing institutional market feeds...',
      noData: 'No matching instruments found.',
      searchPlaceholder: 'Search ticker, company, or sector...',
      exportCsv: 'Export CSV',
      exportJson: 'Export JSON',
      exportHtml: 'Export HTML',
      printPdf: 'Print / PDF',
    },
  },
  ar: {
    brandTitle: 'FMIP',
    brandSubtitle: 'محطة الذكاء المالي المؤسسي',
    sections: {
      overview: 'نظرة عامة على السوق',
      trading: 'محطة التداول',
      analytics: 'محطة التحليلات',
      research: 'مركز الأبحاث',
      intelligence: 'مركز الذكاء المالي',
      portfolio: 'المحفظة والمخاطر',
      economic: 'البيانات الاقتصادية',
      news: 'الأخبار المالية',
      watchlists: 'قوائم المتابعة',
      alerts: 'التنبيهات والإشارات',
      system: 'النظام والحوكمة',
    },
    nav: {
      overview: 'ملخص السوق',
      markets: 'البورصات العالمية',
      stocks: 'محطة التداول والأسهم',
      watchlists: 'قوائم المتابعة',
      sectors: 'القطاعات الاقتصادية',
      technical: 'التحليل الفني والشارت',
      fundamental: 'التحليل المالي والتقييم',
      shariah: 'الضوابط الشرعية (AAOIFI)',
      economic: 'الاقتصاد والبنوك المركزية',
      news: 'الأخبار والبيانات الرسمية',
      scanner: 'الماسح الكمي للأسهم',
      recommendations: 'تغطية المحللين',
      statistical: 'المختبر الإحصائي والكمي',
      forecasting: 'نماذج التوقعات الاحتمالية',
      portfolio: 'سجل المحفظة الاستثمارية',
      risk: 'تحليل المخاطر والتقلبات',
      visualizations: 'مختبر التصور البياني',
      ai: 'مكتب الأبحاث الذكي',
      reports: 'التقارير التنفيذية (PDF)',
      disclosures: 'الإفصاحات واللوائح',
      updates: 'الإصدارات وحزم APK',
      gold: 'الذهب والمعادن والطاقة',
      calculators: 'الحاسبات المالية',
      learning: 'أكاديمية التعلّم (EN / AR)',
      alerts: 'مركز الإشارات والتنبيهات',
      admin: 'لوحة الإدارة',
      settings: 'إعدادات النظام',
    },
    topBar: {
      executive: 'تركيز',
      research: 'أبحاث',
      signIn: 'تسجيل الدخول',
      signOut: 'تسجيل الخروج',
      guestMode: 'حفظ محلي',
      light: 'نهاري',
      dark: 'داكن',
      currencyLabel: 'العملة',
      marketMode: 'السوق',
      tour: 'دليل المنصة',
      profile: 'الحساب',
      admin: 'الإدارة',
      workspace: 'مساحة العمل',
      density: 'الكثافة',
      compact: 'مضغوط',
      standard: 'قياسي',
      expanded: 'موسّع',
    },
    disclaimer:
      'محطة بحث وذكاء مالي مؤسسي للأغراض التحليلية والتعليمية فقط، ولا تمثل توصية استثمارية ملزمة أو ضماناً لأي أداء مستقبلي.',
    common: {
      symbol: 'الرمز',
      name: 'الأداة المالية',
      sector: 'القطاع',
      close: 'السعر',
      change1d: 'يومي %',
      change5d: '٥ أيام %',
      volume: 'الحجم',
      turnover: 'السيولة',
      relVol: 'السيولة النسبية',
      peRatio: 'مكرر الربحية',
      yieldPct: 'العائد %',
      beta: 'بيتا',
      asOf: 'بتاريخ',
      loading: 'جارٍ مزامنة بيانات الأسواق المباشرة...',
      noData: 'لا توجد نتائج مطابقة.',
      searchPlaceholder: 'ابحث برمز الأداة أو الشركة أو القطاع...',
      exportCsv: 'تصدير CSV',
      exportJson: 'تصدير JSON',
      exportHtml: 'تصدير HTML',
      printPdf: 'طباعة / PDF',
    },
  },
};
