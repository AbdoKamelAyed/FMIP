export interface DescriptiveStats {
  count: number;
  mean: number;
  median: number;
  stdDev: number;
  variance: number;
  skewness: number;
  kurtosis: number;
  min: number;
  max: number;
  p5: number;
  p25: number;
  p75: number;
  p95: number;
  iqr: number;
}

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  const valid = values.filter((v) => Number.isFinite(v));
  const n = valid.length;
  if (n === 0) {
    return {
      count: 0,
      mean: 0,
      median: 0,
      stdDev: 0,
      variance: 0,
      skewness: 0,
      kurtosis: 0,
      min: 0,
      max: 0,
      p5: 0,
      p25: 0,
      p75: 0,
      p95: 0,
      iqr: 0,
    };
  }
  const sorted = [...valid].sort((a, b) => a - b);
  const mean = valid.reduce((a, b) => a + b, 0) / n;
  const variance =
    n > 1 ? valid.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (n - 1) : 0;
  const stdDev = Math.sqrt(variance);

  let m3 = 0;
  let m4 = 0;
  if (stdDev > 0) {
    for (const x of valid) {
      const z = (x - mean) / stdDev;
      m3 += z ** 3;
      m4 += z ** 4;
    }
  }
  const skewness = stdDev > 0 ? m3 / n : 0;
  const kurtosis = stdDev > 0 ? m4 / n - 3 : 0;

  const p25 = percentile(sorted, 0.25);
  const p75 = percentile(sorted, 0.75);

  return {
    count: n,
    mean,
    median: percentile(sorted, 0.5),
    stdDev,
    variance,
    skewness,
    kurtosis,
    min: sorted[0],
    max: sorted[n - 1],
    p5: percentile(sorted, 0.05),
    p25,
    p75,
    p95: percentile(sorted, 0.95),
    iqr: p75 - p25,
  };
}

export function computeLogReturns(closes: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) {
      out.push(Math.log(closes[i] / closes[i - 1]));
    }
  }
  return out;
}

export function pearsonCorrelation(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 2) return 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += x[i];
    sy += y[i];
  }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom === 0 ? 0 : num / denom;
}

export function computeCorrelationMatrix(
  seriesMap: Record<string, number[]>,
): { labels: string[]; matrix: number[][] } {
  const labels = Object.keys(seriesMap);
  const matrix: number[][] = labels.map((a) =>
    labels.map((b) => (a === b ? 1 : Number(pearsonCorrelation(seriesMap[a], seriesMap[b]).toFixed(4)))),
  );
  return { labels, matrix };
}

export interface LinearRegressionResult {
  slope: number;
  intercept: number;
  rSquared: number;
  residualStdDev: number;
  residuals: number[];
  fitted: number[];
}

export function computeLinearRegression(x: number[], y: number[]): LinearRegressionResult {
  const n = Math.min(x.length, y.length);
  if (n < 2) {
    return { slope: 0, intercept: y[0] ?? 0, rSquared: 0, residualStdDev: 0, residuals: [], fitted: [] };
  }
  const mx = x.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const my = y.slice(0, n).reduce((a, b) => a + b, 0) / n;

  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }

  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;
  const fitted: number[] = [];
  const residuals: number[] = [];
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const f = intercept + slope * x[i];
    const r = y[i] - f;
    fitted.push(f);
    residuals.push(r);
    sse += r * r;
  }
  const rSquared = syy === 0 ? 0 : Math.max(0, 1 - sse / syy);
  const residualStdDev = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;

  return { slope, intercept, rSquared, residualStdDev, residuals, fitted };
}

export function computeACF(values: number[], maxLag = 20): { lag: number; acf: number }[] {
  const n = values.length;
  if (n < 4) return [];
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const denom = values.reduce((a, x) => a + (x - mean) ** 2, 0);
  const out: { lag: number; acf: number }[] = [];
  const lags = Math.min(maxLag, n - 2);
  for (let lag = 1; lag <= lags; lag++) {
    let num = 0;
    for (let i = lag; i < n; i++) {
      num += (values[i] - mean) * (values[i - lag] - mean);
    }
    out.push({ lag, acf: denom === 0 ? 0 : num / denom });
  }
  return out;
}

export function computePACF(values: number[], maxLag = 12): { lag: number; pacf: number }[] {
  const acfList = computeACF(values, maxLag);
  if (acfList.length === 0) return [];
  const r = [1, ...acfList.map((a) => a.acf)];
  const kMax = acfList.length;
  const phi: number[][] = Array.from({ length: kMax + 1 }, () => new Array(kMax + 1).fill(0));
  const out: { lag: number; pacf: number }[] = [];

  for (let k = 1; k <= kMax; k++) {
    let num = r[k];
    let den = 1;
    for (let j = 1; j < k; j++) {
      num -= phi[k - 1][j] * r[k - j];
      den -= phi[k - 1][j] * r[j];
    }
    const pacfVal = Math.abs(den) < 1e-9 ? 0 : Math.max(-0.99, Math.min(0.99, num / den));
    phi[k][k] = pacfVal;
    for (let j = 1; j < k; j++) {
      phi[k][j] = phi[k - 1][j] - pacfVal * phi[k - 1][k - j];
    }
    out.push({ lag: k, pacf: pacfVal });
  }
  return out;
}

