import type { DisplayCurrency } from '../shared/types.ts';

export const FX_PER_USD: Record<string, number> = {
  USD: 1.0,
  EGP: 53.96,
  SAR: 3.75,
  AED: 3.6725,
  EUR: 0.92,
  GBP: 0.77,
  JPY: 160.68,
  CNY: 7.24,
  INR: 84.85,
  HKD: 7.83,
};

export function syncLiveFxRatesMap(fx?: Partial<{
  usdEgp: number;
  eurEgp: number;
  gbpEgp: number;
  sarEgp: number;
  aedEgp: number;
  sarUsd: number;
  aedUsd: number;
  cnyUsd: number;
  hkdUsd: number;
  jpyUsd: number;
  inrUsd: number;
  gbpUsd: number;
}> | null): void {
  if (!fx) return;
  if (typeof fx.usdEgp === 'number' && Number.isFinite(fx.usdEgp) && fx.usdEgp > 0) {
    FX_PER_USD.EGP = fx.usdEgp;
    if (typeof fx.eurEgp === 'number' && Number.isFinite(fx.eurEgp) && fx.eurEgp > 0) {
      FX_PER_USD.EUR = Number((fx.usdEgp / fx.eurEgp).toFixed(4));
    }
    if (typeof fx.gbpEgp === 'number' && Number.isFinite(fx.gbpEgp) && fx.gbpEgp > 0) {
      FX_PER_USD.GBP = Number((fx.usdEgp / fx.gbpEgp).toFixed(4));
    }
    if (typeof fx.sarEgp === 'number' && Number.isFinite(fx.sarEgp) && fx.sarEgp > 0 && !fx.sarUsd) {
      FX_PER_USD.SAR = Number((fx.usdEgp / fx.sarEgp).toFixed(4));
    }
    if (typeof fx.aedEgp === 'number' && Number.isFinite(fx.aedEgp) && fx.aedEgp > 0 && !fx.aedUsd) {
      FX_PER_USD.AED = Number((fx.usdEgp / fx.aedEgp).toFixed(4));
    }
  }
  if (typeof fx.sarUsd === 'number' && Number.isFinite(fx.sarUsd) && fx.sarUsd > 0) FX_PER_USD.SAR = fx.sarUsd;
  if (typeof fx.aedUsd === 'number' && Number.isFinite(fx.aedUsd) && fx.aedUsd > 0) FX_PER_USD.AED = fx.aedUsd;
  if (typeof fx.cnyUsd === 'number' && Number.isFinite(fx.cnyUsd) && fx.cnyUsd > 0) FX_PER_USD.CNY = fx.cnyUsd;
  if (typeof fx.hkdUsd === 'number' && Number.isFinite(fx.hkdUsd) && fx.hkdUsd > 0) FX_PER_USD.HKD = fx.hkdUsd;
  if (typeof fx.jpyUsd === 'number' && Number.isFinite(fx.jpyUsd) && fx.jpyUsd > 0) FX_PER_USD.JPY = fx.jpyUsd;
  if (typeof fx.inrUsd === 'number' && Number.isFinite(fx.inrUsd) && fx.inrUsd > 0) FX_PER_USD.INR = fx.inrUsd;
  if (typeof fx.gbpUsd === 'number' && Number.isFinite(fx.gbpUsd) && fx.gbpUsd > 0) FX_PER_USD.GBP = fx.gbpUsd;
}

export function convertCurrency(
  amountInEgp: number,
  currency: DisplayCurrency = 'EGP',
  usdEgpRate = FX_PER_USD.EGP,
): number {
  if (currency === 'EGP') return amountInEgp;
  return convertBetweenCurrencies(amountInEgp, 'EGP', currency, usdEgpRate);
}

export function convertBetweenCurrencies(
  amount: number,
  fromCurrency: string,
  toCurrency: DisplayCurrency | string,
  usdEgpRate = FX_PER_USD.EGP,
): number {
  const from = (fromCurrency || 'EGP').toUpperCase();
  const to = (toCurrency || 'EGP').toUpperCase();
  if (from === to) return amount;
  const fromPerUsd = from === 'EGP' ? usdEgpRate : FX_PER_USD[from] ?? 1.0;
  const toPerUsd = to === 'EGP' ? usdEgpRate : FX_PER_USD[to] ?? 1.0;
  if (fromPerUsd <= 0) return amount;
  return (amount / fromPerUsd) * toPerUsd;
}

export function formatPrice(
  val: number | null | undefined,
  currency: DisplayCurrency = 'EGP',
  usdEgpRate = 54.07,
  alreadyConverted = false,
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const v = alreadyConverted ? val : convertCurrency(val, currency, usdEgpRate);
  return v.toLocaleString('en-US', {
    minimumFractionDigits: v < 10 ? 3 : 2,
    maximumFractionDigits: v < 10 ? 3 : 2,
  });
}

export function formatRegionalPrice(
  val: number | null | undefined,
  nativeCurrency = 'EGP',
  displayCurrency: DisplayCurrency = 'EGP',
  usdEgpRate = 54.07,
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const nat = (nativeCurrency || 'EGP').toUpperCase();
  const target = (displayCurrency || 'EGP').toUpperCase();
  const v = convertBetweenCurrencies(val, nat, target, usdEgpRate);
  const formatted = v.toLocaleString('en-US', {
    minimumFractionDigits: v < 10 ? 2 : 2,
    maximumFractionDigits: v < 10 ? 3 : 2,
  });
  return `${formatted} ${target}`;
}

export function formatCompactNumber(
  val: number | null | undefined,
  currency?: DisplayCurrency,
  usdEgpRate = 54.07,
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const v = currency && currency !== 'EGP' ? convertCurrency(val, currency, usdEgpRate) : val;
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${abs.toFixed(0)}`;
}

export function formatRegionalCompact(
  val: number | null | undefined,
  nativeCurrency = 'EGP',
  displayCurrency: DisplayCurrency = 'EGP',
  usdEgpRate = 54.07,
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const nat = (nativeCurrency || 'EGP').toUpperCase();
  const target = (displayCurrency || 'EGP').toUpperCase();
  const v = convertBetweenCurrencies(val, nat, target, usdEgpRate);
  return `${formatCompactNumber(v)} ${target}`;
}

export function formatSignedPct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${val.toFixed(2)}%`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
