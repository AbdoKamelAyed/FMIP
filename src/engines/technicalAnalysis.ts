import type {
  NormalizedBar,
  PriceStructureLevels,
  TechnicalIndicatorPoint,
} from '../shared/types.ts';

export function computeSMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) {
      sum -= values[i - period];
    }
    if (i >= period - 1) {
      out[i] = sum / period;
    }
  }
  return out;
}

export function computeEMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  const k = 2 / (period + 1);
  let seedSum = 0;
  for (let i = 0; i < period; i++) {
    seedSum += values[i];
  }
  let ema = seedSum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function computeWMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  const denom = (period * (period + 1)) / 2;
  for (let i = period - 1; i < values.length; i++) {
    let weightedSum = 0;
    for (let j = 0; j < period; j++) {
      weightedSum += values[i - period + 1 + j] * (j + 1);
    }
    out[i] = weightedSum / denom;
  }
  return out;
}

export function computeMACD(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): {
  macd: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
} {
  const fastEma = computeEMA(closes, fast);
  const slowEma = computeEMA(closes, slow);
  const macd: (number | null)[] = closes.map((_, i) =>
    fastEma[i] !== null && slowEma[i] !== null
      ? (fastEma[i] as number) - (slowEma[i] as number)
      : null,
  );
  const validStart = macd.findIndex((v) => v !== null);
  const signal: (number | null)[] = new Array(closes.length).fill(null);
  const histogram: (number | null)[] = new Array(closes.length).fill(null);

  if (validStart !== -1) {
    const validSlice = macd.slice(validStart) as number[];
    const sigSlice = computeEMA(validSlice, signalPeriod);
    for (let i = 0; i < sigSlice.length; i++) {
      const idx = validStart + i;
      signal[idx] = sigSlice[i];
      if (sigSlice[i] !== null && macd[idx] !== null) {
        histogram[idx] = (macd[idx] as number) - (sigSlice[i] as number);
      }
    }
  }

  return { macd, signal, histogram };
}

export function computeRSI(closes: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function computeATR(bars: NormalizedBar[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(bars.length).fill(null);
  if (bars.length <= period) return out;
  const tr: number[] = bars.map((b, i) => {
    if (i === 0) return b.high - b.low;
    const prevClose = bars[i - 1].close;
    return Math.max(
      b.high - b.low,
      Math.abs(b.high - prevClose),
      Math.abs(b.low - prevClose),
    );
  });

  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr[i];
  let atr = sum / period;
  out[period] = atr;
  for (let i = period + 1; i < bars.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  return out;
}

export function computeBollingerBands(
  closes: number[],
  period = 20,
  mult = 2,
): {
  upper: (number | null)[];
  middle: (number | null)[];
  lower: (number | null)[];
} {
  const middle = computeSMA(closes, period);
  const upper: (number | null)[] = new Array(closes.length).fill(null);
  const lower: (number | null)[] = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i++) {
    const m = middle[i] as number;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = closes[j] - m;
      sq += d * d;
    }
    const sd = Math.sqrt(sq / period);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { upper, middle, lower };
}

export function computeStochastic(
  bars: NormalizedBar[],
  kPeriod = 14,
  dPeriod = 3,
): { k: (number | null)[]; d: (number | null)[] } {
  const k: (number | null)[] = new Array(bars.length).fill(null);
  for (let i = kPeriod - 1; i < bars.length; i++) {
    let highest = -Infinity;
    let lowest = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (bars[j].high > highest) highest = bars[j].high;
      if (bars[j].low < lowest) lowest = bars[j].low;
    }
    const span = highest - lowest;
    k[i] = span === 0 ? 50 : ((bars[i].close - lowest) / span) * 100;
  }

  const d: (number | null)[] = new Array(bars.length).fill(null);
  const validStart = k.findIndex((v) => v !== null);
  if (validStart !== -1) {
    const smaD = computeSMA(k.slice(validStart) as number[], dPeriod);
    for (let i = 0; i < smaD.length; i++) {
      d[validStart + i] = smaD[i];
    }
  }
  return { k, d };
}

export function computeCCI(bars: NormalizedBar[], period = 20): (number | null)[] {
  const out: (number | null)[] = new Array(bars.length).fill(null);
  const tp = bars.map((b) => (b.high + b.low + b.close) / 3);
  const smaTp = computeSMA(tp, period);
  for (let i = period - 1; i < bars.length; i++) {
    const m = smaTp[i] as number;
    let devSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      devSum += Math.abs(tp[j] - m);
    }
    const meanDev = devSum / period;
    out[i] = meanDev === 0 ? 0 : (tp[i] - m) / (0.015 * meanDev);
  }
  return out;
}

