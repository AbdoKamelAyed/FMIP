import React, { useEffect, useMemo, useRef } from 'react';
import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from 'lightweight-charts';
import { useAppStore } from '../../store/useAppStore.ts';
import type {
  NormalizedBar,
  PriceStructureLevels,
  TechnicalIndicatorPoint,
} from '../../shared/types.ts';
import { transformToHeikinAshi } from '../../engines/technicalAnalysis.ts';
import { convertBetweenCurrencies } from '../../utils/formatters.ts';

export type PriceChartStyle =
  | 'CANDLESTICK'
  | 'HOLLOW_CANDLES'
  | 'HEIKIN_ASHI'
  | 'OHLC'
  | 'BASELINE'
  | 'AREA'
  | 'LINE';

interface LightweightPriceChartProps {
  bars: NormalizedBar[];
  indicators?: TechnicalIndicatorPoint[];
  structure?: PriceStructureLevels | null;
  chartStyle?: PriceChartStyle;
  overlays?: {
    sma20?: boolean;
    ema50?: boolean;
    ema200?: boolean;
    bollinger?: boolean;
    vwap?: boolean;
    ichimoku?: boolean;
    supertrend?: boolean;
    psar?: boolean;
    levels?: boolean;
    fib?: boolean;
  };
  nativeCurrency?: string;
  height?: number;
}

type MainSeriesApi = ISeriesApi<'Candlestick' | 'Bar' | 'Area' | 'Line' | 'Baseline'>;

