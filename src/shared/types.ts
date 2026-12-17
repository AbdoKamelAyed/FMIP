// Shared FMIP Data Contracts (Strict TypeScript, zero `enum` keywords for native Node 22 strip-types compatibility)

export type LanguageCode = 'en' | 'ar';
export type ThemeMode = 'dark' | 'light';
export type ViewMode = 'executive' | 'research';
export type DisplayCurrency = 'EGP' | 'USD' | 'SAR' | 'AED' | 'EUR' | 'GBP' | 'JPY' | 'CNY' | 'INR' | 'HKD';
export type UniverseFilter = 'ALL' | 'EGX30' | 'EGX70' | 'SHARIAH' | 'HIGH_DIV' | 'INFLATION_HEDGE';
export type MarketRegion = 'EGX' | 'US' | 'SA' | 'UAE' | 'CN' | 'HK' | 'JP' | 'IN' | 'UK';

export interface CommodityBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface CommodityAsset {
  id: string;
  symbol: string;
  name: string;
  nameAr: string;
  category: 'PRECIOUS_METALS' | 'ENERGY_OILS' | 'LOCAL_BULLION';
  priceUsd: number;
  change24hPct: number;
  high24hUsd: number;
  low24hUsd: number;
  unit: string;
  historyCandles: CommodityBar[];
}

export interface StockSnapshot {
  symbol: string;
  code: string;
  exchange: string;
  name: string;
  nameAr: string;
  type: string;
  isEgx30: boolean;
  isShariah: boolean;
  isEgx70: boolean;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  previousClose: number;
  change: number;
  changePercent: number;
  change5dPercent: number;
  volume: number;
  currency: string;
  dollarVolume: number;
  marketCap: number;
  beta: number | null;
  ema50: number | null;
  ema200: number | null;
  high52w: number | null;
  low52w: number | null;
  avgVol14d: number | null;
  avgVol50d: number | null;
  avgVol200d: number | null;
  relVolume: number | null;
  sector: string;
  industry: string;
  dividendYield: number | null;
  eps: number | null;
  peRatio: number | null;
  dataSource: string;
  dataQualityFlag: 'VERIFIED' | 'PARTIAL';
  logoid?: string | null;
}

export interface NormalizedBar {
  date: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  adjustedClose: number;
  volume: number;
  source: string;
}

export interface SectorSummary {
  sector: string;
  leaderSymbol: string;
  stockCount: number;
  totalTurnoverEGP: number;
  weightedChange1dPct: number;
  weightedChange5dPct: number;
  advancers: number;
  decliners: number;
}

export interface DividendEvent {
  code: string;
  symbol: string;
  name: string;
  nameAr: string;
  sector: string;
  exDate: string;
  dividend: number;
  currency: string;
  paymentDate: string;
  closePrice: number | null;
  priceCurrency: string;
  yieldPct: number | null;
}

export interface MacroIndicator {
  id: string;
  name: string;
  nameAr: string;
  category: 'POLICY_RATE' | 'FX' | 'COMMODITY' | 'MACRO_WORLDBANK';
  value: number;
  unit: string;
  date: string;
  source: string;
  previousValue?: number | null;
  changePct?: number | null;
  history?: { date: string; value: number }[];
}

export interface NewsArticle {
  id: string;
  title: string;
  titleAr?: string;
  url: string;
  sourceDomain: string;
  sourceCategory?: 'government' | 'local' | 'global';
  publishedAt: string;
  language: string;
  tone: number | null;
  sentimentLabel: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
  relatedSector: string;
  relatedSectorAr?: string;
  relatedSymbols: string[];
  dataSource: string;
  summary?: string;
  summaryAr?: string;
}

export interface DetectedEvent {
  id: string;
  symbol: string;
  name: string;
  eventType:
    | 'VOLUME_SPIKE'
    | 'BREAKOUT_52W_HIGH'
    | 'BREAKDOWN_52W_LOW'
    | 'EMA_GOLDEN_ALIGN'
    | 'EMA_DEATH_ALIGN'
    | 'EXTREME_MOVE'
    | 'HIGH_DIVIDEND_YIELD';
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  metricValue: number;
  metricLabel: string;
  date: string;
  description: string;
}

