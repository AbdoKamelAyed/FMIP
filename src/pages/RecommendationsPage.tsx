import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Filter,
  Flame,
  LineChart,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { apiFetchJson } from '../utils/apiClient.ts';
import type {
  ChannelPerformanceLeaderboard,
  PriceLadder,
  RecommendationAction,
  RecommendationHorizon,
  RecommendationVerdict,
  ScoredAnalystCall,
} from '../shared/types.ts';

export const RecommendationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, currency, setSelectedSymbol, setChartSymbol } = useAppStore();

  const [calls, setCalls] = useState<ScoredAnalystCall[]>([]);
  const [channels, setChannels] = useState<ChannelPerformanceLeaderboard[]>([]);
  const [asOfDate, setAsOfDate] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [selectedChannel, setSelectedChannel] = useState<string>('ALL');
  const [selectedHorizon, setSelectedHorizon] = useState<string>('ALL');
  const [selectedVerdict, setSelectedVerdict] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchRecommendations = async () => {
    setLoading(true);
    setError(null);
    try {
      const json = await apiFetchJson<{
        calls?: ScoredAnalystCall[];
        channels?: ChannelPerformanceLeaderboard[];
        asOfDate?: string;
      }>('/api/market/recommendations');
      setCalls(json.calls ?? []);
      setChannels(json.channels ?? []);
      setAsOfDate(json.asOfDate ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch recommendations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchRecommendations();
  }, []);

  const filteredCalls = useMemo(() => {
    return calls.filter((c) => {
      if (selectedChannel !== 'ALL' && c.channelName !== selectedChannel) return false;
      if (selectedHorizon !== 'ALL' && c.horizon !== selectedHorizon) return false;
      if (selectedVerdict === 'TARGETS_HIT') {
        if (c.verdict !== 'TARGET_1_HIT' && c.verdict !== 'TARGET_2_HIT') return false;
      } else if (selectedVerdict === 'IN_PROGRESS') {
        if (c.verdict !== 'IN_PROGRESS') return false;
      } else if (selectedVerdict === 'STOPPED_OUT') {
        if (c.verdict !== 'STOPPED_OUT') return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          c.symbol.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.nameAr.toLowerCase().includes(q) ||
          c.sector.toLowerCase().includes(q) ||
          c.channelName.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [calls, selectedChannel, selectedHorizon, selectedVerdict, searchQuery]);

  const handleOpenStock = (symbol: string) => {
    setSelectedSymbol(symbol);
    setChartSymbol(symbol);
    navigate('/stocks');
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-sky-600/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {language === 'ar'
                  ? 'رادار توصيات ومستهدفات البورصة المصرية'
                  : 'EGX Analyst Radar & Recommendation Scoring'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'ar'
                  ? 'نموذج تقييم كمي مستوحى من EGX-Analyzer: مستويات الدخول، المستهدفات، وقف الخسارة، وسجل نجاح بيوت الخبرة'
                  : 'Quantitative tracking modeled after EGX-Analyzer: entry bands, target levels, stop-loss triggers & broker win rates'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {language === 'ar' ? 'آخر تسوية:' : 'As of:'} {asOfDate || '2026-12-03'}
          </span>
          <button
            type="button"
            onClick={() => void fetchRecommendations()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{language === 'ar' ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Broker & Channel Performance Leaderboard */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            {language === 'ar'
              ? 'سجل أداء بيوت الخبرة والقنوات البحثية'
              : 'Research Channel Performance & Accuracy Leaderboard'}
          </h2>
          <span className="text-[11px] text-slate-400">
            {channels.length} {language === 'ar' ? 'قنوات موثقة' : 'audited channels'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {channels.map((ch) => (
            <div
              key={ch.channelName}
              onClick={() =>
                setSelectedChannel(selectedChannel === ch.channelName ? 'ALL' : ch.channelName)
              }
              className={`p-3.5 rounded-lg border transition-all cursor-pointer ${
                selectedChannel === ch.channelName
                  ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/20 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {ch.channelName}
                </span>
                <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                  {ch.winRatePct}%
                </span>
              </div>

              {/* Mini Win Rate Bar */}
              <div className="mt-2 w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${ch.winRatePct}%` }}
                />
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{ width: `${ch.totalCalls > 0 ? (ch.losses / ch.totalCalls) * 100 : 0}%` }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span>
                  {ch.wins}W / {ch.losses}L · {ch.activeCalls} active
                </span>
                <span className={ch.avgReturnPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                  {ch.avgReturnPct >= 0 ? '+' : ''}
                  {ch.avgReturnPct}% avg
                </span>
              </div>

              <div className="mt-1 text-[10px] text-slate-400 truncate">
                Top pick: <strong className="text-slate-600 dark:text-slate-300">{ch.bestCallSymbol}</strong> ({ch.bestCallGainPct >= 0 ? '+' : ''}{ch.bestCallGainPct}%)
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Ribbon */}
      <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span className="font-medium">{language === 'ar' ? 'فرز:' : 'Filter:'}</span>
          </div>

          {/* Verdict Filter */}
          <div className="flex items-center rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
            {[
              { id: 'ALL', label: language === 'ar' ? 'الكل' : 'All Calls' },
              { id: 'TARGETS_HIT', label: language === 'ar' ? 'مستهدفات تحققت' : 'Targets Hit' },
              { id: 'IN_PROGRESS', label: language === 'ar' ? 'قيد المتابعة' : 'In Progress' },
              { id: 'STOPPED_OUT', label: language === 'ar' ? 'وقف خسارة' : 'Stopped Out' },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVerdict(v.id)}
                className={`px-2.5 py-1 font-medium transition-colors ${
                  selectedVerdict === v.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          {/* Horizon Filter */}
          <div className="flex items-center rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
            {[
              { id: 'ALL', label: 'All Horizons' },
              { id: 'SHORT', label: 'Short (1-4W)' },
              { id: 'MEDIUM', label: 'Medium (1-3M)' },
              { id: 'LONG', label: 'Long (3-12M)' },
            ].map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setSelectedHorizon(h.id)}
                className={`px-2 py-1 font-medium ${
                  selectedHorizon === h.id
                    ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search input */}
        <div className="w-full sm:w-64">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'ar' ? 'ابحث بالسهم أو القناة أو القطاع...' : 'Search ticker, broker, sector...'
            }
            className="w-full px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>
      </div>

      {/* Scored Recommendation Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-48 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] animate-pulse"
            />
          ))}
        </div>
      ) : filteredCalls.length === 0 ? (
        <div className="p-8 text-center border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#111827] text-slate-400 text-xs">
          {language === 'ar' ? 'لا توجد توصيات مطابقة للمحددات المختارة.' : 'No analyst calls match the current filter selection.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCalls.map((c) => (
            <div
              key={c.id}
              className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col justify-between space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div>
                {/* Header Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CompanyLogo
                      code={c.code}
                      symbol={c.symbol}
                      name={c.name}
                      logoid={c.logoid ?? null}
                      size="sm"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-bold text-sky-600 dark:text-sky-400">
                          {c.code}
                        </span>
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {language === 'ar' ? c.nameAr : c.name}
                        </span>
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          · {c.action}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>{c.sector}</span>
                        <span>·</span>
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {c.channelName}
                        </span>
                        <span>·</span>
                        <span>{c.callDate} ({c.heldDays}d)</span>
                      </div>
                    </div>
                  </div>

                  {/* Verdict Badge */}
                  <div className="shrink-0 text-end">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${
                        c.verdict === 'TARGET_2_HIT'
                          ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800'
                          : c.verdict === 'TARGET_1_HIT'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                            : c.verdict === 'STOPPED_OUT'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                              : 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800'
                      }`}
                    >
                      {c.verdict === 'TARGET_2_HIT' && <Sparkles className="w-3 h-3" />}
                      {c.verdict === 'TARGET_1_HIT' && <CheckCircle2 className="w-3 h-3" />}
                      {c.verdict === 'STOPPED_OUT' && <ShieldAlert className="w-3 h-3" />}
                      {c.verdict === 'IN_PROGRESS' && <Clock className="w-3 h-3" />}
                      {language === 'ar' ? c.verdictLabelAr : c.verdictLabelEn}
                    </span>
                    <div className="text-[11px] font-mono mt-1">
                      <span className="text-slate-400">P&L: </span>
                      <strong
                        className={c.currentReturnPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}
                      >
                        {c.currentReturnPct >= 0 ? '+' : ''}
                        {c.currentReturnPct}%
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Price Ladder (Visual Level Progression) */}
                <div className="mt-4 p-3 rounded bg-slate-50 dark:bg-[#0c1322] border border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1.5">
                    <span className="text-rose-500 font-semibold">
                      Stop {c.stopLoss.toFixed(2)}
                    </span>
                    <span className="text-sky-600 dark:text-sky-400">
                      Entry {c.entryPriceMin} - {c.entryPriceMax}
                    </span>
                    <span className="text-emerald-500 font-semibold">
                      T1 {c.target1.toFixed(2)}
                    </span>
                    <span className="text-purple-500 font-semibold">
                      T2 {c.target2.toFixed(2)}
                    </span>
                  </div>

                  {/* Horizontal Visual Ladder Bar */}
                  <div className="relative w-full h-3 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
                    <div className="bg-rose-500/80 h-full w-[30%]" title="Stop loss buffer" />
                    <div className="bg-sky-500/80 h-full w-[35%]" title="Target 1 band" />
                    <div className="bg-emerald-500/80 h-full w-[35%]" title="Target 2 band" />
                  </div>

                  {/* Dynamic Pointer Marker */}
                  <div className="relative w-full h-4 mt-0.5">
                    <div
                      className="absolute -top-1 -translate-x-1/2 flex flex-col items-center transition-all"
                      style={{ left: `${c.ladder.currentPositionPct}%` }}
                    >
                      <div className="w-2 h-2 rotate-45 bg-amber-400 border border-slate-900 dark:border-white shadow-sm" />
                      <span className="text-[10px] font-mono font-bold text-amber-500">
                        {c.currentPrice.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <div className="flex items-center gap-3">
                      <span className="text-slate-500">
                        To T1:{' '}
                        <strong className="text-emerald-500">
                          {c.target1ReturnPct >= 0 ? '+' : ''}
                          {c.target1ReturnPct}%
                        </strong>
                      </span>
                      <span className="text-slate-500">
                        To T2:{' '}
                        <strong className="text-purple-500">
                          {c.target2ReturnPct >= 0 ? '+' : ''}
                          {c.target2ReturnPct}%
                        </strong>
                      </span>
                      <span className="text-slate-500">
                        Risk to Stop:{' '}
                        <strong className="text-rose-500">
                          -{c.stopLossRiskPct}%
                        </strong>
                      </span>
                    </div>
                    <span className="font-semibold text-sky-600 dark:text-sky-400">
                      R:R 1:{c.riskRewardRatio}
                    </span>
                  </div>
                </div>

                {/* Investment Catalyst & Note */}
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'ar' ? c.catalystAr : c.catalystEn}
                </p>
              </div>

              {/* Action Strip */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  {language === 'ar' ? c.standingNoteAr : c.standingNoteEn}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenStock(c.symbol)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 hover:underline"
                >
                  <LineChart className="w-3.5 h-3.5" />
                  <span>{language === 'ar' ? 'عرض الرسم والشموع' : 'Analyze Chart'}</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
