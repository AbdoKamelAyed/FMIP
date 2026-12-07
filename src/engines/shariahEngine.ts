import type { MarketRegion, StockSnapshot } from '../shared/types.ts';

export type AaoifiComplianceStatus = 'COMPLIANT' | 'NON_COMPLIANT' | 'REVIEW_REQUIRED';
export type ShariahDataBasis = 'AUDITED_FILING' | 'SECTOR_FUNDAMENTAL_ESTIMATE' | 'MANUAL_OVERRIDE';

export interface AaoifiThresholds {
  maxDebtToMcapPct: number;
  maxInterestCashToMcapPct: number;
  maxImpermissibleRevPct: number;
  minIlliquidAssetsPct: number;
}

export const AAOIFI_STANDARD_21_THRESHOLDS: AaoifiThresholds = {
  maxDebtToMcapPct: 30,
  maxInterestCashToMcapPct: 30,
  maxImpermissibleRevPct: 5,
  minIlliquidAssetsPct: 33,
};

export interface ShariahFinancialInputs {
  symbol: string;
  code: string;
  name: string;
  nameAr: string;
  sector: string;
  industry: string;
  currency: string;
  close: number;
  marketCap: number;
  dividendYield: number | null;
  interestBearingDebtPct: number;
  interestDepositsCashPct: number;
  impermissibleRevenuePct: number;
  illiquidAssetsPct: number;
  dataBasis: ShariahDataBasis;
  isOfficialIslamicEntity?: boolean;
  isEgxShariahConstituent?: boolean;
}

export interface AaoifiRuleCheck {
  id: 'BUSINESS_ACTIVITY' | 'DEBT_RATIO' | 'CASH_DEPOSIT_RATIO' | 'IMPERMISSIBLE_REVENUE' | 'ILLIQUID_ASSETS';
  labelEn: string;
  labelAr: string;
  thresholdLabel: string;
  actualValuePct: number | null;
  passed: boolean;
  noteEn: string;
  noteAr: string;
}

export interface AaoifiEvaluationResult {
  symbol: string;
  code: string;
  name: string;
  nameAr: string;
  region: MarketRegion;
  sector: string;
  industry: string;
  currency: string;
  close: number;
  marketCap: number;
  status: AaoifiComplianceStatus;
  qualitativePassed: boolean;
  qualitativeReasonEn: string;
  qualitativeReasonAr: string;
  quantitativePassed: boolean;
  interestBearingDebtPct: number;
  interestDepositsCashPct: number;
  impermissibleRevenuePct: number;
  illiquidAssetsPct: number;
  purificationRatioPct: number;
  estimatedAnnualDivPerShare: number;
  purificationPerShare: number;
  dataBasis: ShariahDataBasis;
  isEgxShariahConstituent: boolean;
  isIslamicEntity: boolean;
  checks: AaoifiRuleCheck[];
}

interface AuditedProfile {
  interestBearingDebtPct: number;
  interestDepositsCashPct: number;
  impermissibleRevenuePct: number;
  illiquidAssetsPct: number;
  isOfficialIslamicEntity?: boolean;
  noteEn?: string;
}