export interface ProviderStatus {
  id: string;
  name: string;
  tier: 'LOCAL_ARCHIVE' | 'FREE_OPEN_API' | 'OPTIONAL_ENV_KEY';
  configured: boolean;
  healthy: boolean;
  freeQuota: string;
  supportedMarkets: string;
  historicalCoverage: string;
  latencyType: string;
  websocketAvailable: boolean;
  licensingNote: string;
  authRequirement: string;
  requestsCount: number;
  cacheHits: number;
  errorCount: number;
  lastChecked: string;
  lastError: string | null;
}

export interface CbePolicyRateInfo {
  depositRatePct: number;
  lendingRatePct: number;
  interbankRatePct?: number | null;
  spreadPct: number;
  previousDepositRatePct?: number | null;
  decisionDate: string;
  nextMeetingDate?: string | null;
  source: string;
}

export interface MarketOverviewPayload {
  asOfDate: string;
  usdEgpRate: number;
  totalStocks: number;
  advancers: number;
  decliners: number;
  unchanged: number;
  totalTurnoverEGP: number;
  egx30Latest: NormalizedBar | null;
  egx30Prev: NormalizedBar | null;
  egx70Latest?: NormalizedBar | null;
  egx70Prev?: NormalizedBar | null;
  egx100Latest?: NormalizedBar | null;
  egx100Prev?: NormalizedBar | null;
  shariahLatest: NormalizedBar | null;
  cbePolicy?: CbePolicyRateInfo | null;
  topGainers: StockSnapshot[];
  topLosers: StockSnapshot[];
  mostActiveTurnover: StockSnapshot[];
  mostActiveRelVol: StockSnapshot[];
  sectors: SectorSummary[];
  events: DetectedEvent[];
  macroHighlights: MacroIndicator[];
  dataStatus: 'VERIFIED_EOD_SNAPSHOT';
  egx0Feed?: Egx0FeedPayload | null;
}

export interface Egx0IndexRecord {
  name: string;
  symbol: string;
  close: number;
  dayPct: number;
  fiveDaysPct: number;
  oneMonthPct: number;
  ytdPct: number;
}

export interface Egx0SectorRow {
  sector: string;
  averageChangePct: number;
  advancers: number;
  decliners: number;
  valueTradedEGP: string;
}

export interface Egx0MoverItem {
  code: string;
  name: string;
  symbol: string;
  closeEGP: number;
  changePct: number;
  valueTradedEGP?: string;
}

export interface Egx0MarketBreadth {
  tradedStocks: number;
  advancers: number;
  decliners: number;
  unchanged: number;
  pctAbove50d: number;
  pctAbove200d: number;
  totalTurnoverEGPText: string;
  turnoverVsAverageText?: string;
}

export interface Egx0FxAndGold {
  usdEgp: number;
  usdEgpChangePct?: number;
  eurEgp: number;
  eurEgpChangePct?: number;
  goldOunceUsd: number;
  goldOunceChangePct?: number;
  gold24kEgp: number;
  gold21kEgp: number;
  gold18kEgp: number;
}

export interface Egx0StockToWatch {
  title: string;
  snippet: string;
  publishedAt: string;
  link?: string;
  symbols?: string[];
}

export interface Egx0FeedPayload {
  lastUpdated: string;
  sourceTitle: string;
  dailySummaryText: string;
  breadth: Egx0MarketBreadth;
  indices: Egx0IndexRecord[];
  sectors: Egx0SectorRow[];
  topGainers: Egx0MoverItem[];
  topLosers: Egx0MoverItem[];
  mostTradedByValue: Egx0MoverItem[];
  fxAndGold: Egx0FxAndGold;
  stocksToWatch: Egx0StockToWatch[];
  status: 'LIVE' | 'FALLBACK';
}

