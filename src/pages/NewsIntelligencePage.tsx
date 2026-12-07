import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpDown,
  Bell,
  Building2,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Filter,
  Flame,
  Globe2,
  History,
  Landmark,
  Radio,
  RefreshCw,
  RotateCcw,
  Rss,
  Search,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { NewsSummarizerModal } from '../components/common/NewsSummarizerModal.tsx';
import { REGIONAL_VERIFIED_SOURCES } from '../data/newsSourcesData.ts';
import { SECTOR_ARABIC_NAMES } from '../engines/newsParser.ts';
import {
  sortAndFilterNewsArticles,
  type NewsSortOption,
  type NewsTimeWindow,
} from '../engines/newsFilterSort.ts';
import {
  loadNotificationPrefs,
  playNotificationSound,
  pushAppNotificationAndDispatch,
} from '../utils/notificationService.ts';
import type { MarketRegion } from '../shared/types.ts';

const MARKET_REGIONS: { id: MarketRegion; flag: string; label: string; labelAr: string }[] = [
  { id: 'US', flag: '🇺🇸', label: 'Wall St (NYSE/NASDAQ)', labelAr: 'وول ستريت (نيويورك وناسداك)' },
  { id: 'EGX', flag: '🇪🇬', label: 'Egypt EGX', labelAr: 'البورصة المصرية' },
  { id: 'SA', flag: '🇸🇦', label: 'Saudi Tadawul', labelAr: 'تداول السعودية' },
  { id: 'UAE', flag: '🇦🇪', label: 'UAE DFM/ADX', labelAr: 'أسواق الإمارات (دبي وأبوظبي)' },
  { id: 'CN', flag: '🇨🇳', label: 'China SSE/SZSE', labelAr: 'الصين (شنغهاي وشنتشن)' },
  { id: 'HK', flag: '🇭🇰', label: 'Hong Kong HKEX', labelAr: 'هونغ كونغ (HKEX)' },
  { id: 'JP', flag: '🇯🇵', label: 'Tokyo TSE', labelAr: 'طوكيو (TSE / نيكي)' },
  { id: 'IN', flag: '🇮🇳', label: 'India NSE/BSE', labelAr: 'الهند (NSE / سينسيكس)' },
  { id: 'UK', flag: '🇬🇧', label: 'London LSE', labelAr: 'لندن (LSE / فوتسي)' },
];