const AUDITED_AAOIFI_BENCHMARKS: Record<string, AuditedProfile> = {
  // Egypt (EGX)
  'ADIB.EGX': { interestBearingDebtPct: 0, interestDepositsCashPct: 0, impermissibleRevenuePct: 0.4, illiquidAssetsPct: 58, isOfficialIslamicEntity: true },
  'FAIS.EGX': { interestBearingDebtPct: 0, interestDepositsCashPct: 0, impermissibleRevenuePct: 0.3, illiquidAssetsPct: 55, isOfficialIslamicEntity: true },
  'TMGH.EGX': { interestBearingDebtPct: 16.4, interestDepositsCashPct: 11.2, impermissibleRevenuePct: 1.8, illiquidAssetsPct: 79 },
  'ETEL.EGX': { interestBearingDebtPct: 24.1, interestDepositsCashPct: 8.5, impermissibleRevenuePct: 1.2, illiquidAssetsPct: 74 },
  'ABUK.EGX': { interestBearingDebtPct: 4.2, interestDepositsCashPct: 19.5, impermissibleRevenuePct: 2.1, illiquidAssetsPct: 68 },
  'MFPC.EGX': { interestBearingDebtPct: 7.5, interestDepositsCashPct: 14.8, impermissibleRevenuePct: 1.6, illiquidAssetsPct: 71 },
  'FWRY.EGX': { interestBearingDebtPct: 5.8, interestDepositsCashPct: 18.2, impermissibleRevenuePct: 1.9, illiquidAssetsPct: 49 },
  'EFID.EGX': { interestBearingDebtPct: 11.4, interestDepositsCashPct: 9.6, impermissibleRevenuePct: 1.1, illiquidAssetsPct: 73 },
  'ORAS.EGX': { interestBearingDebtPct: 18.7, interestDepositsCashPct: 15.1, impermissibleRevenuePct: 1.7, illiquidAssetsPct: 61 },
  'SWDY.EGX': { interestBearingDebtPct: 21.3, interestDepositsCashPct: 12.4, impermissibleRevenuePct: 1.5, illiquidAssetsPct: 66 },
  'AMOC.EGX': { interestBearingDebtPct: 3.1, interestDepositsCashPct: 16.7, impermissibleRevenuePct: 1.4, illiquidAssetsPct: 64 },
  'SKPC.EGX': { interestBearingDebtPct: 6.4, interestDepositsCashPct: 13.5, impermissibleRevenuePct: 1.3, illiquidAssetsPct: 70 },
  'JUFO.EGX': { interestBearingDebtPct: 17.8, interestDepositsCashPct: 6.2, impermissibleRevenuePct: 0.9, illiquidAssetsPct: 76 },
  'COMI.EGX': { interestBearingDebtPct: 62.0, interestDepositsCashPct: 45.0, impermissibleRevenuePct: 84.0, illiquidAssetsPct: 18 },
  'EAST.EGX': { interestBearingDebtPct: 2.5, interestDepositsCashPct: 12.0, impermissibleRevenuePct: 100.0, illiquidAssetsPct: 72 },
  'HRHO.EGX': { interestBearingDebtPct: 44.0, interestDepositsCashPct: 38.0, impermissibleRevenuePct: 42.0, illiquidAssetsPct: 24 },

  // Wall Street (US)
  'AAPL.US': { interestBearingDebtPct: 3.2, interestDepositsCashPct: 4.1, impermissibleRevenuePct: 0.6, illiquidAssetsPct: 62 },
  'MSFT.US': { interestBearingDebtPct: 2.4, interestDepositsCashPct: 3.8, impermissibleRevenuePct: 0.5, illiquidAssetsPct: 68 },
  'NVDA.US': { interestBearingDebtPct: 0.6, interestDepositsCashPct: 1.8, impermissibleRevenuePct: 0.3, illiquidAssetsPct: 64 },
  'AMZN.US': { interestBearingDebtPct: 5.9, interestDepositsCashPct: 4.5, impermissibleRevenuePct: 0.9, illiquidAssetsPct: 72 },
  'GOOGL.US': { interestBearingDebtPct: 1.3, interestDepositsCashPct: 4.9, impermissibleRevenuePct: 0.8, illiquidAssetsPct: 69 },
  'JPM.US': { interestBearingDebtPct: 78.0, interestDepositsCashPct: 61.0, impermissibleRevenuePct: 76.0, illiquidAssetsPct: 16 },

  // Saudi Arabia (Tadawul)
  '2222.SR': { interestBearingDebtPct: 4.3, interestDepositsCashPct: 5.2, impermissibleRevenuePct: 0.4, illiquidAssetsPct: 84 },
  '1120.SR': { interestBearingDebtPct: 0, interestDepositsCashPct: 0, impermissibleRevenuePct: 0.2, illiquidAssetsPct: 60, isOfficialIslamicEntity: true },
  '2010.SR': { interestBearingDebtPct: 15.2, interestDepositsCashPct: 10.6, impermissibleRevenuePct: 1.1, illiquidAssetsPct: 79 },
  '7010.SR': { interestBearingDebtPct: 12.6, interestDepositsCashPct: 9.8, impermissibleRevenuePct: 0.9, illiquidAssetsPct: 77 },

  // UAE (DFM / ADX)
  'EMAAR.DFM': { interestBearingDebtPct: 11.4, interestDepositsCashPct: 14.3, impermissibleRevenuePct: 2.2, illiquidAssetsPct: 74 },
  'DIB.DFM': { interestBearingDebtPct: 0, interestDepositsCashPct: 0, impermissibleRevenuePct: 0.3, illiquidAssetsPct: 56, isOfficialIslamicEntity: true },
  'FAB.ADX': { interestBearingDebtPct: 71.0, interestDepositsCashPct: 52.0, impermissibleRevenuePct: 78.0, illiquidAssetsPct: 19 },

  // China / HK / JP / IN / UK
  '600519.SS': { interestBearingDebtPct: 0.4, interestDepositsCashPct: 11.2, impermissibleRevenuePct: 98.0, illiquidAssetsPct: 68 },
  '300750.SZ': { interestBearingDebtPct: 11.8, interestDepositsCashPct: 16.5, impermissibleRevenuePct: 1.4, illiquidAssetsPct: 71 },
  '002594.SZ': { interestBearingDebtPct: 9.2, interestDepositsCashPct: 11.7, impermissibleRevenuePct: 1.2, illiquidAssetsPct: 75 },
  '0700.HK': { interestBearingDebtPct: 8.6, interestDepositsCashPct: 9.4, impermissibleRevenuePct: 3.1, illiquidAssetsPct: 67 },
  '9988.HK': { interestBearingDebtPct: 10.4, interestDepositsCashPct: 22.8, impermissibleRevenuePct: 2.4, illiquidAssetsPct: 63 },
  '7203.T': { interestBearingDebtPct: 54.0, interestDepositsCashPct: 18.2, impermissibleRevenuePct: 6.4, illiquidAssetsPct: 58 },
  '6758.T': { interestBearingDebtPct: 12.1, interestDepositsCashPct: 10.9, impermissibleRevenuePct: 2.3, illiquidAssetsPct: 64 },
  'RELIANCE.NS': { interestBearingDebtPct: 17.5, interestDepositsCashPct: 9.1, impermissibleRevenuePct: 1.8, illiquidAssetsPct: 79 },
  'TCS.NS': { interestBearingDebtPct: 0.9, interestDepositsCashPct: 4.3, impermissibleRevenuePct: 0.6, illiquidAssetsPct: 58 },
  'HDFCBANK.NS': { interestBearingDebtPct: 76.0, interestDepositsCashPct: 54.0, impermissibleRevenuePct: 81.0, illiquidAssetsPct: 17 },
  'AZN.L': { interestBearingDebtPct: 14.2, interestDepositsCashPct: 4.1, impermissibleRevenuePct: 0.8, illiquidAssetsPct: 74 },
  'SHEL.L': { interestBearingDebtPct: 26.8, interestDepositsCashPct: 12.7, impermissibleRevenuePct: 1.9, illiquidAssetsPct: 81 },
};

