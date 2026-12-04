import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, RefreshCw, Rss, Search, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { NewsSummarizerModal } from '../components/common/NewsSummarizerModal.tsx';

const QUICK_TOPICS: { label: string; query: string }[] = [
  { label: 'EGX Market', query: 'Egypt economy OR EGX OR Cairo banking' },
  { label: 'COMI / CIB', query: 'COMI CIB Egypt' },
  { label: 'TMGH', query: 'TMGH Talaat Moustafa' },
  { label: 'ABUK / MFPC', query: 'Abu Qir Mopco fertilizer Egypt' },
  { label: 'ETEL / FWRY', query: 'Telecom Egypt Fawry' },
  { label: 'البورصة المصرية', query: 'البورصة المصرية' },
];

export const NewsIntelligencePage: React.FC = () => {
  const navigate = useNavigate();
  const { news, newsSources, newsStatus, newsMessage, refreshNews, setSelectedSymbol } =
    useAppStore();
  const [query, setQuery] = useState('Egypt economy OR EGX OR Cairo banking');
  const [sentimentFilter, setSentimentFilter] = useState<
    'ALL' | 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE'
  >('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [busy, setBusy] = useState(false);
  const [summarizerOpen, setSummarizerOpen] = useState(false);

  useEffect(() => {
    if (news.length === 0 && newsStatus === null) {
      setBusy(true);
      void refreshNews(query).finally(() => setBusy(false));
    }
  }, [news.length, newsStatus, query, refreshNews]);

  const runFetch = (nextQuery: string) => {
    setBusy(true);
    setSourceFilter('ALL');
    void refreshNews(nextQuery).finally(() => setBusy(false));
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    runFetch(query);
  };

  const availableDataSources = useMemo(
    () => ['ALL', ...Array.from(new Set(news.map((a) => a.dataSource))).sort()],
    [news],
  );

  const filtered = useMemo(
    () =>
      news.filter(
        (a) =>
          (sentimentFilter === 'ALL' || a.sentimentLabel === sentimentFilter) &&
          (sourceFilter === 'ALL' || a.dataSource === sourceFilter),
      ),
    [news, sentimentFilter, sourceFilter],
  );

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
          radius: ['42%', '66%'],
          center: ['50%', '43%'],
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
            { value: pos, name: 'Positive', itemStyle: { color: '#10B981' } },
            { value: neu, name: 'Neutral', itemStyle: { color: '#64748B' } },
            { value: neg, name: 'Negative', itemStyle: { color: '#EF4444' } },
          ],
        },
      ],
    };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleSearch} className="flex flex-1 min-w-[260px] items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search EGX news and RSS feeds"
                className="w-full ps-8 pe-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                placeholder="Search EGX tickers, companies, or Arabic/English news..."
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Fetch Live
            </button>
            <button
              type="button"
              onClick={() => setSummarizerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-purple-600 hover:bg-purple-700 text-white rounded shadow"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Summarizer Brief
            </button>
          </form>

          <div className="flex items-center gap-1.5 text-xs">
            {(['ALL', 'POSITIVE', 'NEUTRAL', 'NEGATIVE'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSentimentFilter(s)}
                className={`px-2.5 py-1 rounded border font-mono text-[11px] ${
                  sentimentFilter === s
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Topic Chips & Active Live Scraper Feeds */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 me-1">Quick Topics:</span>
            {QUICK_TOPICS.map((tp) => (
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

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            <Rss className="w-3 h-3 text-emerald-500" />
            <span className="text-slate-400">
              {newsSources.length > 0
                ? `${newsSources.length} Live Feeds (${newsSources.join(' · ')})`
                : newsMessage || 'Multi-source EGX feed'}
            </span>
          </div>
        </div>

        {availableDataSources.length > 2 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400 me-1">Source:</span>
            {availableDataSources.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`px-2 py-0.5 rounded border font-mono text-[10px] ${
                  sourceFilter === src
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300'
                }`}
              >
                {src === 'ALL' ? `ALL (${news.length})` : src}
              </button>
            ))}
          </div>
        )}
      </div>

      {newsStatus === 'UNAVAILABLE' && (
        <div className="p-4 border border-amber-500/40 bg-white dark:bg-[#111827] rounded-lg text-xs text-amber-500">
          {newsMessage || 'Live EGX news & RSS feeds temporarily unavailable.'}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[680px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              {busy
                ? 'Scraping live EGX0, Google News (EN/AR), Daily News Egypt & Yahoo Finance feeds...'
                : 'No news articles matched this filter.'}
            </div>
          ) : (
            filtered.map((art) => (
              <div
                key={art.id}
                className="p-4 space-y-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/30"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-slate-400">
                    {art.publishedAt} · {art.sourceDomain} · {art.relatedSector} ·{' '}
                    <span className="text-sky-600 dark:text-sky-400">{art.dataSource}</span>
                  </span>
                  <span
                    className={
                      art.sentimentLabel === 'POSITIVE'
                        ? 'text-emerald-500 font-semibold'
                        : art.sentimentLabel === 'NEGATIVE'
                          ? 'text-rose-500 font-semibold'
                          : 'text-slate-400'
                    }
                  >
                    {art.sentimentLabel}
                  </span>
                </div>
                <a
                  href={art.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-sky-500"
                >
                  <span>{art.title}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 mt-1 opacity-60" />
                </a>
                {art.summary && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {art.summary}
                  </p>
                )}
                {art.relatedSymbols.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10px] font-mono text-slate-400">Tagged:</span>
                    {art.relatedSymbols.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => {
                          setSelectedSymbol(sym);
                          navigate('/stocks');
                        }}
                        className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-200/70 dark:border-sky-500/30 hover:border-sky-500"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <ChartFrame
          title="News Tone Distribution"
          subtitle={`Sentiment classification across ${filtered.length} scraped articles`}
          footer={{
            dataSource:
              newsSources.length > 0
                ? newsSources.join(' · ')
                : 'EGX0 · Google News · Daily News Egypt · Yahoo Finance',
            lastUpdated: new Date().toISOString().slice(0, 10),
            timeframe: 'Live RSS + API',
            currency: 'COUNT',
            units: 'Articles',
            dataStatus: newsStatus === 'LIVE' && news.length > 0 ? 'VERIFIED' : 'UNAVAILABLE',
          }}
        >
          <EChartBox option={sentimentOpt} height={280} />
        </ChartFrame>
      </div>

      <NewsSummarizerModal
        isOpen={summarizerOpen}
        onClose={() => setSummarizerOpen(false)}
        articles={news}
      />
    </div>
  );
};