export type RecommendationAction = 'BUY' | 'ACCUMULATE' | 'SPECULATIVE_BUY';
export type RecommendationHorizon = 'SHORT' | 'MEDIUM' | 'LONG';
export type RecommendationVerdict =
  | 'TARGET_2_HIT'
  | 'TARGET_1_HIT'
  | 'IN_PROGRESS'
  | 'STOPPED_OUT'
  | 'EXPIRED';

export interface PriceLadder {
  stopLoss: number;
  entryMin: number;
  entryMax: number;
  currentPrice: number;
  target1: number;
  target2: number;
  currentPositionPct: number;
}

export interface ScoredAnalystCall {
  id: string;
  symbol: string;
  code: string;
  name: string;
  nameAr: string;
  sector: string;
  channelName: string;
  channelAvatar?: string;
  logoid?: string | null;
  action: RecommendationAction;
  callDate: string;
  entryPriceMin: number;
  entryPriceMax: number;
  target1: number;
  target2: number;
  stopLoss: number;
  horizon: RecommendationHorizon;
  catalystEn: string;
  catalystAr: string;
  currentPrice: number;
  currentReturnPct: number;
  target1ReturnPct: number;
  target2ReturnPct: number;
  stopLossRiskPct: number;
  riskRewardRatio: number;
  verdict: RecommendationVerdict;
  verdictLabelEn: string;
  verdictLabelAr: string;
  ladder: PriceLadder;
  standingNoteEn: string;
  standingNoteAr: string;
  heldDays: number;
}

export interface ChannelPerformanceLeaderboard {
  channelName: string;
  totalCalls: number;
  wins: number;
  losses: number;
  winRatePct: number;
  avgReturnPct: number;
  activeCalls: number;
  bestCallSymbol: string;
  bestCallGainPct: number;
}

export interface EgxOfficialDocument {
  id: string;
  fileName: string;
  filePath: string;
  titleEn: string;
  titleAr: string;
  authorityEn: string;
  authorityAr: string;
  date: string;
  fileSizeBytes: number;
  fileSizeFormatted: string;
  category: 'LISTING_RULES' | 'INVESTOR_GUIDE' | 'GOVERNANCE' | 'DISCLOSURES' | 'TRADING_SPECS';
  summaryEn: string;
  summaryAr: string;
  keyArticles: {
    number: string;
    topicEn: string;
    topicAr: string;
    ruleEn: string;
    ruleAr: string;
  }[];
}

export interface TechnicalIndicatorPoint {
  date: string;
  close: number;
  sma20: number | null;
  sma50: number | null;
  ema12: number | null;
  ema26: number | null;
  ema50: number | null;
  ema200: number | null;
  wma20: number | null;
  macd: number | null;
  macdSignal: number | null;
  macdHist: number | null;
  rsi14: number | null;
  stochK: number | null;
  stochD: number | null;
  cci20: number | null;
  williamsR14: number | null;
  roc12: number | null;
  momentum10: number | null;
  atr14: number | null;
  bbUpper: number | null;
  bbMiddle: number | null;
  bbLower: number | null;
  keltnerUpper: number | null;
  keltnerLower: number | null;
  histVol20: number | null;
  adx14: number | null;
  plusDi14: number | null;
  minusDi14: number | null;
  ichimokuTenkan: number | null;
  ichimokuKijun: number | null;
  ichimokuSenkouA: number | null;
  ichimokuSenkouB: number | null;
  obv: number | null;
  vwap: number | null;
  mfi14: number | null;
  volOsc: number | null;
  adLine: number | null;
  bbPctB?: number | null;
  supertrend?: number | null;
  supertrendDir?: 1 | -1 | null;
  psar?: number | null;
  stochRsiK?: number | null;
}

export interface PriceStructureLevels {
  supports: number[];
  resistances: number[];
  fibonacciRetracement: { level: string; price: number }[];
  fibonacciExtension: { level: string; price: number }[];
  classicPivots: {
    pp: number;
    r1: number;
    r2: number;
    r3: number;
    s1: number;
    s2: number;
    s3: number;
  };
  camarillaPivots: {
    r3: number;
    r4: number;
    s3: number;
    s4: number;
  };
}

