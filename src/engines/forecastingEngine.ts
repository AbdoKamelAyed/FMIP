import { computeLinearRegression, computeLogReturns } from './statisticalAnalysis.ts';

export type ForecastModelType =
  | 'MOVING_AVERAGE'
  | 'HOLT_EXPONENTIAL'
  | 'LINEAR_TREND'
  | 'AR_P'
  | 'ENSEMBLE';

export interface ForecastPoint {
  step: number;
  label: string;
  pointForecast: number;
  lower80: number;
  upper80: number;
  lower95: number;
  upper95: number;
  conditionalVolAnnPct: number;
}

export interface WalkForwardMetrics {
  mae: number;
  rmse: number;
  mape: number;
  directionalAccuracyPct: number;
  inSampleRmse: number;
  outOfSampleRmse: number;
  overfittingRatio: number;
  sampleCount: number;
}

export interface ForecastResult {
  model: ForecastModelType;
  horizon: number;
  lastObserved: number;
  points: ForecastPoint[];
  garchVolatilitySeries: number[];
  walkForward: WalkForwardMetrics;
  monteCarloPercentiles: {
    step: number;
    p5: number;
    p25: number;
    p50: number;
    p75: number;
    p95: number;
  }[];
  methodologyNote: string;
}

export function fitGarch11Volatility(returns: number[]): {
  sigmaSeries: number[];
  forecastVariance: (h: number) => number;
} {
  if (returns.length < 10) {
    return {
      sigmaSeries: returns.map(() => 0.015),
      forecastVariance: () => 0.015 ** 2,
    };
  }
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const uncondVar =
    returns.reduce((a, r) => a + (r - mean) ** 2, 0) / Math.max(1, returns.length - 1);
  // Standard risk-metrics calibrated stationary GARCH(1,1) parameters: alpha + beta < 1
  const alpha = 0.08;
  const beta = 0.88;
  const omega = Math.max(1e-8, uncondVar * (1 - alpha - beta));

  const variances: number[] = [];
  let hVar = uncondVar || 0.0002;
  for (let i = 0; i < returns.length; i++) {
    const eps = returns[i] - mean;
    hVar = omega + alpha * eps * eps + beta * hVar;
    variances.push(Math.max(1e-8, hVar));
  }
  const lastVar = variances[variances.length - 1] || uncondVar;
  const forecastVariance = (step: number) => {
    const persistence = alpha + beta;
    const lrVar = omega / (1 - persistence);
    return lrVar + (persistence ** Math.max(0, step - 1)) * (lastVar - lrVar);
  };

  return {
    sigmaSeries: variances.map((v) => Math.sqrt(v) * Math.sqrt(252) * 100),
    forecastVariance,
  };
}

