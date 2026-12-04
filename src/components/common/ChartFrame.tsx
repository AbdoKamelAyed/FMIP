import React from 'react';
import type { ChartMetadataFooter } from '../../shared/types.ts';

interface ChartFrameProps {
  title: React.ReactNode;
  subtitle?: string;
  actions?: React.ReactNode;
  footer: ChartMetadataFooter;
  children: React.ReactNode;
  className?: string;
}

export const ChartFrame: React.FC<ChartFrameProps> = ({
  title,
  subtitle,
  actions,
  footer,
  children,
  className = '',
}) => {
  const statusColor =
    footer.dataStatus === 'VERIFIED'
      ? 'text-emerald-600 dark:text-emerald-400'
      : footer.dataStatus === 'CALCULATED'
        ? 'text-sky-600 dark:text-sky-400'
        : footer.dataStatus === 'STATISTICAL_ESTIMATE'
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-rose-600 dark:text-rose-400';

  return (
    <section
      className={`border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg flex flex-col ${className}`}
    >
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <div className="p-3 flex-1 min-h-0">{children}</div>

      <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]/70 text-[11px] font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>Source: {footer.dataSource}</span>
        <span>·</span>
        <span>Updated: {footer.lastUpdated}</span>
        <span>·</span>
        <span>TF: {footer.timeframe}</span>
        <span>·</span>
        <span>
          {footer.currency} ({footer.units})
        </span>
        <span>·</span>
        <span className={`font-medium ${statusColor}`}>{footer.dataStatus}</span>
      </div>
    </section>
  );
};