const REGIONAL_QUICK_TOPICS: Record<MarketRegion, { label: string; query: string }[]> = {
  US: [
    { label: 'Wall Street (NYSE & NASDAQ)', query: 'Wall Street OR Federal Reserve OR S&P 500 OR Nasdaq' },
    { label: 'SEC Edgar & Filings', query: 'SEC filing OR Form 10-K OR 8-K disclosure Wall Street' },
    { label: 'Fed & Treasury Yields', query: 'Federal Reserve FOMC interest rates Jerome Powell Treasury' },
    { label: 'Big Tech & AI (NVDA/AAPL)', query: 'Nvidia NVDA Apple AAPL Microsoft MSFT tech earnings' },
    { label: 'S&P 500 & Dow 30', query: 'S&P 500 Dow Jones Industrial Average Wall Street trading' },
    { label: 'وول ستريت والفيدرالي', query: 'وول ستريت الفيدرالي الأمريكي أسهم نيويورك ناسداك' },
  ],
  EGX: [
    { label: 'EGX Market & CBE', query: 'Egypt economy OR EGX OR Cairo banking OR Central Bank Egypt' },
    { label: 'البنك التجاري الدولي COMI', query: 'COMI CIB Egypt Commercial International Bank' },
    { label: 'طلعت مصطفى TMGH', query: 'TMGH Talaat Moustafa Egypt real estate' },
    { label: 'الأسمدة ABUK / MFPC', query: 'Abu Qir Mopco fertilizer Egypt' },
    { label: 'الهيئة العامة للرقابة المالية', query: 'الرقابة المالية البورصة المصرية إفصاحات' },
    { label: 'البورصة المصرية EGX30', query: 'البورصة المصرية EGX30 أسهم مصر' },
  ],
  SA: [
    { label: 'تداول وهيئة السوق CMA', query: 'Saudi economy OR Tadawul OR Aramco OR TASI OR CMA' },
    { label: 'أرامكو السعودية 2222', query: 'Saudi Aramco 2222 oil dividend' },
    { label: 'الراجحي والأهلي SNB', query: 'Al Rajhi Bank SNB Saudi banking SAMA' },
    { label: 'سابك ومعادن وSTC', query: 'SABIC Maaden Saudi Telecom STC' },
    { label: 'صندوق الاستثمارات العامة', query: 'صندوق الاستثمارات العامة PIF رؤية 2030' },
  ],
  UAE: [
    { label: 'سوق دبي وأبوظبي', query: 'UAE economy OR Dubai financial DFM OR Abu Dhabi ADX OR Emaar' },
    { label: 'إعمار العقارية EMAAR', query: 'Emaar Properties Dubai real estate' },
    { label: 'أدنوك للطاقة ADNOC', query: 'ADNOC Abu Dhabi energy distribution' },
    { label: 'بنوك الإمارات FAB / DIB', query: 'First Abu Dhabi Bank Emirates NBD Dubai Islamic' },
    { label: 'هيئة الأوراق والسلع SCA', query: 'هيئة الأوراق المالية والسلع المصرف المركزي الإمارات' },
  ],
  CN: [
    { label: 'China Macro & PBOC', query: 'China economy OR Shanghai composite OR CSI 300 OR PBOC' },
    { label: 'STAR Market & Chips', query: 'China chips AI semiconductors STAR market' },
    { label: 'BYD & CATL Battery', query: 'BYD CATL China electric vehicles battery' },
    { label: 'Kweichow Moutai', query: 'Kweichow Moutai China consumer retail' },
  ],
  HK: [
    { label: 'Hang Seng & HKEX', query: 'Hong Kong stock exchange OR Hang Seng OR HKEX OR HKMA' },
    { label: 'Tencent & Alibaba', query: 'Tencent 0700 Alibaba 9988 Hong Kong tech' },
    { label: 'HSBC & AIA Group', query: 'HSBC AIA Bank of China Hong Kong' },
    { label: 'Stock Connect Flows', query: 'Southbound Stock Connect HKEX mainland flows' },
  ],
  JP: [
    { label: 'Tokyo TSE & Nikkei 225', query: 'Tokyo Stock Exchange OR Nikkei 225 OR TOPIX Japan OR BoJ' },
    { label: 'Toyota & Sony Corp', query: 'Toyota Motor Sony Tokyo stock earnings' },
    { label: 'Bank of Japan & Yen', query: 'Bank of Japan BoJ yen USD JPY interest rate' },
    { label: 'Semis & SoftBank', query: 'Tokyo Electron SoftBank Advantest Japan' },
  ],
  IN: [
    { label: 'Nifty 50 & Sensex', query: 'India economy OR Nifty 50 OR Reliance OR RBI OR SEBI' },
    { label: 'Reliance & Adani', query: 'Reliance Industries Mukesh Ambani Adani India' },
    { label: 'TCS & Infosys IT', query: 'TCS Infosys Wipro Indian IT sector' },
    { label: 'HDFC & ICICI Banks', query: 'HDFC Bank ICICI SBI Indian banking' },
  ],
  UK: [
    { label: 'London LSE & FTSE 100', query: 'London Stock Exchange OR FTSE 100 OR UK stocks OR BoE' },
    { label: 'Bank of England & Gilts', query: 'Bank of England BoE UK inflation GBP pound' },
    { label: 'Shell & BP Energy', query: 'Shell BP London oil FTSE 100 energy' },
    { label: 'AstraZeneca & GSK', query: 'AstraZeneca GSK UK pharma FTSE' },
  ],
};