export function computeWilliamsR(bars: NormalizedBar[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(bars.length).fill(null);
  for (let i = period - 1; i < bars.length; i++) {
    let highest = -Infinity;
    let lowest = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (bars[j].high > highest) highest = bars[j].high;
      if (bars[j].low < lowest) lowest = bars[j].low;
    }
    const span = highest - lowest;
    out[i] = span === 0 ? -50 : ((highest - bars[i].close) / span) * -100;
  }
  return out;
}

export function computeADX(
  bars: NormalizedBar[],
  period = 14,
): {
  adx: (number | null)[];
  plusDi: (number | null)[];
  minusDi: (number | null)[];
} {
  const n = bars.length;
  const adx: (number | null)[] = new Array(n).fill(null);
  const plusDi: (number | null)[] = new Array(n).fill(null);
  const minusDi: (number | null)[] = new Array(n).fill(null);
  if (n <= period * 2) return { adx, plusDi, minusDi };

  const tr: number[] = new Array(n).fill(0);
  const plusDm: number[] = new Array(n).fill(0);
  const minusDm: number[] = new Array(n).fill(0);

  for (let i = 1; i < n; i++) {
    const upMove = bars[i].high - bars[i - 1].high;
    const downMove = bars[i - 1].low - bars[i].low;
    plusDm[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDm[i] = downMove > upMove && downMove > 0 ? downMove : 0;
    tr[i] = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close),
    );
  }

  let smoothTr = 0;
  let smoothPlus = 0;
  let smoothMinus = 0;
  for (let i = 1; i <= period; i++) {
    smoothTr += tr[i];
    smoothPlus += plusDm[i];
    smoothMinus += minusDm[i];
  }

  const dx: (number | null)[] = new Array(n).fill(null);
  for (let i = period; i < n; i++) {
    if (i > period) {
      smoothTr = smoothTr - smoothTr / period + tr[i];
      smoothPlus = smoothPlus - smoothPlus / period + plusDm[i];
      smoothMinus = smoothMinus - smoothMinus / period + minusDm[i];
    }
    const pdi = smoothTr === 0 ? 0 : (100 * smoothPlus) / smoothTr;
    const mdi = smoothTr === 0 ? 0 : (100 * smoothMinus) / smoothTr;
    plusDi[i] = pdi;
    minusDi[i] = mdi;
    const sumDi = pdi + mdi;
    dx[i] = sumDi === 0 ? 0 : (100 * Math.abs(pdi - mdi)) / sumDi;
  }

  const firstAdxIdx = period * 2 - 1;
  if (firstAdxIdx < n) {
    let dxSum = 0;
    for (let i = period; i <= firstAdxIdx; i++) {
      dxSum += dx[i] ?? 0;
    }
    let curAdx = dxSum / period;
    adx[firstAdxIdx] = curAdx;
    for (let i = firstAdxIdx + 1; i < n; i++) {
      curAdx = (curAdx * (period - 1) + (dx[i] ?? 0)) / period;
      adx[i] = curAdx;
    }
  }

  return { adx, plusDi, minusDi };
}

export function computeOBV(bars: NormalizedBar[]): number[] {
  const out: number[] = new Array(bars.length).fill(0);
  for (let i = 1; i < bars.length; i++) {
    if (bars[i].close > bars[i - 1].close) out[i] = out[i - 1] + bars[i].volume;
    else if (bars[i].close < bars[i - 1].close) out[i] = out[i - 1] - bars[i].volume;
    else out[i] = out[i - 1];
  }
  return out;
}

