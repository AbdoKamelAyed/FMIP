import type { DisplayCurrency } from '../shared/types.ts';

export const FX_PER_USD: Record<string, number> = {
  USD: 1.0,
  EGP: 54.07,
  SAR: 3.75,
  AED: 3.6725,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 154.5,
  CNY: 7.24,
  INR: 84.85,
  HKD: 7.78,
};

export function convertCurrency(
  amountInEgp: number,
  currency: DisplayCurrency = 'EGP',
  usdEgpRate = 54.07,
): number {
  if (currency === 'EGP') return amountInEgp;
  return convertBetweenCurrencies(amountInEgp, 'EGP', currency, usdEgpRate);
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