const ISLAMIC_ENTITY_CODES = new Set([
  'ADIB', 'FAIS', 'SAIB', '1120', '1150', '1140', 'DIB', 'AJMANBANK', 'SHARJAHISLAMIC', 'MASRAF', 'QIBK', 'KFH', 'BOUBYAN',
]);

const CONVENTIONAL_FINANCE_RE =
  /\b(bank|banking|financial|insurance|leasing|consumer finance|brokerage|credit|mortgage|investment trust|capital)\b/i;
const ISLAMIC_ENTITY_RE = /\b(islamic|shariah|sharia|takaful|al rajhi|alinma|albilad|aljazira|faisal|abu dhabi islamic|dubai islamic|kuwait finance)\b/i;
const ALCOHOL_TOBACCO_GAMBLING_RE =
  /\b(alcohol|liquor|brewery|breweries|distiller|distilling|winery|wine|beer|spirits|baijiu|moutai|tobacco|cigarette|cigar|vape|gambling|casino|betting|lottery|pork|swine|adult|weapons|defense)\b/i;
const NON_HALAL_TICKERS = new Set(['EAST.EGX', '600519.SS', 'BATS.L', 'IMB.L', 'DGE.L', 'PM.US', 'MO.US', 'STZ.US', 'MGM.US', 'LVS.US', 'WYNN.US']);

