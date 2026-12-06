import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../../store/useAppStore.ts';
import { isStaticDeployment } from '../../utils/apiClient.ts';

interface CompanyLogoProps {
  code: string;
  symbol?: string;
  name?: string;
  logoid?: string | null;
  logoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  code,
  symbol,
  name,
  logoid,
  logoUrl,
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);
  const stocks = useAppStore((s) => s.stocks);

  const cleanCode = useMemo(
    () => code.replace(/\.(EGX|INDX|FOREX)$/i, '').toUpperCase(),
    [code],
  );

  const storeLogoId = useMemo(() => {
    if (logoid) return logoid;
    const match = stocks.find(
      (s) =>
        (symbol && s.symbol.toUpperCase() === symbol.toUpperCase()) ||
        s.code.toUpperCase() === cleanCode,
    );
    return match?.logoid ?? null;
  }, [logoid, stocks, symbol, cleanCode]);

  const resolvedSrc =
    logoUrl ??
    (!isStaticDeployment() && storeLogoId
      ? `/api/market/logo?id=${encodeURIComponent(storeLogoId)}`
      : null);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc, cleanCode]);

  const sizeClass =
    size === 'xs'
      ? 'w-5 h-5 text-[8px] rounded p-0.5'
      : size === 'sm'
        ? 'w-7 h-7 text-[10px] rounded-md p-1'
        : size === 'lg'
          ? 'w-12 h-12 text-xs rounded-lg p-1.5'
          : 'w-9 h-9 text-[11px] rounded-lg p-1';

  if (resolvedSrc && !failed) {
    return (
      <div
        className={`${sizeClass} border border-slate-200 dark:border-slate-700 bg-white overflow-hidden flex items-center justify-center shrink-0`}
        title={name ?? cleanCode}
      >
        <img
          src={resolvedSrc}
          alt={`${cleanCode} logo`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} border border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-mono font-bold flex items-center justify-center shrink-0 select-none`}
      title={name ?? cleanCode}
    >
      {cleanCode.slice(0, 4)}
    </div>
  );
};