export function computeMFI(bars: NormalizedBar[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(bars.length).fill(null);
  if (bars.length <= period) return out;
  const tp = bars.map((b) => (b.high + b.low + b.close) / 3);
  const posFlow: number[] = new Array(bars.length).fill(0);
  const negFlow: number[] = new Array(bars.length).fill(0);
  for (let i = 1; i < bars.length; i++) {
    const raw = tp[i] * bars[i].volume;
    if (tp[i] > tp[i - 1]) posFlow[i] = raw;
    else if (tp[i] < tp[i - 1]) negFlow[i] = raw;
  }
  for (let i = period; i < bars.length; i++) {
    let pSum = 0;
    let nSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      pSum += posFlow[j];
      nSum += negFlow[j];
    }
    if (nSum === 0) out[i] = pSum === 0 ? 50 : 100;
    else {
      const ratio = pSum / nSum;
      out[i] = 100 - 100 / (1 + ratio);
    }
  }
  return out;
}

export function computeVWAP(bars: NormalizedBar[]): (number | null)[] {
  let cumPV = 0;
  let cumV = 0;
  return bars.map((b) => {
    const tp = (b.high + b.low + b.close) / 3;
    cumPV += tp * b.volume;
    cumV += b.volume;
    return cumV > 0 ? cumPV / cumV : tp;
  });
}

export function computeADLine(bars: NormalizedBar[]): number[] {
  const out: number[] = new Array(bars.length).fill(0);
  let ad = 0;
  for (let i = 0; i < bars.length; i++) {
    const range = bars[i].high - bars[i].low;
    const mfm =
      range === 0
        ? 0
        : (bars[i].close - bars[i].low - (bars[i].high - bars[i].close)) / range;
    ad += mfm * bars[i].volume;
    out[i] = ad;
  }
  return out;
}

