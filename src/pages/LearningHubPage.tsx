import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calculator,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  Languages,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import {
  LEARNING_HUB_MODULES,
  simulateBankingNimLdr,
  simulateBreakEvenCvp,
  simulateDcfValuation,
  simulateMacroRealYield,
  simulateShariahScreening,
  type LearningTrackId,
} from '../data/learningHubData.ts';
import {
  computeGoldKaratsFromSpot,
  DEFAULT_SPOT_GOLD_USD,
  DEFAULT_USD_EGP,
} from '../engines/goldPricing.ts';

const LEARNING_STORAGE_KEY = 'fmip_learning_progress_v1';

interface TrackQuizProgress {
  answers: Record<string, number>;
  completed: boolean;
  score: number;
  total: number;
}

type LearningProgressMap = Partial<Record<LearningTrackId, TrackQuizProgress>>;

function loadLearningProgress(): LearningProgressMap {
  try {
    const raw = localStorage.getItem(LEARNING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as LearningProgressMap) : {};
  } catch {
    return {};
  }
}

export const LearningHubPage: React.FC = () => {
  const { language, setLanguage, overview, liveTicks } = useAppStore();
  const isAr = language === 'ar';

  const liveUsdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? DEFAULT_USD_EGP;
  const liveSpotGold =
    liveTicks?.commodities?.['gold-spot']?.priceUsd ?? DEFAULT_SPOT_GOLD_USD;

  const [activeTrackId, setActiveTrackId] = useState<LearningTrackId>('platform');
  const [progress, setProgress] = useState<LearningProgressMap>(() => loadLearningProgress());

  useEffect(() => {
    try {
      localStorage.setItem(LEARNING_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // ignore storage quota errors
    }
  }, [progress]);

  const activeModule = useMemo(
    () => LEARNING_HUB_MODULES.find((m) => m.id === activeTrackId) ?? LEARNING_HUB_MODULES[0],
    [activeTrackId],
  );

  const completedTracksCount = useMemo(
    () =>
      LEARNING_HUB_MODULES.filter((m) => progress[m.id]?.completed).length,
    [progress],
  );

  const masteryPct = Math.round((completedTracksCount / LEARNING_HUB_MODULES.length) * 100);

  // ---------- Interactive Sandbox States ----------
  // 1. Platform 24K Gold Parity Sandbox
  const [platSpotUsd, setPlatSpotUsd] = useState<number>(liveSpotGold);
  const [platFxRate, setPlatFxRate] = useState<number>(liveUsdEgp);
  useEffect(() => {
    setPlatSpotUsd(Number(liveSpotGold.toFixed(2)));
    setPlatFxRate(Number(liveUsdEgp.toFixed(2)));
  }, [liveSpotGold, liveUsdEgp]);

  const platGoldResult = useMemo(
    () => computeGoldKaratsFromSpot({ spotGoldUsdPerOz: platSpotUsd, usdEgpRate: platFxRate }),
    [platSpotUsd, platFxRate],
  );

  // 2. Managerial Accounting CVP Break-Even Sandbox
  const [cvpFixed, setCvpFixed] = useState<number>(1_200_000);
  const [cvpPrice, setCvpPrice] = useState<number>(500);
  const [cvpVariable, setCvpVariable] = useState<number>(300);
  const [cvpTargetProfit, setCvpTargetProfit] = useState<number>(400_000);
  const [cvpActualUnits, setCvpActualUnits] = useState<number>(8_000);

  const cvpResult = useMemo(
    () =>
      simulateBreakEvenCvp({
        fixedCosts: cvpFixed,
        sellingPricePerUnit: cvpPrice,
        variableCostPerUnit: cvpVariable,
        targetProfit: cvpTargetProfit,
        actualUnitsSold: cvpActualUnits,
      }),
    [cvpFixed, cvpPrice, cvpVariable, cvpTargetProfit, cvpActualUnits],
  );

  // 3. Valuation DCF Sandbox
  const [dcfBaseFcf, setDcfBaseFcf] = useState<number>(250);
  const [dcfGrowthPct, setDcfGrowthPct] = useState<number>(12);
  const [dcfWaccPct, setDcfWaccPct] = useState<number>(15);
  const [dcfTermGrowthPct, setDcfTermGrowthPct] = useState<number>(4);
  const [dcfNetDebt, setDcfNetDebt] = useState<number>(400);
  const [dcfShares, setDcfShares] = useState<number>(200);
  const [dcfCurrentPx, setDcfCurrentPx] = useState<number>(11.5);

  const dcfResult = useMemo(
    () =>
      simulateDcfValuation({
        baseFcf: dcfBaseFcf,
        fcfGrowthPct: dcfGrowthPct,
        waccPct: dcfWaccPct,
        terminalGrowthPct: dcfTermGrowthPct,
        netDebt: dcfNetDebt,
        sharesOutstanding: dcfShares,
        currentSharePrice: dcfCurrentPx,
      }),
    [dcfBaseFcf, dcfGrowthPct, dcfWaccPct, dcfTermGrowthPct, dcfNetDebt, dcfShares, dcfCurrentPx],
  );

  // 4. Banking & FX Exchange Operations Sandbox
  const [bankEarningAssets, setBankEarningAssets] = useState<number>(800_000);
  const [bankYieldPct, setBankYieldPct] = useState<number>(21.5);
  const [bankDeposits, setBankDeposits] = useState<number>(700_000);
  const [bankCostFundsPct, setBankCostFundsPct] = useState<number>(13.5);
  const [bankLoans, setBankLoans] = useState<number>(490_000);
  const [bankTier1Equity, setBankTier1Equity] = useState<number>(92_000);
  const [bankRwa, setBankRwa] = useState<number>(540_000);
  const [fxBid, setFxBid] = useState<number>(Number((liveUsdEgp - 0.1).toFixed(2)));
  const [fxAsk, setFxAsk] = useState<number>(Number((liveUsdEgp + 0.1).toFixed(2)));
  const [fxTurnoverUsd, setFxTurnoverUsd] = useState<number>(5_000_000);

  useEffect(() => {
    setFxBid(Number((liveUsdEgp - 0.1).toFixed(2)));
    setFxAsk(Number((liveUsdEgp + 0.1).toFixed(2)));
  }, [liveUsdEgp]);

  const bankResult = useMemo(
    () =>
      simulateBankingNimLdr({
        earningAssets: bankEarningAssets,
        interestYieldPct: bankYieldPct,
        totalDeposits: bankDeposits,
        costOfFundsPct: bankCostFundsPct,
        totalLoans: bankLoans,
        tier1Equity: bankTier1Equity,
        riskWeightedAssets: bankRwa,
        fxBidRate: fxBid,
        fxAskRate: fxAsk,
        fxTurnoverUsd,
      }),
    [
      bankEarningAssets,
      bankYieldPct,
      bankDeposits,
      bankCostFundsPct,
      bankLoans,
      bankTier1Equity,
      bankRwa,
      fxBid,
      fxAsk,
      fxTurnoverUsd,
    ],
  );

  // 5. Macro Real Yield & Interest Parity Sandbox
  const [macroPolicyPct, setMacroPolicyPct] = useState<number>(24.0);
  const [macroInflationPct, setMacroInflationPct] = useState<number>(15.8);
  const [macroSpotFx, setMacroSpotFx] = useState<number>(Number(liveUsdEgp.toFixed(2)));
  const [macroForeignPct, setMacroForeignPct] = useState<number>(4.5);

  useEffect(() => {
    setMacroSpotFx(Number(liveUsdEgp.toFixed(2)));
  }, [liveUsdEgp]);

  const macroResult = useMemo(
    () =>
      simulateMacroRealYield({
        nominalPolicyRatePct: macroPolicyPct,
        inflationRatePct: macroInflationPct,
        spotUsdEgp: macroSpotFx,
        foreignRatePct: macroForeignPct,
      }),
    [macroPolicyPct, macroInflationPct, macroSpotFx, macroForeignPct],
  );

  // 6. Fundamental / AAOIFI Shariah Sandbox & 7. Technical Risk-Reward Sizing
  const [shMcap, setShMcap] = useState<number>(20_000);
  const [shDebt, setShDebt] = useState<number>(3_200);
  const [shCash, setShCash] = useState<number>(2_000);
  const [shImpurePct, setShImpurePct] = useState<number>(1.5);

  const shResult = useMemo(
    () =>
      simulateShariahScreening({
        marketCap: shMcap,
        interestBearingDebt: shDebt,
        interestBearingCash: shCash,
        nonCompliantRevenuePct: shImpurePct,
      }),
    [shMcap, shDebt, shCash, shImpurePct],
  );

  const [taCapital, setTaCapital] = useState<number>(200_000);
  const [taRiskPct, setTaRiskPct] = useState<number>(1.5);
  const [taEntry, setTaEntry] = useState<number>(80);
  const [taStop, setTaStop] = useState<number>(74);
  const [taTarget, setTaTarget] = useState<number>(95);

  const taStats = useMemo(() => {
    const riskBudget = Math.max(0, taCapital * (taRiskPct / 100));
    const riskPerShare = Math.max(0.01, Math.abs(taEntry - taStop));
    const rewardPerShare = Math.max(0, Math.abs(taTarget - taEntry));
    const shares = Math.floor(riskBudget / riskPerShare);
    const rrRatio = rewardPerShare / riskPerShare;
    return {
      riskBudget: Number(riskBudget.toFixed(0)),
      riskPerShare: Number(riskPerShare.toFixed(2)),
      shares,
      positionValue: Number((shares * taEntry).toFixed(0)),
      rrRatio: Number(rrRatio.toFixed(2)),
    };
  }, [taCapital, taRiskPct, taEntry, taStop, taTarget]);

  // Quiz Answer Handler
  const handleQuizAnswer = (questionId: string, optionIdx: number) => {
    setProgress((prev) => {
      const existing = prev[activeModule.id] ?? {
        answers: {},
        completed: false,
        score: 0,
        total: activeModule.quiz.length,
      };
      const nextAnswers = { ...existing.answers, [questionId]: optionIdx };
      const score = activeModule.quiz.reduce(
        (acc, q) => (nextAnswers[q.id] === q.correctIndex ? acc + 1 : acc),
        0,
      );
      const allAnswered = activeModule.quiz.every((q) => typeof nextAnswers[q.id] === 'number');
      return {
        ...prev,
        [activeModule.id]: {
          answers: nextAnswers,
          completed: allAnswered && score === activeModule.quiz.length,
          score,
          total: activeModule.quiz.length,
        },
      };
    });
  };

  const handleResetTrackQuiz = () => {
    setProgress((prev) => {
      const copy = { ...prev };
      delete copy[activeModule.id];
      return copy;
    });
  };

  const trackProgress = progress[activeModule.id];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4">
      {/* Academy Header Banner */}
      <div className="bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400">
              <GraduationCap className="w-4 h-4" />
              <span>
                {isAr
                  ? 'أكاديمية FMIP للأسواق والمحاسبة والتقييم والمصارف'
                  : 'FMIP FINANCIAL & QUANTITATIVE LEARNING ACADEMY'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {isAr
                ? 'منصة التعلّم التفاعلية ثنائية اللغة (عربي / English)'
                : 'Bilingual Markets, Accounting, Valuation & Banking Hub'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
              {isAr
                ? '8 مسارات عملية شاملة: دليل المنصة، آليات البورصات، الاقتصاد الكلي، المحاسبة الإدارية، التقييم، التحليل الأساسي والشرعي، التحليل الفني، والعمليات المصرفية وشركات الصرافة.'
                : 'Eight applied curricula with interactive live calculators and mastery quizzes covering Platform Navigation, Exchange Mechanics, Macroeconomics, Managerial Accounting, Valuation, Fundamental & Shariah, Technical Craft, and Banking/FX Clearing.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Bilingual Language Quick Toggle */}
            <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-900">
              <button
                type="button"
                data-testid="learning-lang-en"
                onClick={() => setLanguage('en')}
                className={`px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  !isAr
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                English
              </button>
              <button
                type="button"
                data-testid="learning-lang-ar"
                onClick={() => setLanguage('ar')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isAr
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                العربية (RTL)
              </button>
            </div>

            {/* Mastery Counter */}
            <div className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 min-w-[170px]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                <span className="flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-amber-500" />
                  {isAr ? 'نسبة الإتقان' : 'Curriculum Mastery'}
                </span>
                <span className="font-mono tabular-nums text-sky-600 dark:text-sky-400">
                  {completedTracksCount}/{LEARNING_HUB_MODULES.length} ({masteryPct}%)
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${masteryPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Zone Learning Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left/Top Track Rail */}
        <aside className="xl:col-span-4 bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
          <div className="px-2 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              {isAr ? 'المسارات التعليمية الثمانية' : '8 Core Academy Tracks'}
            </span>
            <span className="text-[11px] font-mono text-emerald-500">
              USD/EGP {liveUsdEgp.toFixed(2)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5">
            {LEARNING_HUB_MODULES.map((mod) => {
              const selected = mod.id === activeModule.id;
              const p = progress[mod.id];
              const isDone = Boolean(p?.completed);
              return (
                <button
                  key={mod.id}
                  type="button"
                  data-testid={`learning-track-${mod.id}`}
                  onClick={() => setActiveTrackId(mod.id)}
                  className={`w-full text-start px-3 py-2.5 rounded-lg border transition-colors flex items-start justify-between gap-2 ${
                    selected
                      ? 'bg-sky-600/12 border-sky-500/60 text-slate-900 dark:text-white'
                      : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5 ${
                        selected
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {mod.orderLabel}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold leading-snug truncate">
                        {isAr ? mod.titleAr : mod.titleEn}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {isAr ? mod.subtitleAr : mod.subtitleEn}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 mt-0.5">
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : p && Object.keys(p.answers).length > 0 ? (
                      <span className="text-[10px] font-mono text-amber-500 font-semibold">
                        {p.score}/{p.total}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Active Workbench */}
        <section className="xl:col-span-8 space-y-4">
          {/* Active Track Banner */}
          <div className="bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-mono text-sky-600 dark:text-sky-400">
                <span>
                  {isAr ? `الوحدة ${activeModule.orderLabel}` : `TRACK ${activeModule.orderLabel}`}
                </span>
                <span>•</span>
                <span>{activeModule.labKind} LAB</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                {isAr ? activeModule.titleAr : activeModule.titleEn}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {isAr ? activeModule.subtitleAr : activeModule.subtitleEn}
              </p>
            </div>
            <Link
              to={activeModule.relatedRoute}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors shrink-0"
            >
              <span>{isAr ? activeModule.relatedRouteLabelAr : activeModule.relatedRouteLabelEn}</span>
              <ArrowRight className={`w-3.5 h-3.5 ${isAr ? 'rotate-180' : ''}`} />
            </Link>
          </div>

          {/* Concept Cards */}
          <div className="grid grid-cols-1 gap-4">
            {activeModule.concepts.map((concept) => (
              <article
                key={concept.id}
                className="bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-sky-500 shrink-0" />
                    <span>{isAr ? concept.titleAr : concept.titleEn}</span>
                  </h3>
                </div>

                {/* Highlighted Monospace Formula Box */}
                <div
                  dir={isAr ? 'rtl' : 'ltr'}
                  className="bg-slate-950 text-sky-300 border border-slate-800 rounded-lg px-3 py-2 font-mono text-[11px] sm:text-xs overflow-x-auto"
                >
                  {isAr ? concept.formulaAr : concept.formulaEn}
                </div>

                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {isAr ? concept.summaryAr : concept.summaryEn}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/25 p-3">
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 mb-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      {isAr ? 'مثال رقمي تطبيقي' : 'Worked Numerical Example'}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                      {isAr ? concept.workedExampleAr : concept.workedExampleEn}
                    </p>
                  </div>

                  <div className="rounded-lg bg-amber-500/8 border border-amber-500/25 p-3">
                    <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5 mb-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {isAr ? 'تنبيه احترافي لتجنب الأخطاء' : 'Common Analyst Pitfall'}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                      {isAr ? concept.pitfallAr : concept.pitfallEn}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Interactive Quantitative Sandbox Lab */}
          <div
            data-testid="learning-interactive-lab"
            className="bg-white dark:bg-[#0B1221] border border-sky-500/35 rounded-xl p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-sky-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? 'المختبر التطبيقي التفاعلي الحي' : 'Interactive Quantitative Sandbox Lab'}
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {activeModule.labKind}
              </span>
            </div>

            {/* PLATFORM LAB: Live 24K Gold Precision Parity Simulator */}
            {activeModule.labKind === 'PLATFORM' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isAr
                    ? 'اختبر محرك تسعير الذهب عيار 24 الأساسي بالمنصة ومقارنته بعيار 21 والجنيه الذهب عند تعديل سعر الأونصة أو الدولار:'
                    : 'Simulate how FMIP computes primary 24K gold per gram and 21K/18K parity from Spot XAU/USD and live USD/EGP:'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabNumberInput
                    label={isAr ? 'سعر الأونصة عالمياً (USD)' : 'Spot Gold XAU/USD ($/oz)'}
                    value={platSpotUsd}
                    step={5}
                    onChange={setPlatSpotUsd}
                  />
                  <LabNumberInput
                    label={isAr ? 'سعر الصرف USD/EGP' : 'Live FX Rate (USD/EGP)'}
                    value={platFxRate}
                    step={0.1}
                    onChange={setPlatFxRate}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <LabMetricBox
                    label={isAr ? '24K الأساسي / غرام' : 'Primary 24K / g'}
                    value={`${platGoldResult.gold24kEgpPerGram.toLocaleString()} EGP`}
                    accent="amber"
                  />
                  <LabMetricBox
                    label={isAr ? '21K / غرام' : '21K / g'}
                    value={`${platGoldResult.gold21kEgpPerGram.toLocaleString()} EGP`}
                  />
                  <LabMetricBox
                    label={isAr ? '18K / غرام' : '18K / g'}
                    value={`${platGoldResult.gold18kEgpPerGram.toLocaleString()} EGP`}
                  />
                  <LabMetricBox
                    label={isAr ? 'الجنيه الذهب (8غ 21K)' : 'Gold Pound (8g 21K)'}
                    value={`${platGoldResult.goldPound21k8gEgp.toLocaleString()} EGP`}
                  />
                </div>
              </div>
            )}

            {/* CVP MANAGERIAL ACCOUNTING LAB */}
            {activeModule.labKind === 'CVP' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  <LabNumberInput
                    label={isAr ? 'التكاليف الثابتة' : 'Fixed Costs'}
                    value={cvpFixed}
                    step={50000}
                    onChange={setCvpFixed}
                  />
                  <LabNumberInput
                    label={isAr ? 'سعر بيع الوحدة' : 'Selling Price'}
                    value={cvpPrice}
                    step={10}
                    onChange={setCvpPrice}
                  />
                  <LabNumberInput
                    label={isAr ? 'التكلفة المتغيرة' : 'Variable Cost'}
                    value={cvpVariable}
                    step={10}
                    onChange={setCvpVariable}
                  />
                  <LabNumberInput
                    label={isAr ? 'الربح المستهدف' : 'Target Profit'}
                    value={cvpTargetProfit}
                    step={25000}
                    onChange={setCvpTargetProfit}
                  />
                  <LabNumberInput
                    label={isAr ? 'المبيعات الفعلية (وحدة)' : 'Actual Units Sold'}
                    value={cvpActualUnits}
                    step={250}
                    onChange={setCvpActualUnits}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <LabMetricBox
                    label={isAr ? 'هامش المساهمة / وحدة' : 'Unit Contribution Margin'}
                    value={`${cvpResult.unitContributionMargin.toLocaleString()} (${cvpResult.contributionMarginRatioPct}%)`}
                    accent="sky"
                  />
                  <LabMetricBox
                    label={isAr ? 'نقطة التعادل (وحدات)' : 'Break-Even Units'}
                    value={cvpResult.breakEvenUnits.toLocaleString()}
                    accent="amber"
                  />
                  <LabMetricBox
                    label={isAr ? 'مبيعات التعادل (قيمة)' : 'Break-Even Revenue'}
                    value={cvpResult.breakEvenRevenue.toLocaleString()}
                  />
                  <LabMetricBox
                    label={isAr ? 'وحدات الربح المستهدف' : 'Units for Target Profit'}
                    value={cvpResult.unitsForTargetProfit.toLocaleString()}
                  />
                  <LabMetricBox
                    label={isAr ? 'الربح التشغيلي الفعلي' : 'Operating Profit (EBIT)'}
                    value={cvpResult.operatingProfitAtActual.toLocaleString()}
                    accent={cvpResult.operatingProfitAtActual >= 0 ? 'emerald' : 'rose'}
                  />
                  <LabMetricBox
                    label={isAr ? 'هامش الأمان / الرافعة DOL' : 'Safety Margin / DOL'}
                    value={`${cvpResult.marginOfSafetyPct}% | ${cvpResult.degreeOfOperatingLeverage ?? 'N/A'}x`}
                  />
                </div>
              </div>
            )}

            {/* VALUATION DCF LAB */}
            {activeModule.labKind === 'DCF' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  <LabNumberInput
                    label={isAr ? 'التدفق الحر FCF' : 'Base FCF (M)'}
                    value={dcfBaseFcf}
                    step={10}
                    onChange={setDcfBaseFcf}
                  />
                  <LabNumberInput
                    label={isAr ? 'نمو 5 سنوات %' : 'FCF Growth %'}
                    value={dcfGrowthPct}
                    step={1}
                    onChange={setDcfGrowthPct}
                  />
                  <LabNumberInput
                    label="WACC %"
                    value={dcfWaccPct}
                    step={0.5}
                    onChange={setDcfWaccPct}
                  />
                  <LabNumberInput
                    label={isAr ? 'النمو الأبدي %' : 'Terminal g %'}
                    value={dcfTermGrowthPct}
                    step={0.5}
                    onChange={setDcfTermGrowthPct}
                  />
                  <LabNumberInput
                    label={isAr ? 'صافي الدين (M)' : 'Net Debt (M)'}
                    value={dcfNetDebt}
                    step={50}
                    onChange={setDcfNetDebt}
                  />
                  <LabNumberInput
                    label={isAr ? 'عدد الأسهم (M)' : 'Shares (M)'}
                    value={dcfShares}
                    step={10}
                    onChange={setDcfShares}
                  />
                  <LabNumberInput
                    label={isAr ? 'السعر السوقي' : 'Market Price'}
                    value={dcfCurrentPx}
                    step={0.5}
                    onChange={setDcfCurrentPx}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <LabMetricBox
                    label={isAr ? 'القيمة العادلة للسهم' : 'Intrinsic Value / Share'}
                    value={dcfResult.intrinsicValuePerShare.toLocaleString()}
                    accent="sky"
                  />
                  <LabMetricBox
                    label={isAr ? 'فرصة الصعود / الهبوط' : 'Implied Upside'}
                    value={`${dcfResult.upsidePct >= 0 ? '+' : ''}${dcfResult.upsidePct}%`}
                    accent={dcfResult.upsidePct >= 0 ? 'emerald' : 'rose'}
                  />
                  <LabMetricBox
                    label={isAr ? 'قيمة المنشأة EV' : 'Enterprise Value'}
                    value={`${dcfResult.enterpriseValue.toLocaleString()} M`}
                  />
                  <LabMetricBox
                    label={isAr ? 'وزن القيمة النهائية' : 'Terminal Weight of EV'}
                    value={`${dcfResult.terminalShareOfEvPct}%`}
                    accent={dcfResult.terminalShareOfEvPct > 78 ? 'amber' : undefined}
                  />
                </div>
              </div>
            )}

            {/* BANKING & EXCHANGE PROCESSES LAB */}
            {(activeModule.labKind === 'BANKING' || activeModule.labKind === 'EXCHANGE') && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
                  <LabNumberInput
                    label={isAr ? 'الأصول المدرة للعائد' : 'Earning Assets (M)'}
                    value={bankEarningAssets}
                    step={25000}
                    onChange={setBankEarningAssets}
                  />
                  <LabNumberInput
                    label={isAr ? 'عائد الأصول %' : 'Asset Yield %'}
                    value={bankYieldPct}
                    step={0.5}
                    onChange={setBankYieldPct}
                  />
                  <LabNumberInput
                    label={isAr ? 'تكلفة الودائع %' : 'Deposit Cost %'}
                    value={bankCostFundsPct}
                    step={0.5}
                    onChange={setBankCostFundsPct}
                  />
                  <LabNumberInput
                    label={isAr ? 'شراء الصرافة (Bid)' : 'FX Desk Bid (EGP)'}
                    value={fxBid}
                    step={0.05}
                    onChange={setFxBid}
                  />
                  <LabNumberInput
                    label={isAr ? 'بيع الصرافة (Ask)' : 'FX Desk Ask (EGP)'}
                    value={fxAsk}
                    step={0.05}
                    onChange={setFxAsk}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <LabMetricBox
                    label={isAr ? 'صافي هامش الفائدة NIM' : 'Net Interest Margin'}
                    value={`${bankResult.netInterestMarginPct}%`}
                    accent="sky"
                  />
                  <LabMetricBox
                    label={isAr ? 'توظيف القروض LDR' : 'Loan-to-Deposit (LDR)'}
                    value={`${bankResult.loanToDepositRatioPct}%`}
                  />
                  <LabMetricBox
                    label={isAr ? 'كفاية رأس المال بازل 3' : 'Basel III CAR'}
                    value={`${bankResult.baselCarPct}% (${bankResult.baselCompliant ? 'PASS' : 'LOW'})`}
                    accent={bankResult.baselCompliant ? 'emerald' : 'rose'}
                  />
                  <LabMetricBox
                    label={isAr ? 'ربح فارق الصرافة ($5M)' : 'FX Spread & Desk Gross'}
                    value={`${bankResult.fxSpreadPct}% (${bankResult.fxDeskGrossProfitEgp.toLocaleString()} EGP)`}
                    accent="amber"
                  />
                </div>
              </div>
            )}

            {/* MACRO REAL YIELD & UIP LAB */}
            {activeModule.labKind === 'MACRO' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <LabNumberInput
                    label={isAr ? 'فائدة البنك المركزي %' : 'Nominal Policy Rate %'}
                    value={macroPolicyPct}
                    step={0.5}
                    onChange={setMacroPolicyPct}
                  />
                  <LabNumberInput
                    label={isAr ? 'معدل التضخم السنوي %' : 'Annual Inflation (CPI) %'}
                    value={macroInflationPct}
                    step={0.5}
                    onChange={setMacroInflationPct}
                  />
                  <LabNumberInput
                    label={isAr ? 'سعر الصرف الفوري' : 'Spot USD/EGP'}
                    value={macroSpotFx}
                    step={0.1}
                    onChange={setMacroSpotFx}
                  />
                  <LabNumberInput
                    label={isAr ? 'فائدة الفيدرالي %' : 'USD Fed Rate %'}
                    value={macroForeignPct}
                    step={0.25}
                    onChange={setMacroForeignPct}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <LabMetricBox
                    label={isAr ? 'معدل الفائدة الحقيقي (فيشر)' : 'Fisher Real Rate'}
                    value={`${macroResult.fisherRealRatePct >= 0 ? '+' : ''}${macroResult.fisherRealRatePct}%`}
                    accent={macroResult.isRestrictivePolicy ? 'emerald' : 'rose'}
                  />
                  <LabMetricBox
                    label={isAr ? 'فارق الفائدة (Carry)' : 'Carry Spread vs USD'}
                    value={`${macroResult.carrySpreadPct >= 0 ? '+' : ''}${macroResult.carrySpreadPct}%`}
                    accent="sky"
                  />
                  <LabMetricBox
                    label={isAr ? 'السعر الآجل النظري 12 شهراً' : 'Implied 1Y UIP Forward'}
                    value={`${macroResult.implied1yForwardUsdEgp.toFixed(2)} EGP`}
                    accent="amber"
                  />
                </div>
              </div>
            )}

            {/* SHARIAH & FUNDAMENTAL SCREENING LAB */}
            {activeModule.labKind === 'SHARIAH' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <LabNumberInput
                    label={isAr ? 'القيمة السوقية (M)' : 'Market Cap (M)'}
                    value={shMcap}
                    step={500}
                    onChange={setShMcap}
                  />
                  <LabNumberInput
                    label={isAr ? 'القروض الربوية (M)' : 'Interest Debt (M)'}
                    value={shDebt}
                    step={200}
                    onChange={setShDebt}
                  />
                  <LabNumberInput
                    label={isAr ? 'الإيداعات الربوية (M)' : 'Interest Cash (M)'}
                    value={shCash}
                    step={200}
                    onChange={setShCash}
                  />
                  <LabNumberInput
                    label={isAr ? 'إيراد غير متوافق %' : 'Non-Halal Rev %'}
                    value={shImpurePct}
                    step={0.5}
                    onChange={setShImpurePct}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <LabMetricBox
                    label={isAr ? 'نسبة الديون (<30%)' : 'Debt / Market Cap (<30%)'}
                    value={`${shResult.debtRatioPct}%`}
                    accent={shResult.debtRatioPct < 30 ? 'emerald' : 'rose'}
                  />
                  <LabMetricBox
                    label={isAr ? 'نسبة الإيداعات (<30%)' : 'Deposits / MCap (<30%)'}
                    value={`${shResult.cashRatioPct}%`}
                    accent={shResult.cashRatioPct < 30 ? 'emerald' : 'rose'}
                  />
                  <LabMetricBox
                    label={isAr ? 'قرار معيار أيوفي الشرعي' : 'AAOIFI Verdict'}
                    value={
                      shResult.isAaoifiCompliant
                        ? isAr
                          ? `متوافق (تطهير ${shResult.purificationPct}%)`
                          : `COMPLIANT (Purify ${shResult.purificationPct}%)`
                        : isAr
                          ? 'غير متوافق مع الضوابط'
                          : 'FAILS AAOIFI CAPS'
                    }
                    accent={shResult.isAaoifiCompliant ? 'emerald' : 'rose'}
                  />
                </div>
              </div>
            )}

            {/* TECHNICAL POSITION SIZING & R:R LAB */}
            {activeModule.labKind === 'TECHNICAL' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <LabNumberInput
                    label={isAr ? 'رأس المال' : 'Capital'}
                    value={taCapital}
                    step={10000}
                    onChange={setTaCapital}
                  />
                  <LabNumberInput
                    label={isAr ? 'المخاطرة %' : 'Risk %'}
                    value={taRiskPct}
                    step={0.25}
                    onChange={setTaRiskPct}
                  />
                  <LabNumberInput
                    label={isAr ? 'سعر الدخول' : 'Entry Price'}
                    value={taEntry}
                    step={1}
                    onChange={setTaEntry}
                  />
                  <LabNumberInput
                    label={isAr ? 'وقف الخسارة' : 'Stop Loss'}
                    value={taStop}
                    step={1}
                    onChange={setTaStop}
                  />
                  <LabNumberInput
                    label={isAr ? 'الهدف السعري' : 'Target Price'}
                    value={taTarget}
                    step={1}
                    onChange={setTaTarget}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <LabMetricBox
                    label={isAr ? 'ميزانية الخسارة القصوى' : 'Max Risk Budget'}
                    value={taStats.riskBudget.toLocaleString()}
                    accent="rose"
                  />
                  <LabMetricBox
                    label={isAr ? 'عدد الأسهم الموصى به' : 'Recommended Shares'}
                    value={taStats.shares.toLocaleString()}
                    accent="sky"
                  />
                  <LabMetricBox
                    label={isAr ? 'قيمة المركز' : 'Position Capital'}
                    value={taStats.positionValue.toLocaleString()}
                  />
                  <LabMetricBox
                    label={isAr ? 'نسبة العائد للمخاطرة' : 'Risk : Reward (R:R)'}
                    value={`${taStats.rrRatio} : 1`}
                    accent={taStats.rrRatio >= 2 ? 'emerald' : 'amber'}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bilingual Mastery Quiz */}
          <div
            data-testid="learning-quiz-section"
            className="bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? 'اختبار استيعاب الوحدة' : 'Track Mastery Check'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {trackProgress && (
                  <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400">
                    {trackProgress.score}/{trackProgress.total}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleResetTrackQuiz}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isAr ? 'إعادة' : 'Reset'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {activeModule.quiz.map((q, qIdx) => {
                const chosenIdx = trackProgress?.answers[q.id];
                const isAnswered = typeof chosenIdx === 'number';
                const isCorrect = isAnswered && chosenIdx === q.correctIndex;
                const options = isAr ? q.optionsAr : q.optionsEn;

                return (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {qIdx + 1}. {isAr ? q.questionAr : q.questionEn}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {options.map((opt, optIdx) => {
                        const selectedThis = chosenIdx === optIdx;
                        const rightAnswer = q.correctIndex === optIdx;

                        let btnCls =
                          'bg-white dark:bg-[#0B1221] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-sky-500/60';
                        if (isAnswered) {
                          if (rightAnswer) {
                            btnCls =
                              'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-semibold';
                          } else if (selectedThis && !rightAnswer) {
                            btnCls =
                              'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300';
                          }
                        }

                        return (
                          <button
                            key={`${q.id}-${optIdx}`}
                            type="button"
                            data-testid={`quiz-opt-${q.id}-${optIdx}`}
                            onClick={() => handleQuizAnswer(q.id, optIdx)}
                            className={`text-start px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${btnCls}`}
                          >
                            <span>{opt}</span>
                            {isAnswered && rightAnswer && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            )}
                            {isAnswered && selectedThis && !rightAnswer && (
                              <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {isAnswered && (
                      <div
                        className={`text-[11px] px-2.5 py-1.5 rounded border ${
                          isCorrect
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {isAr ? q.explanationAr : q.explanationEn}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

const LabNumberInput: React.FC<{
  label: string;
  value: number;
  step?: number;
  onChange: (val: number) => void;
}> = ({ label, value, step = 1, onChange }) => (
  <label className="block space-y-1">
    <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
      {label}
    </span>
    <input
      type="number"
      step={step}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        onChange(Number.isFinite(parsed) ? parsed : 0);
      }}
      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
    />
  </label>
);

const LabMetricBox: React.FC<{
  label: string;
  value: string;
  accent?: 'sky' | 'emerald' | 'rose' | 'amber';
}> = ({ label, value, accent }) => {
  const accentCls =
    accent === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : accent === 'rose'
        ? 'text-rose-600 dark:text-rose-400'
        : accent === 'amber'
          ? 'text-amber-600 dark:text-amber-400'
          : accent === 'sky'
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-slate-900 dark:text-white';

  return (
    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{label}</div>
      <div className={`text-xs sm:text-sm font-mono font-bold tabular-nums mt-0.5 ${accentCls}`}>
        {value}
      </div>
    </div>
  );
};
