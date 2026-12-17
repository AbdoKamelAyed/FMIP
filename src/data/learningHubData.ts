export type LearningTrackId =
  | 'platform'
  | 'markets'
  | 'economic'
  | 'managerial_accounting'
  | 'valuation'
  | 'fundamental'
  | 'technical'
  | 'banking_exchange';

export interface LearningConceptCard {
  id: string;
  titleEn: string;
  titleAr: string;
  formulaEn: string;
  formulaAr: string;
  summaryEn: string;
  summaryAr: string;
  workedExampleEn: string;
  workedExampleAr: string;
  pitfallEn: string;
  pitfallAr: string;
}

export interface LearningQuizQuestion {
  id: string;
  questionEn: string;
  questionAr: string;
  optionsEn: string[];
  optionsAr: string[];
  correctIndex: number;
  explanationEn: string;
  explanationAr: string;
}

export interface LearningTrackModule {
  id: LearningTrackId;
  orderLabel: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  labKind: 'CVP' | 'DCF' | 'BANKING' | 'MACRO' | 'SHARIAH' | 'TECHNICAL' | 'EXCHANGE' | 'PLATFORM';
  relatedRoute: string;
  relatedRouteLabelEn: string;
  relatedRouteLabelAr: string;
  concepts: LearningConceptCard[];
  quiz: LearningQuizQuestion[];
}

// ---------- Pure Quantitative Simulation Helpers (Unit Tested) ----------

export interface BreakEvenCvpInput {
  fixedCosts: number;
  sellingPricePerUnit: number;
  variableCostPerUnit: number;
  targetProfit: number;
  actualUnitsSold: number;
}

export interface BreakEvenCvpResult {
  unitContributionMargin: number;
  contributionMarginRatioPct: number;
  breakEvenUnits: number;
  breakEvenRevenue: number;
  unitsForTargetProfit: number;
  operatingProfitAtActual: number;
  marginOfSafetyPct: number;
  degreeOfOperatingLeverage: number | null;
}

export function simulateBreakEvenCvp(input: BreakEvenCvpInput): BreakEvenCvpResult {
  const fixed = Math.max(0, Number.isFinite(input.fixedCosts) ? input.fixedCosts : 0);
  const price = Math.max(0.01, Number.isFinite(input.sellingPricePerUnit) ? input.sellingPricePerUnit : 1);
  const variable = Math.max(0, Number.isFinite(input.variableCostPerUnit) ? input.variableCostPerUnit : 0);
  const target = Math.max(0, Number.isFinite(input.targetProfit) ? input.targetProfit : 0);
  const actualUnits = Math.max(0, Number.isFinite(input.actualUnitsSold) ? input.actualUnitsSold : 0);

  const unitCm = price - variable;
  const cmRatio = (unitCm / price) * 100;

  if (unitCm <= 0) {
    return {
      unitContributionMargin: Number(unitCm.toFixed(2)),
      contributionMarginRatioPct: Number(cmRatio.toFixed(2)),
      breakEvenUnits: 0,
      breakEvenRevenue: 0,
      unitsForTargetProfit: 0,
      operatingProfitAtActual: Number((unitCm * actualUnits - fixed).toFixed(2)),
      marginOfSafetyPct: 0,
      degreeOfOperatingLeverage: null,
    };
  }

  const breakEvenUnits = fixed / unitCm;
  const breakEvenRevenue = breakEvenUnits * price;
  const unitsForTargetProfit = (fixed + target) / unitCm;
  const totalCmAtActual = unitCm * actualUnits;
  const operatingProfitAtActual = totalCmAtActual - fixed;
  const actualRev = actualUnits * price;
  const marginOfSafetyPct = actualRev > 0 ? ((actualRev - breakEvenRevenue) / actualRev) * 100 : 0;
  const degreeOfOperatingLeverage =
    operatingProfitAtActual > 0 ? totalCmAtActual / operatingProfitAtActual : null;

  return {
    unitContributionMargin: Number(unitCm.toFixed(2)),
    contributionMarginRatioPct: Number(cmRatio.toFixed(2)),
    breakEvenUnits: Number(breakEvenUnits.toFixed(1)),
    breakEvenRevenue: Number(breakEvenRevenue.toFixed(2)),
    unitsForTargetProfit: Number(unitsForTargetProfit.toFixed(1)),
    operatingProfitAtActual: Number(operatingProfitAtActual.toFixed(2)),
    marginOfSafetyPct: Number(marginOfSafetyPct.toFixed(2)),
    degreeOfOperatingLeverage:
      degreeOfOperatingLeverage !== null ? Number(degreeOfOperatingLeverage.toFixed(2)) : null,
  };
}

export interface DcfValuationInput {
  baseFcf: number;
  fcfGrowthPct: number;
  waccPct: number;
  terminalGrowthPct: number;
  netDebt: number;
  sharesOutstanding: number;
  currentSharePrice: number;
}

export interface DcfValuationResult {
  pvExplicitFcf: number;
  terminalValueYear5: number;
  pvTerminalValue: number;
  enterpriseValue: number;
  equityValue: number;
  intrinsicValuePerShare: number;
  upsidePct: number;
  terminalShareOfEvPct: number;
}

export function simulateDcfValuation(input: DcfValuationInput): DcfValuationResult {
  const fcf0 = Math.max(0, Number.isFinite(input.baseFcf) ? input.baseFcf : 0);
  const g = Math.max(-0.2, Math.min(0.45, (input.fcfGrowthPct || 0) / 100));
  const wacc = Math.max(0.03, Math.min(0.45, (input.waccPct || 12) / 100));
  const tg = Math.min(wacc - 0.01, Math.max(-0.02, (input.terminalGrowthPct || 3) / 100));
  const netDebt = Number.isFinite(input.netDebt) ? input.netDebt : 0;
  const shares = Math.max(1, Number.isFinite(input.sharesOutstanding) ? input.sharesOutstanding : 1);
  const px = Math.max(0.01, Number.isFinite(input.currentSharePrice) ? input.currentSharePrice : 1);

  let pvExplicit = 0;
  let lastFcf = fcf0;
  for (let yr = 1; yr <= 5; yr++) {
    lastFcf = lastFcf * (1 + g);
    pvExplicit += lastFcf / Math.pow(1 + wacc, yr);
  }

  const terminalValue = (lastFcf * (1 + tg)) / Math.max(0.005, wacc - tg);
  const pvTerminal = terminalValue / Math.pow(1 + wacc, 5);
  const enterpriseValue = pvExplicit + pvTerminal;
  const equityValue = enterpriseValue - netDebt;
  const intrinsicValuePerShare = equityValue / shares;
  const upsidePct = ((intrinsicValuePerShare - px) / px) * 100;
  const terminalShareOfEvPct = enterpriseValue > 0 ? (pvTerminal / enterpriseValue) * 100 : 0;

  return {
    pvExplicitFcf: Number(pvExplicit.toFixed(2)),
    terminalValueYear5: Number(terminalValue.toFixed(2)),
    pvTerminalValue: Number(pvTerminal.toFixed(2)),
    enterpriseValue: Number(enterpriseValue.toFixed(2)),
    equityValue: Number(equityValue.toFixed(2)),
    intrinsicValuePerShare: Number(intrinsicValuePerShare.toFixed(2)),
    upsidePct: Number(upsidePct.toFixed(2)),
    terminalShareOfEvPct: Number(terminalShareOfEvPct.toFixed(1)),
  };
}

export interface BankingNimLdrInput {
  earningAssets: number;
  interestYieldPct: number;
  totalDeposits: number;
  costOfFundsPct: number;
  totalLoans: number;
  tier1Equity: number;
  riskWeightedAssets: number;
  fxBidRate: number;
  fxAskRate: number;
  fxTurnoverUsd: number;
}

export interface BankingNimLdrResult {
  netInterestIncome: number;
  netInterestMarginPct: number;
  loanToDepositRatioPct: number;
  baselCarPct: number;
  baselCompliant: boolean;
  fxSpreadPct: number;
  fxDeskGrossProfitEgp: number;
}

