import type { DisplayCurrency, MarketRegion } from '../shared/types.ts';

export const SUPPORTED_CURRENCIES: { code: DisplayCurrency | 'SAR' | 'AED' | 'EUR' | 'GBP' | 'JPY' | 'CNY' | 'INR' | 'HKD'; symbol: string; name: string; nameAr: string }[] = [
  { code: 'EGP', symbol: 'EGP', name: 'Egyptian Pound', nameAr: 'جنيه مصري' },
  { code: 'USD', symbol: '$', name: 'US Dollar', nameAr: 'دولار أمريكي' },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', nameAr: 'ريال سعودي' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', nameAr: 'درهم إماراتي' },
  { code: 'EUR', symbol: '€', name: 'Euro', nameAr: 'يورو' },
  { code: 'GBP', symbol: '£', name: 'British Pound', nameAr: 'جنيه إسترليني' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', nameAr: 'ين ياباني' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', nameAr: 'يوان صيني' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', nameAr: 'روبية هندية' },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', nameAr: 'دولار هونغ كونغ' },
];

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: { usdEgp: number; sarUsd: number; aedUsd: number; gbpUsd: number; jpyUsd: number; cnyUsd: number; inrUsd: number; hkdUsd: number } = {
    usdEgp: 54.07,
    sarUsd: 3.75,
    aedUsd: 3.67,
    gbpUsd: 0.77,
    jpyUsd: 160.68,
    cnyUsd: 7.24,
    inrUsd: 84.85,
    hkdUsd: 7.83,
  },
): { converted: number; symbol: string } {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return { converted: amount, symbol: to };

  // 1. Convert source to USD first
  let amountUsd = amount;
  if (from === 'EGP') {
    amountUsd = amount / rates.usdEgp;
  } else if (from === 'SAR') {
    amountUsd = amount / rates.sarUsd;
  } else if (from === 'AED') {
    amountUsd = amount / rates.aedUsd;
  } else if (from === 'GBP') {
    amountUsd = amount * rates.gbpUsd;
  } else if (from === 'JPY') {
    amountUsd = amount / rates.jpyUsd;
  } else if (from === 'CNY') {
    amountUsd = amount / rates.cnyUsd;
  } else if (from === 'INR') {
    amountUsd = amount / rates.inrUsd;
  } else if (from === 'HKD') {
    amountUsd = amount / rates.hkdUsd;
  } else if (from === 'GBX') {
    amountUsd = (amount / 100);
  }

  // 2. Convert USD to target currency
  let finalVal = amountUsd;
  if (to === 'EGP') {
    finalVal = amountUsd * rates.usdEgp;
  } else if (to === 'SAR') {
    finalVal = amountUsd * rates.sarUsd;
  } else if (to === 'AED') {
    finalVal = amountUsd * rates.aedUsd;
  } else if (to === 'GBP') {
    finalVal = amountUsd / rates.gbpUsd;
  } else if (to === 'JPY') {
    finalVal = amountUsd * rates.jpyUsd;
  } else if (to === 'CNY') {
    finalVal = amountUsd * rates.cnyUsd;
  } else if (to === 'INR') {
    finalVal = amountUsd * rates.inrUsd;
  } else if (to === 'HKD') {
    finalVal = amountUsd * rates.hkdUsd;
  } else if (to === 'GBX') {
    finalVal = amountUsd * 100;
  }

  const match = SUPPORTED_CURRENCIES.find((c) => c.code === to);
  return { converted: Number(finalVal.toFixed(4)), symbol: match?.symbol ?? to };
}
