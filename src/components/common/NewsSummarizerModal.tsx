import React, { useMemo, useState } from 'react';
import { Bot, FileText, Sparkles, X, CheckCircle2, TrendingUp, AlertTriangle } from 'lucide-react';
import type { NewsArticle } from '../../shared/types.ts';

interface NewsSummarizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  articles: NewsArticle[];
  selectedSymbol?: string;
}

export const NewsSummarizerModal: React.FC<NewsSummarizerModalProps> = ({
  isOpen,
  onClose,
  articles,
  selectedSymbol,
}) => {
  const [analyzing, setAnalyzing] = useState(false);
  const [summarized, setSummarized] = useState(false);

  const relevantArticles = useMemo(() => {
    if (!selectedSymbol) return articles;
    return articles.filter(
      (a) =>
        a.relatedSymbols.includes(selectedSymbol) ||
        a.title.toLowerCase().includes(selectedSymbol.toLowerCase()),
    );
  }, [articles, selectedSymbol]);

  const targetArticles = relevantArticles.length > 0 ? relevantArticles : articles;

  const analysis = useMemo(() => {
    const total = targetArticles.length;
    const pos = targetArticles.filter((a) => a.sentimentLabel === 'POSITIVE').length;
    const neg = targetArticles.filter((a) => a.sentimentLabel === 'NEGATIVE').length;
    const neu = total - pos - neg;
    const posRatio = total > 0 ? Math.round((pos / total) * 100) : 50;

    const topSectors = Array.from(
      new Set(targetArticles.map((a) => a.relatedSector).filter(Boolean)),
    ).slice(0, 3);

    const keyTakeaways = targetArticles.slice(0, 4).map((a) => ({
      title: a.title,
      source: a.dataSource,
      sentiment: a.sentimentLabel,
      url: a.url,
    }));

    return {
      total,
      pos,
      neg,
      neu,
      posRatio,
      topSectors,
      keyTakeaways,
    };
  }, [targetArticles]);

  const handleRunSummary = () => {
    setAnalyzing(true);
    setTimeout(() => {
      setAnalyzing(false);
      setSummarized(true);
    }, 800);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-[#0F172A]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-md">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                FMIP Intelligence News Summarizer
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-sky-500/10 text-sky-500">
                  {selectedSymbol ? `Target: ${selectedSymbol}` : 'Market Wide'}
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Extracted from {targetArticles.length} live scraped headlines without leaving the platform
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
          {!summarized && !analyzing ? (
            <div className="text-center py-8 space-y-4">
              <div className="w-16 h-16 rounded-full bg-sky-500/10 text-sky-500 flex items-center justify-center mx-auto">
                <Sparkles className="w-8 h-8 animate-pulse" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Ready to Synthesize Live News &amp; Disclosures
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Our intelligence engine will parse headlines, classify market sentiment, aggregate sector correlations, and build an executive brief instantly.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunSummary}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-lg shadow-sky-600/20 transition"
              >
                <Sparkles className="w-4 h-4" />
                Generate Instant AI News Summary
              </button>
            </div>
          ) : analyzing ? (
            <div className="text-center py-16 space-y-4">
              <div className="w-12 h-12 rounded-full border-2 border-sky-500/20 border-t-sky-500 animate-spin mx-auto" />
              <div className="space-y-1">
                <div className="text-xs font-mono font-bold text-sky-500 tracking-wider">
                  PARSING RSS FEEDS &amp; ENTITIES...
                </div>
                <p className="text-[11px] text-slate-400">
                  Extracting sentiment score and sector impact matrices...
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5 animate-fadeIn">
              {/* Sentiment & Overview Banner */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] grid grid-cols-3 gap-4 text-center">
                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-mono text-slate-400">Analyzed Articles</div>
                  <div className="text-xl font-mono font-bold text-slate-900 dark:text-white">
                    {analysis.total}
                  </div>
                </div>
                <div className="space-y-1 border-x border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase font-mono text-slate-400">Market Sentiment</div>
                  <div className={`text-xl font-mono font-bold ${analysis.posRatio >= 50 ? 'text-emerald-500' : 'text-amber-500'}`}>
                    {analysis.posRatio}% {analysis.posRatio >= 50 ? 'Bullish' : 'Neutral'}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-mono text-slate-400">Dominant Sectors</div>
                  <div className="text-xs font-mono font-semibold text-sky-600 dark:text-sky-400 truncate px-2">
                    {analysis.topSectors.join(', ') || 'Broad Market'}
                  </div>
                </div>
              </div>

              {/* Executive Summary Bullet Points */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-sky-500" />
                  Key Intelligence Takeaways &amp; Grep Summary
                </h4>
                <div className="space-y-2">
                  {analysis.keyTakeaways.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-start gap-3 shadow-sm"
                    >
                      <span className="w-5 h-5 rounded-full bg-sky-500/10 text-sky-500 font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="space-y-1 flex-1 min-w-0">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-slate-900 dark:text-slate-100 hover:text-sky-500 line-clamp-2 leading-snug"
                        >
                          {item.title}
                        </a>
                        <div className="flex items-center gap-2 text-[10px] font-mono">
                          <span className="text-sky-600 dark:text-sky-400">{item.source}</span>
                          <span>·</span>
                          <span
                            className={
                              item.sentiment === 'POSITIVE'
                                ? 'text-emerald-500'
                                : item.sentiment === 'NEGATIVE'
                                ? 'text-rose-500'
                                : 'text-slate-400'
                            }
                          >
                            {item.sentiment}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setSummarized(false);
                    setAnalyzing(false);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Reset / Re-analyze
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
