import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ExternalLink,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { enrichIntelligenceEvents, type EnrichedIntelligenceSignal } from '../engines/workstationEngine.ts';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { WorkstationPanel, MethodologyDisclosure } from '../components/common/WorkstationPrimitives.tsx';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';

export const AlertsIntelligencePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    stocks,
    liveEvents,
    news,
    marketRegion,
    language,
    currency,
    selectedSymbol,
    priceAlerts,
    addPriceAlert,
    togglePriceAlert,
    deletePriceAlert,
    setSelectedSymbol,
  } = useAppStore();
  const isAr = language === 'ar';
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;

  const [impactFilter, setImpactFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');

  const [alertSym, setAlertSym] = useState<string>(selectedSymbol || 'COMI.EGX');
  const [condition, setCondition] = useState<'ABOVE' | 'BELOW' | 'PCT_CHANGE_ABS'>('ABOVE');
  const [threshold, setThreshold] = useState<string>('100');
  const [note, setNote] = useState<string>('');

  const enrichedSignals = useMemo(() => {
    const base = enrichIntelligenceEvents(liveEvents, news, marketRegion);
    return base.filter((sig) => {
      if (impactFilter !== 'ALL' && sig.impactLevel !== impactFilter) return false;
      if (classFilter !== 'ALL' && sig.classification !== classFilter) return false;
      return true;
    });
  }, [liveEvents, news, marketRegion, impactFilter, classFilter]);

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(threshold);
    if (!Number.isFinite(val) || val <= 0 || !alertSym.trim()) return;
    const stock = stocks.find((s) => s.symbol === alertSym);
    addPriceAlert({
      symbol: alertSym,
      condition,
      threshold: val,
      currency: condition === 'PCT_CHANGE_ABS' ? '%' : stock?.currency ?? regionProfile.currencyCode ?? currency,
      note: note.trim() || undefined,
    });
    setNote('');
  };

  const classificationLabel = (c: EnrichedIntelligenceSignal['classification']) => {
    switch (c) {
      case 'VOLUME_ANOMALY':
        return isAr ? 'شذوذ حجم التداول' : 'Volume Anomaly';
      case 'BREAKOUT_EXTREME':
        return isAr ? 'اختراق 52 أسبوعاً' : '52W Breakout / Low';
      case 'TREND_ALIGNMENT':
        return isAr ? 'تقاطع المتوسطات' : 'EMA Trend Align';
      case 'PRICE_SHOCK':
        return isAr ? 'حركة سعرية حادة' : 'Price Shock';
      case 'INCOME_YIELD':
        return isAr ? 'عائد توزيعات مرتفع' : 'High Dividend Yield';
    }
  };

  return (
    <div className="space-y-4">
      <div className="fmip-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Activity className="w-4 h-4 text-sky-500" />
            <span>
              {isAr
                ? 'مركز الذكاء المالي والتنبيهات اللحظية'
                : 'Financial Intelligence & Price Alerts Center'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isAr
              ? 'رصد الشذوذ السعري وأحجام التداول غير المعتادة وربطها بالأخبار المالية، مع قواعد تنبيه مخصصة.'
              : 'Algorithmic market anomaly monitoring, news linkage, and custom threshold alerts.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-amber-500 border border-amber-500/30 bg-amber-500/5 px-2.5 py-1 rounded">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isAr
              ? 'إشارات إحصائية للبحث فقط وليست ضماناً لاتجاه السوق'
              : 'Quantitative observations only — never guaranteed predictions'}
          </span>
        </div>
      </div>

      <MethodologyDisclosure
        title="Anomaly Detection & Alert Evaluation Methodology"
        titleAr="منهجية رصد الشذوذ وتقييم التنبيهات"
        methodology="Detects relative volume spikes (>= 2.2x 50D avg), 52-week price breakouts, EMA50/EMA200 alignment, and extreme single-session moves across active market feeds, cross-linked with real-time regional news entities."
        methodologyAr="يرصد طفرات السيولة النسبية (>= 2.2 ضعف متوسط 50 يوماً)، واختراقات قمم/قيعان 52 أسبوعاً، وتقاطعات EMA50/EMA200، ويربطها بتدفق الأخبار اللحظي."
        assumptions="Confidence percentages reflect statistical rule strength on observed session data, not predictive probability. Threshold alerts execute locally against incoming market snapshots and ticks."
        assumptionsAr="تعكس نسب الثقة قوة القاعدة الإحصائية على بيانات الجلسة المرصودة ولا تمثل احتمالية تنبؤية مضمونة."
        period="Live Session + Trailing 50D/200D Windows"
        source={`${marketRegion} Exchange Feed + FMIP Event Detection Engine`}
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Intelligence Feed (Left 2 cols) */}
        <WorkstationPanel
          className="xl:col-span-2"
          title={
            <span>
              {isAr ? 'تدفق إشارات الذكاء المالي' : 'Live Financial Intelligence Feed'} (
              {enrichedSignals.length})
            </span>
          }
          subtitle={
            isAr
              ? `${regionProfile.flag} ${regionProfile.exchangeName} · رصد الشذوذ وربط الأخبار`
              : `${regionProfile.flag} ${regionProfile.exchangeName} · Detected anomalies & evidence`
          }
          source={`${marketRegion} Live Scanner`}
          timezone={regionProfile.countryName}
          actions={
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {(['ALL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setImpactFilter(lvl)}
                  className={`px-2 py-0.5 rounded font-mono border ${
                    impactFilter === lvl
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-[var(--border-hairline)] text-slate-500 dark:text-slate-300'
                  }`}
                >
                  {lvl}
                </button>
              ))}
              <select
                aria-label="Filter by signal classification"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[11px] font-mono"
              >
                <option value="ALL">{isAr ? 'كل التصنيفات' : 'All Classifications'}</option>
                <option value="VOLUME_ANOMALY">{isAr ? 'شذوذ الحجم' : 'Volume Anomaly'}</option>
                <option value="BREAKOUT_EXTREME">{isAr ? 'اختراق 52W' : '52W Extreme'}</option>
                <option value="TREND_ALIGNMENT">{isAr ? 'اتجاه EMA' : 'EMA Align'}</option>
                <option value="PRICE_SHOCK">{isAr ? 'صدمة سعرية' : 'Price Shock'}</option>
                <option value="INCOME_YIELD">{isAr ? 'توزيعات' : 'Income Yield'}</option>
              </select>
            </div>
          }
        >
          <div className="divide-y divide-[var(--border-hairline)] max-h-[620px] overflow-y-auto">
            {enrichedSignals.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'لا توجد إشارات مطابقة لمعايير التصفية الحالية.'
                  : 'No active intelligence signals match the selected filter.'}
              </div>
            ) : (
              enrichedSignals.map((sig) => (
                <div
                  key={sig.id}
                  className="p-3.5 hover:bg-[var(--surface-hover)] transition-colors space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSymbol(sig.symbol);
                          navigate('/stocks');
                        }}
                        className="font-bold text-sky-500 hover:underline"
                      >
                        {sig.symbol}
                      </button>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-700 dark:text-slate-200 font-sans font-medium">
                        {sig.name}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-300">
                        {classificationLabel(sig.classification)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold ${
                          sig.impactLevel === 'HIGH'
                            ? 'text-rose-500'
                            : sig.impactLevel === 'MEDIUM'
                              ? 'text-amber-500'
                              : 'text-sky-500'
                        }`}
                      >
                        {sig.impactLevel} IMPACT
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {isAr ? `ثقة إحصائية ${sig.confidencePct}%` : `Conf: ${sig.confidencePct}%`}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <strong className="font-mono text-slate-900 dark:text-white me-1.5">
                      [{sig.metricLabel}]
                    </strong>
                    {sig.supportingEvidence}
                  </p>

                  {sig.relatedNewsHeadline && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-0.5">
                      <span className="font-mono text-sky-500">NEWS LINK:</span>
                      <a
                        href={sig.relatedNewsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate hover:underline inline-flex items-center gap-1"
                      >
                        <span className="truncate">{sig.relatedNewsHeadline}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  )}

                  <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center justify-between gap-2">
                    <span>{sig.sourceReference}</span>
                    <span>
                      {sig.affectedMarket} · {sig.detectedAt}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </WorkstationPanel>

        {/* Custom Price Alerts Panel (Right col) */}
        <WorkstationPanel
          title={
            <span className="flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-sky-500" />
              <span>{isAr ? 'تنبيهات الأسعار المخصصة' : 'Custom Price & Volatility Alerts'}</span>
            </span>
          }
          subtitle={isAr ? 'تنبيهات صامتة مرتبطة بالأسعار الحية' : 'Silent browser alerts evaluated on live ticks'}
          source="Local Alert Rule Engine"
        >
          <div className="p-3.5 space-y-4">
            <form onSubmit={handleCreateAlert} className="space-y-2.5 text-xs">
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                  {isAr ? 'الأداة المالية' : 'Instrument'}
                </label>
                <StockSearchBar
                  mode="selector"
                  value={alertSym}
                  onSelect={(sym) => {
                    setAlertSym(sym);
                    const s = stocks.find((x) => x.symbol === sym);
                    if (s && condition !== 'PCT_CHANGE_ABS') {
                      setThreshold(String(Number((s.close * 1.03).toFixed(2))));
                    }
                  }}
                  includeBenchmarks={true}
                  includeAllRegions={true}
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    {isAr ? 'الشرط' : 'Trigger Condition'}
                  </label>
                  <select
                    value={condition}
                    onChange={(e) =>
                      setCondition(e.target.value as 'ABOVE' | 'BELOW' | 'PCT_CHANGE_ABS')
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] font-mono text-xs"
                  >
                    <option value="ABOVE">{isAr ? 'السعر أعلى من ≥' : 'Price ≥'}</option>
                    <option value="BELOW">{isAr ? 'السعر أقل من ≤' : 'Price ≤'}</option>
                    <option value="PCT_CHANGE_ABS">{isAr ? 'التغير اليومي % ≥' : '|1D Move| % ≥'}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    {isAr ? 'القيمة المستهدفة' : 'Threshold Value'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] font-mono text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={isAr ? 'ملاحظة اختيارية...' : 'Optional memo / thesis note...'}
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'إضافة تنبيه صامت' : 'Create Silent Alert Rule'}</span>
              </button>
            </form>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2 max-h-[360px] overflow-y-auto">
              {priceAlerts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  {isAr
                    ? 'لم يتم إنشاء تنبيهات أسعار مخصصة بعد.'
                    : 'No custom alert rules configured yet.'}
                </div>
              ) : (
                priceAlerts.map((rule) => (
                  <div
                    key={rule.id}
                    className="p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-sky-500">{rule.symbol}</span>
                      <div className="flex items-center gap-2">
                        {rule.triggeredAt ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-500 font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> TRIGGERED
                          </span>
                        ) : rule.active ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-500">
                            <AlertTriangle className="w-3 h-3" /> ARMED
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono text-slate-400">PAUSED</span>
                        )}
                        <button
                          type="button"
                          onClick={() => togglePriceAlert(rule.id)}
                          className="text-[10px] font-mono text-slate-400 hover:text-sky-400"
                        >
                          {rule.active ? (isAr ? 'إيقاف' : 'Pause') : isAr ? 'تفعيل' : 'Arm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePriceAlert(rule.id)}
                          className="text-rose-500 hover:text-rose-400"
                          aria-label="Delete alert"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200">
                      {rule.condition === 'ABOVE'
                        ? 'Price ≥'
                        : rule.condition === 'BELOW'
                          ? 'Price ≤'
                          : '|1D %| ≥'}{' '}
                      <strong>{rule.threshold}</strong> {rule.currency}
                    </div>
                    {rule.note && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{rule.note}</div>
                    )}
                    {rule.triggeredAt && (
                      <div className="text-[10px] font-mono text-emerald-500">
                        Observed {rule.triggeredValue?.toFixed(2)} at{' '}
                        {new Date(rule.triggeredAt).toLocaleTimeString()}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </WorkstationPanel>
      </div>
    </div>
  );
};