export function computeFullIndicators(bars: NormalizedBar[]): TechnicalIndicatorPoint[] {
  const closes = bars.map((b) => b.close);
  const vols = bars.map((b) => b.volume);

  const sma20 = computeSMA(closes, 20);
  const sma50 = computeSMA(closes, 50);
  const ema12 = computeEMA(closes, 12);
  const ema20 = computeEMA(closes, 20);
  const ema26 = computeEMA(closes, 26);
  const ema50 = computeEMA(closes, 50);
  const ema200 = computeEMA(closes, 200);
  const wma20 = computeWMA(closes, 20);
  const { macd, signal: macdSignal, histogram: macdHist } = computeMACD(closes);
  const rsi14 = computeRSI(closes, 14);
  const { k: stochK, d: stochD } = computeStochastic(bars, 14, 3);
  const cci20 = computeCCI(bars, 20);
  const williamsR14 = computeWilliamsR(bars, 14);
  const atr14 = computeATR(bars, 14);
  const bb = computeBollingerBands(closes, 20, 2);
  const { adx: adx14, plusDi: plusDi14, minusDi: minusDi14 } = computeADX(bars, 14);
  const obv = computeOBV(bars);
  const vwap = computeVWAP(bars);
  const mfi14 = computeMFI(bars, 14);
  const adLine = computeADLine(bars);
  const volEma5 = computeEMA(vols, 5);
  const volEma20 = computeEMA(vols, 20);

  // SuperTrend (period=10, multiplier=3 using ATR14 approximation or ATR10)
  const atr10 = computeATR(bars, 10);
  const supertrend: (number | null)[] = new Array(bars.length).fill(null);
  const supertrendDir: (1 | -1 | null)[] = new Array(bars.length).fill(null);
  let prevFinalUpper = 0;
  let prevFinalLower = 0;
  let prevDir: 1 | -1 = 1;
  for (let i = 0; i < bars.length; i++) {
    const a = atr10[i];
    if (a === null) continue;
    const hl2 = (bars[i].high + bars[i].low) / 2;
    const basicUpper = hl2 + 3 * a;
    const basicLower = hl2 - 3 * a;
    const finalUpper =
      i === 0 || supertrend[i - 1] === null
        ? basicUpper
        : basicUpper < prevFinalUpper || bars[i - 1].close > prevFinalUpper
          ? basicUpper
          : prevFinalUpper;
    const finalLower =
      i === 0 || supertrend[i - 1] === null
        ? basicLower
        : basicLower > prevFinalLower || bars[i - 1].close < prevFinalLower
          ? basicLower
          : prevFinalLower;
    let dir: 1 | -1 = prevDir;
    if (bars[i].close > finalUpper) dir = 1;
    else if (bars[i].close < finalLower) dir = -1;
    supertrendDir[i] = dir;
    supertrend[i] = dir === 1 ? finalLower : finalUpper;
    prevFinalUpper = finalUpper;
    prevFinalLower = finalLower;
    prevDir = dir;
  }

  // Parabolic SAR (step 0.02, max 0.2)
  const psar: (number | null)[] = new Array(bars.length).fill(null);
  if (bars.length > 2) {
    let bull = bars[1].close >= bars[0].close;
    let sar = bull ? bars[0].low : bars[0].high;
    let ep = bull ? bars[1].high : bars[1].low;
    let af = 0.02;
    psar[0] = sar;
    for (let i = 1; i < bars.length; i++) {
      sar = sar + af * (ep - sar);
      if (bull) {
        sar = Math.min(sar, bars[i - 1].low, i >= 2 ? bars[i - 2].low : bars[i - 1].low);
        if (bars[i].low < sar) {
          bull = false;
          sar = ep;
          ep = bars[i].low;
          af = 0.02;
        } else if (bars[i].high > ep) {
          ep = bars[i].high;
          af = Math.min(0.2, af + 0.02);
        }
      } else {
        sar = Math.max(sar, bars[i - 1].high, i >= 2 ? bars[i - 2].high : bars[i - 1].high);
        if (bars[i].high > sar) {
          bull = true;
          sar = ep;
          ep = bars[i].high;
          af = 0.02;
        } else if (bars[i].low < ep) {
          ep = bars[i].low;
          af = Math.min(0.2, af + 0.02);
        }
      }
      psar[i] = sar;
    }
  }

  // Stochastic RSI (14-period RSI over 14-period window)
  const stochRsiK: (number | null)[] = new Array(bars.length).fill(null);
  for (let i = 27; i < bars.length; i++) {
    let minRsi = Infinity;
    let maxRsi = -Infinity;
    let valid = true;
    for (let j = i - 13; j <= i; j++) {
      const rv = rsi14[j];
      if (rv === null) {
        valid = false;
        break;
      }
      if (rv < minRsi) minRsi = rv;
      if (rv > maxRsi) maxRsi = rv;
    }
    if (valid && rsi14[i] !== null) {
      const span = maxRsi - minRsi;
      stochRsiK[i] = span === 0 ? 50 : ((rsi14[i]! - minRsi) / span) * 100;
    }
  }

  return bars.map((b, i) => {
    const roc12 = i >= 12 && closes[i - 12] !== 0
      ? ((closes[i] - closes[i - 12]) / closes[i - 12]) * 100
      : null;
    const momentum10 = i >= 10 ? closes[i] - closes[i - 10] : null;

    let histVol20: number | null = null;
    if (i >= 20) {
      const rets: number[] = [];
      for (let j = i - 19; j <= i; j++) {
        if (closes[j - 1] > 0 && closes[j] > 0) {
          rets.push(Math.log(closes[j] / closes[j - 1]));
        }
      }
      if (rets.length > 1) {
        const mean = rets.reduce((a, x) => a + x, 0) / rets.length;
        const varr = rets.reduce((a, x) => a + (x - mean) ** 2, 0) / (rets.length - 1);
        histVol20 = Math.sqrt(varr) * Math.sqrt(252) * 100;
      }
    }

    const keltnerUpper =
      ema20[i] !== null && atr14[i] !== null
        ? (ema20[i] as number) + 2 * (atr14[i] as number)
        : null;
    const keltnerLower =
      ema20[i] !== null && atr14[i] !== null
        ? (ema20[i] as number) - 2 * (atr14[i] as number)
        : null;

    // Ichimoku midpoints
    const midpoint = (len: number) => {
      if (i < len - 1) return null;
      let hi = -Infinity;
      let lo = Infinity;
      for (let j = i - len + 1; j <= i; j++) {
        if (bars[j].high > hi) hi = bars[j].high;
        if (bars[j].low < lo) lo = bars[j].low;
      }
      return (hi + lo) / 2;
    };
    const tenkan = midpoint(9);
    const kijun = midpoint(26);
    const senkouA = tenkan !== null && kijun !== null ? (tenkan + kijun) / 2 : null;
    const senkouB = midpoint(52);

    const volOsc =
      volEma5[i] !== null && volEma20[i] !== null && (volEma20[i] as number) > 0
        ? (((volEma5[i] as number) - (volEma20[i] as number)) / (volEma20[i] as number)) * 100
        : null;

    const bbSpan =
      bb.upper[i] !== null && bb.lower[i] !== null
        ? (bb.upper[i] as number) - (bb.lower[i] as number)
        : 0;
    const bbPctB =
      bb.upper[i] !== null && bb.lower[i] !== null && bbSpan > 0
        ? ((b.close - (bb.lower[i] as number)) / bbSpan) * 100
        : null;

    return {
      date: b.date,
      close: b.close,
      sma20: sma20[i],
      sma50: sma50[i],
      ema12: ema12[i],
      ema26: ema26[i],
      ema50: ema50[i],
      ema200: ema200[i],
      wma20: wma20[i],
      macd: macd[i],
      macdSignal: macdSignal[i],
      macdHist: macdHist[i],
      rsi14: rsi14[i],
      stochK: stochK[i],
      stochD: stochD[i],
      cci20: cci20[i],
      williamsR14: williamsR14[i],
      roc12,
      momentum10,
      atr14: atr14[i],
      bbUpper: bb.upper[i],
      bbMiddle: bb.middle[i],
      bbLower: bb.lower[i],
      keltnerUpper,
      keltnerLower,
      histVol20,
      adx14: adx14[i],
      plusDi14: plusDi14[i],
      minusDi14: minusDi14[i],
      ichimokuTenkan: tenkan,
      ichimokuKijun: kijun,
      ichimokuSenkouA: senkouA,
      ichimokuSenkouB: senkouB,
      obv: obv[i],
      vwap: vwap[i],
      mfi14: mfi14[i],
      volOsc,
      adLine: adLine[i],
      bbPctB,
      supertrend: supertrend[i],
      supertrendDir: supertrendDir[i],
      psar: psar[i],
      stochRsiK: stochRsiK[i],
    };
  });
}

