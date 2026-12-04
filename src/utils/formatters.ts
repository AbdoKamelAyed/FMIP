import type { DisplayCurrency } from '../shared/types.ts';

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

export function formatCompactNumber(
  val: number | null | undefined,
  currency?: DisplayCurrency,
  usdEgpRate = 54.07,
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const v = currency === 'USD' && usdEgpRate > 0 ? val / usdEgpRate : val;
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${abs.toFixed(0)}`;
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