function predictSeries(
  history: number[],
  horizon: number,
  model: ForecastModelType,
): number[] {
  const n = history.length;
  if (n === 0) return new Array(horizon).fill(0);

  if (model === 'MOVING_AVERAGE') {
    const window = Math.min(20, n);
    const slice = history.slice(-window);
    const mean = slice.reduce((a, b) => a + b, 0) / window;
    // Slight drift damping toward recent MA
    return Array.from({ length: horizon }, (_, h) => {
      const recent5 = history.slice(-Math.min(5, n)).reduce((a, b) => a + b, 0) / Math.min(5, n);
      const w = Math.exp(-0.2 * (h + 1));
      return recent5 * w + mean * (1 - w);
    });
  }

  if (model === 'HOLT_EXPONENTIAL') {
    const alpha = 0.32;
    const beta = 0.12;
    let level = history[0];
    let trend = n > 1 ? history[1] - history[0] : 0;
    for (let i = 1; i < n; i++) {
      const prevLevel = level;
      level = alpha * history[i] + (1 - alpha) * (level + trend);
      trend = beta * (level - prevLevel) + (1 - beta) * trend;
    }
    // Damped trend factor phi=0.92 avoids runaway extrapolation
    const phi = 0.92;
    let dampedSum = 0;
    return Array.from({ length: horizon }, (_, h) => {
      dampedSum += phi ** (h + 1);
      return Math.max(0.0001, level + dampedSum * trend);
    });
  }

  if (model === 'LINEAR_TREND') {
    const recent = history.slice(-Math.min(90, n));
    const x = recent.map((_, i) => i);
    const reg = computeLinearRegression(x, recent);
    const startX = recent.length;
    return Array.from({ length: horizon }, (_, h) =>
      Math.max(0.0001, reg.intercept + reg.slope * (startX + h)),
    );
  }

  if (model === 'AR_P') {
    // AR(3) on log-returns then reconstructed to price levels
    const rets = computeLogReturns(history.slice(-Math.min(180, n)));
    if (rets.length < 15) {
      return predictSeries(history, horizon, 'HOLT_EXPONENTIAL');
    }
    const p = 3;
    const meanR = rets.reduce((a, b) => a + b, 0) / rets.length;
    const centered = rets.map((r) => r - meanR);
    // Estimate lag-1,2,3 simple damped AR coefficients via Yule-Walker approximation
    const r0 = centered.reduce((a, v) => a + v * v, 0) || 1e-8;
    const autocorr = (lag: number) => {
      let s = 0;
      for (let i = lag; i < centered.length; i++) s += centered[i] * centered[i - lag];
      return s / r0;
    };
    const phi1 = Math.max(-0.5, Math.min(0.5, autocorr(1) * 0.7));
    const phi2 = Math.max(-0.3, Math.min(0.3, autocorr(2) * 0.5));
    const phi3 = Math.max(-0.2, Math.min(0.2, autocorr(3) * 0.3));

    const buf = [...centered.slice(-p)];
    let price = history[n - 1];
    const out: number[] = [];
    for (let h = 0; h < horizon; h++) {
      const len = buf.length;
      const nextCentered =
        phi1 * (buf[len - 1] ?? 0) +
        phi2 * (buf[len - 2] ?? 0) +
        phi3 * (buf[len - 3] ?? 0);
      const nextRet = Math.max(-0.15, Math.min(0.15, meanR * 0.5 + nextCentered));
      buf.push(nextCentered);
      price = price * Math.exp(nextRet);
      out.push(price);
    }
    return out;
  }

  // ENSEMBLE: average of Holt, Linear Trend, and AR(p)
  const holt = predictSeries(history, horizon, 'HOLT_EXPONENTIAL');
  const lin = predictSeries(history, horizon, 'LINEAR_TREND');
  const ar = predictSeries(history, horizon, 'AR_P');
  return holt.map((v, i) => (v + lin[i] + ar[i]) / 3);
}

export function evaluateWalkForward(
  closes: number[],
  model: ForecastModelType,
): WalkForwardMetrics {
  const n = closes.length;
  if (n < 40) {
    return {
      mae: 0,
      rmse: 0,
      mape: 0,
      directionalAccuracyPct: 50,
      inSampleRmse: 0,
      outOfSampleRmse: 0,
      overfittingRatio: 1,
      sampleCount: 0,
    };
  }
  const split = Math.floor(n * 0.75);
  const errors: number[] = [];
  const absPctErrors: number[] = [];
  let dirHits = 0;

  for (let i = split; i < n - 1; i++) {
    const train = closes.slice(0, i + 1);
    const [pred] = predictSeries(train, 1, model);
    const actual = closes[i + 1];
    const err = actual - pred;
    errors.push(err);
    if (actual !== 0) absPctErrors.push(Math.abs(err / actual) * 100);
    const predDir = pred >= closes[i];
    const actDir = actual >= closes[i];
    if (predDir === actDir) dirHits++;
  }

  // In-sample 1-step RMSE on last 25 points before split
  const inErrors: number[] = [];
  const inStart = Math.max(20, split - 25);
  for (let i = inStart; i < split - 1; i++) {
    const [pred] = predictSeries(closes.slice(0, i + 1), 1, model);
    inErrors.push(closes[i + 1] - pred);
  }

  const m = errors.length || 1;
  const mae = errors.reduce((a, e) => a + Math.abs(e), 0) / m;
  const outOfSampleRmse = Math.sqrt(errors.reduce((a, e) => a + e * e, 0) / m);
  const inSampleRmse =
    inErrors.length > 0
      ? Math.sqrt(inErrors.reduce((a, e) => a + e * e, 0) / inErrors.length)
      : outOfSampleRmse;
  const mape = absPctErrors.reduce((a, e) => a + e, 0) / Math.max(1, absPctErrors.length);

  return {
    mae,
    rmse: outOfSampleRmse,
    mape,
    directionalAccuracyPct: (dirHits / m) * 100,
    inSampleRmse,
    outOfSampleRmse,
    overfittingRatio: inSampleRmse > 0 ? outOfSampleRmse / inSampleRmse : 1,
    sampleCount: errors.length,
  };
}

