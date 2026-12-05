import type { DisplayCurrency } from '../shared/types.ts';

export const FX_PER_USD: Record<string, number> = {
  USD: 1.0,
  EGP: 54.07,
  SAR: 3.75,
  AED: 3.6725,
  CNY: 7.24,
  HKD: 7.78,
  INR: 84.85,
  EUR: 0.92,
};

export function convertCurrency(
  amountInEgp: number,
  currency: DisplayCurrency,
  usdEgpRate: number,
): number {
  if (currency === 'USD' && usdEgpRate > 0) {
    return amountInEgp / usdEgpRate;
  }
  return amountInEgp;
}

export function convertBetweenCurrencies(
  amount: number,
  fromCurrency: string,
  toCurrency: DisplayCurrency | string,
  usdEgpRate = 54.07,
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
  // For EGX stocks, honor EGP/USD toggle; for non-EGX regional stocks (SAR, AED, CNY, INR, HKD, USD),
  // convert to USD when displayCurrency === 'USD', or show native exchange currency if EGP isn't requested explicitly
  const target = nat === 'EGP' ? displayCurrency : displayCurrency === 'USD' ? 'USD' : nat;
  const v = convertBetweenCurrencies(val, nat, target, usdEgpRate);
  const formatted = v.toLocaleString('en-US', {
    minimumFractionDigits: v < 10 ? 2 : 2,
    maximumFractionDigits: v < 10 ? 3 : 2,
  });
  return nat === 'EGP' ? formatted : `${formatted} ${target}`;
}

export function formatCompactNumber(
  val: number | null | undefined,
  currency?: DisplayCurrency,
  usdEgpRate = 54.07,
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const v = currency === 'USD' && usdEgpRate > 0 ? val / usdEgpRate : val;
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
  const target = nat === 'EGP' ? displayCurrency : displayCurrency === 'USD' ? 'USD' : nat;
  const v = convertBetweenCurrencies(val, nat, target, usdEgpRate);
  return `${formatCompactNumber(v)} ${nat === 'EGP' ? displayCurrency : target}`;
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