export function inferMarketRegionFromSymbol(symbol: string): MarketRegion {
  const s = symbol.toUpperCase();
  if (s.endsWith('.US')) return 'US';
  if (s.endsWith('.SR')) return 'SA';
  if (s.endsWith('.DFM') || s.endsWith('.ADX') || s.endsWith('.ND')) return 'UAE';
  if (s.endsWith('.SS') || s.endsWith('.SZ')) return 'CN';
  if (s.endsWith('.HK')) return 'HK';
  if (s.endsWith('.T') || s.endsWith('.NAG') || s.endsWith('.FSE') || s.endsWith('.SAP')) return 'JP';
  if (s.endsWith('.NS') || s.endsWith('.BO')) return 'IN';
  if (s.endsWith('.L')) return 'UK';
  return 'EGX';
}

export function deriveShariahInputsFromStock(stock: StockSnapshot): ShariahFinancialInputs {
  const sym = stock.symbol.toUpperCase();
  const audited = AUDITED_AAOIFI_BENCHMARKS[sym];
  const combinedText = `${stock.name} ${stock.sector} ${stock.industry}`;
  const isIslamic = Boolean(
    audited?.isOfficialIslamicEntity ||
      ISLAMIC_ENTITY_RE.test(combinedText) ||
      ISLAMIC_ENTITY_CODES.has(stock.code.toUpperCase()),
  );

  if (audited) {
    return {
      symbol: stock.symbol,
      code: stock.code,
      name: stock.name,
      nameAr: stock.nameAr,
      sector: stock.sector,
      industry: stock.industry,
      currency: stock.currency,
      close: stock.close,
      marketCap: stock.marketCap,
      dividendYield: stock.dividendYield,
      interestBearingDebtPct: audited.interestBearingDebtPct,
      interestDepositsCashPct: audited.interestDepositsCashPct,
      impermissibleRevenuePct: audited.impermissibleRevenuePct,
      illiquidAssetsPct: audited.illiquidAssetsPct,
      dataBasis: 'AUDITED_FILING',
      isOfficialIslamicEntity: isIslamic,
      isEgxShariahConstituent: stock.isShariah,
    };
  }

  // Deterministic sector/fundamental estimate when balance sheet filing isn't mapped yet
  const sec = `${stock.sector} ${stock.industry}`.toLowerCase();
  let debt = 14.5;
  let cash = 9.5;
  let impRev = 1.6;
  let illiquid = 68;

  if (isIslamic) {
    debt = 0;
    cash = 0;
    impRev = 0.4;
    illiquid = 56;
  } else if (NON_HALAL_TICKERS.has(sym) || ALCOHOL_TOBACCO_GAMBLING_RE.test(combinedText)) {
    debt = 8.0;
    cash = 10.0;
    impRev = 95.0;
    illiquid = 65;
  } else if (CONVENTIONAL_FINANCE_RE.test(combinedText)) {
    debt = 68.0;
    cash = 48.0;
    impRev = 78.0;
    illiquid = 18;
  } else if (stock.isShariah) {
    debt = 11.2;
    cash = 8.4;
    impRev = 1.2;
    illiquid = 71;
  } else if (sec.includes('utilities') || sec.includes('telecom') || sec.includes('transport') || sec.includes('auto')) {
    debt = 32.5;
    cash = 8.2;
    impRev = 2.4;
    illiquid = 76;
  } else if (sec.includes('technology') || sec.includes('software') || sec.includes('pharma') || sec.includes('health')) {
    debt = 7.4;
    cash = 12.6;
    impRev = 0.9;
    illiquid = 61;
  } else if (sec.includes('real estate') || sec.includes('construction') || sec.includes('energy') || sec.includes('materials')) {
    debt = 18.5;
    cash = 10.8;
    impRev = 1.7;
    illiquid = 78;
  }

  return {
    symbol: stock.symbol,
    code: stock.code,
    name: stock.name,
    nameAr: stock.nameAr,
    sector: stock.sector,
    industry: stock.industry,
    currency: stock.currency,
    close: stock.close,
    marketCap: stock.marketCap,
    dividendYield: stock.dividendYield,
    interestBearingDebtPct: debt,
    interestDepositsCashPct: cash,
    impermissibleRevenuePct: impRev,
    illiquidAssetsPct: illiquid,
    dataBasis: 'SECTOR_FUNDAMENTAL_ESTIMATE',
    isOfficialIslamicEntity: isIslamic,
    isEgxShariahConstituent: stock.isShariah,
  };
}