export function simulateBankingNimLdr(input: BankingNimLdrInput): BankingNimLdrResult {
  const earningAssets = Math.max(1, input.earningAssets || 1);
  const totalDeposits = Math.max(1, input.totalDeposits || 1);
  const rwa = Math.max(1, input.riskWeightedAssets || 1);
  const interestIncome = earningAssets * ((input.interestYieldPct || 0) / 100);
  const interestExpense = totalDeposits * ((input.costOfFundsPct || 0) / 100);
  const nii = interestIncome - interestExpense;
  const nimPct = (nii / earningAssets) * 100;
  const ldrPct = ((input.totalLoans || 0) / totalDeposits) * 100;
  const carPct = ((input.tier1Equity || 0) / rwa) * 100;

  const bid = Math.max(0.01, input.fxBidRate || 53.9);
  const ask = Math.max(bid, input.fxAskRate || bid);
  const mid = (bid + ask) / 2;
  const fxSpreadPct = ((ask - bid) / mid) * 100;
  const fxDeskGrossProfitEgp = (ask - bid) * Math.max(0, input.fxTurnoverUsd || 0);

  return {
    netInterestIncome: Number(nii.toFixed(2)),
    netInterestMarginPct: Number(nimPct.toFixed(2)),
    loanToDepositRatioPct: Number(ldrPct.toFixed(1)),
    baselCarPct: Number(carPct.toFixed(2)),
    baselCompliant: carPct >= 12.5,
    fxSpreadPct: Number(fxSpreadPct.toFixed(3)),
    fxDeskGrossProfitEgp: Number(fxDeskGrossProfitEgp.toFixed(2)),
  };
}

export interface MacroRealYieldInput {
  nominalPolicyRatePct: number;
  inflationRatePct: number;
  spotUsdEgp: number;
  foreignRatePct: number;
}

export interface MacroRealYieldResult {
  fisherRealRatePct: number;
  carrySpreadPct: number;
  implied1yForwardUsdEgp: number;
  isRestrictivePolicy: boolean;
}

export function simulateMacroRealYield(input: MacroRealYieldInput): MacroRealYieldResult {
  const rNom = (input.nominalPolicyRatePct || 0) / 100;
  const inf = (input.inflationRatePct || 0) / 100;
  const rUsd = (input.foreignRatePct || 0) / 100;
  const spot = Math.max(0.01, input.spotUsdEgp || 53.96);

  const fisherReal = ((1 + rNom) / Math.max(0.01, 1 + inf) - 1) * 100;
  const carrySpread = (rNom - rUsd) * 100;
  const forwardUsdEgp = spot * ((1 + rNom) / Math.max(0.01, 1 + rUsd));

  return {
    fisherRealRatePct: Number(fisherReal.toFixed(2)),
    carrySpreadPct: Number(carrySpread.toFixed(2)),
    implied1yForwardUsdEgp: Number(forwardUsdEgp.toFixed(2)),
    isRestrictivePolicy: fisherReal > 0,
  };
}

export interface ShariahScreenSimInput {
  marketCap: number;
  interestBearingDebt: number;
  interestBearingCash: number;
  nonCompliantRevenuePct: number;
}

export interface ShariahScreenSimResult {
  debtRatioPct: number;
  cashRatioPct: number;
  purificationPct: number;
  isAaoifiCompliant: boolean;
}

export function simulateShariahScreening(input: ShariahScreenSimInput): ShariahScreenSimResult {
  const mcap = Math.max(1, input.marketCap || 1);
  const debtRatioPct = ((input.interestBearingDebt || 0) / mcap) * 100;
  const cashRatioPct = ((input.interestBearingCash || 0) / mcap) * 100;
  const nonCompPct = Math.max(0, input.nonCompliantRevenuePct || 0);
  const compliant = debtRatioPct < 30 && cashRatioPct < 30 && nonCompPct <= 5;
  return {
    debtRatioPct: Number(debtRatioPct.toFixed(2)),
    cashRatioPct: Number(cashRatioPct.toFixed(2)),
    purificationPct: Number(nonCompPct.toFixed(2)),
    isAaoifiCompliant: compliant,
  };
}

// ---------- Full 8-Track Bilingual Curriculum (EN & AR) ----------

