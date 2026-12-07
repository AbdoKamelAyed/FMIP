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
    brandSubtitle: 'Market Intelligence Terminal',
    sections: {
      monitoring: 'Market Monitoring',
      quantitative: 'Analysis & Screening',
      intelligence: 'Quant, Risk & Visuals',
      governance: 'AI, Reports & System',
    },
    nav: {
      overview: 'Overview',
      markets: 'Markets',
      stocks: 'Stocks',
      watchlists: 'Watchlists',
      sectors: 'Sectors',
      technical: 'Technical Analysis',
      fundamental: 'Fundamental Analysis',
      shariah: 'Shariah (AAOIFI)',
      economic: 'Economic Intelligence',
      news: 'News Intelligence',
      scanner: 'Market Scanner',
      recommendations: 'Analyst Radar & Targets',
      statistical: 'Statistical Research',
      forecasting: 'Forecasting',
      portfolio: 'Portfolio',
      risk: 'Risk Analysis',
      visualizations: 'Visualization Center',
      ai: 'AI Analyst',
      reports: 'Reports',
      disclosures: 'Regulations & Disclosures',
      updates: 'Version History v2.5',
      gold: 'Gold Hub',
      calculators: 'Calculator Engine',
      settings: 'Settings',
    },
    topBar: {
      executive: 'Executive',
      research: 'Research',
      signIn: 'Sign in with Google',
      signOut: 'Sign Out',
      guestMode: 'Local Workspace',
      light: 'Light',
      dark: 'Dark',
    },
    disclaimer:
      'Analytical and quantitative research platform only. Does not constitute financial advice or guarantee investment returns.',
    common: {
      symbol: 'Symbol',
      name: 'Instrument',
      sector: 'Sector',
      close: 'Close',
      change1d: '1D %',
      change5d: '5D %',
      volume: 'Volume',
      turnover: 'Turnover',
      relVol: 'Rel Vol',
      peRatio: 'P/E',
      yieldPct: 'Div Yield %',
      beta: 'Beta',
      asOf: 'As of',
      loading: 'Loading verified market data...',
      noData: 'No matching records found.',
      searchPlaceholder: 'Filter by ticker, company, or sector...',
      exportCsv: 'Export CSV',
      exportJson: 'Export JSON',
      exportHtml: 'Export HTML',
      printPdf: 'Print / PDF',
    },
  },
  ar: {
    brandTitle: 'FMIP',
    brandSubtitle: 'منصة ذكاء الأسواق المالية',
    sections: {
      monitoring: 'مراقبة الأسواق',
      quantitative: 'التحليل والفرز',
      intelligence: 'الأبحاث الكمية والمخاطر',
      governance: 'الذكاء الاصطناعي والتقارير',
    },
    nav: {
      overview: 'نظرة عامة',
      markets: 'الأسواق',
      stocks: 'الأسهم',
      watchlists: 'قوائم المتابعة',
      sectors: 'القطاعات',
      technical: 'التحليل الفني',
      fundamental: 'التحليل الأساسي',
      shariah: 'التوافق الشرعي (AAOIFI)',
      economic: 'الذكاء الاقتصادي',
      news: 'ذكاء الأخبار',
      scanner: 'ماسح السوق',
      recommendations: 'رادار التوصيات والمستهدفات',
      statistical: 'البحث الإحصائي',
      forecasting: 'التنبؤ الكمي',
      portfolio: 'المحفظة الاستثمارية',
      risk: 'تحليل المخاطر',
      visualizations: 'مركز التصور البياني',
      ai: 'المحلل الذكي',
      reports: 'التقارير',
      disclosures: 'اللوائح والإفصاحات الرسمية',
      updates: 'سجل التحديثات v2.5',
      gold: 'مركز الذهب',
      calculators: 'محرك الحاسبات',
      settings: 'الإعدادات',
    },
    topBar: {
      executive: 'تنفيذي',
      research: 'بحثي',
      signIn: 'تسجيل الدخول عبر Google',
      signOut: 'تسجيل الخروج',
      guestMode: 'وضع العمل المحلي',
      light: 'فاتح',
      dark: 'داكن',
    },
    disclaimer:
      'منصة تحليل وبحث مالي وكمي فقط. لا تقدم توصيات استثمارية مضمونة أو وعوداً بعوائد مالية.',
    common: {
      symbol: 'الرمز',
      name: 'الأداة المالية',
      sector: 'القطاع',
      close: 'الإغلاق',
      change1d: 'تغير يومي %',
      change5d: 'تغير 5 أيام %',
      volume: 'الحجم',
      turnover: 'قيمة التداول',
      relVol: 'الحجم النسبي',
      peRatio: 'مضاعف الربحية',
      yieldPct: 'عائد التوزيع %',
      beta: 'بيتا',
      asOf: 'بتاريخ',
      loading: 'جارٍ تحميل بيانات السوق الموثقة...',
      noData: 'لا توجد نتائج مطابقة.',
      searchPlaceholder: 'ابحث بالرمز أو اسم الشركة أو القطاع...',
      exportCsv: 'تصدير CSV',
      exportJson: 'تصدير JSON',
      exportHtml: 'تصدير HTML',
      printPdf: 'طباعة / PDF',
    },
  },
};