export interface PortfolioItemInput {
  id: string;
  name: string;
  baseCurrency: DisplayCurrency;
  cashBalance: number;
  benchmarkSymbol: string;
}

export interface TransactionRecord {
  id: string;
  portfolioId: string;
  symbol: string;
  side: 'BUY' | 'SELL' | 'DIVIDEND';
  quantity: number;
  price: number;
  fees: number;
  currency: DisplayCurrency;
  executedAt: string;
  notes: string;
}

export interface ScannerRuleSet {
  universe: UniverseFilter;
  sector: string;
  minChangePct: number;
  maxPe: number;
  minRelVol: number;
  aboveEma50: boolean;
  aboveEma200: boolean;
  minYieldPct: number;
  searchQuery?: string;
}

export interface ChartMetadataFooter {
  dataSource: string;
  lastUpdated: string;
  timeframe: string;
  currency: string;
  units: string;
  dataStatus: 'VERIFIED' | 'CALCULATED' | 'STATISTICAL_ESTIMATE' | 'UNAVAILABLE';
}

export type EgxSessionPhase =
  | 'PRE_OPEN_AUCTION'
  | 'CONTINUOUS_TRADING'
  | 'CLOSING_AUCTION'
  | 'CLOSED';

export interface EgxSessionSchedule {
  cairoNowIso: string;
  cairoDisplayTime: string;
  cairoDayName: string;
  phase: EgxSessionPhase;
  isTradingDay: boolean;
  nextSessionDate: string;
  nextSessionDayName: string;
  preOpenTimeCairo: string;
  marketOpenTimeCairo: string;
  marketCloseTimeCairo: string;
  minutesUntilNextOpen: number;
}

export interface TradingViewSessionRow {
  symbol: string;
  code: string;
  description: string;
  close: number;
  changePercent: number;
  changeAbs: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  turnover: number;
  logoid: string | null;
  sector: string | null;
  industry: string | null;
  marketCap: number | null;
  peRatio: number | null;
  eps: number | null;
  dividendYield: number | null;
  perfWeek: number | null;
  perfMonth: number | null;
  perfYtd: number | null;
}

export interface LiveSessionPayload {
  schedule: EgxSessionSchedule;
  feedStatus: 'LIVE' | 'UNAVAILABLE';
  feedSource: string;
  fetchedAt: string;
  egx30Quote: TradingViewSessionRow | null;
  egx70Quote?: TradingViewSessionRow | null;
  egx100Quote?: TradingViewSessionRow | null;
  tamayuzQuote?: TradingViewSessionRow | null;
  totalInstruments: number;
  rows: TradingViewSessionRow[];
  statusMessage?: string;
}

export interface CompanyProfilePayload {
  symbol: string;
  code: string;
  name: string;
  nameAr: string;
  exchange: string;
  sector: string;
  industry: string;
  country: string;
  logoid: string | null;
  logoUrl: string | null;
  wikiTitle: string | null;
  wikiDescription: string | null;
  wikiExtract: string | null;
  wikiUrl: string | null;
  liveQuote: TradingViewSessionRow | null;
  historicalStats: {
    barsCount: number;
    earliestDate: string | null;
    latestDate: string | null;
    allTimeHigh: number | null;
    allTimeLow: number | null;
    totalReturnPct: number | null;
  } | null;
  dividends: DividendEvent[];
  fetchedAt: string;
}

export interface IntradayTradePrint {
  timestamp: number;
  timeLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  changePct: number;
  direction: 'UP' | 'DOWN' | 'FLAT';
}

export interface VolumeProfileBin {
  priceLow: number;
  priceHigh: number;
  priceMid: number;
  totalVolume: number;
  upVolume: number;
  downVolume: number;
  pctOfTotal: number;
  isPoc: boolean;
}