export function computePriceStructure(bars: NormalizedBar[]): PriceStructureLevels {
  const recent = bars.slice(-120);
  if (recent.length === 0) {
    return {
      supports: [],
      resistances: [],
      fibonacciRetracement: [],
      fibonacciExtension: [],
      classicPivots: { pp: 0, r1: 0, r2: 0, r3: 0, s1: 0, s2: 0, s3: 0 },
      camarillaPivots: { r3: 0, r4: 0, s3: 0, s4: 0 },
    };
  }

  let swingHigh = -Infinity;
  let swingLow = Infinity;
  const swingHighs: number[] = [];
  const swingLows: number[] = [];

  for (let i = 0; i < recent.length; i++) {
    if (recent[i].high > swingHigh) swingHigh = recent[i].high;
    if (recent[i].low < swingLow) swingLow = recent[i].low;
    if (i >= 2 && i < recent.length - 2) {
      if (
        recent[i].high > recent[i - 1].high &&
        recent[i].high > recent[i - 2].high &&
        recent[i].high > recent[i + 1].high &&
        recent[i].high > recent[i + 2].high
      ) {
        swingHighs.push(recent[i].high);
      }
      if (
        recent[i].low < recent[i - 1].low &&
        recent[i].low < recent[i - 2].low &&
        recent[i].low < recent[i + 1].low &&
        recent[i].low < recent[i + 2].low
      ) {
        swingLows.push(recent[i].low);
      }
    }
  }

  const last = recent[recent.length - 1];
  const supports = swingLows
    .filter((l) => l <= last.close)
    .sort((a, b) => b - a)
    .slice(0, 3);
  const resistances = swingHighs
    .filter((h) => h >= last.close)
    .sort((a, b) => a - b)
    .slice(0, 3);

  const range = swingHigh - swingLow;
  const fibonacciRetracement = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map((lvl) => ({
    level: `${(lvl * 100).toFixed(1)}%`,
    price: Number((swingHigh - range * lvl).toFixed(4)),
  }));
  const fibonacciExtension = [1.272, 1.414, 1.618, 2.0].map((lvl) => ({
    level: `${(lvl * 100).toFixed(1)}%`,
    price: Number((swingLow + range * lvl).toFixed(4)),
  }));

  const prev = recent.length >= 2 ? recent[recent.length - 2] : last;
  const pp = (prev.high + prev.low + prev.close) / 3;
  const hl = prev.high - prev.low;
  const classicPivots = {
    pp,
    r1: 2 * pp - prev.low,
    r2: pp + hl,
    r3: prev.high + 2 * (pp - prev.low),
    s1: 2 * pp - prev.high,
    s2: pp - hl,
    s3: prev.low - 2 * (prev.high - pp),
  };
  const camarillaPivots = {
    r3: prev.close + hl * (1.1 / 4),
    r4: prev.close + hl * (1.1 / 2),
    s3: prev.close - hl * (1.1 / 4),
    s4: prev.close - hl * (1.1 / 2),
  };

  return {
    supports,
    resistances,
    fibonacciRetracement,
    fibonacciExtension,
    classicPivots,
    camarillaPivots,
  };
}