export const NewsIntelligencePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    marketRegion,
    setMarketRegion,
    news,
    newsSources,
    newsLiveCount,
    newsLastUpdated,
    newsStatus,
    newsMessage,
    newsRegion,
    newsLoading,
    refreshNews,
    setSelectedSymbol,
    language,
  } = useAppStore();

  const isAr = language === 'ar';
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.US;
  const quickTopics = REGIONAL_QUICK_TOPICS[marketRegion] ?? REGIONAL_QUICK_TOPICS.US;
  const verifiedSources = REGIONAL_VERIFIED_SOURCES[marketRegion] ?? [];

  const [query, setQuery] = useState(regionProfile.newsQuery);
  const [sentimentFilter, setSentimentFilter] = useState<'ALL' | 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE'>('ALL');
  const [sourceCategoryFilter, setSourceCategoryFilter] = useState<'ALL' | 'government' | 'local' | 'global'>('ALL');
  const [sortBy, setSortBy] = useState<NewsSortOption>('NEWEST');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [symbolFilter, setSymbolFilter] = useState<string>('ALL');
  const [timeWindow, setTimeWindow] = useState<NewsTimeWindow>('ALL');
  const [instantTextFilter, setInstantTextFilter] = useState('');
  const [newArrivalIds, setNewArrivalIds] = useState<Set<string>>(new Set());
  const [summarizerOpen, setSummarizerOpen] = useState(false);
  const [sourcesModalOpen, setSourcesModalOpen] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [countdown, setCountdown] = useState(4);
  const [audioChimeEnabled, setAudioChimeEnabled] = useState(true);

  const pollInFlightRef = useRef(false);
  const latestQueryRef = useRef(query);
  const latestRegionRef = useRef(marketRegion);
  const prevTopHeadlineRef = useRef<string | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedFeedRegionRef = useRef<MarketRegion | null>(null);
  const audioEnabledRef = useRef(audioChimeEnabled);

  latestQueryRef.current = query;
  latestRegionRef.current = marketRegion;
  audioEnabledRef.current = audioChimeEnabled;

  // Sync default search query on region switch
  useEffect(() => {
    const defaultQ = INTERNATIONAL_MARKETS[marketRegion]?.newsQuery ?? 'Wall Street OR Federal Reserve';
    setQuery(defaultQ);
    setSentimentFilter('ALL');
    setSourceCategoryFilter('ALL');
    setSectorFilter('ALL');
    setSymbolFilter('ALL');
    setTimeWindow('ALL');
    setInstantTextFilter('');
    setNewArrivalIds(new Set());
    seenIdsRef.current = new Set();
    initializedFeedRegionRef.current = null;
    prevTopHeadlineRef.current = null;
    if (newsRegion !== marketRegion || (news.length === 0 && newsStatus === null)) {
      void refreshNews(defaultQ, marketRegion, { live: true });
    }
  }, [marketRegion, newsRegion, news.length, newsStatus, refreshNews]);

  // Chime gently and highlight newly arrived headlines after initial load
  useEffect(() => {
    if (news.length === 0) return;
    if (initializedFeedRegionRef.current !== marketRegion) {
      seenIdsRef.current = new Set(news.map((a) => a.id));
      initializedFeedRegionRef.current = marketRegion;
      prevTopHeadlineRef.current = news[0]?.title ?? null;
      return;
    }

    const freshIds: string[] = [];
    for (const art of news) {
      if (!seenIdsRef.current.has(art.id)) {
        freshIds.push(art.id);
        seenIdsRef.current.add(art.id);
      }
    }
    if (freshIds.length > 0) {
      setNewArrivalIds((prev) => {
        const next = new Set(prev);
        for (const id of freshIds) next.add(id);
        return next;
      });
      const freshTop = news.find((a) => a.id === freshIds[0]);
      const prefs = loadNotificationPrefs();
      if (freshTop && prefs.autoBreakingNews) {
        void pushAppNotificationAndDispatch(
          {
            id: `news-${freshTop.id}`,
            title: `${marketRegion} Breaking Wire: ${freshTop.sourceDomain}`,
            titleAr: `عاجل (${marketRegion}): ${freshTop.sourceDomain}`,
            body: freshTop.title,
            bodyAr: freshTop.title,
            category: 'BREAKING_NEWS',
            link: '/news',
          },
          { sound: audioEnabledRef.current && prefs.soundEnabled },
        );
      }
    }

    const topId = news[0]?.title ?? null;
    if (topId && prevTopHeadlineRef.current && prevTopHeadlineRef.current !== topId && audioEnabledRef.current) {
      playNotificationSound();
    }
    if (topId) prevTopHeadlineRef.current = topId;
  }, [news, marketRegion]);

  // Second-by-second countdown that triggers real non-blocking live polls every 5s
  useEffect(() => {
    if (!autoRefreshEnabled) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (!pollInFlightRef.current) {
            pollInFlightRef.current = true;
            void refreshNews(latestQueryRef.current, latestRegionRef.current, {
              silent: true,
              live: true,
            }).finally(() => {
              pollInFlightRef.current = false;
            });
          }
          return 4;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoRefreshEnabled, refreshNews]);

  const runFetch = (nextQuery: string) => {
    if (audioChimeEnabled) {
      playNotificationSound();
    }
    setCountdown(4);
    void refreshNews(nextQuery, marketRegion, { live: true });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    runFetch(query);
  };

  const availableSectors = useMemo(
    () => Array.from(new Set(news.map((a) => a.relatedSector).filter(Boolean))).sort(),
    [news],
  );

  const availableSymbols = useMemo(
    () => Array.from(new Set(news.flatMap((a) => a.relatedSymbols).filter(Boolean))).sort(),
    [news],
  );

  const filtered = useMemo(
    () =>
      sortAndFilterNewsArticles(news, {
        sentimentFilter,
        sourceCategoryFilter,
        sectorFilter,
        symbolFilter,
        timeWindow,
        textFilter: instantTextFilter,
        sortBy,
      }),
    [news, sentimentFilter, sourceCategoryFilter, sectorFilter, symbolFilter, timeWindow, instantTextFilter, sortBy],
  );

  const hasActiveLocalFilters =
    sentimentFilter !== 'ALL' ||
    sourceCategoryFilter !== 'ALL' ||
    sectorFilter !== 'ALL' ||
    symbolFilter !== 'ALL' ||
    timeWindow !== 'ALL' ||
    instantTextFilter.trim() !== '' ||
    sortBy !== 'NEWEST';

  const resetLocalFilters = () => {
    setSentimentFilter('ALL');
    setSourceCategoryFilter('ALL');
    setSectorFilter('ALL');
    setSymbolFilter('ALL');
    setTimeWindow('ALL');
    setInstantTextFilter('');
    setSortBy('NEWEST');
  };

  const sentimentOpt = useMemo(() => {
    const pos = filtered.filter((a) => a.sentimentLabel === 'POSITIVE').length;
    const neu = filtered.filter((a) => a.sentimentLabel === 'NEUTRAL').length;
    const neg = filtered.filter((a) => a.sentimentLabel === 'NEGATIVE').length;
    return {
      tooltip: { trigger: 'item' as const },
      legend: {
        bottom: 0,
        left: 'center',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: '#94A3B8', fontSize: 11 },
      },
      series: [
        {
          type: 'pie' as const,
          radius: ['42%', '68%'],
          center: ['50%', '44%'],
          label: {
            show: true,
            position: 'inside' as const,
            formatter: (p: { percent?: number }) =>
              (p.percent ?? 0) >= 6 ? `${Math.round(p.percent ?? 0)}%` : '',
            color: '#F8FAFC',
            fontSize: 11,
            fontWeight: 'bold' as const,
          },
          labelLine: { show: false },
          data: [
            { value: pos, name: isAr ? 'إيجابي' : 'Positive', itemStyle: { color: '#10B981' } },
            { value: neu, name: isAr ? 'محايد' : 'Neutral', itemStyle: { color: '#64748B' } },
            { value: neg, name: isAr ? 'سلبي' : 'Negative', itemStyle: { color: '#EF4444' } },
          ],
        },
      ],
    };
  }, [filtered, isAr]);

  const govCount = verifiedSources.filter((s) => s.category === 'government').length;
  const localCount = verifiedSources.filter((s) => s.category === 'local').length;
  const globalCount = verifiedSources.filter((s) => s.category === 'global').length;

  return (
    <div className="space-y-6">
      {/* Wall Street Direct Alert & Market Hub Banner */}
      <div className="p-4 border border-sky-500/30 bg-gradient-to-r from-sky-950 via-slate-900 to-indigo-950 text-white rounded-xl flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-sky-500/20 text-sky-400">
            <Radio className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-black text-white">
                {regionProfile.flag} {isAr ? regionProfile.countryNameAr || regionProfile.countryName : regionProfile.countryName} — {regionProfile.exchangeName}
              </span>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 rounded-full flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                {isAr ? 'بث مباشر لحظي' : 'INSTANT LIVE FEED'}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              {isAr
                ? 'رصد متصل لأكثر من 30 مصدراً إخبارياً ورسمياً وحكومياً (SEC، الفيدرالي، الصحف المحلية، والوكالات العالمية).'
                : 'Aggregating 30+ verified regulatory, domestic market, and global media feeds in real time.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 30+ Sources Registry Button */}
          <button
            type="button"
            onClick={() => setSourcesModalOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-sky-400 border border-sky-500/30 flex items-center gap-1.5 shadow"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>{isAr ? 'دليل المصادر (30+ مصدراً)' : '30+ Verified Feeds'}</span>
          </button>

          {/* Version Updates Timeline Link */}
          <button
            type="button"
            onClick={() => navigate('/updates')}
            className="px-3 py-1.5 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-purple-300 border border-purple-500/30 flex items-center gap-1.5 shadow"
          >
            <History className="w-3.5 h-3.5 text-purple-400" />
            <span>{isAr ? 'سجل التحديثات v2.5' : 'Version History v2.5'}</span>
          </button>
        </div>
      </div>

      {/* Market Selector Bar with Prominent Wall St Button */}
      <div className="p-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Globe2 className="w-4 h-4 text-sky-500" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
            {isAr ? 'اختر السوق المالي:' : 'Select Market Region:'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {MARKET_REGIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMarketRegion(m.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all ${
                marketRegion === m.id
                  ? 'bg-sky-600 text-white font-bold shadow-md ring-2 ring-sky-400/40'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <span className="text-sm">{m.flag}</span>
              <span>{isAr ? m.labelAr : m.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Search, Categories, Audio & Refresh Controls */}
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleSearch} className="flex flex-1 min-w-[280px] items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={`Search ${regionProfile.countryName} news feeds`}
                className="w-full ps-8 pe-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                placeholder={
                  isAr
                    ? `ابحث في أسهم ${regionProfile.countryNameAr || regionProfile.countryName} والقرارات الحكومية والتضخم...`
                    : `Search ${regionProfile.countryName} tickers, SEC filings, central bank, or corporate deals...`
                }
              />
            </div>
            <button
              type="submit"
              disabled={newsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded disabled:opacity-60 shadow"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${newsLoading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث لحظي' : 'Fetch Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSummarizerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white rounded shadow"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAr ? 'ملخص الذكاء الاصطناعي' : 'AI Brief'}</span>
            </button>
          </form>

          {/* Sound toggle & Auto Refresh status */}
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setAudioChimeEnabled(!audioChimeEnabled)}
              className={`p-1.5 rounded border text-[11px] flex items-center gap-1 ${
                audioChimeEnabled
                  ? 'border-sky-500/40 text-sky-400 bg-sky-500/10'
                  : 'border-slate-300 dark:border-slate-700 text-slate-400'
              }`}
              title={audioChimeEnabled ? 'Audio chime on new headlines' : 'Audio chime muted'}
            >
              {audioChimeEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="text-[10px] hidden sm:inline">{isAr ? 'نغمة' : 'Sound'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoRefreshEnabled(!autoRefreshEnabled)}
              className={`px-2.5 py-1 rounded border text-[11px] font-mono flex items-center gap-1.5 ${
                autoRefreshEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                  : 'border-slate-300 dark:border-slate-700 text-slate-400'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${autoRefreshEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
              <span>{autoRefreshEnabled ? `Live Poll (${countdown}s)` : 'Paused'}</span>
            </button>
          </div>
        </div>

        {/* Category Filters: Government vs Local vs Global */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 text-[11px] me-1">{isAr ? 'تصنيف المصدر:' : 'Source Type:'}</span>
            <button
              type="button"
              onClick={() => setSourceCategoryFilter('ALL')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                sourceCategoryFilter === 'ALL'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300'
              }`}
            >
              {isAr ? 'كافة المصادر' : 'All Sources'} ({news.length})
            </button>
            <button
              type="button"
              onClick={() => setSourceCategoryFilter('government')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border ${
                sourceCategoryFilter === 'government'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300'
              }`}
            >
              <Landmark className="w-3 h-3 text-amber-400" />
              <span>{isAr ? 'حكومي ورقابي' : 'Government & Regulators'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceCategoryFilter('local')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border ${
                sourceCategoryFilter === 'local'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300'
              }`}
            >
              <Building2 className="w-3 h-3 text-indigo-400" />
              <span>{isAr ? 'صحف ومواقع محلية' : 'Domestic Market Wires'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceCategoryFilter('global')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border ${
                sourceCategoryFilter === 'global'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300'
              }`}
            >
              <Globe2 className="w-3 h-3 text-emerald-400" />
              <span>{isAr ? 'وكالات عالمية' : 'Global Media (Bloomberg, Reuters..)'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1 text-[11px] font-mono">
            {(['ALL', 'POSITIVE', 'NEUTRAL', 'NEGATIVE'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSentimentFilter(s)}
                className={`px-2 py-0.5 rounded border ${
                  sentimentFilter === s
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-400'
                }`}
              >
                {s === 'ALL'
                  ? isAr ? 'الكل' : 'ALL'
                  : s === 'POSITIVE'
                    ? isAr ? 'إيجابي' : 'POS'
                    : s === 'NEGATIVE'
                      ? isAr ? 'سلبي' : 'NEG'
                      : isAr ? 'محايد' : 'NEU'}
              </button>
            ))}
          </div>
        </div>

        {/* Sort & Multi-Facet Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ArrowUpDown className="w-3.5 h-3.5 text-sky-500" />
              <span>{isAr ? 'الترتيب:' : 'Sort:'}</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as NewsSortOption)}
                aria-label="Sort news headlines"
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] text-slate-800 dark:text-slate-100 text-[11px]"
              >
                <option value="NEWEST">{isAr ? 'الأحدث أولاً' : 'Newest First'}</option>
                <option value="OLDEST">{isAr ? 'الأقدم أولاً' : 'Oldest First'}</option>
                <option value="MOST_BULLISH">{isAr ? 'الأكثر إيجابية' : 'Most Bullish'}</option>
                <option value="MOST_BEARISH">{isAr ? 'الأكثر سلبية' : 'Most Bearish'}</option>
                <option value="MOST_SYMBOLS">{isAr ? 'الأكثر ارتباطاً بالأسهم' : 'Most Symbols Tagged'}</option>
                <option value="REGULATORY_FIRST">{isAr ? 'الأولوية للجهات الرقابية' : 'Regulatory Priority'}</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Filter className="w-3 h-3 text-slate-400" />
              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                aria-label="Filter by sector"
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] text-slate-800 dark:text-slate-100 text-[11px] max-w-[160px]"
              >
                <option value="ALL">{isAr ? 'كل القطاعات' : 'All Sectors'}</option>
                {availableSectors.map((sec) => (
                  <option key={sec} value={sec}>
                    {isAr ? SECTOR_ARABIC_NAMES[sec] || sec : sec}
                  </option>
                ))}
              </select>
            </label>

            <select
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              aria-label="Filter by tagged symbol"
              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] text-slate-800 dark:text-slate-100 text-[11px] font-mono max-w-[140px]"
            >
              <option value="ALL">{isAr ? 'كل الأسهم' : 'All Tickers'}</option>
              {availableSymbols.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded overflow-hidden text-[10px] font-mono">
              {(['ALL', '1H', '24H', '7D'] as NewsTimeWindow[]).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => setTimeWindow(win)}
                  className={`px-2 py-1 ${
                    timeWindow === win
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {win}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={instantTextFilter}
              onChange={(e) => setInstantTextFilter(e.target.value)}
              aria-label="Instant keyword filter"
              placeholder={isAr ? 'تصفية فورية بالعنوان...' : 'Filter loaded headlines...'}
              className="px-2.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] w-44"
            />
            {hasActiveLocalFilters && (
              <button
                type="button"
                onClick={resetLocalFilters}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Topics Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
          <span className="text-slate-400 me-1">{marketRegion} {isAr ? 'المواضيع السريعة:' : 'Topics:'}</span>
          {quickTopics.map((tp) => (
            <button
              key={tp.label}
              type="button"
              onClick={() => {
                setQuery(tp.query);
                runFetch(tp.query);
              }}
              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:border-sky-500 text-slate-600 dark:text-slate-300"
            >
              {tp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Grid: Live Bilingual Vertical Timeline + Sentiment Visual */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden shadow-sm flex flex-col">
          {/* Timeline Header */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {isAr ? 'الخط الزمني الإخباري المباشر' : 'Live Timeline Stream'}
              </span>
              <span className="text-slate-400 font-mono text-[11px]">
                ({filtered.length} {isAr ? 'خبر متاح' : 'headlines'})
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
              <Rss className="w-3.5 h-3.5 text-sky-400" />
              <span>
                {newsLiveCount > 0
                  ? `${newsLiveCount} Live Wires Active`
                  : `${verifiedSources.length} Registered Feeds`}
                {newsLastUpdated ? ` · ${new Date(newsLastUpdated).toLocaleTimeString()}` : ''}
              </span>
            </div>
          </div>

          {newsMessage && (
            <div className="px-4 py-2 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate">{newsMessage}</span>
              {newsSources.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {newsSources.slice(0, Math.max(3, Math.min(6, newsLiveCount || 4))).map((src) => (
                    <span
                      key={src}
                      className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 font-mono text-[10px]"
                    >
                      {src}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Timeline Feed Container */}
          <div className="p-4 overflow-y-auto max-h-[720px] space-y-4">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                {newsLoading ? (
                  <div className="flex flex-col items-center gap-2">
                    <RefreshCw className="w-6 h-6 animate-spin text-sky-500" />
                    <span>{isAr ? 'جاري جلب الأخبار الحية من 30+ مصدراً...' : 'Fetching live headlines from 30+ sources...'}</span>
                  </div>
                ) : (
                  <span>{isAr ? 'لا توجد أخبار تطابق هذا الفلتر حالياً.' : 'No articles matched this filter.'}</span>
                )}
              </div>
            ) : (
              filtered.map((art) => {
                const isGov = art.sourceCategory === 'government' || art.dataSource.toLowerCase().includes('sec') || art.dataSource.toLowerCase().includes('fed');
                const sectorArabic = SECTOR_ARABIC_NAMES[art.relatedSector] || art.relatedSector;
                const isNewArrival = newArrivalIds.has(art.id);

                return (
                  <div key={art.id} className="relative ps-6 border-s-2 border-slate-200 dark:border-slate-800 pb-4 last:pb-0">
                    {/* Timeline Node Badge */}
                    <div
                      className={`absolute -start-[7px] top-1 w-3 h-3 rounded-full border-2 ${
                        art.sentimentLabel === 'POSITIVE'
                          ? 'bg-emerald-500 border-emerald-200'
                          : art.sentimentLabel === 'NEGATIVE'
                            ? 'bg-rose-500 border-rose-200'
                            : 'bg-sky-500 border-sky-200'
                      }`}
                    />

                    <div
                      className={`p-3.5 rounded-lg border transition-all space-y-2 ${
                        isNewArrival
                          ? 'border-emerald-500/50 bg-emerald-500/5 dark:bg-emerald-950/20'
                          : 'border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {/* Meta line */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center gap-2">
                          {isNewArrival && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold">
                              {isAr ? 'وصل الآن' : 'JUST IN'}
                            </span>
                          )}
                          <span className="text-slate-400">{art.publishedAt}</span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{art.sourceDomain}</span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] uppercase font-semibold ${
                              isGov
                                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                : art.sourceCategory === 'global'
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
                            }`}
                          >
                            {isGov ? (isAr ? 'حكومي / رقابي' : 'Government/Regulator') : art.sourceCategory || 'Local Wire'}
                          </span>
                        </div>

                        <span
                          className={`font-semibold ${
                            art.sentimentLabel === 'POSITIVE'
                              ? 'text-emerald-500'
                              : art.sentimentLabel === 'NEGATIVE'
                                ? 'text-rose-500'
                                : 'text-slate-400'
                          }`}
                        >
                          {art.sentimentLabel === 'POSITIVE'
                            ? isAr ? 'إيجابي' : 'POSITIVE'
                            : art.sentimentLabel === 'NEGATIVE'
                              ? isAr ? 'سلبي' : 'NEGATIVE'
                              : isAr ? 'محايد' : 'NEUTRAL'}
                        </span>
                      </div>

                      {/* Headline */}
                      <a
                        href={art.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-500 group"
                      >
                        <span className="group-hover:underline leading-snug">{art.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 mt-1 opacity-50 group-hover:opacity-100" />
                      </a>

                      {/* Summary */}
                      {art.summary && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {art.summary}
                        </p>
                      )}

                      {/* Sector & Symbol Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-800/60 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400 font-mono">
                          {isAr ? sectorArabic : art.relatedSector}
                        </span>

                        {art.relatedSymbols.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[10px] text-slate-400 font-mono">{isAr ? 'الأسهم:' : 'Tagged:'}</span>
                            {art.relatedSymbols.map((sym) => (
                              <button
                                key={sym}
                                type="button"
                                onClick={() => {
                                  setSelectedSymbol(sym);
                                  navigate('/stocks');
                                }}
                                className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 border border-sky-500/30"
                              >
                                {sym}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Sentiment Distribution & Multi-Source Stats Card */}
        <div className="space-y-6">
          <ChartFrame
            title={`${regionProfile.flag} ${isAr ? regionProfile.countryNameAr || regionProfile.countryName : regionProfile.countryName} News Sentiment`}
            subtitle={isAr ? `توزيع نبرة الأخبار عبر ${filtered.length} مقالاً تم تحليله` : `Tone distribution across ${filtered.length} analyzed headlines`}
            footer={{
              dataSource: `30+ Feeds (${marketRegion})`,
              lastUpdated: new Date().toLocaleTimeString(),
              timeframe: 'Secondly Stream',
              currency: 'COUNT',
              units: 'Articles',
              dataStatus: newsStatus === 'LIVE' && news.length > 0 ? 'VERIFIED' : 'UNAVAILABLE',
            }}
          >
            <EChartBox option={sentimentOpt} height={260} />
          </ChartFrame>

          {/* 30+ Sources Quick Breakdown Card */}
          <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>{marketRegion} {isAr ? 'محرك المصادر المعتمد' : 'Verified Feed Registry'}</span>
              </h3>
              <span className="text-[10px] font-mono text-emerald-400 font-semibold">
                {verifiedSources.length} {isAr ? 'مصدراً مسجلاً' : 'Sources'}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60">
                <div className="flex items-center gap-2">
                  <Landmark className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {isAr ? 'الهيئات الحكومية والرقابية' : 'Government & Regulators'}
                  </span>
                </div>
                <span className="font-mono font-bold text-amber-400">{govCount}</span>
              </div>

              <div className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60">
                <div className="flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {isAr ? 'الصحف والوكالات المحلية' : 'Domestic Market Wires'}
                  </span>
                </div>
                <span className="font-mono font-bold text-indigo-400">{localCount}</span>
              </div>

              <div className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60">
                <div className="flex items-center gap-2">
                  <Globe2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {isAr ? 'شبكات الإعلام المالي العالمي' : 'Global Media Networks'}
                  </span>
                </div>
                <span className="font-mono font-bold text-emerald-400">{globalCount}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSourcesModalOpen(true)}
              className="w-full py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-400 font-semibold text-xs rounded transition flex items-center justify-center gap-1.5"
            >
              <span>{isAr ? 'عرض تفاصيل كافة المصادر الـ 30' : 'View Full 30+ Sources Directory'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 30+ Verified Sources Directory Modal */}
      {sourcesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-5 space-y-4 max-h-[85vh] flex flex-col text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-sky-500/20 text-sky-400">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">
                    {marketRegion} {isAr ? 'دليل مصادر الأخبار المعتمدة' : 'Verified News Sources Directory'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {verifiedSources.length} {isAr ? 'مصدراً معتمداً تغطي الجهات الحكومية والمحلية والعالمية' : 'Curated feeds across regulatory bodies, domestic wires, and global terminals'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSourcesModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 p-1 divide-y divide-slate-100 dark:divide-slate-800/80">
              {verifiedSources.map((src) => (
                <div key={src.id} className="pt-2.5 first:pt-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {isAr ? src.nameAr || src.name : src.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">({src.domain})</span>
                    </div>

                    <div className="flex items-center gap-1.5 font-mono text-[10px]">
                      <span
                        className={`px-1.5 py-0.2 rounded uppercase font-semibold ${
                          src.category === 'government'
                            ? 'bg-amber-500/20 text-amber-400'
                            : src.category === 'local'
                              ? 'bg-indigo-500/20 text-indigo-400'
                              : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {src.category}
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-400">
                        Trust: {src.trustScore}%
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr ? src.descriptionAr || src.description : src.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-mono text-slate-400 text-[11px]">
                {isAr ? 'تحديث لحظي ثانية بثانية' : 'Active Multi-Thread Telemetry'}
              </span>
              <button
                type="button"
                onClick={() => setSourcesModalOpen(false)}
                className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded font-medium"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* News Summarizer Modal */}
      <NewsSummarizerModal
        isOpen={summarizerOpen}
        onClose={() => setSummarizerOpen(false)}
        articles={news}
      />
    </div>
  );
};
