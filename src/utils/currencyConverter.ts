import type { DisplayCurrency } from '../shared/types.ts';
import { convertBetweenCurrencies, FX_PER_USD } from './formatters.ts';

export const SUPPORTED_CURRENCIES: {
  code: DisplayCurrency;
  symbol: string;
  name: string;
  nameAr: string;
}[] = [
  { code: 'EGP', symbol: 'EGP', name: 'Egyptian Pound', nameAr: 'الجنيه المصري' },
  { code: 'USD', symbol: '$', name: 'US Dollar', nameAr: 'الدولار الأمريكي' },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', nameAr: 'الريال السعودي' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', nameAr: 'الدرهم الإماراتي' },
  { code: 'EUR', symbol: '€', name: 'Euro', nameAr: 'اليورو الأوروبي' },
  { code: 'GBP', symbol: '£', name: 'British Pound', nameAr: 'الجنيه الإسترليني' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', nameAr: 'الين الياباني' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', nameAr: 'اليوان الصيني' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', nameAr: 'الروبية الهندية' },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', nameAr: 'دولار هونغ كونغ' },
];

export const DISPLAY_CURRENCY_CODES: DisplayCurrency[] = SUPPORTED_CURRENCIES.map((c) => c.code);

export function isDisplayCurrency(value: unknown): value is DisplayCurrency {
  return typeof value === 'string' && DISPLAY_CURRENCY_CODES.includes(value as DisplayCurrency);
}

export function normalizeDisplayCurrency(value: unknown, fallback: DisplayCurrency = 'EGP'): DisplayCurrency {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase();
    if (isDisplayCurrency(upper)) return upper;
  }
  return fallback;
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Partial<{
    usdEgp: number;
    sarUsd: number;
    aedUsd: number;
    eurUsd: number;
    gbpUsd: number;
    jpyUsd: number;
    cnyUsd: number;
    inrUsd: number;
    hkdUsd: number;
  }> = {},
): { converted: number; symbol: string } {
  const from = (fromCurrency || 'EGP').toUpperCase();
  const to = (toCurrency || 'EGP').toUpperCase();
  const usdEgp = rates.usdEgp && rates.usdEgp > 0 ? rates.usdEgp : FX_PER_USD.EGP;
  const perUsd: Record<string, number> = {
    USD: 1,
    EGP: usdEgp,
    SAR: rates.sarUsd && rates.sarUsd > 0 ? rates.sarUsd : FX_PER_USD.SAR,
    AED: rates.aedUsd && rates.aedUsd > 0 ? rates.aedUsd : FX_PER_USD.AED,
    EUR: rates.eurUsd && rates.eurUsd > 0 ? rates.eurUsd : FX_PER_USD.EUR,
    GBP: rates.gbpUsd && rates.gbpUsd > 0 ? rates.gbpUsd : FX_PER_USD.GBP,
    JPY: rates.jpyUsd && rates.jpyUsd > 0 ? rates.jpyUsd : FX_PER_USD.JPY,
    CNY: rates.cnyUsd && rates.cnyUsd > 0 ? rates.cnyUsd : FX_PER_USD.CNY,
    INR: rates.inrUsd && rates.inrUsd > 0 ? rates.inrUsd : FX_PER_USD.INR,
    HKD: rates.hkdUsd && rates.hkdUsd > 0 ? rates.hkdUsd : FX_PER_USD.HKD,
  };

  if (from === to) {
    const match = SUPPORTED_CURRENCIES.find((c) => c.code === to);
    return { converted: amount, symbol: match?.symbol ?? to };
  }

  let amountUsd = amount;
  if (from === 'GBX') {
    amountUsd = (amount / 100) / perUsd.GBP;
  } else if (perUsd[from] && perUsd[from] > 0) {
    amountUsd = amount / perUsd[from];
  } else {
    amountUsd = convertBetweenCurrencies(amount, from, 'USD', usdEgp);
  }

  let finalVal = amountUsd;
  if (to === 'GBX') {
    finalVal = amountUsd * perUsd.GBP * 100;
  } else if (perUsd[to]) {
    finalVal = amountUsd * perUsd[to];
  } else {
    finalVal = convertBetweenCurrencies(amountUsd, 'USD', to, usdEgp);
  }

  const match = SUPPORTED_CURRENCIES.find((c) => c.code === to);
  return { converted: Number(finalVal.toFixed(4)), symbol: match?.symbol ?? to };
}