// Deterministic pseudo-random generator (Mulberry32) so Monte Carlo cones are reproducible across tests/views
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runForecastPipeline(
  closes: number[],
  horizon = 20,
  model: ForecastModelType = 'ENSEMBLE',
): ForecastResult {
  const valid = closes.filter((c) => Number.isFinite(c) && c > 0);
  const last = valid[valid.length - 1] ?? 0;
  const rets = computeLogReturns(valid.slice(-252));
  const garch = fitGarch11Volatility(rets);
  const rawForecasts = predictSeries(valid, horizon, model);
  const wf = evaluateWalkForward(valid, model);

  // Build confidence cones using GARCH cumulative variance
  let cumVar = 0;
  const points: ForecastPoint[] = rawForecasts.map((pt, idx) => {
    const step = idx + 1;
    const stepVar = garch.forecastVariance(step);
    cumVar += stepVar;
    const cumSigma = Math.sqrt(cumVar);
    return {
      step,
      label: `+${step}d`,
      pointForecast: pt,
      lower80: Math.max(0.0001, pt * Math.exp(-1.2816 * cumSigma)),
      upper80: pt * Math.exp(1.2816 * cumSigma),
      lower95: Math.max(0.0001, pt * Math.exp(-1.96 * cumSigma)),
      upper95: pt * Math.exp(1.96 * cumSigma),
      conditionalVolAnnPct: Math.sqrt(stepVar) * Math.sqrt(252) * 100,
    };
  });

  // Monte Carlo GBM simulation (120 paths, seeded)
  const drift = rets.length > 0 ? rets.reduce((a, b) => a + b, 0) / rets.length : 0;
  const sigma =
    rets.length > 1
      ? Math.sqrt(rets.reduce((a, r) => a + (r - drift) ** 2, 0) / (rets.length - 1))
      : 0.015;
  const numPaths = 120;
  const rand = createSeededRng(20261202 + Math.round(last * 100));
  const boxMuller = () => {
    const u1 = Math.max(1e-7, rand());
    const u2 = rand();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };

  const paths: number[][] = Array.from({ length: numPaths }, () => [last]);
  for (let p = 0; p < numPaths; p++) {
    let cur = last;
    for (let h = 1; h <= horizon; h++) {
      const z = boxMuller();
      cur = cur * Math.exp((drift - 0.5 * sigma * sigma) + sigma * z);
      paths[p].push(cur);
    }
  }

  const pickPct = (sorted: number[], q: number) => sorted[Math.floor((sorted.length - 1) * q)];
  const monteCarloPercentiles = Array.from({ length: horizon }, (_, idx) => {
    const step = idx + 1;
    const vals = paths.map((p) => p[step]).sort((a, b) => a - b);
    return {
      step,
      p5: pickPct(vals, 0.05),
      p25: pickPct(vals, 0.25),
      p50: pickPct(vals, 0.5),
      p75: pickPct(vals, 0.75),
      p95: pickPct(vals, 0.95),
    };
  });

  return {
    model,
    horizon,
    lastObserved: last,
    points,
    garchVolatilitySeries: garch.sigmaSeries,
    walkForward: wf,
    monteCarloPercentiles,
    methodologyNote:
      'Statistical projection computed strictly from historical price dynamics and GARCH(1,1) volatility. Probabilistic scenario bands carry out-of-sample error and do not constitute investment advice or guaranteed returns.',
  };
}