export function computeStationarityDiagnostic(series: number[]): {
  gamma: number;
  tStat: number;
  isLikelyStationary: boolean;
  interpretation: string;
} {
  if (series.length < 15) {
    return {
      gamma: 0,
      tStat: 0,
      isLikelyStationary: false,
      interpretation: 'Insufficient observations (< 15) for unit-root stationarity diagnostic.',
    };
  }
  // Simple DF test: delta_y[t] = c + gamma * y[t-1] + eps
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 1; i < series.length; i++) {
    x.push(series[i - 1]);
    y.push(series[i] - series[i - 1]);
  }
  const reg = computeLinearRegression(x, y);
  const mx = x.reduce((a, b) => a + b, 0) / x.length;
  const sxx = x.reduce((a, xi) => a + (xi - mx) ** 2, 0);
  const seSlope = sxx > 0 ? reg.residualStdDev / Math.sqrt(sxx) : 0;
  const tStat = seSlope > 0 ? reg.slope / seSlope : 0;
  // Critical value ~ -2.88 at 5% for N ~ 100
  const isLikelyStationary = tStat < -2.88;
  return {
    gamma: reg.slope,
    tStat,
    isLikelyStationary,
    interpretation: isLikelyStationary
      ? 'Rejects unit-root null at ~5% critical threshold (series appears mean-reverting/stationary).'
      : 'Cannot reject unit-root null at ~5% critical threshold (series exhibits trend/non-stationary drift).',
  };
}

export function decomposeTimeSeries(
  values: number[],
  period = 5,
): { trend: (number | null)[]; seasonal: number[]; residual: (number | null)[] } {
  const n = values.length;
  const trend: (number | null)[] = new Array(n).fill(null);
  const half = Math.floor(period / 2);
  for (let i = half; i < n - half; i++) {
    let s = 0;
    for (let j = i - half; j <= i + half; j++) s += values[j];
    trend[i] = s / (half * 2 + 1);
  }
  const detrended: (number | null)[] = values.map((v, i) =>
    trend[i] !== null ? v - (trend[i] as number) : null,
  );
  const seasonalPattern = new Array(period).fill(0);
  const seasonalCounts = new Array(period).fill(0);
  for (let i = 0; i < n; i++) {
    if (detrended[i] !== null) {
      const bucket = i % period;
      seasonalPattern[bucket] += detrended[i] as number;
      seasonalCounts[bucket]++;
    }
  }
  for (let b = 0; b < period; b++) {
    if (seasonalCounts[b] > 0) seasonalPattern[b] /= seasonalCounts[b];
  }
  const meanS = seasonalPattern.reduce((a, b) => a + b, 0) / period;
  const centeredS = seasonalPattern.map((s) => s - meanS);

  const seasonal = values.map((_, i) => centeredS[i % period]);
  const residual = values.map((v, i) =>
    trend[i] !== null ? v - (trend[i] as number) - seasonal[i] : null,
  );
  return { trend, seasonal, residual };
}

export function detectOutliers(
  values: number[],
  dates: string[],
  zThreshold = 2.5,
): { index: number; date: string; value: number; zScore: number; iqrFlag: boolean }[] {
  const stats = computeDescriptiveStats(values);
  const lowerFence = stats.p25 - 1.5 * stats.iqr;
  const upperFence = stats.p75 + 1.5 * stats.iqr;
  const out: { index: number; date: string; value: number; zScore: number; iqrFlag: boolean }[] = [];

  for (let i = 0; i < values.length; i++) {
    const zScore = stats.stdDev > 0 ? (values[i] - stats.mean) / stats.stdDev : 0;
    const iqrFlag = values[i] < lowerFence || values[i] > upperFence;
    if (Math.abs(zScore) >= zThreshold || iqrFlag) {
      out.push({
        index: i,
        date: dates[i] ?? String(i),
        value: values[i],
        zScore,
        iqrFlag,
      });
    }
  }
  return out;
}

export function computeHistogram(
  values: number[],
  binCount = 16,
): { rangeLabel: string; midpoint: number; count: number }[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    return [{ rangeLabel: min.toFixed(3), midpoint: min, count: values.length }];
  }
  const step = (max - min) / binCount;
  const counts = new Array(binCount).fill(0);
  for (const v of values) {
    let idx = Math.floor((v - min) / step);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    counts[idx]++;
  }
  return counts.map((count, i) => {
    const lo = min + i * step;
    const hi = lo + step;
    return {
      rangeLabel: `${(lo * 100).toFixed(1)}%..${(hi * 100).toFixed(1)}%`,
      midpoint: (lo + hi) / 2,
      count,
    };
  });
}