export function transformToHeikinAshi(bars: NormalizedBar[]): NormalizedBar[] {
  const out: NormalizedBar[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const haClose = (b.open + b.high + b.low + b.close) / 4;
    const haOpen = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    const haHigh = Math.max(b.high, haOpen, haClose);
    const haLow = Math.min(b.low, haOpen, haClose);
    out.push({
      ...b,
      open: haOpen,
      high: haHigh,
      low: haLow,
      close: haClose,
    });
  }
  return out;
}

export interface BrickBar {
  index: number;
  date: string;
  open: number;
  close: number;
  direction: 'UP' | 'DOWN';
}

export function transformToRenko(bars: NormalizedBar[], brickSize?: number): BrickBar[] {
  if (bars.length === 0) return [];
  const atr = computeATR(bars, 14);
  const validAtr = atr.filter((v): v is number => v !== null && v > 0);
  const box =
    brickSize && brickSize > 0
      ? brickSize
      : validAtr.length > 0
        ? validAtr[validAtr.length - 1]
        : Math.max((bars[bars.length - 1].close || 1) * 0.02, 0.01);

  const bricks: BrickBar[] = [];
  let ref = bars[0].close;
  let idx = 0;
  for (const bar of bars) {
    while (bar.close >= ref + box) {
      bricks.push({
        index: idx++,
        date: bar.date,
        open: ref,
        close: ref + box,
        direction: 'UP',
      });
      ref += box;
    }
    while (bar.close <= ref - box) {
      bricks.push({
        index: idx++,
        date: bar.date,
        open: ref,
        close: ref - box,
        direction: 'DOWN',
      });
      ref -= box;
    }
  }
  return bricks;
}

export function transformToThreeLineBreak(bars: NormalizedBar[], lines = 3): BrickBar[] {
  if (bars.length === 0) return [];
  const out: BrickBar[] = [];
  let idx = 0;
  for (let i = 1; i < bars.length; i++) {
    const close = bars[i].close;
    if (out.length === 0) {
      const prev = bars[0].close;
      if (close !== prev) {
        out.push({
          index: idx++,
          date: bars[i].date,
          open: prev,
          close,
          direction: close > prev ? 'UP' : 'DOWN',
        });
      }
      continue;
    }
    const last = out[out.length - 1];
    const window = out.slice(-lines);
    const highestHigh = Math.max(...window.map((w) => Math.max(w.open, w.close)));
    const lowestLow = Math.min(...window.map((w) => Math.min(w.open, w.close)));
    if (last.direction === 'UP') {
      if (close > last.close) {
        out.push({ index: idx++, date: bars[i].date, open: last.close, close, direction: 'UP' });
      } else if (close < lowestLow) {
        out.push({ index: idx++, date: bars[i].date, open: last.open, close, direction: 'DOWN' });
      }
    } else {
      if (close < last.close) {
        out.push({ index: idx++, date: bars[i].date, open: last.close, close, direction: 'DOWN' });
      } else if (close > highestHigh) {
        out.push({ index: idx++, date: bars[i].date, open: last.open, close, direction: 'UP' });
      }
    }
  }
  return out;
}

