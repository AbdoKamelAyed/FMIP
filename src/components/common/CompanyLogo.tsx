import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../../store/useAppStore.ts';
import { INTERNATIONAL_MARKETS } from '../../data/internationalMarketsData.ts';
import { isStaticDeployment } from '../../utils/apiClient.ts';

interface CompanyLogoProps {
  code: string;
  symbol?: string;
  name?: string;
  logoid?: string | null;
  logoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

// Verified TradingView CDN logoids for flagship global & EGX equities so logos always render cleanly,
// including in static deployments and before full live scans complete.
export const KNOWN_COMPANY_LOGOIDS: Record<string, string> = {
  // EGX Leaders
  'COMI.EGX': 'cib',
  'TMGH.EGX': 'talaat-moustafa',
  'ETEL.EGX': 'telecom-egypt',
  'ABUK.EGX': 'abu-qir-fertilizers',
  'FWRY.EGX': 'fawry',
  'HRHO.EGX': 'efg',
  'EFID.EGX': 'edita-food-industries',
  'EAST.EGX': 'eastern',
  'MFPC.EGX': 'misr-fertilizers-production',
  'ORAS.EGX': 'orascom-construction',
  'ADIB.EGX': 'abu-dhabi-islamic-bank',
  'SWDY.EGX': 'elsewedy-electric',
  'ESRS.EGX': 'ezz-steel',
  'EKHO.EGX': 'egypt-kuwait-holding',
  'HELI.EGX': 'heliopolis-housing',
  'PHDC.EGX': 'palm-hills-developments',
  'AMOC.EGX': 'alexandria-mineral-oils',
  'SKPC.EGX': 'sidi-kerir-petrochemicals',
  'JUFO.EGX': 'juhayna-food-industries',
  'CIEB.EGX': 'credit-agricole',
  'FAIS.EGX': 'faisal-islamic-bank-of-egypt',
  // US Wall Street Leaders
  'AAPL.US': 'apple',
  'MSFT.US': 'microsoft',
  'NVDA.US': 'nvidia',
  'AMZN.US': 'amazon',
  'GOOGL.US': 'alphabet',
  'GOOG.US': 'alphabet',
  'META.US': 'meta-platforms',
  'TSLA.US': 'tesla',
  'JPM.US': 'jpmorgan-chase',
  'BRK.B.US': 'berkshire-hathaway',
  'LLY.US': 'eli-lilly',
  'AVGO.US': 'broadcom',
  'XOM.US': 'exxon',
  'V.US': 'visa',
  // Saudi Tadawul
  '2222.SR': 'saudi-arabian-oil',
  '1120.SR': 'al-rajhi-bank',
  '2010.SR': 'sabic',
  '7010.SR': 'saudi-telecom',
  '1180.SR': 'saudi-national-bank',
  '1211.SR': 'maaden',
  // UAE DFM / ADX
  'EMAAR.DFM': 'emaar-properties',
  'FAB.ADX': 'first-abu-dhabi-bank',
  'DIB.DFM': 'dubai-islamic-bank',
  'ALDAR.ADX': 'aldar-properties',
  // China
  '600519.SS': 'kweichow-moutai',
  '300750.SZ': 'contemporary-amperex-technology',
  '002594.SZ': 'byd',
  '601398.SS': 'icbc',
  // Hong Kong
  '0700.HK': 'tencent',
  '9988.HK': 'alibaba',
  '0005.HK': 'hsbc',
  '1299.HK': 'aia',
  // Japan
  '7203.T': 'toyota',
  '6758.T': 'sony',
  '8035.T': 'tokyo-electron',
  '9984.T': 'softbank',
  // India
  'RELIANCE.NS': 'reliance',
  'TCS.NS': 'tata-consultancy-services',
  'HDFCBANK.NS': 'hdfc-bank',
  'INFY.NS': 'infosys',
  // UK
  'AZN.L': 'astrazeneca',
  'SHEL.L': 'shell',
  'HSBA.L': 'hsbc',
  'BP.L': 'bp',
  'ULVR.L': 'unilever',
};

const FALLBACK_PALETTES = [
  'from-sky-500/20 to-indigo-500/20 text-sky-400 border-sky-500/35',
  'from-emerald-500/20 to-teal-500/20 text-emerald-400 border-emerald-500/35',
  'from-amber-500/20 to-orange-500/20 text-amber-400 border-amber-500/35',
  'from-violet-500/20 to-purple-500/20 text-violet-400 border-violet-500/35',
  'from-cyan-500/20 to-blue-500/20 text-cyan-400 border-cyan-500/35',
];

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  code,
  symbol,
  name,
  logoid,
  logoUrl,
  size = 'md',
}) => {
  const [sourceStage, setSourceStage] = useState<0 | 1 | 2>(0);
  const stocks = useAppStore((s) => s.stocks);
  const baseEgxStocks = useAppStore((s) => s.baseEgxStocks);
  const regionalStocksCache = useAppStore((s) => s.regionalStocksCache);

  const cleanCode = useMemo(
    () =>
      code
        .replace(/\.(EGX|INDX|FOREX|US|SR|DFM|ADX|ND|SS|SZ|HK|T|NS|BO|L)$/i, '')
        .toUpperCase(),
    [code],
  );

  const storeLogoId = useMemo(() => {
    if (logoid) return logoid;
    const upSym = symbol?.toUpperCase();

    const matchInActive = stocks.find(
      (s) =>
        (upSym && s.symbol.toUpperCase() === upSym) ||
        s.code.toUpperCase() === cleanCode,
    );
    if (matchInActive?.logoid) return matchInActive.logoid;

    const matchInBase = baseEgxStocks.find(
      (s) =>
        (upSym && s.symbol.toUpperCase() === upSym) ||
        s.code.toUpperCase() === cleanCode,
    );
    if (matchInBase?.logoid) return matchInBase.logoid;

    for (const regList of Object.values(regionalStocksCache)) {
      if (!regList) continue;
      const m = regList.find(
        (s) =>
          (upSym && s.symbol.toUpperCase() === upSym) ||
          s.code.toUpperCase() === cleanCode,
      );
      if (m?.logoid) return m.logoid;
    }

    for (const reg of Object.values(INTERNATIONAL_MARKETS)) {
      const m = reg.stocks.find(
        (s) =>
          (upSym && s.symbol.toUpperCase() === upSym) ||
          s.code.toUpperCase() === cleanCode,
      );
      if (m?.logoid) return m.logoid;
    }

    if (upSym && KNOWN_COMPANY_LOGOIDS[upSym]) return KNOWN_COMPANY_LOGOIDS[upSym];

    const byCodeKey = Object.keys(KNOWN_COMPANY_LOGOIDS).find((k) => k.startsWith(`${cleanCode}.`));
    return byCodeKey ? KNOWN_COMPANY_LOGOIDS[byCodeKey] : null;
  }, [logoid, stocks, baseEgxStocks, regionalStocksCache, symbol, cleanCode]);

  const candidateUrls = useMemo(() => {
    const urls: string[] = [];
    if (logoUrl) urls.push(logoUrl);
    if (storeLogoId) {
      if (!isStaticDeployment()) {
        urls.push(
          `/api/market/logo?id=${encodeURIComponent(storeLogoId)}&code=${encodeURIComponent(cleanCode)}`,
        );
      } else {
        urls.push(`https://s3-symbol-logo.tradingview.com/${storeLogoId}--big.svg`);
      }
    }
    return urls;
  }, [logoUrl, storeLogoId, cleanCode]);

  useEffect(() => {
    setSourceStage(0);
  }, [storeLogoId, logoUrl, cleanCode]);

  const currentSrc = candidateUrls[sourceStage] ?? null;

  const sizeClass =
    size === 'xs'
      ? 'w-5 h-5 text-[8px] rounded p-0.5'
      : size === 'sm'
        ? 'w-7 h-7 text-[10px] rounded-md p-1'
        : size === 'lg'
          ? 'w-12 h-12 text-xs rounded-lg p-1.5'
          : 'w-9 h-9 text-[11px] rounded-lg p-1';

  const paletteClass = useMemo(() => {
    let h = 0;
    for (let i = 0; i < cleanCode.length; i++) h += cleanCode.charCodeAt(i);
    return FALLBACK_PALETTES[h % FALLBACK_PALETTES.length];
  }, [cleanCode]);

  if (currentSrc) {
    return (
      <div
        className={`${sizeClass} border border-slate-200 dark:border-slate-700 bg-white overflow-hidden flex items-center justify-center shrink-0 shadow-xs`}
        title={name ?? cleanCode}
      >
        <img
          src={currentSrc}
          alt={`${cleanCode} logo`}
          loading="lazy"
          onError={() => {
            if (sourceStage + 1 < candidateUrls.length) {
              setSourceStage((sourceStage + 1) as 0 | 1 | 2);
            } else {
              setSourceStage(2);
            }
          }}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} border bg-gradient-to-br ${paletteClass} font-mono font-bold flex items-center justify-center shrink-0 select-none`}
      title={name ?? cleanCode}
    >
      {cleanCode.slice(0, 4)}
    </div>
  );
};