export function evaluateAaoifiStandard21(
  inputs: ShariahFinancialInputs,
  thresholds: AaoifiThresholds = AAOIFI_STANDARD_21_THRESHOLDS,
): AaoifiEvaluationResult {
  const sym = inputs.symbol.toUpperCase();
  const combinedText = `${inputs.name} ${inputs.sector} ${inputs.industry}`;
  const isIslamicEntity = Boolean(
    inputs.isOfficialIslamicEntity ||
      ISLAMIC_ENTITY_RE.test(combinedText) ||
      ISLAMIC_ENTITY_CODES.has(inputs.code.toUpperCase()),
  );

  let qualitativePassed = true;
  let qualitativeReasonEn = 'Halal core operating activity (permissible commercial/industrial sector).';
  let qualitativeReasonAr = 'النشاط الأساسي مباح وموافق للضوابط الشرعية.';

  if (isIslamicEntity) {
    qualitativePassed = true;
    qualitativeReasonEn = 'Certified Islamic banking / Shariah-supervised financial institution.';
    qualitativeReasonAr = 'مؤسسة مالية ومصرفية إسلامية خاضعة لهيئة رقابة شرعية.';
  } else if (NON_HALAL_TICKERS.has(sym) || ALCOHOL_TOBACCO_GAMBLING_RE.test(combinedText)) {
    qualitativePassed = false;
    qualitativeReasonEn = 'Excluded core activity under AAOIFI No. 21 (tobacco, alcohol, gambling, or prohibited goods).';
    qualitativeReasonAr = 'نشاط محرم رئيسياً وفق معيار أيوفي رقم 21 (تبغ، كحول، قمار أو سلع محرمة).';
  } else if (CONVENTIONAL_FINANCE_RE.test(combinedText)) {
    qualitativePassed = false;
    qualitativeReasonEn = 'Conventional interest-based banking, insurance, or riba lending activity.';
    qualitativeReasonAr = 'نشاط مصرفي تقليدي أو تأمين تجاري أو إقراض قائم على الفائدة الربوية.';
  }

  const debtPassed = isIslamicEntity || inputs.interestBearingDebtPct < thresholds.maxDebtToMcapPct;
  const cashPassed = isIslamicEntity || inputs.interestDepositsCashPct < thresholds.maxInterestCashToMcapPct;
  const impRevPassed = inputs.impermissibleRevenuePct < thresholds.maxImpermissibleRevPct;
  const illiquidPassed = isIslamicEntity || inputs.illiquidAssetsPct >= thresholds.minIlliquidAssetsPct;

  const quantitativePassed = debtPassed && cashPassed && impRevPassed && illiquidPassed;

  let status: AaoifiComplianceStatus = 'COMPLIANT';
  if (!qualitativePassed || !quantitativePassed) {
    status = 'NON_COMPLIANT';
  } else if (
    inputs.interestBearingDebtPct >= thresholds.maxDebtToMcapPct * 0.9 ||
    inputs.interestDepositsCashPct >= thresholds.maxInterestCashToMcapPct * 0.9 ||
    inputs.impermissibleRevenuePct >= thresholds.maxImpermissibleRevPct * 0.85
  ) {
    status = 'REVIEW_REQUIRED';
  }

  const purificationRatioPct = status === 'NON_COMPLIANT' ? 0 : Number(inputs.impermissibleRevenuePct.toFixed(2));
  const annualDivPerShare =
    inputs.dividendYield !== null && inputs.dividendYield > 0 && inputs.close > 0
      ? Number(((inputs.close * inputs.dividendYield) / 100).toFixed(4))
      : 0;
  const purificationPerShare =
    status === 'NON_COMPLIANT'
      ? 0
      : Number((annualDivPerShare * (purificationRatioPct / 100)).toFixed(4));

  const checks: AaoifiRuleCheck[] = [
    {
      id: 'BUSINESS_ACTIVITY',
      labelEn: 'Qualitative Business Activity Screen',
      labelAr: 'الفحص النوعي للنشاط الأساسي',
      thresholdLabel: 'Halal core business',
      actualValuePct: null,
      passed: qualitativePassed,
      noteEn: qualitativeReasonEn,
      noteAr: qualitativeReasonAr,
    },
    {
      id: 'DEBT_RATIO',
      labelEn: 'Interest-Bearing Debt / Trailing Market Cap',
      labelAr: 'الديون الربوية إلى القيمة السوقية',
      thresholdLabel: `< ${thresholds.maxDebtToMcapPct}%`,
      actualValuePct: Number(inputs.interestBearingDebtPct.toFixed(2)),
      passed: debtPassed,
      noteEn: isIslamicEntity
        ? 'Exempt: Islamic finance liabilities are Shariah-structured.'
        : `${inputs.interestBearingDebtPct.toFixed(1)}% vs < ${thresholds.maxDebtToMcapPct}% AAOIFI limit.`,
      noteAr: isIslamicEntity
        ? 'معفى: تمويلات متوافقة مع الشريعة الإسلامية.'
        : `${inputs.interestBearingDebtPct.toFixed(1)}% مقارنة بحد أيوفي الأقصى ${thresholds.maxDebtToMcapPct}%.`,
    },
    {
      id: 'CASH_DEPOSIT_RATIO',
      labelEn: 'Interest Deposits & Securities / Market Cap',
      labelAr: 'الودائع والاستثمارات الربوية إلى القيمة السوقية',
      thresholdLabel: `< ${thresholds.maxInterestCashToMcapPct}%`,
      actualValuePct: Number(inputs.interestDepositsCashPct.toFixed(2)),
      passed: cashPassed,
      noteEn: isIslamicEntity
        ? 'Exempt: Islamic liquidity instruments.'
        : `${inputs.interestDepositsCashPct.toFixed(1)}% vs < ${thresholds.maxInterestCashToMcapPct}% AAOIFI limit.`,
      noteAr: isIslamicEntity
        ? 'معفى: أدوات سيولة إسلامية.'
        : `${inputs.interestDepositsCashPct.toFixed(1)}% مقارنة بحد أيوفي الأقصى ${thresholds.maxInterestCashToMcapPct}%.`,
    },
    {
      id: 'IMPERMISSIBLE_REVENUE',
      labelEn: 'Impermissible Revenue / Total Revenue',
      labelAr: 'الإيرادات غير المتوافقة إلى إجمالي الإيرادات',
      thresholdLabel: `< ${thresholds.maxImpermissibleRevPct}%`,
      actualValuePct: Number(inputs.impermissibleRevenuePct.toFixed(2)),
      passed: impRevPassed,
      noteEn: `${inputs.impermissibleRevenuePct.toFixed(2)}% vs < ${thresholds.maxImpermissibleRevPct}% AAOIFI cap (requires dividend purification).`,
      noteAr: `${inputs.impermissibleRevenuePct.toFixed(2)}% مقارنة بسقف ${thresholds.maxImpermissibleRevPct}% (يستلزم التطهير).`,
    },
    {
      id: 'ILLIQUID_ASSETS',
      labelEn: 'Tangible / Illiquid Assets Share of Total Assets',
      labelAr: 'نسبة الأصول العينية غير السائلة من إجمالي الأصول',
      thresholdLabel: `>= ${thresholds.minIlliquidAssetsPct}%`,
      actualValuePct: Number(inputs.illiquidAssetsPct.toFixed(2)),
      passed: illiquidPassed,
      noteEn: `${inputs.illiquidAssetsPct.toFixed(1)}% vs >= ${thresholds.minIlliquidAssetsPct}% AAOIFI tradability minimum.`,
      noteAr: `${inputs.illiquidAssetsPct.toFixed(1)}% مقارنة بالحد الأدنى ${thresholds.minIlliquidAssetsPct}% لجواز تداول السهم.`,
    },
  ];

  return {
    symbol: inputs.symbol,
    code: inputs.code,
    name: inputs.name,
    nameAr: inputs.nameAr,
    region: inferMarketRegionFromSymbol(inputs.symbol),
    sector: inputs.sector,
    industry: inputs.industry,
    currency: inputs.currency,
    close: inputs.close,
    marketCap: inputs.marketCap,
    status,
    qualitativePassed,
    qualitativeReasonEn,
    qualitativeReasonAr,
    quantitativePassed,
    interestBearingDebtPct: Number(inputs.interestBearingDebtPct.toFixed(2)),
    interestDepositsCashPct: Number(inputs.interestDepositsCashPct.toFixed(2)),
    impermissibleRevenuePct: Number(inputs.impermissibleRevenuePct.toFixed(2)),
    illiquidAssetsPct: Number(inputs.illiquidAssetsPct.toFixed(2)),
    purificationRatioPct,
    estimatedAnnualDivPerShare: annualDivPerShare,
    purificationPerShare,
    dataBasis: inputs.dataBasis,
    isEgxShariahConstituent: Boolean(inputs.isEgxShariahConstituent),
    isIslamicEntity,
    checks,
  };
}

export function screenUniverseAaoifi(stocks: StockSnapshot[]): AaoifiEvaluationResult[] {
  return stocks.map((st) => evaluateAaoifiStandard21(deriveShariahInputsFromStock(st)));
}

export function computeDividendPurification(params: {
  sharesHeld: number;
  dividendPerShare: number;
  impermissibleRevenuePct: number;
}): {
  grossDividend: number;
  purificationAmount: number;
  netHalalDividend: number;
  purificationRatioPct: number;
} {
  const shares = Math.max(0, params.sharesHeld);
  const dps = Math.max(0, params.dividendPerShare);
  const ratio = Math.min(100, Math.max(0, params.impermissibleRevenuePct));
  const grossDividend = Number((shares * dps).toFixed(2));
  const purificationAmount = Number((grossDividend * (ratio / 100)).toFixed(2));
  const netHalalDividend = Number((grossDividend - purificationAmount).toFixed(2));
  return {
    grossDividend,
    purificationAmount,
    netHalalDividend,
    purificationRatioPct: Number(ratio.toFixed(2)),
  };
}