export function transformToKagi(bars: NormalizedBar[], reversalPct = 3): {
  index: number;
  date: string;
  value: number;
  thickness: 'YANG' | 'YIN';
}[] {
  if (bars.length === 0) return [];
  const rev = reversalPct / 100;
  const pts: { index: number; date: string; value: number; thickness: 'YANG' | 'YIN' }[] = [];
  let dir: 'UP' | 'DOWN' = 'UP';
  let extreme = bars[0].close;
  let prevShoulder = extreme;
  let prevWaist = extreme;
  let thickness: 'YANG' | 'YIN' = 'YANG';

  pts.push({ index: 0, date: bars[0].date, value: extreme, thickness });
  for (let i = 1; i < bars.length; i++) {
    const c = bars[i].close;
    if (dir === 'UP') {
      if (c > extreme) {
        extreme = c;
        if (c > prevShoulder) thickness = 'YANG';
      } else if (c <= extreme * (1 - rev)) {
        prevShoulder = extreme;
        pts.push({ index: pts.length, date: bars[i].date, value: extreme, thickness });
        dir = 'DOWN';
        extreme = c;
        if (c < prevWaist) thickness = 'YIN';
        pts.push({ index: pts.length, date: bars[i].date, value: c, thickness });
      }
    } else {
      if (c < extreme) {
        extreme = c;
        if (c < prevWaist) thickness = 'YIN';
      } else if (c >= extreme * (1 + rev)) {
        prevWaist = extreme;
        pts.push({ index: pts.length, date: bars[i].date, value: extreme, thickness });
        dir = 'UP';
        extreme = c;
        if (c > prevShoulder) thickness = 'YANG';
        pts.push({ index: pts.length, date: bars[i].date, value: c, thickness });
      }
    }
  }
  return pts;
}

export function transformToPointAndFigure(
  bars: NormalizedBar[],
  boxPct = 1.5,
  reversalBoxes = 3,
): { column: number; date: string; type: 'X' | 'O'; low: number; high: number }[] {
  if (bars.length === 0) return [];
  const cols: { column: number; date: string; type: 'X' | 'O'; low: number; high: number }[] = [];
  const first = bars[0].close;
  const box = Math.max(first * (boxPct / 100), 0.01);
  let colType: 'X' | 'O' = 'X';
  let colLow = first;
  let colHigh = first;

  for (let i = 1; i < bars.length; i++) {
    const h = bars[i].high;
    const l = bars[i].low;
    if (colType === 'X') {
      if (h >= colHigh + box) {
        colHigh = Math.floor(h / box) * box;
      } else if (l <= colHigh - reversalBoxes * box) {
        cols.push({ column: cols.length, date: bars[i].date, type: 'X', low: colLow, high: colHigh });
        colType = 'O';
        colHigh = colHigh - box;
        colLow = Math.ceil(l / box) * box;
      }
    } else {
      if (l <= colLow - box) {
        colLow = Math.ceil(l / box) * box;
      } else if (h >= colLow + reversalBoxes * box) {
        cols.push({ column: cols.length, date: bars[i].date, type: 'O', low: colLow, high: colHigh });
        colType = 'X';
        colLow = colLow + box;
        colHigh = Math.floor(h / box) * box;
      }
    }
  }
  cols.push({
    column: cols.length,
    date: bars[bars.length - 1].date,
    type: colType,
    low: colLow,
    high: colHigh,
  });
  return cols;
}