export interface OrderBookMicrostructurePayload {
  symbol: string;
  code: string;
  fetchedAt: string;
  l2OrderBookAvailable: false;
  l2NoticeEn: string;
  l2NoticeAr: string;
  topOfBook: {
    last: number;
    open: number;
    high: number;
    low: number;
    changePercent: number;
    volume: number;
    turnover: number;
    vwap: number | null;
    recommendScore: number | null;
    source: string;
  } | null;
  intradayTape: IntradayTradePrint[];
  intradaySource: string;
  volumeProfile: VolumeProfileBin[];
  pocPrice: number | null;
  valueAreaLow: number | null;
  valueAreaHigh: number | null;
}

export interface SessionPhaseWindow {
  id: 'PRE_OPEN_AUCTION' | 'CONTINUOUS_TRADING' | 'CLOSING_AUCTION' | 'POST_CLOSE';
  labelEn: string;
  labelAr: string;
  startCairo: string;
  endCairo: string;
  status: 'COMPLETED' | 'ACTIVE' | 'UPCOMING' | 'WEEKEND_CLOSED';
}

export interface DailyConclusionSummary {
  date: string;
  regime: 'RISK_ON_RALLY' | 'SELECTIVE_ROTATION' | 'CONSOLIDATION' | 'BROAD_PULLBACK';
  regimeLabelEn: string;
  regimeLabelAr: string;
  headlineEn: string;
  headlineAr: string;
  conclusionPointsEn: string[];
  conclusionPointsAr: string[];
  topSectorName: string;
  topSectorPct: number;
  laggingSectorName: string;
  laggingSectorPct: number;
  breadthAdvancers: number;
  breadthDecliners: number;
  breadthRatioPct: number;
  turnoverText: string;
  usdEgp: number;
  gold21kEgp: number | null;
}

export interface DailySessionReportEntry {
  id: string;
  sessionPhase: 'PRE_OPEN' | 'MID_SESSION' | 'CLOSING_EOD';
  titleEn: string;
  titleAr: string;
  generatedAtCairo: string;
  summaryEn: string;
  summaryAr: string;
  highlights: { label: string; value: string }[];
}

export interface DailyReportMoverRow {
  symbol: string;
  code: string;
  name: string;
  sector: string;
  close: number;
  changePercent: number;
  change5dPercent: number;
  dollarVolume: number;
  currency: string;
  peRatio: number | null;
}

export interface DailySessionReportPayload {
  region?: MarketRegion;
  exchangeName?: string;
  currencyCode?: string;
  benchmarkSymbol?: string;
  benchmarkName?: string;
  benchmarkClose?: number | null;
  benchmarkChangePct?: number;
  schedule: EgxSessionSchedule;
  marketSchedule?: MarketScheduleInfo;
  phaseWindows: SessionPhaseWindow[];
  sessionProgressPct: number;
  conclusion: DailyConclusionSummary;
  sessionReports: DailySessionReportEntry[];
  topGainers?: DailyReportMoverRow[];
  topLosers?: DailyReportMoverRow[];
  mostActive?: DailyReportMoverRow[];
  allStocks?: DailyReportMoverRow[];
  sectors?: SectorSummary[];
  commodities?: {
    id: string;
    symbol: string;
    name: string;
    nameAr: string;
    category: string;
    priceUsd: number;
    change24hPct: number;
    unit: string;
  }[];
  marketNews?: {
    id: string;
    title: string;
    titleAr?: string;
    source: string;
    sector: string;
    sectorAr?: string;
    sentiment: string;
    publishedAt: string;
    url: string;
  }[];
  isAfterClose?: boolean;
  closingStatusLabelEn?: string;
  closingStatusLabelAr?: string;
  closingVerifiedAt?: string;
  shariahCompliantCount?: number;
  totalUniverseCount?: number;
}

export interface MarketCalendarHoliday {
  date: string;
  name: string;
  nameAr: string;
}

export interface MarketSessionWindow {
  id: string;
  labelEn: string;
  labelAr: string;
  startLocal: string;
  endLocal: string;
  status: 'COMPLETED' | 'ACTIVE' | 'UPCOMING' | 'CLOSED';
}

