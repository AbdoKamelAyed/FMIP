import React from 'react';
import { Activity, Cpu } from 'lucide-react';

export const IntelligenceSpinner: React.FC<{ label?: string }> = ({ label = 'Synthesizing EGX Intelligence...' }) => {
  return (
    <div className="flex flex-col items-center justify-center p-12 space-y-4 text-center">
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 rounded-full border-2 border-sky-500/20 border-t-sky-500 animate-spin" />
        <div className="absolute inset-2 rounded-full border-2 border-emerald-500/20 border-b-emerald-500 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.5s' }} />
        <div className="absolute inset-0 flex items-center justify-center text-sky-500">
          <Cpu className="w-6 h-6 animate-pulse" />
        </div>
      </div>
      <div className="space-y-1">
        <div className="text-xs font-mono font-bold tracking-widest uppercase text-sky-600 dark:text-sky-400">
          FMIP Quantum Engine
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          {label}
        </div>
      </div>
    </div>
  );
};

export const IntelligenceSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => {
  return (
    <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#111827]/90 backdrop-blur-md space-y-4 animate-pulse shadow-lg">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-sky-500/20 flex items-center justify-center">
            <Activity className="w-4 h-4 text-sky-500" />
          </div>
          <div className="space-y-1">
            <div className="h-3.5 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-2.5 w-48 bg-slate-100 dark:bg-slate-800/60 rounded" />
          </div>
        </div>
        <div className="h-6 w-20 bg-sky-500/10 rounded-full" />
      </div>

      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800/40 last:border-none">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="space-y-1">
                <div className="h-3 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-2.5 w-16 bg-slate-100 dark:bg-slate-800/60 rounded" />
              </div>
            </div>
            <div className="space-y-1 text-right">
              <div className="h-3 w-20 bg-slate-200 dark:bg-slate-800 rounded ms-auto" />
              <div className="h-2.5 w-12 bg-emerald-500/20 rounded ms-auto" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
