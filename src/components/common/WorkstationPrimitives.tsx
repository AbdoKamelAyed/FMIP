import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';

interface WorkstationPanelProps {
  title: React.ReactNode;
  subtitle?: string;
  actions?: React.ReactNode;
  source?: string;
  timestamp?: string;
  timezone?: string;
  unitLabel?: string;
  className?: string;
  bodyClassName?: string;
  customizing?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onHide?: () => void;
  collapsible?: boolean;
  children: React.ReactNode;
}

export const WorkstationPanel: React.FC<WorkstationPanelProps> = ({
  title,
  subtitle,
  actions,
  source,
  timestamp,
  timezone,
  unitLabel,
  className = '',
  bodyClassName = '',
  customizing = false,
  onMoveUp,
  onMoveDown,
  onHide,
  collapsible = true,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <section
      className={`fmip-panel overflow-hidden flex flex-col ${
        customizing ? 'ring-1 ring-sky-500/40' : ''
      } ${className}`}
    >
      <header className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--surface-elevated)] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-900 dark:text-slate-100 flex items-center gap-2 truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {actions}
          {customizing && (
            <div className="flex items-center gap-0.5 border border-[var(--border-hairline)] rounded px-1 py-0.5 bg-[var(--surface-panel)]">
              {onMoveUp && (
                <button
                  type="button"
                  onClick={onMoveUp}
                  className="p-1 text-slate-500 hover:text-sky-500"
                  title="Move panel up"
                  aria-label="Move panel up"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
              )}
              {onMoveDown && (
                <button
                  type="button"
                  onClick={onMoveDown}
                  className="p-1 text-slate-500 hover:text-sky-500"
                  title="Move panel down"
                  aria-label="Move panel down"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              )}
              {onHide && (
                <button
                  type="button"
                  onClick={onHide}
                  className="p-1 text-slate-500 hover:text-rose-500"
                  title="Hide panel from workspace"
                  aria-label="Hide panel from workspace"
                >
                  <EyeOff className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
          {collapsible && (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="p-1 text-slate-400 hover:text-slate-200 rounded"
              aria-label={collapsed ? 'Expand panel' : 'Collapse panel'}
            >
              {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </header>

      {!collapsed && <div className={`flex-1 min-w-0 ${bodyClassName}`}>{children}</div>}

      {!collapsed && (source || timestamp || timezone || unitLabel) && (
        <footer className="px-3.5 py-1.5 border-t border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[10px] font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5" dir="ltr">
            {[
              source ? `SRC: ${source}` : null,
              timezone ? `TZ: ${timezone}` : null,
              unitLabel ? `UNIT: ${unitLabel}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          {timestamp && <span dir="ltr">AS OF: {timestamp}</span>}
        </footer>
      )}
    </section>
  );
};

interface MethodologyDisclosureProps {
  title: string;
  titleAr?: string;
  methodology: string;
  methodologyAr?: string;
  assumptions: string;
  assumptionsAr?: string;
  period: string;
  source: string;
}

export const MethodologyDisclosure: React.FC<MethodologyDisclosureProps> = ({
  title,
  titleAr,
  methodology,
  methodologyAr,
  assumptions,
  assumptionsAr,
  period,
  source,
}) => {
  const language = useAppStore((s) => s.language);
  const isAr = language === 'ar';
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="fmip-panel px-3.5 py-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Info className="w-3.5 h-3.5 text-sky-500 shrink-0" />
          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
            {isAr && titleAr ? titleAr : title}
          </span>
          <span className="hidden sm:inline font-mono text-[10px] text-slate-500 dark:text-slate-400">
            · {period} · {source}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-[11px] font-mono text-sky-600 dark:text-sky-400 hover:underline shrink-0"
        >
          {expanded
            ? isAr
              ? 'إخفاء المنهجية'
              : 'Hide Methodology'
            : isAr
              ? 'المنهجية والافتراضات'
              : 'Methodology & Assumptions'}
        </button>
      </div>

      {expanded && (
        <div className="mt-2.5 pt-2.5 border-t border-[var(--border-hairline)] grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] text-slate-600 dark:text-slate-300">
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400 mb-0.5">
              {isAr ? 'المنهجية الرياضية' : 'Methodology'}
            </div>
            <p className="leading-relaxed">{isAr && methodologyAr ? methodologyAr : methodology}</p>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400 mb-0.5">
              {isAr ? 'الافتراضات والقيود' : 'Assumptions & Limitations'}
            </div>
            <p className="leading-relaxed">{isAr && assumptionsAr ? assumptionsAr : assumptions}</p>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400 mb-0.5">
              {isAr ? 'النطاق والمصدر' : 'Data Period & Source'}
            </div>
            <p className="font-mono text-slate-700 dark:text-slate-200">{period}</p>
            <p className="font-mono text-slate-500 dark:text-slate-400 mt-0.5">{source}</p>
          </div>
        </div>
      )}
    </div>
  );
};

const RESEARCH_WORKFLOW_STEPS: {
  id: string;
  labelEn: string;
  labelAr: string;
  route: string;
}[] = [
  { id: 'discover', labelEn: '1. Discover', labelAr: '١. استكشاف', route: '/markets' },
  { id: 'collect', labelEn: '2. Collect', labelAr: '٢. تجميع', route: '/stocks' },
  { id: 'validate', labelEn: '3. Validate', labelAr: '٣. تحقق', route: '/disclosures' },
  { id: 'analyze', labelEn: '4. Analyze', labelAr: '٤. تحليل', route: '/technical' },
  { id: 'compare', labelEn: '5. Compare', labelAr: '٥. مقارنة', route: '/fundamental' },
  { id: 'interpret', labelEn: '6. Interpret', labelAr: '٦. تفسير', route: '/ai-analyst' },
  { id: 'publish', labelEn: '7. Publish', labelAr: '٧. نشر', route: '/reports' },
];

export const ResearchWorkflowBar: React.FC<{ activeStep: string }> = ({ activeStep }) => {
  const navigate = useNavigate();
  const language = useAppStore((s) => s.language);
  const isAr = language === 'ar';

  return (
    <div className="fmip-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
      <span className="font-mono uppercase tracking-wider text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
        {isAr ? 'مسار البحث المالي:' : 'Research Workflow:'}
      </span>
      <div className="flex flex-wrap items-center gap-1">
        {RESEARCH_WORKFLOW_STEPS.map((st, idx) => {
          const isCurrent = st.id === activeStep;
          return (
            <React.Fragment key={st.id}>
              <button
                type="button"
                onClick={() => navigate(st.route)}
                className={`px-2 py-0.5 rounded font-mono transition-colors ${
                  isCurrent
                    ? 'bg-sky-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[var(--surface-hover)]'
                }`}
              >
                {isAr ? st.labelAr : st.labelEn}
              </button>
              {idx < RESEARCH_WORKFLOW_STEPS.length - 1 && (
                <span className="text-slate-400 dark:text-slate-600">→</span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

interface DataOriginNoticeProps {
  mode: 'SIMULATED_DESK' | 'USER_LEDGER' | 'MODEL_ESTIMATE';
  titleEn: string;
  titleAr: string;
  detailEn: string;
  detailAr: string;
}

export const DataOriginNotice: React.FC<DataOriginNoticeProps> = ({
  mode,
  titleEn,
  titleAr,
  detailEn,
  detailAr,
}) => {
  const language = useAppStore((s) => s.language);
  const isAr = language === 'ar';
  const tone =
    mode === 'USER_LEDGER'
      ? 'border-sky-500/35 bg-sky-500/5 text-sky-600 dark:text-sky-400'
      : 'border-amber-500/35 bg-amber-500/5 text-amber-600 dark:text-amber-400';

  return (
    <div className={`rounded border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${tone}`}>
      <div className="flex items-center gap-2 min-w-0">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        <div className="min-w-0">
          <span className="font-mono font-semibold uppercase tracking-wide">
            {isAr ? titleAr : titleEn}
          </span>
          <span className="mx-2 opacity-50">·</span>
          <span className="text-slate-700 dark:text-slate-300">
            {isAr ? detailAr : detailEn}
          </span>
        </div>
      </div>
    </div>
  );
};

export const DirectionalValue: React.FC<{
  value: number | null | undefined;
  formatted: string;
  className?: string;
}> = ({ value, formatted, className = '' }) => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return (
      <span dir="ltr" className={`font-mono text-slate-400 tabular-nums ${className}`}>
        • —
      </span>
    );
  }
  const isPos = value > 0.0001;
  const isNeg = value < -0.0001;
  return (
    <span
      dir="ltr"
      className={`inline-flex items-center gap-1 font-mono tabular-nums ${
        isPos ? 'text-emerald-500' : isNeg ? 'text-rose-500' : 'text-slate-400'
      } ${className}`}
    >
      <span aria-hidden="true" className="text-[9px]">
        {isPos ? '▲' : isNeg ? '▼' : '•'}
      </span>
      <span>{formatted}</span>
    </span>
  );
};
