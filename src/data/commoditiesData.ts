import type { CommodityAsset, CommodityBar } from '../shared/types.ts';
import { computeGoldKaratsFromSpot } from '../engines/goldPricing.ts';

function generateDeterministicCandles(
  basePrice: number,
  volatility: number,
  days = 45,
  trend = 0.002,
): CommodityBar[] {
  const bars: CommodityBar[] = [];
  const now = Date.now();
  const dayMs = 86400000;
  let current = basePrice * (1 - days * trend * 0.45);

  for (let i = days; i >= 0; i--) {
    const d = new Date(now - i * dayMs);
    const dateStr = d.toISOString().slice(0, 10);
    const stepDrift = (basePrice - current) / Math.max(1, i + 1);
    const wave = Math.sin(i * 0.72) * volatility * current;
    const open = Number(current.toFixed(3));
    const close = Number((i === 0 ? basePrice : Math.max(0.01, current + stepDrift + wave)).toFixed(3));
    const spread = Math.abs(Math.cos(i * 0.9)) * volatility * current * 0.65;
    const high = Number((Math.max(open, close) + spread).toFixed(3));
    const low = Number((Math.max(0.01, Math.min(open, close) - spread)).toFixed(3));
    const volume = Math.round(62000 + Math.abs(Math.sin(i * 1.1)) * 75000);

    bars.push({
      time: dateStr,
      open,
      high,
      low,
      close,
      volume,
    });
    current = close;
  }
  return bars;
}

const DEFAULT_SPOT_GOLD_USD = 3793.65;
const DEFAULT_SPOT_SILVER_USD = 44.2;
const DEFAULT_KARATS = computeGoldKaratsFromSpot({
  spotGoldUsdPerOz: DEFAULT_SPOT_GOLD_USD,
  usdEgpRate: 53.96,
  spotSilverUsdPerOz: DEFAULT_SPOT_SILVER_USD,
});