export const LEARNING_HUB_MODULES: LearningTrackModule[] = [
  {
    id: 'platform',
    orderLabel: '01',
    titleEn: 'FMIP Platform Guide & Live Terminal',
    titleAr: 'دليل استخدام منصة FMIP والتداول الحي',
    subtitleEn: 'Master global exchange switching, 24K Gold precision parity, native charting & PDF intelligence',
    subtitleAr: 'إتقان التبديل بين البورصات الـ9، تسعير الذهب عيار 24، الرسوم البيانية، وتقارير PDF',
    labKind: 'PLATFORM',
    relatedRoute: '/',
    relatedRouteLabelEn: 'Open Command Overview',
    relatedRouteLabelAr: 'الانتقال لملخص السوق',
    concepts: [
      {
        id: 'fmip-sync',
        titleEn: 'Single Source of Truth: Synchronized FX & 24K Gold Engine',
        titleAr: 'محرك التزامن الموحد لأسعار الصرف وعيار 24',
        formulaEn: '24K Gram (Local) = (Spot XAU/USD ÷ 31.1034768) × Live FX Rate',
        formulaAr: 'غرام 24 (بالعملة المحلية) = (سعر الأونصة ÷ 31.1034768) × سعر الصرف الفوري',
        summaryEn:
          'FMIP reconciles spot gold (XAU/USD) and live USD/EGP FX across header telemetry, Markets, Gold Hub, Calculators, and PDF Reports in one shared store.',
        summaryAr:
          'تقوم المنصة بمزامنة سعر أونصة الذهب عالمياً وسعر الدولار مقابل الجنيه في كافة الشاشات والتقارير والآلات الحاسبة بشكل لحظي موحد.',
        workedExampleEn:
          'If XAU/USD = $3,793.65/oz and USD/EGP = 53.96: 24K = ($3,793.65 ÷ 31.1035) × 53.96 = 6,581.5 EGP/g. 21K = 6,581.5 × (21/24) = 5,758.8 EGP/g.',
        workedExampleAr:
          'إذا كانت الأونصة 3,793.65$ والدولار 53.96 ج.م: عيار 24 = (3,793.65 ÷ 31.1035) × 53.96 = 6,581.5 ج.م، وعيار 21 = 6,581.5 × (21÷24) = 5,758.8 ج.م.',
        pitfallEn:
          'Always verify local making charges separately when buying physical retail bars versus pure spot valuation.',
        pitfallAr:
          'فرّق دائماً بين السعر الخام للعيار وبين المصنعية والدمغة عند شراء السبائك أو المشغولات من السوق المحلي.',
      },
      {
        id: 'fmip-workflow',
        titleEn: 'Cross-Exchange Workflow & AAOIFI Shariah Filter',
        titleAr: 'سير العمل عبر البورصات التسع والفحص الشرعي',
        formulaEn: '9 Markets × 10 Display Currencies + Instant AAOIFI & PDF Export',
        formulaAr: '9 أسواق عالمية × 10 عملات عرض + فحص أيوفي وتصدير PDF فوري',
        summaryEn:
          'Switch seamlessly between Egypt EGX, US Wall St, Saudi Tadawul, UAE, China, HK, Tokyo, India & London while keeping portfolio risk & PDF exports localized.',
        summaryAr:
          'تنقّل فوراً بين البورصة المصرية ووول ستريت وتداول السعودية والإمارات وآسيا ولندن مع تحويل كافة الأرقام لعشر عملات وتوليد تقارير PDF ثنائية اللغة.',
        workedExampleEn:
          'Select currency = EGP or USD in the top command bar; every equity table, OHLCV chart scale, and gold bullion reading updates dynamically.',
        workedExampleAr:
          'اختر العملة من الشريط العلوي (EGP أو USD أو SAR) فتتحول كل الجداول والشارت وحاسبات الذهب تلقائياً دون إعادة تحميل.',
        pitfallEn:
          'When comparing two stocks from different markets, switch display currency to USD so turnover and market cap are apples-to-apples.',
        pitfallAr:
          'عند مقارنة شركتين في دولتين مختلفتين، وحّد عملة العرض إلى الدولار الأمريكي لمقارنة القيمة السوقية والسيولة بدقة.',
      },
    ],
    quiz: [
      {
        id: 'q-plat-1',
        questionEn: 'Which exact physical constant converts Spot XAU/USD (per ounce) into pure 24K Gold per gram?',
        questionAr: 'ما هو المعامل الدقيق لتحويل أونصة الذهب العالمية إلى غرام عيار 24 النقي؟',
        optionsEn: ['28.3495 grams (avoirdupois)', '31.1034768 grams (troy ounce)', '32.1507 grams', '24.000 grams'],
        optionsAr: ['28.3495 غرام', '31.1034768 غرام (أونصة التروي)', '32.1507 غرام', '24.000 غرام'],
        correctIndex: 1,
        explanationEn: 'Precious metals worldwide are weighed in Troy Ounces equal to exactly 31.1034768 grams.',
        explanationAr: 'تُسعر المعادن النفيسة عالمياً بأونصة التروي والتي تساوي بالضبط 31.1034768 غراماً.',
      },
      {
        id: 'q-plat-2',
        questionEn: 'How do you inspect an exact candle High, Low, Close, and Δ% on the FMIP native chart?',
        questionAr: 'كيف تستعرض سعر الافتتاح والأعلى والأدنى والإغلاق ونسبة التغير لأي شمعة في الرسم البياني؟',
        optionsEn: [
          'Export a CSV file every time',
          'Move the crosshair over any candle to read the live top-left OHLCV HUD',
          'Switch to Settings',
          'Reload the browser page',
        ],
        optionsAr: [
          'تصدير ملف CSV في كل مرة',
          'تحريك مؤشر التقاطع فوق أي شمعة لقراءة لوحة OHLCV المباشرة أعلى الشارت',
          'الدخول إلى الإعدادات',
          'إعادة تحميل الصفحة',
        ],
        correctIndex: 1,
        explanationEn: 'The native canvas crosshair dynamically updates the OHLCV + Volume + Δ% HUD at top-left.',
        explanationAr: 'لوحة البيانات العلوية بالشارت تتحدث لحظياً مع حركة مؤشر التقاطع لعرض تفاصيل الشمعة.',
      },
    ],
  },
  {
    id: 'markets',
    orderLabel: '02',
    titleEn: 'Financial Markets & Exchange Mechanics',
    titleAr: 'الأسواق المالية وآليات عمل البورصات',
    subtitleEn: 'Order books, Market vs Limit orders, T+0/T+2 settlement, price limits & market breadth',
    subtitleAr: 'دفتر الأوامر، أنواع أوامر التداول، دورات التسوية T+2، الحدود السعرية، واتساع السوق',
    labKind: 'EXCHANGE',
    relatedRoute: '/markets',
    relatedRouteLabelEn: 'Explore Global Exchanges',
    relatedRouteLabelAr: 'استعراض البورصات العالمية',
    concepts: [
      {
        id: 'mkt-orderbook',
        titleEn: 'Bid-Ask Microstructure, Limit Orders & Slippage',
        titleAr: 'هيكل العرض والطلب، الأوامر المحددة، والانزلاق السعري',
        formulaEn: 'Spread % = ((Best Ask − Best Bid) ÷ Mid Price) × 100',
        formulaAr: 'فارق السعر % = ((أفضل عرض بيع − أفضل طلب شراء) ÷ السعر الوسطي) × 100',
        summaryEn:
          'Limit orders guarantee price execution at your specified limit or better; market orders prioritize immediate speed but absorb order-book depth.',
        summaryAr:
          'الأمر المحدد يضمن عدم الشراء بأعلى من السعر الذي تحدده، بينما أمر السوق يُنفذ فوراً لكنه قد يتأثر بضعف السيولة (الانزلاق السعري).',
        workedExampleEn:
          'COMI Bid = 94.80 EGP, Ask = 95.00 EGP → Mid = 94.90 EGP, Spread = 0.21%. A large market buy sweeping 3 levels incurs slippage above 95.00.',
        workedExampleAr:
          'إذا كان أفضل طلب 94.80 ج.م وأفضل عرض 95.00 ج.م فالفارق 0.21%. تنفيذ أمر سوق ضخم قد يرفع متوسط الشراء فوق 95.00 ج.م.',
        pitfallEn:
          'Submitting market orders on illiquid small-caps during opening auctions frequently fills near upper price limits.',
        pitfallAr:
          'إدخال أوامر سوق على أسهم ضعيفة السيولة أو خلال مزاد الافتتاح قد ينفذ بسعر مرتفع جداً غير متوقع.',
      },
      {
        id: 'mkt-settlement',
        titleEn: 'Settlement Cycles (T+0, T+2), Circuit Breakers & Breadth',
        titleAr: 'دورات التسوية (T+0 و T+2)، إيقاف التداول، واتساع السوق',
        formulaEn: 'Advance/Decline Breadth Ratio = Advancers ÷ (Advancers + Decliners)',
        formulaAr: 'نسبة اتساع السوق = الأسهم الصاعدة ÷ (الصاعدة + الهابطة)',
        summaryEn:
          'Settlement transfers legal ownership and cash (T+2 standard on EGX, T+1 in US, T+0 intraday same-day window on eligible liquid EGX shares).',
        summaryAr:
          'التسوية هي نقل الملكية والسيولة النقدية رسمياً (T+2 في البورصة المصرية، T+1 في أمريكا، مع إتاحة T+0 في نفس الجلسة لقائمة أسهم مختارة).',
        workedExampleEn:
          'If 95 EGX stocks rise and 45 fall, breadth ratio = 67.9% — confirming broad risk-on participation rather than a 1-stock index spike.',
        workedExampleAr:
          'إذا ارتفع 95 سهماً مقابل هبوط 45 سهماً، تبلغ نسبة الصعود 67.9% مما يؤكد قوة شرائية حقيقية وليست مجرد صعود لسهم قيادي واحد.',
        pitfallEn:
          'Ex-Dividend eligibility requires owning the share before the record/ex-date under the exchange’s settlement calendar.',
        pitfallAr:
          'للاستحقاق في التوزيعات النقدية، يجب شراء السهم قبل تاريخ نهاية الحق وفق دورة تسوية البورصة.',
      },
    ],
    quiz: [
      {
        id: 'q-mkt-1',
        questionEn: 'Which order type protects you from paying above your chosen maximum entry price in thin liquidity?',
        questionAr: 'أي نوع من الأوامر يحميك من التنفيذ بسعر أعلى من السقف الذي حددته عند ضعف السيولة؟',
        optionsEn: ['Market Order', 'Limit Buy Order', 'Stop-Loss Market', 'At-the-Open Market'],
        optionsAr: ['أمر السوق (Market)', 'أمر الشراء المحدد (Limit Buy)', 'أمر إيقاف خسارة سوقي', 'أمر افتتاح بسعر السوق'],
        correctIndex: 1,
        explanationEn: 'A Limit Buy order executes only at or below your specified limit price.',
        explanationAr: 'أمر الشراء المحدد ينفذ فقط عند السعر المحدد أو أقل منه.',
      },
      {
        id: 'q-mkt-2',
        questionEn: 'When EGX30 rises +1.2% while market breadth is 28% (far more decliners than advancers), what does it signal?',
        questionAr: 'عند ارتفاع المؤشر الرئيسي +1.2% بينما نسبة اتساع السوق 28% فقط، ماذا يعني ذلك؟',
        optionsEn: [
          'Broad market rally',
          'Narrow index concentration carried by a few heavyweights',
          'Zero market liquidity',
          'Guaranteed dividend increase',
        ],
        optionsAr: [
          'صعود جماعي قوي في كل السوق',
          'تركّز الارتفاع في عدد محدود من الأسهم القيادية ذات الوزن النسبي العالي',
          'توقف التداول بالكامل',
          'زيادة مضمونة في الكوبونات',
        ],
        correctIndex: 1,
        explanationEn: 'Cap-weighted benchmarks can rise solely from 1-2 heavyweights while the broader market lags.',
        explanationAr: 'المؤشرات المرجحة برأس المال قد ترتفع بفعل سهم أو سهمين قياديين رغم تراجع أغلب أسهم السوق.',
      },
    ],
  },
  {
    id: 'economic',
    orderLabel: '03',
    titleEn: 'Macroeconomics & Monetary Policy',
    titleAr: 'الاقتصاد الكلي والسياسة النقدية وأسعار الصرف',
    subtitleEn: 'Fisher real yield, CBE/Fed interest rate transmission, CPI inflation & FX interest parity',
    subtitleAr: 'معادلة فيشر للعائد الحقيقي، فائدة البنك المركزي، التضخم، وتكافؤ أسعار الفائدة للصرف',
    labKind: 'MACRO',
    relatedRoute: '/economic',
    relatedRouteLabelEn: 'Open Economy & FX Dashboard',
    relatedRouteLabelAr: 'فتح لوحة الاقتصاد وأسعار الصرف',
    concepts: [
      {
        id: 'econ-fisher',
        titleEn: 'Fisher Equation: Nominal vs Real Interest Rate',
        titleAr: 'معادلة فيشر: العائد الاسمي مقابل العائد الحقيقي',
        formulaEn: 'Real Rate = ((1 + Nominal Rate) ÷ (1 + Inflation)) − 1',
        formulaAr: 'العائد الحقيقي = ((1 + الفائدة الاسمية) ÷ (1 + التضخم)) − 1',
        summaryEn:
          'Deposits paying 23% during 25% inflation actually lose real purchasing power; positive real yields tighten liquidity and support local currency stability.',
        summaryAr:
          'الادخار بعائد اسمي 23% في ظل تضخم 25% يعني تآكل القوة الشرائية فعلياً؛ بينما تحول العائد الحقيقي للموجب يجذب السيولة ويدعم استقرار العملة.',
        workedExampleEn:
          'Nominal Deposit = 23%, Inflation = 15% → Real Yield = (1.23 ÷ 1.15) − 1 = +6.96% real annual gain.',
        workedExampleAr:
          'إذا كانت الفائدة 23% والتضخم 15% فالعائد الحقيقي الموجب = (1.23 ÷ 1.15) − 1 = +6.96% سنوياً.',
        pitfallEn:
          'Subtracting nominal − inflation gives an approximation that overstates returns at high inflation rates; use exact division.',
        pitfallAr:
          'الطرح البسيط (الفائدة − التضخم) يعطي نتيجة تقريبية غير دقيقة عند معدلات التضخم المرتفعة؛ استخدم قسمة فيشر الدقيقة.',
      },
      {
        id: 'econ-parity',
        titleEn: 'Uncovered Interest Rate Parity (UIP) & Carry Trade',
        titleAr: 'تكافؤ أسعار الفائدة وتأثيره على سعر الصرف',
        formulaEn: 'Implied Forward FX = Spot × (1 + r_local) ÷ (1 + r_USD)',
        formulaAr: 'سعر الصرف الآجل الضمني = السعر الفوري × (1 + فائدة المحلي) ÷ (1 + فائدة الدولار)',
        summaryEn:
          'Capital flows compare domestic sovereign/T-bill yields against US Treasury yields adjusted for expected currency depreciation.',
        summaryAr:
          'تقارن رؤوس الأموال الأجنبية (تجارة الفائدة) عوائد أذون الخزانة المحلية بعوائد السندات الأمريكية مخصوماً منها مخاطر تغير سعر الصرف.',
        workedExampleEn:
          'With USD/EGP spot 53.96, EGP yield 24%, and USD yield 4.5%, implied 1Y parity forward is 53.96 × (1.24 ÷ 1.045) = 64.03 EGP.',
        workedExampleAr:
          'عند سعر فوري 53.96 ج.م وفائدة محلية 24% مقابل 4.5% للدولار، السعر الآجل الضمني النظري بعد عام هو 64.03 ج.م.',
        pitfallEn:
          'Carry inflows can stabilize spot FX temporarily, making short-term FX outperform theoretical forward parity until fiscal or trade shocks hit.',
        pitfallAr:
          'تدفقات الأموال الساخنة قد تحافظ على استقرار السعر الفوري مؤقتاً دون السعر الآجل النظري طالما الفجوة موجبة.',
      },
    ],
    quiz: [
      {
        id: 'q-econ-1',
        questionEn: 'Using the exact Fisher formula, if nominal T-bill yield is 24% and inflation is 20%, what is the real return?',
        questionAr: 'باستخدام معادلة فيشر الدقيقة، إذا كان عائد أذون الخزانة 24% والتضخم 20%، فما العائد الحقيقي؟',
        optionsEn: ['+4.00%', '+3.33%', '-4.00%', '+12.0%'],
        optionsAr: ['+4.00%', '+3.33%', '-4.00%', '+12.0%'],
        correctIndex: 1,
        explanationEn: '(1.24 / 1.20) - 1 = 0.0333 = +3.33%.',
        explanationAr: '(1.24 ÷ 1.20) − 1 = +3.33% عائد حقيقي موجب.',
      },
      {
        id: 'q-econ-2',
        questionEn: 'When a central bank raises overnight deposit rates above CPI inflation, equity valuation multiples usually:',
        questionAr: 'عندما يرفع البنك المركزي الفائدة لتفوق التضخم، كيف تتأثر مكررات تقييم الأسهم عادة؟',
        optionsEn: [
          'Expand indefinitely',
          'Compress because higher risk-free rates raise WACC discount rates',
          'Stop changing permanently',
          'Guaranteed to double earnings',
        ],
        optionsAr: [
          'ترتفع بلا حدود',
          'تنكمش نسبياً لأن ارتفاع العائد الخالي من المخاطر يرفع معدل خصم التدفقات (WACC)',
          'تثبت تماماً',
          'تضاعف أرباح الشركات تلقائياً',
        ],
        correctIndex: 1,
        explanationEn: 'Higher policy rates increase the discount rate and compete with equities for capital.',
        explanationAr: 'ارتفاع الفائدة الخالية من المخاطر يرفع تكلفة رأس المال ويجذب جزءاً من السيولة نحو أدوات الدخل الثابت.',
      },
    ],
  },
  {
    id: 'managerial_accounting',
    orderLabel: '04',
    titleEn: 'Managerial Accounting & Cost Control',
    titleAr: 'المحاسبة الإدارية وتحليل التكاليف والتعادل',
    subtitleEn: 'Fixed vs variable costs, Contribution Margin, CVP Break-Even, ABC costing & Variance analysis',
    subtitleAr: 'التكاليف الثابتة والمتغيرة، هامش المساهمة، نقطة التعادل (CVP)، التكلفة على أساس النشاط، والانحرافات',
    labKind: 'CVP',
    relatedRoute: '/calculators',
    relatedRouteLabelEn: 'Open Financial Calculators',
    relatedRouteLabelAr: 'فتح الحاسبات المالية',
    concepts: [
      {
        id: 'ma-cvp',
        titleEn: 'Contribution Margin, Break-Even Point (CVP) & Operating Leverage',
        titleAr: 'هامش المساهمة، نقطة التعادل (CVP)، والرافعة التشغيلية',
        formulaEn: 'BEP Units = Fixed Costs ÷ (Price − Variable Cost) · DOL = Total CM ÷ EBIT',
        formulaAr: 'وحدات التعادل = التكاليف الثابتة ÷ (السعر − المتغيرة) · الرافعة التشغيلية = هامش المساهمة ÷ ربح التشغيل',
        summaryEn:
          'Contribution Margin measures how much each sold unit contributes toward covering fixed overhead before generating pure operating profit (EBIT).',
        summaryAr:
          'هامش المساهمة يقيس الفائض من كل وحدة مباعة بعد تغطية تكلفتها المتغيرة، لتغطية التكاليف الثابتة أولاً ثم تحقيق الأرباح التشغيلية.',
        workedExampleEn:
          'Selling Price = 500 EGP, Variable Cost = 300 EGP → Unit CM = 200 EGP (40%). If Fixed Costs = 1,200,000 EGP → BEP = 6,000 units (3.0M EGP revenue).',
        workedExampleAr:
          'سعر البيع 500 ج.م، التكلفة المتغيرة 300 ج.م ← هامش المساهمة 200 ج.م (40%). مع تكاليف ثابتة 1.2 مليون ← التعادل = 6,000 وحدة.',
        pitfallEn:
          'Companies with high fixed costs (high DOL) enjoy explosive profit growth above break-even, but suffer steep losses if volume dips 15%.',
        pitfallAr:
          'الشركات ذات التكاليف الثابتة المرتفعة تحقق قفزات ربحية قوية بعد التعادل، لكنها تواجه خسائر حادة عند تراجع المبيعات.',
      },
      {
        id: 'ma-variance',
        titleEn: 'Activity-Based Costing (ABC), Budget Variances & DuPont ROE',
        titleAr: 'محاسبة التكاليف بالنشاط (ABC)، تحليل الانحرافات، ونموذج ديبونت',
        formulaEn: 'ROE = Net Profit Margin × Asset Turnover × Financial Leverage',
        formulaAr: 'العائد على حقوق الملكية = هامش الربح × معدل دوران الأصول × الرافعة المالية',
        summaryEn:
          'Variance analysis splits cost overruns into Price Variance (paying more per unit of input) vs Efficiency/Quantity Variance (using more raw hours or material).',
        summaryAr:
          'تحليل الانحرافات يفصل بين انحراف السعر (تغير سعر المادة الخام) وانحراف الكفاءة (كمية الهدر أو ساعات العمل المستخدمة فعلياً).',
        workedExampleEn:
          'ABC assigns overhead using real cost drivers (machine setups, purchase orders) rather than flat labor hours, preventing cross-subsidizing complex products.',
        workedExampleAr:
          'نظام ABC يوزع التكاليف غير المباشرة حسب مسببات التكلفة الفعلية (عدد أوامر الشراء أو التجهيز) بدلاً من توزيع عشوائي يشوه تسعير المنتجات.',
        pitfallEn:
          'Evaluating factory managers on total static budget without flexing for actual production volume creates false favorable variances when output falls.',
        pitfallAr:
          'مقارنة التكاليف الفعلية بموازنة ثابتة دون تعديلها بمستوى الإنتاج الفعلي (الموازنة المرنة) يعطي مؤشرات مضللة.',
      },
    ],
    quiz: [
      {
        id: 'q-ma-1',
        questionEn: 'A factory has fixed costs of 800,000, selling price 250, and variable cost 150. How many units to break even?',
        questionAr: 'مصنع تكاليفه الثابتة 800,000 وسعر البيع 250 والتكلفة المتغيرة 150. كم وحدة لتحقيق التعادل؟',
        optionsEn: ['3,200 units', '5,333 units', '8,000 units', '10,000 units'],
        optionsAr: ['3,200 وحدة', '5,333 وحدة', '8,000 وحدة', '10,000 وحدة'],
        correctIndex: 2,
        explanationEn: 'Unit CM = 250 - 150 = 100. Break-Even = 800,000 / 100 = 8,000 units.',
        explanationAr: 'هامش المساهمة للوحدة = 250 − 150 = 100. نقطة التعادل = 800,000 ÷ 100 = 8,000 وحدة.',
      },
      {
        id: 'q-ma-2',
        questionEn: 'Why is Activity-Based Costing (ABC) superior to single plant-wide overhead allocation?',
        questionAr: 'لماذا يتفوق نظام التكلفة على أساس النشاط (ABC) على توزيع المصاريف غير المباشرة بمعدل موحد؟',
        optionsEn: [
          'It eliminates all fixed costs',
          'It traces indirect overhead to exact activities and complexity drivers per product',
          'It ignores direct materials',
          'It replaces cash flow statements',
        ],
        optionsAr: [
          'يلغي جميع التكاليف الثابتة',
          'يربط المصاريف غير المباشرة بمسبباتها الحقيقية لكل منتج بدقة تسعير عالية',
          'يتجاهل المواد الخام المباشرة',
          'يحل محل قائمة التدفقات النقدية',
        ],
        correctIndex: 1,
        explanationEn: 'ABC prevents low-volume custom products from appearing artificially cheap at the expense of high-volume staples.',
        explanationAr: 'يمنع نظام ABC تشويه تكلفة المنتجات المعقدة على حساب المنتجات القياسية.',
      },
    ],
  },
  {
    id: 'valuation',
    orderLabel: '05',
    titleEn: 'Corporate Valuation Methods',
    titleAr: 'طرق تقييم الشركات والأصول المالية',
    subtitleEn: 'Discounted Cash Flow (DCF), WACC, EV/EBITDA & P/E multiples, DDM & Graham Margin of Safety',
    subtitleAr: 'التدفقات النقدية المخصومة (DCF)، تكلفة رأس المال WACC، مضاعفات EV/EBITDA و P/E، ونموذج جراهام',
    labKind: 'DCF',
    relatedRoute: '/fundamental',
    relatedRouteLabelEn: 'Open Company Financials',
    relatedRouteLabelAr: 'فتح التحليل الأساسي للشركات',
    concepts: [
      {
        id: 'val-dcf',
        titleEn: 'Discounted Cash Flow (DCF) & WACC Enterprise Value',
        titleAr: 'نموذج خصم التدفقات النقدية الحرة (DCF) وتكلفة رأس المال (WACC)',
        formulaEn: 'EV = Σ FCF_t ÷ (1 + WACC)^t + Terminal Value ÷ (1 + WACC)^n · Equity = EV − Net Debt',
        formulaAr: 'قيمة المنشأة EV = مجموع القيمة الحالية للتدفقات + القيمة النهائية · قيمة الأسهم = EV − صافي الدين',
        summaryEn:
          'Intrinsic value equals the present value of all future Free Cash Flows to the Firm (FCFF) discounted by Weighted Average Cost of Capital (WACC).',
        summaryAr:
          'القيمة العادلة للشركة هي القيمة الحالية لكل التدفقات النقدية الحرة المستقبلية مخصومة بتكلفة رأس المال المرجحة (WACC) مطروحاً منها صافي الديون.',
        workedExampleEn:
          'If 5-yr PV of FCF = 1.8B, PV of Terminal Value = 4.2B, and Net Debt = 1.0B across 500M shares → Equity = 5.0B → Fair Value = 10.00/share.',
        workedExampleAr:
          'إذا بلغت القيمة الحالية للتدفقات 1.8 مليار والقيمة النهائية 4.2 مليار وصافي الدين ملياراً على 500 مليون سهم ← قيمة الأسهم 5 مليار (10.00 ج.م للسهم).',
        pitfallEn:
          'Setting Terminal Growth (g) near or above WACC inflates DCF fair value unrealistically; always check Terminal % of total EV (<75%).',
        pitfallAr:
          'وضع معدل نمو أبدي قريب من تكلفة رأس المال يضخم القيمة بشكل وهمي؛ تأكد أن القيمة النهائية متوازنة وأن g أقل من نمو الناتج الاسمي.',
      },
      {
        id: 'val-multiples',
        titleEn: 'Relative Multiples (P/E, EV/EBITDA, P/B) & DDM / Graham Number',
        titleAr: 'التقييم النسبي بالمضاعفات (P/E و EV/EBITDA) ونموذج جراهام والتوزيعات',
        formulaEn: 'DDM Value = D1 ÷ (Ke − g) · Graham = √(22.5 × EPS × BVPS)',
        formulaAr: 'نموذج التوزيعات = التوزيع المتوقع ÷ (العائد المطلوب − النمو) · رقم جراهام = جذر(22.5 × ربح السهم × القيمة الدفترية)',
        summaryEn:
          'EV/EBITDA neutralizes capital-structure (debt) differences across peers, whereas P/E reflects post-interest bottom-line earnings for equity holders.',
        summaryAr:
          'مضاعف EV/EBITDA يُحيّد أثر اختلاف الديون والضرائب عند مقارنة الشركات الصناعية، بينما يلائم P/B و P/E قطاع البنوك والمؤسسات المالية.',
        workedExampleEn:
          'Bank stock with EPS = 18 EGP and Book Value/share = 72 EGP → Graham Intrinsic Anchor = √(22.5 × 18 × 72) = 170.76 EGP.',
        workedExampleAr:
          'بنك ربحية سهمه 18 ج.م وقيمته الدفترية 72 ج.م ← قيمة جراهام التحفظية = جذر(22.5 × 18 × 72) = 170.76 ج.م للسهم.',
        pitfallEn:
          'A low P/E caused by a one-off land or asset sale is a value trap — normalize recurring operating EBITDA and cash conversion first.',
        pitfallAr:
          'انخفاض مضاعف الربحية P/E نتيجة أرباح غير متكررة (بيع أصل) يُعد فخاً تقييمياً؛ اعتمد على الأرباح التشغيلية المستمرة فقط.',
      },
    ],
    quiz: [
      {
        id: 'q-val-1',
        questionEn: 'In a DCF model, how do you bridge from Enterprise Value (EV) to Fair Equity Value?',
        questionAr: 'في نموذج DCF، كيف ننتقل من قيمة المنشأة الإجمالية (EV) إلى القيمة العادلة لحقوق المساهمين؟',
        optionsEn: [
          'Add Total Debt and subtract Cash',
          'Subtract Net Debt (Total Debt − Cash & Equivalents)',
          'Multiply EV by Dividend Yield',
          'Divide EV by P/E ratio',
        ],
        optionsAr: [
          'إضافة الديون وطرح النقدية',
          'طرح صافي الدين (إجمالي الديون − النقدية)',
          'ضرب EV في عائد التوزيع',
          'قسمة EV على مكرر الربحية',
        ],
        correctIndex: 1,
        explanationEn: 'EV belongs to both debt and equity holders, so subtracting Net Debt leaves Equity Value.',
        explanationAr: 'قيمة المنشأة تخص الدائنين والمساهمين معاً، لذا بطرح صافي الدين تتبقى قيمة حقوق المساهمين.',
      },
      {
        id: 'q-val-2',
        questionEn: 'Which multiple is preferred when comparing two industrial firms with very different debt levels?',
        questionAr: 'أي مضاعف تقييم يُفضّل عند مقارنة شركتين صناعيتين تختلفان بشدة في حجم المديونية؟',
        optionsEn: ['P/E Ratio', 'EV / EBITDA', 'Dividend Yield', 'Price / Sales only'],
        optionsAr: ['مكرر الربحية P/E', 'EV / EBITDA (قيمة المنشأة إلى الأرباح قبل الفوائد والضرائب والإهلاك)', 'عائد الكوبون فقط', 'السعر إلى المبيعات'],
        correctIndex: 1,
        explanationEn: 'EV/EBITDA measures pre-interest, pre-tax operating cash flow relative to total firm value.',
        explanationAr: 'مضاعف EV/EBITDA يقيس الأداء التشغيلي قبل الفوائد والضرائب ويُزيل تشوه هيكل التمويل.',
      },
    ],
  },
  {
    id: 'fundamental',
    orderLabel: '06',
    titleEn: 'Main (Fundamental) & Shariah Analysis',
    titleAr: 'التحليل الأساسي والمالي والفحص الشرعي (AAOIFI)',
    subtitleEn: 'Three financial statements, Cash Conversion Cycle, Quality of Earnings & AAOIFI 30/30/33 Rules',
    subtitleAr: 'القوائم المالية الثلاث، دورة التحول النقدي، جودة الأرباح، ومعايير أيوفي الشرعية 30% / 33%',
    labKind: 'SHARIAH',
    relatedRoute: '/shariah',
    relatedRouteLabelEn: 'Open Halal Screening (AAOIFI)',
    relatedRouteLabelAr: 'فتح شاشة الأسهم الشرعية',
    concepts: [
      {
        id: 'fund-statements',
        titleEn: 'Quality of Earnings: Operating Cash Flow vs Net Income',
        titleAr: 'جودة الأرباح: التدفق التشغيلي مقابل صافي الربح الدفتري',
        formulaEn: 'Cash Conversion = Operating Cash Flow ÷ Net Income · Current Ratio = CA ÷ CL',
        formulaAr: 'جودة التحول النقدي = التدفق النقدي التشغيلي ÷ صافي الربح · التداول = الأصول المتداولة ÷ الالتزامات المتداولة',
        summaryEn:
          'Net income can look strong from aggressive credit sales, while Operating Cash Flow reveals real cash collected into the bank after inventory & receivables.',
        summaryAr:
          'قد يبدو صافي الربح مرتفعاً من مبيعات آجلة، لكن قائمة التدفقات النقدية التشغيلية تكشف النقدية الفعلية الداخلة لخزينة الشركة.',
        workedExampleEn:
          'A firm posting 400M Net Profit with 460M Operating Cash Flow (115% conversion) confirms high earnings quality and safe dividend capacity.',
        workedExampleAr:
          'شركة تحقق 400 مليون صافي ربح بتدفق نقدي تشغيلي 460 مليون (تحول نقدي 115%) تؤكد أرباحاً حقيقية وقدرة عالية على التوزيعات.',
        pitfallEn:
          'Rising net income paired with surging accounts receivable and negative operating cash flow is a classic red flag.',
        pitfallAr:
          'نمو الأرباح المحاسبية بالتزامن مع تضخم أوراق القبض وتدفق تشغيلي سالب هو مؤشر خطر واضح على ضعف التحصيل.',
      },
      {
        id: 'fund-aaoifi',
        titleEn: 'AAOIFI Shariah Standard #21 Quantitative Thresholds',
        titleAr: 'الضوابط الكمية لمعيار أيوفي الشرعي رقم 21',
        formulaEn: 'Interest Debt < 30% Market Cap · Interest Deposits < 30% · Impure Income ≤ 5%',
        formulaAr: 'الديون الربوية < 30% من القيمة السوقية · الإيداعات الربوية < 30% · الإيرادات المختلطة ≤ 5%',
        summaryEn:
          'Beyond core business halal screening (excluding conventional banks, alcohol, gambling, tobacco), AAOIFI enforces strict balance-sheet caps under 30%.',
        summaryAr:
          'بعد التأكد من مشروعية النشاط الأساسي، يشترط معيار أيوفي ألا تتجاوز الديون الربوية أو الإيداعات ذات الفائدة 30% من القيمة السوقية للشركة.',
        workedExampleEn:
          'Market Cap = 20B EGP, Conventional Debt = 3.2B (16%), Cash Deposits = 2.0B (10%), Non-operating interest income = 1.5% → COMPLIANT.',
        workedExampleAr:
          'قيمة سوقية 20 مليار، قروض بفائدة 3.2 مليار (16%)، ودائع 2 مليار (10%)، فوائد غير تشغيلية 1.5% ← متوافق شرعياً مع تطهير 1.5% من التوزيعات.',
        pitfallEn:
          'Some indices test debt against Total Assets (33%), whereas strict AAOIFI tests against Trailing 12M Market Capitalization (<30%).',
        pitfallAr:
          'تختلف بعض المعايير في قياس الدين إلى الأصول (33%) مقارنة بمعيار أيوفي الأكثر تحفظاً المنسوب للقيمة السوقية (<30%).',
      },
    ],
    quiz: [
      {
        id: 'q-fund-1',
        questionEn: 'Under AAOIFI Standard #21, what is the maximum allowed ratio of interest-bearing debt to market capitalization?',
        questionAr: 'وفقاً لمعيار أيوفي الشرعي، ما هو الحد الأقصى المسموح به للديون الربوية من القيمة السوقية؟',
        optionsEn: ['10%', 'Less than 30%', '50%', '75%'],
        optionsAr: ['10%', 'أقل من 30%', '50%', '75%'],
        correctIndex: 1,
        explanationEn: 'AAOIFI caps both conventional interest-bearing debt and interest-bearing deposits strictly below 30% of market cap.',
        explanationAr: 'يشترط معيار أيوفي بقاء كل من الديون والإيداعات الربوية دون نسبة 30% من القيمة السوقية.',
      },
      {
        id: 'q-fund-2',
        questionEn: 'Which metric best verifies whether reported accounting profits actually turned into spendable cash?',
        questionAr: 'أي مؤشر يتحقق مما إذا كانت الأرباح الدفترية قد تحولت فعلياً إلى نقدية قابلة للتوزيع؟',
        optionsEn: [
          'Operating Cash Flow to Net Income ratio',
          'Share count only',
          '52-week stock price high',
          'Intraday beta',
        ],
        optionsAr: [
          'نسبة التدفق النقدي التشغيلي إلى صافي الربح',
          'عدد الأسهم المصدرة فقط',
          'أعلى سعر في 52 أسبوعاً',
          'معامل بيتا اليومي',
        ],
        correctIndex: 0,
        explanationEn: 'Operating Cash Flow / Net Income ≥ 80–100% confirms genuine cash earnings without working-capital bloat.',
        explanationAr: 'نسبة التدفق النقدي التشغيلي لصافي الربح تؤكد التحصيل النقدي الفعلي دون تضخم في المخزون أو المديونيات.',
      },
    ],
  },
  {
    id: 'technical',
    orderLabel: '07',
    titleEn: 'Technical Analysis & Chart Craft',
    titleAr: 'التحليل الفني وقراءة الرسوم البيانية',
    subtitleEn: 'Candlesticks, Support/Resistance & Volume Profile POC, RSI, MACD, Bollinger, Fibonacci & Risk-Reward',
    subtitleAr: 'الشموع اليابانية، الدعوم والمقاومات، مؤشرات RSI و MACD، فيبوناتشي، وإدارة المخاطرة والعائد',
    labKind: 'TECHNICAL',
    relatedRoute: '/technical',
    relatedRouteLabelEn: 'Open Native Chart Screen',
    relatedRouteLabelAr: 'فتح شاشة الشارت المتقدمة',
    concepts: [
      {
        id: 'ta-momentum',
        titleEn: 'Trend vs Momentum: EMA 50/200, RSI (14) & MACD Convergence',
        titleAr: 'الاتجاه مقابل الزخم: المتوسطات الأسية ومؤشرا RSI و MACD',
        formulaEn: 'RSI = 100 − (100 ÷ (1 + AvgGain ÷ AvgLoss)) · MACD = EMA12 − EMA26',
        formulaAr: 'مؤشر القوة النسبية RSI يقيس سرعة الزخم (30 تشبع بيع / 70 تشبع شراء) · MACD = EMA12 − EMA26',
        summaryEn:
          'Trend indicators (EMA50, EMA200, SuperTrend) define the directional tide; oscillators (RSI, Stochastic, MACD) time pullbacks without fighting the primary trend.',
        summaryAr:
          'مؤشرات الاتجاه تحدد المسار العام الصاعد أو الهابط، بينما تحدد المذبذبات مناطق التشبع والتصحيح المثالية للدخول مع الاتجاه.',
        workedExampleEn:
          'When price holds above EMA200, pulls back to EMA50 with RSI dipping to 42 and a MACD histogram flip positive, risk-to-reward favors continuation.',
        workedExampleAr:
          'عند استقرار السعر فوق EMA200 وتصحيحه نحو EMA50 مع تراجع RSI لمستوى 42 وانعكاس هيستوجرام MACD للموجب، تتحسن نسبة العائد للمخاطرة.',
        pitfallEn:
          'Shorting solely because RSI > 70 during a strong breakout frequently gets squeezed — overbought can stay overbought in strong trends.',
        pitfallAr:
          'البيع لمجرد وصول RSI فوق 70 في اتجاه صاعد قوي يُعد خطأ شائعاً؛ الزخم القوي قد يبقي المؤشر مرتفعاً لأسابيع.',
      },
      {
        id: 'ta-risk',
        titleEn: 'Support/Resistance, Fibonacci & Position Sizing (R:R)',
        titleAr: 'الدعوم والمقاومات، تصحيحات فيبوناتشي، وإدارة حجم الصفقة',
        formulaEn: 'Position Shares = (Account Capital × Risk%) ÷ (Entry − Stop Loss)',
        formulaAr: 'عدد الأسهم المناسب = (رأس المال × نسبة المخاطرة%) ÷ (سعر الدخول − وقف الخسارة)',
        summaryEn:
          'Draw horizontal S/R levels on the FMIP native chart around high-volume swing pivots and 38.2%/61.8% Fibonacci zones, keeping Target ≥ 2× Stop risk.',
        summaryAr:
          'استخدم أداة رسم الخطوط الأفقية في الشارت لتحديد الدعوم والمقاومات ومستويات 61.8% فيبوناتشي، مع الالتزام بنسبة عائد إلى مخاطرة لا تقل عن 2:1.',
        workedExampleEn:
          'Capital = 200,000 EGP, max risk 1.5% (3,000 EGP). Entry = 80, Stop = 74 (risk/share = 6) → Size = 500 shares; Target 95 gives R:R = 2.5x.',
        workedExampleAr:
          'رأس مال 200 ألف ومخاطرة 1.5% (3,000 ج.م). دخول عند 80 ووقف خسارة 74 (فارق 6 ج.م) ← حجم الصفقة 500 سهم؛ والهدف 95 يحقق 2.5:1.',
        pitfallEn:
          'Moving stop-loss lower after entry destroys portfolio risk discipline and turns small planned losses into catastrophic drawdowns.',
        pitfallAr:
          'تحريك أمر وقف الخسارة للأسفل بعد الدخول يحول الخسارة المحسوبة الصغيرة إلى استنزاف كبير للمحفظة.',
      },
    ],
    quiz: [
      {
        id: 'q-ta-1',
        questionEn: 'With 100,000 EGP capital, 2% max account risk, Entry at 50 EGP, and Stop-Loss at 46 EGP, how many shares should you buy?',
        questionAr: 'برأس مال 100,000 ج.م ومخاطرة قصوى 2%، دخول عند 50 ووقف خسارة عند 46، ما حجم المركز الصحيح؟',
        optionsEn: ['200 shares', '500 shares', '1,000 shares', '2,000 shares'],
        optionsAr: ['200 سهم', '500 سهم', '1,000 سهم', '2,000 سهم'],
        correctIndex: 1,
        explanationEn: 'Risk budget = 2,000 EGP. Risk per share = 50 - 46 = 4 EGP. 2,000 / 4 = 500 shares.',
        explanationAr: 'ميزانية المخاطرة = 2,000 ج.م. المخاطرة للسهم = 4 ج.م. العدد = 2,000 ÷ 4 = 500 سهم.',
      },
      {
        id: 'q-ta-2',
        questionEn: 'What does Volume Profile Point of Control (POC) indicate on a chart?',
        questionAr: 'ماذا يمثل مستوى نقطة التحكم (POC) في بصمة الحجم (Volume Profile)؟',
        optionsEn: [
          'The lowest trading volume day',
          'The exact price level with the highest executed volume (institutional equilibrium)',
          'The company IPO date',
          'A tax rate',
        ],
        optionsAr: [
          'أقل يوم في حجم التداول',
          'المستوى السعري الذي شهد أكبر حجم تداول فعلي وتوازن مؤسسي',
          'تاريخ طرح الشركة',
          'نسبة الضريبة المستحقة',
        ],
        correctIndex: 1,
        explanationEn: 'POC marks the highest-volume price node, often acting as a powerful support/resistance magnet.',
        explanationAr: 'نقطة التحكم تحدد المنطقة السعرية الأعلى سيولة وتعمل غالباً كمغناطيس أو دعم/مقاومة رئيسية.',
      },
    ],
  },
  {
    id: 'banking_exchange',
    orderLabel: '08',
    titleEn: 'Banking Operations & FX Exchange Processes',
    titleAr: 'العمليات المصرفية وشركات الصرافة والمقاصة',
    subtitleEn: 'NIM, LDR, Basel III CAR & LCR, RTGS/SWIFT/MCDR clearing, FX desk bid-ask spreads & LC/LG trade finance',
    subtitleAr: 'صافي هامش الفائدة NIM، كفاية رأس المال بازل 3، المقاصة والتحويلات SWIFT/RTGS/MCDR، وفروق الصرافة والاعتمادات',
    labKind: 'BANKING',
    relatedRoute: '/stocks',
    relatedRouteLabelEn: 'Inspect Listed Bank Stocks',
    relatedRouteLabelAr: 'تحليل أسهم البنوك المدرجة',
    concepts: [
      {
        id: 'bank-ratios',
        titleEn: 'Core Bank Economics: NIM, LDR & Basel III Capital Adequacy (CAR)',
        titleAr: 'اقتصاديات البنوك: هامش الفائدة (NIM)، القروض للودائع (LDR)، وبازل 3',
        formulaEn: 'NIM = (Interest Earned − Interest Paid) ÷ Earning Assets · CAR = Regulatory Capital ÷ RWA',
        formulaAr: 'NIM = صافي عائد الفوائد ÷ الأصول المدرة للعائد · كفاية رأس المال CAR = القاعدة الرأسمالية ÷ الأصول المرجحة بالمخاطر',
        summaryEn:
          'Banks earn Net Interest Margin (NIM) between loan/treasury yields and deposit costs while maintaining LDR liquidity buffers and Basel III CAR > 12.5%.',
        summaryAr:
          'تحقق البنوك أرباحها من فارق العائد على القروض وأذون الخزانة وتكلفة الودائع (NIM)، مع الحفاظ على نسبة توظيف آمنة وملاءة رأسمالية فوق متطلبات بازل 3.',
        workedExampleEn:
          'Earning Assets = 800B yielding 20%, Deposits = 700B costing 13% → Interest Income 160B − Expense 91B = 69B NII → NIM = 8.63%.',
        workedExampleAr:
          'أصول مدرة 800 مليار بعائد 20% وودائع 700 مليار بتكلفة 13% ← صافي الدخل من العائد 69 مليار بهامش NIM ممتاز 8.63%.',
        pitfallEn:
          'High NIM paired with surging Non-Performing Loans (NPLs) means provisions will erode net income during recessions.',
        pitfallAr:
          'ارتفاع هامش الفائدة لا يكفي وحده إذا تدهورت جودة المحفظة الائتمانية وارتفعت مخصصات الديون المتعثرة.',
      },
      {
        id: 'bank-fx-clearing',
        titleEn: 'Clearing (MCDR / RTGS / SWIFT), FX Bureau Spreads & Trade Finance (LC/LG)',
        titleAr: 'المقاصة والتسوية (مصر للمقاصة / RTGS / SWIFT)، مكاتب الصرافة، والاعتمادات المستندية',
        formulaEn: 'FX Desk Gross Margin = (Ask Rate − Bid Rate) × USD Volume · Net Cycle = Order → Match → Clearing → DVP',
        formulaAr: 'هامش مكتب الصرافة = (سعر البيع − سعر الشراء) × حجم الدولار المتداول · التسوية = تسليم مقابل دفع DVP',
        summaryEn:
          'Interbank large transfers clear in real time via RTGS & cross-border SWIFT ISO 20022; stock trades clear Delivery-versus-Payment via MCDR; importers use Letters of Credit (LC) and Guarantees (LG).',
        summaryAr:
          'تُنفذ التحويلات اللحظية الكبرى عبر شبكة RTGS والتحويلات الدولية عبر SWIFT، وتتم تسوية الأسهم عبر مصر للمقاصة (DVP)، بينما يعتمد المستوردون على الاعتمادات المستندية (LC) وخطابات الضمان (LG).',
        workedExampleEn:
          'If an FX desk buys USD at 53.85 EGP and sells at 54.05 EGP (0.20 EGP spread / 0.37%), $5M daily volume generates 1,000,000 EGP gross FX spread.',
        workedExampleAr:
          'شراء الدولار بسعر 53.85 ج.م وبيعه بسعر 54.05 ج.م (فارق 0.20 ج.م أو 0.37%) على تداول يومي 5 مليون دولار يحقق 1,000,000 ج.م إجمالي هامش تداول.',
        pitfallEn:
          'Confusing SWIFT messaging (payment instruction transport) with settlement (nostro/vostro account funding) causes reconciliation delays in cross-border trades.',
        pitfallAr:
          'الخلط بين رسالة سويفت (أمر تحويل) وبين التغطية الفعلية في حسابات المراسلين (Nostro/Vostro) يفسر تأخر بعض الحوالات الدولية.',
      },
    ],
    quiz: [
      {
        id: 'q-bank-1',
        questionEn: 'What does MCDR perform for Egyptian Exchange (EGX) equity trades under Delivery-versus-Payment (DVP)?',
        questionAr: 'ما الدور الأساسي لشركة مصر للمقاصة (MCDR) في تسوية صفقات البورصة؟',
        optionsEn: [
          'Printing paper banknotes',
          'Central depository, clearing & simultaneous transfer of shares against cash settlement',
          'Setting CBE overnight policy rates',
          'Approving IPO prospectuses alone',
        ],
        optionsAr: [
          'طباعة الأوراق النقدية',
          'الحفظ المركزي والمقاصة وضمان تسليم الأسهم بالتزامن مع سداد النقدية (DVP)',
          'تحديد سعر فائدة البنك المركزي',
          'اعتماد نشرات الاكتتاب منفردة',
        ],
        correctIndex: 1,
        explanationEn: 'MCDR ensures counterparty settlement finality so shares only transfer when cash settles.',
        explanationAr: 'تضمن مصر للمقاصة مبدأ التسليم مقابل الدفع لحماية البائع والمشتري من مخاطر التعثر.',
      },
      {
        id: 'q-bank-2',
        questionEn: 'In international trade finance, which banking instrument guarantees payment to an exporter once compliant shipping documents are presented?',
        questionAr: 'في تمويل التجارة الدولية، أي أداة مصرفية تضمن سداد قيمة البضاعة للمصدر فور تقديم مستندات شحن مطابقة؟',
        optionsEn: [
          'Letter of Credit (LC)',
          'Retail Checking Deposit',
          'Zero-Coupon Treasury Bill',
          'Simple Equity Limit Order',
        ],
        optionsAr: [
          'الاعتماد المستندي (Letter of Credit - LC)',
          'حساب التوفير للأفراد',
          'أذون الخزانة الصفرية',
          'أمر شراء أسهم محدد',
        ],
        correctIndex: 0,
        explanationEn: 'An irrevocable Letter of Credit places the issuing bank’s creditworthiness behind the buyer upon document verification.',
        explanationAr: 'الاعتماد المستندي غير القابل للإلغاء يجعل البنك المصدر ضامناً للسداد بمجرد مطابقة بوليصة الشحن والفواتير.',
      },
    ],
  },
];
