import type { CommodityAsset, CommodityBar } from '../shared/types.ts';

function generateCandles(
  basePrice: number,
  volatility: number,
  days = 30,
  trend = 0.002,
): CommodityBar[] {
  const bars: CommodityBar[] = [];
  const now = Date.now();
  const dayMs = 86400000;
  let current = basePrice * (1 - days * trend * 0.5);

  for (let i = days; i >= 0; i--) {
    const d = new Date(now - i * dayMs);
    const dateStr = d.toISOString().slice(0, 10);
    const dayDelta = (Math.sin(i * 0.8) + (Math.random() - 0.48)) * volatility * current;
    const open = Number((current).toFixed(2));
    const close = Number((current + dayDelta).toFixed(2));
    const high = Number((Math.max(open, close) + Math.random() * volatility * current * 0.6).toFixed(2));
    const low = Number((Math.min(open, close) - Math.random() * volatility * current * 0.6).toFixed(2));
    const volume = Math.round(50000 + Math.random() * 80000);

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

export const COMMODITIES_DATA: CommodityAsset[] = [
  // Precious Metals
  {
    id: 'gold-spot',
    symbol: 'XAU/USD',
    name: 'Spot Gold',
    nameAr: 'الذهب العالمي الفوري',
    category: 'PRECIOUS_METALS',
    priceUsd: 2685.40,
    change24hPct: 0.68,
    high24hUsd: 2694.10,
    low24hUsd: 2668.50,
    unit: 'Troy Ounce (oz)',
    historyCandles: generateCandles(2685.40, 0.008, 45, 0.003),
  },
  {
    id: 'silver-spot',
    symbol: 'XAG/USD',
    name: 'Spot Silver',
    nameAr: 'الفضة العالمية الفورية',
    category: 'PRECIOUS_METALS',
    priceUsd: 31.85,
    change24hPct: 1.42,
    high24hUsd: 32.15,
    low24hUsd: 31.30,
    unit: 'Troy Ounce (oz)',
    historyCandles: generateCandles(31.85, 0.015, 45, 0.004),
  },
  {
    id: 'platinum-spot',
    symbol: 'XPT/USD',
    name: 'Spot Platinum',
    nameAr: 'البلاتين الفوري',
    category: 'PRECIOUS_METALS',
    priceUsd: 948.50,
    change24hPct: -0.35,
    high24hUsd: 956.00,
    low24hUsd: 942.20,
    unit: 'Troy Ounce (oz)',
    historyCandles: generateCandles(948.50, 0.012, 45, -0.001),
  },
  {
    id: 'palladium-spot',
    symbol: 'XPD/USD',
    name: 'Spot Palladium',
    nameAr: 'البلاديوم الفوري',
    category: 'PRECIOUS_METALS',
    priceUsd: 982.00,
    change24hPct: 0.95,
    high24hUsd: 994.50,
    low24hUsd: 971.00,
    unit: 'Troy Ounce (oz)',
    historyCandles: generateCandles(982.00, 0.018, 45, 0.002),
  },
  {
    id: 'copper-spot',
    symbol: 'HG/USD',
    name: 'High Grade Copper',
    nameAr: 'النحاس عالي النقاوة',
    category: 'PRECIOUS_METALS',
    priceUsd: 4.18,
    change24hPct: 0.82,
    high24hUsd: 4.23,
    low24hUsd: 4.14,
    unit: 'Pound (lb)',
    historyCandles: generateCandles(4.18, 0.014, 45, 0.002),
  },

  // Energy & Oils
  {
    id: 'brent-crude',
    symbol: 'BRENT/USD',
    name: 'Brent Crude Oil',
    nameAr: 'خام برنت القياسي',
    category: 'ENERGY_OILS',
    priceUsd: 72.60,
    change24hPct: 1.15,
    high24hUsd: 73.40,
    low24hUsd: 71.80,
    unit: 'Barrel (bbl)',
    historyCandles: generateCandles(72.60, 0.016, 45, 0.001),
  },
  {
    id: 'wti-crude',
    symbol: 'WTI/USD',
    name: 'WTI Light Sweet Crude',
    nameAr: 'خام غرب تكساس الوسيط',
    category: 'ENERGY_OILS',
    priceUsd: 68.80,
    change24hPct: 0.98,
    high24hUsd: 69.50,
    low24hUsd: 68.10,
    unit: 'Barrel (bbl)',
    historyCandles: generateCandles(68.80, 0.017, 45, 0.001),
  },
  {
    id: 'natural-gas',
    symbol: 'NG/USD',
    name: 'Henry Hub Natural Gas',
    nameAr: 'الغاز الطبيعي هنري هوب',
    category: 'ENERGY_OILS',
    priceUsd: 3.12,
    change24hPct: -1.26,
    high24hUsd: 3.22,
    low24hUsd: 3.08,
    unit: 'MMBtu',
    historyCandles: generateCandles(3.12, 0.025, 45, -0.002),
  },

  // Egypt Local Bullion & Karats
  {
    id: 'gold-24k-eg',
    symbol: 'EG-GOLD-24K',
    name: 'Gold 24K (Pure Bullion)',
    nameAr: 'ذهب عيار 24 (سبائك نقية)',
    category: 'LOCAL_BULLION',
    priceUsd: 87.20,
    change24hPct: 0.72,
    high24hUsd: 87.80,
    low24hUsd: 86.60,
    unit: 'Gram (g)',
    historyCandles: generateCandles(87.20, 0.008, 45, 0.003),
  },
  {
    id: 'gold-21k-eg',
    symbol: 'EG-GOLD-21K',
    name: 'Gold 21K (Egypt Benchmark)',
    nameAr: 'ذهب عيار 21 (المعيار المصري)',
    category: 'LOCAL_BULLION',
    priceUsd: 76.30,
    change24hPct: 0.72,
    high24hUsd: 76.80,
    low24hUsd: 75.80,
    unit: 'Gram (g)',
    historyCandles: generateCandles(76.30, 0.008, 45, 0.003),
  },
  {
    id: 'gold-18k-eg',
    symbol: 'EG-GOLD-18K',
    name: 'Gold 18K',
    nameAr: 'ذهب عيار 18',
    category: 'LOCAL_BULLION',
    priceUsd: 65.40,
    change24hPct: 0.72,
    high24hUsd: 65.90,
    low24hUsd: 64.90,
    unit: 'Gram (g)',
    historyCandles: generateCandles(65.40, 0.008, 45, 0.003),
  },
  {
    id: 'gold-pound-eg',
    symbol: 'EG-GOLD-POUND',
    name: 'Egyptian Gold Pound',
    nameAr: 'الجنيه الذهب (8 غرام عيار 21)',
    category: 'LOCAL_BULLION',
    priceUsd: 615.80,
    change24hPct: 0.75,
    high24hUsd: 620.00,
    low24hUsd: 610.50,
    unit: 'Piece (8g 21k)',
    historyCandles: generateCandles(615.80, 0.008, 45, 0.003),
  },
  {
    id: 'silver-925-eg',
    symbol: 'EG-SILVER-925',
    name: 'Silver 925 Egyptian Bullion',
    nameAr: 'فضة عيار 925 مصرية',
    category: 'LOCAL_BULLION',
    priceUsd: 0.98,
    change24hPct: 1.40,
    high24hUsd: 1.01,
    low24hUsd: 0.96,
    unit: 'Gram (g)',
    historyCandles: generateCandles(0.98, 0.015, 45, 0.004),
  },
];