export const COMMODITIES_DATA: CommodityAsset[] = [
  // Primary 24K Bullion Benchmark First
  {
    id: 'gold-24k-eg',
    symbol: 'EG-GOLD-24K',
    name: 'Gold 24K (Primary Pure 999.9 Bullion)',
    nameAr: 'ذهب عيار 24 (المعيار الرئيسي النقي)',
    category: 'LOCAL_BULLION',
    priceUsd: DEFAULT_KARATS.gold24kUsdPerGram,
    change24hPct: -0.98,
    high24hUsd: Number((DEFAULT_KARATS.gold24kUsdPerGram * 1.008).toFixed(3)),
    low24hUsd: Number((DEFAULT_KARATS.gold24kUsdPerGram * 0.992).toFixed(3)),
    unit: 'Gram (g)',
    historyCandles: generateDeterministicCandles(DEFAULT_KARATS.gold24kUsdPerGram, 0.007, 45, 0.003),
  },
  {
    id: 'gold-spot',
    symbol: 'XAU/USD',
    name: 'Spot Gold (Troy Ounce)',
    nameAr: 'الذهب العالمي الفوري (أونصة)',
    category: 'PRECIOUS_METALS',
    priceUsd: DEFAULT_SPOT_GOLD_USD,
    change24hPct: -1.0,
    high24hUsd: 3842.95,
    low24hUsd: 3778.08,
    unit: 'Troy Ounce (oz)',
    historyCandles: generateDeterministicCandles(DEFAULT_SPOT_GOLD_USD, 0.007, 45, 0.003),
  },
  {
    id: 'gold-21k-eg',
    symbol: 'EG-GOLD-21K',
    name: 'Gold 21K (Standard Karat)',
    nameAr: 'ذهب عيار 21',
    category: 'LOCAL_BULLION',
    priceUsd: DEFAULT_KARATS.gold21kUsdPerGram,
    change24hPct: -0.98,
    high24hUsd: Number((DEFAULT_KARATS.gold21kUsdPerGram * 1.008).toFixed(3)),
    low24hUsd: Number((DEFAULT_KARATS.gold21kUsdPerGram * 0.992).toFixed(3)),
    unit: 'Gram (g)',
    historyCandles: generateDeterministicCandles(DEFAULT_KARATS.gold21kUsdPerGram, 0.007, 45, 0.003),
  },
  {
    id: 'gold-18k-eg',
    symbol: 'EG-GOLD-18K',
    name: 'Gold 18K',
    nameAr: 'ذهب عيار 18',
    category: 'LOCAL_BULLION',
    priceUsd: DEFAULT_KARATS.gold18kUsdPerGram,
    change24hPct: -0.98,
    high24hUsd: Number((DEFAULT_KARATS.gold18kUsdPerGram * 1.008).toFixed(3)),
    low24hUsd: Number((DEFAULT_KARATS.gold18kUsdPerGram * 0.992).toFixed(3)),
    unit: 'Gram (g)',
    historyCandles: generateDeterministicCandles(DEFAULT_KARATS.gold18kUsdPerGram, 0.007, 45, 0.003),
  },
  {
    id: 'gold-pound-eg',
    symbol: 'EG-GOLD-POUND',
    name: 'Egyptian Gold Pound (8g 21K)',
    nameAr: 'الجنيه الذهب (8 غرام عيار 21)',
    category: 'LOCAL_BULLION',
    priceUsd: DEFAULT_KARATS.goldPound21k8gUsd,
    change24hPct: -0.98,
    high24hUsd: Number((DEFAULT_KARATS.goldPound21k8gUsd * 1.008).toFixed(2)),
    low24hUsd: Number((DEFAULT_KARATS.goldPound21k8gUsd * 0.992).toFixed(2)),
    unit: 'Piece (8g 21k)',
    historyCandles: generateDeterministicCandles(DEFAULT_KARATS.goldPound21k8gUsd, 0.007, 45, 0.003),
  },
  {
    id: 'silver-spot',
    symbol: 'XAG/USD',
    name: 'Spot Silver',
    nameAr: 'الفضة العالمية الفورية',
    category: 'PRECIOUS_METALS',
    priceUsd: DEFAULT_SPOT_SILVER_USD,
    change24hPct: 0.85,
    high24hUsd: 44.85,
    low24hUsd: 43.4,
    unit: 'Troy Ounce (oz)',
    historyCandles: generateDeterministicCandles(DEFAULT_SPOT_SILVER_USD, 0.014, 45, 0.004),
  },
  {
    id: 'silver-925-eg',
    symbol: 'EG-SILVER-925',
    name: 'Silver 925 Bullion',
    nameAr: 'فضة عيار 925',
    category: 'LOCAL_BULLION',
    priceUsd: DEFAULT_KARATS.silver925UsdPerGram,
    change24hPct: 0.85,
    high24hUsd: Number((DEFAULT_KARATS.silver925UsdPerGram * 1.015).toFixed(3)),
    low24hUsd: Number((DEFAULT_KARATS.silver925UsdPerGram * 0.985).toFixed(3)),
    unit: 'Gram (g)',
    historyCandles: generateDeterministicCandles(DEFAULT_KARATS.silver925UsdPerGram, 0.014, 45, 0.004),
  },
  {
    id: 'platinum-spot',
    symbol: 'XPT/USD',
    name: 'Spot Platinum',
    nameAr: 'البلاتين الفوري',
    category: 'PRECIOUS_METALS',
    priceUsd: 1084.5,
    change24hPct: -0.35,
    high24hUsd: 1096.0,
    low24hUsd: 1072.2,
    unit: 'Troy Ounce (oz)',
    historyCandles: generateDeterministicCandles(1084.5, 0.012, 45, -0.001),
  },
  {
    id: 'palladium-spot',
    symbol: 'XPD/USD',
    name: 'Spot Palladium',
    nameAr: 'البلاديوم الفوري',
    category: 'PRECIOUS_METALS',
    priceUsd: 1120.0,
    change24hPct: 0.95,
    high24hUsd: 1134.5,
    low24hUsd: 1106.0,
    unit: 'Troy Ounce (oz)',
    historyCandles: generateDeterministicCandles(1120.0, 0.016, 45, 0.002),
  },
  {
    id: 'copper-spot',
    symbol: 'HG/USD',
    name: 'High Grade Copper',
    nameAr: 'النحاس عالي النقاوة',
    category: 'PRECIOUS_METALS',
    priceUsd: 4.52,
    change24hPct: 0.82,
    high24hUsd: 4.58,
    low24hUsd: 4.47,
    unit: 'Pound (lb)',
    historyCandles: generateDeterministicCandles(4.52, 0.012, 45, 0.002),
  },
  // Energy & Oils
  {
    id: 'brent-crude',
    symbol: 'BRENT/USD',
    name: 'Brent Crude Oil',
    nameAr: 'خام برنت القياسي',
    category: 'ENERGY_OILS',
    priceUsd: 73.4,
    change24hPct: 1.05,
    high24hUsd: 74.2,
    low24hUsd: 72.5,
    unit: 'Barrel (bbl)',
    historyCandles: generateDeterministicCandles(73.4, 0.015, 45, 0.001),
  },
  {
    id: 'wti-crude',
    symbol: 'WTI/USD',
    name: 'WTI Light Sweet Crude',
    nameAr: 'خام غرب تكساس الوسيط',
    category: 'ENERGY_OILS',
    priceUsd: 69.8,
    change24hPct: 0.98,
    high24hUsd: 70.5,
    low24hUsd: 68.9,
    unit: 'Barrel (bbl)',
    historyCandles: generateDeterministicCandles(69.8, 0.016, 45, 0.001),
  },
  {
    id: 'nat-gas',
    symbol: 'NG/USD',
    name: 'Henry Hub Natural Gas',
    nameAr: 'الغاز الطبيعي هنري هوب',
    category: 'ENERGY_OILS',
    priceUsd: 3.18,
    change24hPct: -1.15,
    high24hUsd: 3.26,
    low24hUsd: 3.12,
    unit: 'MMBtu',
    historyCandles: generateDeterministicCandles(3.18, 0.022, 45, -0.002),
  },
];
