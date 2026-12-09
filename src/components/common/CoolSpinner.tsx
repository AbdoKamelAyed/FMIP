import React from 'react';

export interface CoolSpinnerProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  label?: string;
  className?: string;
  variant?: 'cyber' | 'emerald' | 'gold' | 'minimal';
}

const SIZE_MAP = {
  xs: { box: 'w-4 h-4', outer: 'w-4 h-4', border: 'border-[1.5px]', inner: 'w-1.5 h-1.5' },
  sm: { box: 'w-5 h-5', outer: 'w-5 h-5', border: 'border-2', inner: 'w-2 h-2' },
  md: { box: 'w-7 h-7', outer: 'w-7 h-7', border: 'border-2', inner: 'w-2.5 h-2.5' },
  lg: { box: 'w-10 h-10', outer: 'w-10 h-10', border: 'border-[2.5px]', inner: 'w-3.5 h-3.5' },
  xl: { box: 'w-14 h-14', outer: 'w-14 h-14', border: 'border-[3px]', inner: 'w-5 h-5' },
};

export const CoolSpinner: React.FC<CoolSpinnerProps> = ({
  size = 'md',
  label,
  className = '',
  variant = 'cyber',
}) => {
  const s = SIZE_MAP[size] || SIZE_MAP.md;

  const getGradientRings = () => {
    switch (variant) {
      case 'emerald':
        return {
          ring: 'border-emerald-500/20 border-t-emerald-400 border-r-teal-300',
          glow: 'bg-emerald-400',
          pulse: 'bg-emerald-400/20',
        };
      case 'gold':
        return {
          ring: 'border-amber-500/20 border-t-amber-400 border-r-yellow-300',
          glow: 'bg-amber-400',
          pulse: 'bg-amber-400/20',
        };
      case 'minimal':
        return {
          ring: 'border-slate-400/20 border-t-slate-200 border-r-slate-400',
          glow: 'bg-sky-400',
          pulse: 'bg-sky-400/20',
        };
      case 'cyber':
      default:
        return {
          ring: 'border-sky-500/20 border-t-sky-400 border-r-indigo-400',
          glow: 'bg-sky-400',
          pulse: 'bg-sky-400/30',
        };
    }
  };

  const colors = getGradientRings();

  return (
    <div className={`inline-flex items-center gap-2 ${className}`} role="status" aria-label={label || 'Loading'}>
      <div className={`relative ${s.box} flex items-center justify-center shrink-0`}>
        {/* Pulsing ambient glow aura */}
        <span className={`absolute inset-0 rounded-full animate-ping ${colors.pulse} opacity-40`} />

        {/* Counter-rotating dashed radar grid */}
        <div
          className={`absolute inset-0 rounded-full border border-dashed border-sky-400/30 animate-spin`}
          style={{ animationDuration: '6s', animationDirection: 'reverse' }}
        />

        {/* Main High-Speed Gradient Radar Ring */}
        <div
          className={`absolute inset-0 rounded-full ${s.border} ${colors.ring} animate-spin`}
          style={{ animationDuration: '0.85s' }}
        />

        {/* Inner Glowing Crosshair Core */}
        <span
          className={`${s.inner} rounded-full ${colors.glow} shadow-[0_0_8px_rgba(56,189,248,0.8)] animate-pulse`}
        />
      </div>

      {label && (
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 select-none">
          {label}
        </span>
      )}
    </div>
  );
};