export type MarketPhaseCode =
  | 'PRE_OPEN'
  | 'OPEN'
  | 'LUNCH_BREAK'
  | 'CLOSING_AUCTION'
  | 'CLOSED'
  | 'WEEKEND'
  | 'HOLIDAY';

export interface MarketScheduleInfo {
  region: MarketRegion;
  exchangeName: string;
  timezone: string;
  timezoneShort: string;
  localTimeStr: string;
  localDateStr: string;
  localDayName: string;
  tradingDaysLabel: string;
  tradingDaysLabelAr: string;
  tradingHoursLabel: string;
  isTradingDay: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  isOpen: boolean;
  phase: MarketPhaseCode;
  statusLabelEn: string;
  statusLabelAr: string;
  nextEventLabelEn: string;
  nextEventLabelAr: string;
  countdownSeconds: number;
  nextSessionDate: string;
  nextSessionDayName: string;
  sessionProgressPct: number;
  windows: MarketSessionWindow[];
  upcomingHolidays: MarketCalendarHoliday[];
}

export interface ExchangeBreakdown {
  id: string;
  name: string;
  nameAr?: string;
  count: number;
  totalCount?: number;
}

export interface RegionalMarketSnapshot {
  region: MarketRegion;
  asOfDate: string;
  fetchedAt: string;
  feedStatus: 'LIVE' | 'CACHED_FALLBACK';
  mainIndexSymbol: string;
  mainIndexName: string;
  mainIndexClose: number;
  mainIndexChangePct: number;
  currencyCode: string;
  rateToUsd: number;
  usdEgpRate: number;
  turnoverLocalFormatted: string;
  advancers: number;
  decliners: number;
  unchanged: number;
  stocks: StockSnapshot[];
  sectors: SectorSummary[];
  schedule: MarketScheduleInfo;
  exchanges?: ExchangeBreakdown[];
  totalListedCount?: number;
}

export interface LiveTickFrame {
  type: 'LIVE_TICKS';
  timestamp: string;
  serverEpochMs: number;
  marketOpenMap?: Record<MarketRegion, boolean>;
  commoditiesOpen?: boolean;
  indices: Record<string, { price: number; changePct: number; symbol: string; name: string }>;
  commodities: Record<
    string,
    { priceUsd: number; change24hPct: number; high24hUsd: number; low24hUsd: number }
  >;
  fx: {
    usdEgp: number;
    eurEgp: number;
    gbpEgp?: number;
    sarEgp?: number;
    aedEgp?: number;
    sarUsd: number;
    aedUsd: number;
    cnyUsd: number;
    hkdUsd: number;
    jpyUsd: number;
    inrUsd: number;
    gbpUsd: number;
  };
  equities: Record<
    string,
    {
      close: number;
      changePercent: number;
      volume: number;
      high?: number;
      low?: number;
      change?: number;
      dollarVolume?: number;
    }
  >;
}

export interface ExchangeMechanismItem {
  code: string;
  nameEn: string;
  nameAr: string;
  focusEn: string;
  focusAr: string;
}

export interface MarketNatureProfile {
  region: MarketRegion;
  settlementCycle: string;
  settlementDetailEn: string;
  settlementDetailAr: string;
  priceLimitRuleEn: string;
  priceLimitRuleAr: string;
  circuitBreakerEn: string;
  circuitBreakerAr: string;
  lotAndTickEn: string;
  lotAndTickAr: string;
  sessionMechanicsEn: string;
  sessionMechanicsAr: string;
  fxAndMacroEn: string;
  fxAndMacroAr: string;
  investorMixEn: string;
  investorMixAr: string;
  shortSellingAndMarginEn: string;
  shortSellingAndMarginAr: string;
  benchmarkMethodologyEn: string;
  benchmarkMethodologyAr: string;
  overviewEn: string;
  overviewAr: string;
  exchangesDetail: ExchangeMechanismItem[];
}


