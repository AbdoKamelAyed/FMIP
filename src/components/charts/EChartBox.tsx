import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { useAppStore } from '../../store/useAppStore.ts';

interface EChartBoxProps {
  option: echarts.EChartsCoreOption | Record<string, unknown>;
  height?: number | string;
  className?: string;
}

export const EChartBox: React.FC<EChartBoxProps> = ({
  option,
  height = 320,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const theme = useAppStore((s) => s.theme);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const instance = echarts.init(el, undefined, { renderer: 'canvas' });
    chartRef.current = instance;

    const ro = new ResizeObserver(() => {
      instance.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance) return;

    const isDark = theme === 'dark';
    const merged: echarts.EChartsCoreOption = {
      backgroundColor: 'transparent',
      textStyle: {
        color: isDark ? '#94A3B8' : '#475569',
        fontFamily: "'Tajawal', 'Cairo', 'Plus Jakarta Sans', sans-serif",
        fontSize: 11,
      },
      ...option,
    };
    instance.setOption(merged, true);
  }, [option, theme]);

  return (
    <div
      ref={containerRef}
      style={{ height: typeof height === 'number' ? `${height}px` : height, width: '100%' }}
      className={className}
    />
  );
};