// Inverse normal CDF approximation (Acklam) for Q-Q theoretical quantiles
export function inverseNormalCDF(p: number): number {
  const clamped = Math.min(0.9999, Math.max(0.0001, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

export function computeQQPoints(values: number[]): { theoretical: number; sample: number }[] {
  if (values.length === 0) return [];
  const stats = computeDescriptiveStats(values);
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  return sorted.map((val, i) => {
    const p = (i + 0.5) / n;
    const zSample = stats.stdDev > 0 ? (val - stats.mean) / stats.stdDev : 0;
    return {
      theoretical: inverseNormalCDF(p),
      sample: zSample,
    };
  });
}

export function computeKMeans2D(
  points: { id: string; label: string; x: number; y: number }[],
  k = 4,
): { id: string; label: string; x: number; y: number; cluster: number }[] {
  if (points.length === 0) return [];
  const actualK = Math.min(k, points.length);
  const sortedByX = [...points].sort((a, b) => a.x - b.x);
  const centroids: { x: number; y: number }[] = [];
  for (let i = 0; i < actualK; i++) {
    const idx = Math.floor((i * (sortedByX.length - 1)) / Math.max(1, actualK - 1));
    centroids.push({ x: sortedByX[idx].x, y: sortedByX[idx].y });
  }

  const assignments = new Array(points.length).fill(0);
  for (let iter = 0; iter < 15; iter++) {
    let changed = false;
    for (let i = 0; i < points.length; i++) {
      let bestC = 0;
      let bestDist = Infinity;
      for (let c = 0; c < actualK; c++) {
        const dx = points[i].x - centroids[c].x;
        const dy = points[i].y - centroids[c].y;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
        }
      }
      if (assignments[i] !== bestC) {
        assignments[i] = bestC;
        changed = true;
      }
    }
    if (!changed) break;
    for (let c = 0; c < actualK; c++) {
      let sx = 0;
      let sy = 0;
      let cnt = 0;
      for (let i = 0; i < points.length; i++) {
        if (assignments[i] === c) {
          sx += points[i].x;
          sy += points[i].y;
          cnt++;
        }
      }
      if (cnt > 0) {
        centroids[c] = { x: sx / cnt, y: sy / cnt };
      }
    }
  }
  return points.map((p, i) => ({ ...p, cluster: assignments[i] }));
}

export function computePCA2D(
  rows: number[][],
): { pc1: number; pc2: number; varianceExplained: [number, number] }[] {
  if (rows.length < 3 || rows[0].length < 2) return [];
  const n = rows.length;
  const dims = rows[0].length;
  const means = new Array(dims).fill(0);
  const stds = new Array(dims).fill(1);
  for (let j = 0; j < dims; j++) {
    means[j] = rows.reduce((a, r) => a + r[j], 0) / n;
    const v = rows.reduce((a, r) => a + (r[j] - means[j]) ** 2, 0) / Math.max(1, n - 1);
    stds[j] = Math.sqrt(v) || 1;
  }
  const norm = rows.map((r) => r.map((val, j) => (val - means[j]) / stds[j]));

  // Covariance matrix dims x dims
  const cov: number[][] = Array.from({ length: dims }, () => new Array(dims).fill(0));
  for (let a = 0; a < dims; a++) {
    for (let b = a; b < dims; b++) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += norm[i][a] * norm[i][b];
      const val = sum / Math.max(1, n - 1);
      cov[a][b] = val;
      cov[b][a] = val;
    }
  }

  const powerIter = (mat: number[][]) => {
    let vec = new Array(dims).fill(1 / Math.sqrt(dims));
    let eigenVal = 0;
    for (let iter = 0; iter < 40; iter++) {
      const next = new Array(dims).fill(0);
      for (let r = 0; r < dims; r++) {
        for (let c = 0; c < dims; c++) next[r] += mat[r][c] * vec[c];
      }
      const normLen = Math.sqrt(next.reduce((a, x) => a + x * x, 0)) || 1;
      vec = next.map((x) => x / normLen);
      eigenVal = normLen;
    }
    return { vec, eigenVal };
  };

  const totalVar = cov.reduce((a, row, i) => a + row[i], 0) || 1;
  const p1 = powerIter(cov);
  // Deflate matrix
  const deflated = cov.map((row, r) =>
    row.map((val, c) => val - p1.eigenVal * p1.vec[r] * p1.vec[c]),
  );
  const p2 = powerIter(deflated);

  return norm.map((r) => ({
    pc1: r.reduce((a, val, j) => a + val * p1.vec[j], 0),
    pc2: r.reduce((a, val, j) => a + val * p2.vec[j], 0),
    varianceExplained: [p1.eigenVal / totalVar, p2.eigenVal / totalVar] as [number, number],
  }));
}
