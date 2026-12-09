import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown } from 'lucide-react';
import { CoolSpinner } from './CoolSpinner.tsx';
import { useAppStore } from '../../store/useAppStore.ts';

interface PullToRefreshProps {
  children: React.ReactNode;
  onRefresh?: () => Promise<void>;
  disabled?: boolean;
  refreshing?: boolean;
}

const PULL_THRESHOLD = 70;
const MAX_PULL = 110;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  children,
  onRefresh,
  disabled = false,
  refreshing = false,
}) => {
  const { language, bootstrapMarketData } = useAppStore();
  const isAr = language === 'ar';

  const [pullDistance, setPullDistance] = useState<number>(0);
  const [internalRefreshing, setInternalRefreshing] = useState<boolean>(false);
  const isRefreshing = refreshing || internalRefreshing;
  const [justCompleted, setJustCompleted] = useState<boolean>(false);

  const startYRef = useRef<number>(0);
  const isPullingRef = useRef<boolean>(false);

  const handleRefresh = useCallback(async () => {
    setInternalRefreshing(true);
    setPullDistance(PULL_THRESHOLD);
    try {
      if (onRefresh) {
        await onRefresh();
      } else {
        await bootstrapMarketData();
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.([30, 20, 40]);
      }
      setJustCompleted(true);
      setTimeout(() => {
        setJustCompleted(false);
        setInternalRefreshing(false);
        setPullDistance(0);
      }, 700);
    } catch {
      setInternalRefreshing(false);
      setPullDistance(0);
    }
  }, [onRefresh, bootstrapMarketData]);

  // Touch handlers for mobile / APK
  const onTouchStart = (e: React.TouchEvent) => {
    if (disabled || isRefreshing || window.scrollY > 5) return;
    startYRef.current = e.touches[0].clientY;
    isPullingRef.current = true;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!isPullingRef.current || isRefreshing || window.scrollY > 5) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - startYRef.current;
    if (diff > 0) {
      // Apply rubber-band damping
      const damped = Math.min(MAX_PULL, diff * 0.45);
      setPullDistance(damped);
    }
  };

  const onTouchEnd = () => {
    if (!isPullingRef.current || isRefreshing) return;
    isPullingRef.current = false;
    if (pullDistance >= PULL_THRESHOLD) {
      void handleRefresh();
    } else {
      setPullDistance(0);
    }
  };

  // Expose global custom event listener so clicking top bar "Refresh" also triggers this
  useEffect(() => {
    const onTriggerGlobalRefresh = () => {
      void handleRefresh();
    };
    window.addEventListener('fmip:manual-refresh', onTriggerGlobalRefresh);
    return () => window.removeEventListener('fmip:manual-refresh', onTriggerGlobalRefresh);
  }, [handleRefresh]);

  const isReadyToRelease = pullDistance >= PULL_THRESHOLD;

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      className="relative min-h-full w-full"
    >
      {/* Floating Pull-to-Refresh Banner with Cool Spinner */}
      {(pullDistance > 0 || isRefreshing) && (
        <div
          className="fixed top-12 left-0 right-0 z-40 flex justify-center pointer-events-none transition-transform duration-150"
          style={{
            transform: `translateY(${Math.min(pullDistance, MAX_PULL) - 15}px)`,
          }}
        >
          <div className="px-4 py-2 rounded-full shadow-2xl border border-sky-500/40 bg-slate-900/95 text-white backdrop-blur-md flex items-center gap-2.5 text-xs font-semibold animate-in fade-in">
            {justCompleted ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-emerald-300 font-medium">
                  {isAr ? 'تم تحديث البيانات بنجاح' : 'Market Data Updated!'}
                </span>
              </>
            ) : isRefreshing ? (
              <>
                <CoolSpinner size="sm" variant="cyber" />
                <span className="text-sky-300 font-medium">
                  {isAr ? 'جارٍ تحديث بيانات السوق...' : 'Refreshing live feeds...'}
                </span>
              </>
            ) : (
              <>
                <div
                  className={`transition-transform duration-200 text-sky-400 ${
                    isReadyToRelease ? 'rotate-180 text-emerald-400' : ''
                  }`}
                >
                  <ChevronDown className="w-4 h-4" />
                </div>
                <span className={isReadyToRelease ? 'text-emerald-300 font-bold' : 'text-slate-300 font-medium'}>
                  {isReadyToRelease
                    ? isAr
                      ? 'اترك للتحديث الفوري'
                      : 'Release to refresh'
                    : isAr
                      ? 'اسحب لتحديث الأسعار'
                      : 'Pull to refresh'}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {children}
    </div>
  );
};