export const LightweightPriceChart: React.FC<LightweightPriceChartProps> = ({
  bars,
  indicators = [],
  structure = null,
  chartStyle = 'CANDLESTICK',
  overlays = {},
  nativeCurrency = 'EGP',
  height = 420,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<MainSeriesApi | null>(null);
  const volSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const prevMetaRef = useRef<{
    structuralKey: string;
    firstTs: number;
    count: number;
    lastTimeNum: number;
    lastDate: string;
  } | null>(null);

  const theme = useAppStore((s) => s.theme);
  const currency = useAppStore((s) => s.currency);
  const usdEgpRate = useAppStore((s) => s.overview?.usdEgpRate ?? 54.07);

  const prepared = useMemo(() => {
    if (bars.length === 0) return null;
    const scaleFactor = convertBetweenCurrencies(1, nativeCurrency, currency, usdEgpRate);

    const sourceBars =
      chartStyle === 'HEIKIN_ASHI' ? transformToHeikinAshi(bars) : bars;

    const seenKeys = new Set<string>();
    const cleanBars = sourceBars.filter((b) => {
      const key = `${b.date}|${b.timestamp}`;
      if (!b.date || seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });
    if (cleanBars.length === 0) return null;

    const isIntraday = cleanBars.some((b) => b.date.includes(':'));
    const barDateToTime = new Map<string, Time>();
    const seenDates = new Set<string>();
    const dedupedBars = cleanBars.filter((b) => {
      const tVal: Time = isIntraday
        ? (Math.floor(b.timestamp / 1000) as Time)
        : (b.date as Time);
      const tKey = String(tVal);
      if (seenDates.has(tKey)) return false;
      seenDates.add(tKey);
      barDateToTime.set(b.date, tVal);
      return true;
    });

    const toTime = (d: string, ts?: number): Time => {
      const mapped = barDateToTime.get(d);
      if (mapped !== undefined) return mapped;
      return isIntraday && ts ? (Math.floor(ts / 1000) as Time) : (d as Time);
    };

    return {
      dedupedBars,
      barDateToTime,
      isIntraday,
      scaleFactor,
      toTime,
    };
  }, [bars, chartStyle, currency, usdEgpRate]);

  const structuralKey = useMemo(() => {
    return JSON.stringify({
      chartStyle,
      theme,
      currency,
      usdEgpRate: Number(usdEgpRate.toFixed(4)),
      height,
      overlays,
      structureKey: structure
        ? `${structure.supports.join(',')}|${structure.resistances.join(',')}`
        : '',
      indLen: indicators.length,
      indFirst: indicators[0]?.date ?? '',
      isIntraday: prepared?.isIntraday ?? false,
      firstDate: prepared?.dedupedBars[0]?.date ?? '',
    });
  }, [chartStyle, theme, currency, usdEgpRate, height, overlays, structure, indicators, prepared]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !prepared || prepared.dedupedBars.length === 0) {
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
        mainSeriesRef.current = null;
        volSeriesRef.current = null;
        prevMetaRef.current = null;
      }
      return;
    }

    const { dedupedBars, barDateToTime, isIntraday, scaleFactor, toTime } = prepared;
    const firstTs = dedupedBars[0].timestamp;
    const lastBar = dedupedBars[dedupedBars.length - 1];
    const prev = prevMetaRef.current;

    const canIncrementalUpdate =
      Boolean(chartRef.current && mainSeriesRef.current && volSeriesRef.current) &&
      prev !== null &&
      prev.structuralKey === structuralKey &&
      prev.firstTs === firstTs &&
      (dedupedBars.length === prev.count || dedupedBars.length === prev.count + 1) &&
      (lastBar.timestamp >= prev.lastTimeNum || lastBar.date >= prev.lastDate);

    if (canIncrementalUpdate && mainSeriesRef.current && volSeriesRef.current) {
      const tVal = toTime(lastBar.date, lastBar.timestamp);
      if (chartStyle === 'BASELINE' || chartStyle === 'AREA' || chartStyle === 'LINE') {
        mainSeriesRef.current.update({
          time: tVal,
          value: lastBar.close * scaleFactor,
        });
      } else {
        mainSeriesRef.current.update({
          time: tVal,
          open: lastBar.open * scaleFactor,
          high: lastBar.high * scaleFactor,
          low: lastBar.low * scaleFactor,
          close: lastBar.close * scaleFactor,
        });
      }
      volSeriesRef.current.update({
        time: tVal,
        value: lastBar.volume,
        color:
          lastBar.close >= lastBar.open
            ? 'rgba(16, 185, 129, 0.32)'
            : 'rgba(239, 68, 68, 0.32)',
      });
      prevMetaRef.current = {
        structuralKey,
        firstTs,
        count: dedupedBars.length,
        lastTimeNum: lastBar.timestamp,
        lastDate: lastBar.date,
      };
      return;
    }

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volSeriesRef.current = null;
    }

    const isDark = theme === 'dark';
    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#111827' : '#FFFFFF' },
        textColor: isDark ? '#94A3B8' : '#475569',
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(51,65,85,0.35)' : 'rgba(203,213,225,0.5)' },
        horzLines: { color: isDark ? 'rgba(51,65,85,0.35)' : 'rgba(203,213,225,0.5)' },
      },
      crosshair: {
        mode: 1,
      },
      rightPriceScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
      },
      timeScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
        timeVisible: isIntraday,
        secondsVisible: false,
        rightOffset: 4,
      },
    });

    let mainSeries: MainSeriesApi;

    if (chartStyle === 'OHLC') {
      mainSeries = chart.addSeries(BarSeries, {
        upColor: '#10B981',
        downColor: '#EF4444',
      });
      mainSeries.setData(
        dedupedBars.map((b) => ({
          time: toTime(b.date, b.timestamp),
          open: b.open * scaleFactor,
          high: b.high * scaleFactor,
          low: b.low * scaleFactor,
          close: b.close * scaleFactor,
        })),
      );
    } else if (chartStyle === 'BASELINE') {
      const baseValue = (dedupedBars[0]?.close ?? 1) * scaleFactor;
      mainSeries = chart.addSeries(BaselineSeries, {
        baseValue: { type: 'price', price: baseValue },
        topLineColor: '#10B981',
        topFillColor1: 'rgba(16, 185, 129, 0.28)',
        topFillColor2: 'rgba(16, 185, 129, 0.02)',
        bottomLineColor: '#EF4444',
        bottomFillColor1: 'rgba(239, 68, 68, 0.02)',
        bottomFillColor2: 'rgba(239, 68, 68, 0.28)',
        lineWidth: 2,
      });
      mainSeries.setData(
        dedupedBars.map((b) => ({
          time: toTime(b.date, b.timestamp),
          value: b.close * scaleFactor,
        })),
      );
    } else if (chartStyle === 'AREA') {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: '#0EA5E9',
        topColor: 'rgba(14, 165, 233, 0.28)',
        bottomColor: 'rgba(14, 165, 233, 0.02)',
        lineWidth: 2,
      });
      mainSeries.setData(
        dedupedBars.map((b) => ({
          time: toTime(b.date, b.timestamp),
          value: b.close * scaleFactor,
        })),
      );
    } else if (chartStyle === 'LINE') {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#0EA5E9',
        lineWidth: 2,
      });
      mainSeries.setData(
        dedupedBars.map((b) => ({
          time: toTime(b.date, b.timestamp),
          value: b.close * scaleFactor,
        })),
      );
    } else if (chartStyle === 'HOLLOW_CANDLES') {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: 'rgba(0, 0, 0, 0)',
        downColor: '#EF4444',
        borderUpColor: '#10B981',
        borderDownColor: '#EF4444',
        wickUpColor: '#10B981',
        wickDownColor: '#EF4444',
      });
      mainSeries.setData(
        dedupedBars.map((b) => ({
          time: toTime(b.date, b.timestamp),
          open: b.open * scaleFactor,
          high: b.high * scaleFactor,
          low: b.low * scaleFactor,
          close: b.close * scaleFactor,
        })),
      );
    } else {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#10B981',
        downColor: '#EF4444',
        borderUpColor: '#10B981',
        borderDownColor: '#EF4444',
        wickUpColor: '#10B981',
        wickDownColor: '#EF4444',
      });
      mainSeries.setData(
        dedupedBars.map((b) => ({
          time: toTime(b.date, b.timestamp),
          open: b.open * scaleFactor,
          high: b.high * scaleFactor,
          low: b.low * scaleFactor,
          close: b.close * scaleFactor,
        })),
      );
    }

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volSeries.setData(
      dedupedBars.map((b) => ({
        time: toTime(b.date, b.timestamp),
        value: b.volume,
        color:
          b.close >= b.open
            ? 'rgba(16, 185, 129, 0.32)'
            : 'rgba(239, 68, 68, 0.32)',
      })),
    );

    const addLineOverlay = (
      extractor: (pt: TechnicalIndicatorPoint) => number | null,
      color: string,
      title: string,
      lineStyle: LineStyle = LineStyle.Solid,
      lineWidth: 1 | 2 = 1,
    ) => {
      if (indicators.length === 0) return;
      const line = chart.addSeries(LineSeries, {
        color,
        lineWidth,
        lineStyle,
        title,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const pts = indicators
        .filter((pt) => barDateToTime.has(pt.date) && extractor(pt) !== null)
        .map((pt) => ({
          time: barDateToTime.get(pt.date)!,
          value: (extractor(pt) as number) * scaleFactor,
        }));
      if (pts.length > 0) line.setData(pts);
    };

    if (overlays.sma20) addLineOverlay((p) => p.sma20, '#F59E0B', 'SMA20');
    if (overlays.ema50) addLineOverlay((p) => p.ema50, '#38BDF8', 'EMA50');
    if (overlays.ema200) addLineOverlay((p) => p.ema200, '#A855F7', 'EMA200');
    if (overlays.vwap) addLineOverlay((p) => p.vwap, '#EC4899', 'VWAP', LineStyle.Dashed);
    if (overlays.supertrend) addLineOverlay((p) => p.supertrend ?? null, '#14B8A6', 'SuperTrend', LineStyle.Solid, 2);
    if (overlays.psar) addLineOverlay((p) => p.psar ?? null, '#F43F5E', 'PSAR', LineStyle.Dotted, 2);
    if (overlays.bollinger) {
      addLineOverlay((p) => p.bbUpper, 'rgba(148, 163, 184, 0.8)', 'BB Upper', LineStyle.Dotted);
      addLineOverlay((p) => p.bbLower, 'rgba(148, 163, 184, 0.8)', 'BB Lower', LineStyle.Dotted);
    }
    if (overlays.ichimoku) {
      addLineOverlay((p) => p.ichimokuTenkan, '#06B6D4', 'Tenkan');
      addLineOverlay((p) => p.ichimokuKijun, '#F97316', 'Kijun');
    }

    if (structure && overlays.levels) {
      for (const s of structure.supports) {
        mainSeries.createPriceLine({
          price: s * scaleFactor,
          color: '#10B981',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'S',
        });
      }
      for (const r of structure.resistances) {
        mainSeries.createPriceLine({
          price: r * scaleFactor,
          color: '#EF4444',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'R',
        });
      }
    }

    if (structure && overlays.fib) {
      for (const f of structure.fibonacciRetracement) {
        if (f.level === '38.2%' || f.level === '50.0%' || f.level === '61.8%') {
          mainSeries.createPriceLine({
            price: f.price * scaleFactor,
            color: '#F59E0B',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: `Fib ${f.level}`,
          });
        }
      }
    }

    chart.timeScale().fitContent();
    chartRef.current = chart;
    mainSeriesRef.current = mainSeries;
    volSeriesRef.current = volSeries;
    prevMetaRef.current = {
      structuralKey,
      firstTs,
      count: dedupedBars.length,
      lastTimeNum: lastBar.timestamp,
      lastDate: lastBar.date,
    };

    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0 && chartRef.current) {
        chartRef.current.applyOptions({ width: el.clientWidth });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
    };
  }, [prepared, structuralKey, indicators, structure, chartStyle, overlays, theme, height]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
        mainSeriesRef.current = null;
        volSeriesRef.current = null;
        prevMetaRef.current = null;
      }
    };
  }, []);

  return <div ref={containerRef} className="w-full" style={{ height: `${height}px` }} />;
};
