import React, { useState } from 'react';
import { Bot, Send } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { apiFetchResult } from '../utils/apiClient.ts';

export const AiAnalystPage: React.FC = () => {
  const { stocks, selectedSymbol, language, setSelectedSymbol } = useAppStore();
  const activeStock = stocks.find((s) => s.symbol === selectedSymbol);
  const [prompt, setPrompt] = useState(
    'Analyze current trend alignment, relative volume, and key macro/sector risks for this instrument.',
  );
  const [response, setResponse] = useState<string>('');
  const [meta, setMeta] = useState<{ symbol: string; asOfDate: string; model: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetchResult<{
        analysis?: string;
        groundedSymbol: string;
        asOfDate: string;
        model: string;
        error?: string;
      }>('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          symbol: selectedSymbol,
          language,
        }),
      });
      if (!res.ok) throw new Error(res.data?.error ?? 'AI analysis failed');
      setResponse(res.data.analysis ?? '');
      setMeta({
        symbol: res.data.groundedSymbol,
        asOfDate: res.data.asOfDate,
        model: res.data.model,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Analyst');
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    'Evaluate technical trend alignment (EMA50/EMA200), liquidity, and volatility risk.',
    'Summarize how the current 20% CBE deposit rate and 54.07 USD/EGP FX rate impact this sector.',
    'Identify key statistical anomalies and what fundamental ratios are missing in the EOD feed.',
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CompanyLogo
              code={selectedSymbol.replace(/\.(EGX|INDX|FOREX)$/, '')}
              symbol={selectedSymbol}
              name={activeStock?.name}
              logoid={activeStock?.logoid}
              size="md"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-sky-500" />
                <h2 className="text-sm font-semibold">AI Financial Research Analyst</h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Server-side research synthesis strictly grounded on verified EGX, CBE Macro & Technical outputs
              </p>
            </div>
          </div>

          <StockSearchBar
            mode="selector"
            value={selectedSymbol}
            onSelect={setSelectedSymbol}
            includeBenchmarks={true}
            className="w-full sm:w-72"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              onClick={() => setPrompt(qp)}
              className="px-2.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 hover:border-sky-500 text-start"
            >
              {qp}
            </button>
          ))}
        </div>

        <form onSubmit={runAnalysis} className="space-y-3">
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full p-3 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] focus:outline-none focus:border-sky-500"
            placeholder="Ask a quantitative, fundamental, or macro research question..."
          />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              Outputs strictly separate Verified Facts, Calculated Results, Interpretations, Hypotheses & Risks.
            </span>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {loading ? 'Synthesizing Research...' : 'Run Grounded Analysis'}
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="p-4 border border-rose-500/40 bg-white dark:bg-[#111827] rounded-lg text-xs text-rose-500">
          {error}
        </div>
      )}

      {response && (
        <div className="p-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-3">
          {meta && (
            <div className="text-[11px] font-mono text-slate-400 border-b border-slate-200 dark:border-slate-800 pb-2">
              Grounded Symbol: {meta.symbol} · Snapshot: {meta.asOfDate} · Engine: {meta.model}
            </div>
          )}
          <div className="text-xs leading-relaxed whitespace-pre-wrap text-slate-800 dark:text-slate-200">
            {response}
          </div>
        </div>
      )}
    </div>
  );
};
