// Pure institutional precious-metals & FX parity math engine (strict TypeScript, zero side effects)

export const TROY_OZ_GRAMS = 31.1034768;
export const DEFAULT_SPOT_GOLD_USD = 3793.65;
export const DEFAULT_USD_EGP = 53.96;

export interface GoldKaratsValuation {
  spotGoldUsdPerOz: number;
  usdEgpRate: number;
  gold24kUsdPerGram: number;
  gold21kUsdPerGram: number;
  gold18kUsdPerGram: number;
  goldPound21k8gUsd: number;
  gold24kEgpPerGram: number;
  gold21kEgpPerGram: number;
  gold18kEgpPerGram: number;
  goldPound21k8gEgp: number;
  silver999UsdPerGram: number;
  silver925UsdPerGram: number;
  silver925EgpPerGram: number;
}

export interface SpotGoldReconciliationInput {
  tvSpotGold?: number | null;
  oandaSpotGold?: number | null;
  yahooFuturesGold?: number | null;
  fallbackSpotGold?: number;
}

export interface UsdEgpReconciliationInput {
  tvUsdEgp?: number | null;
  yahooUsdEgp?: number | null;
  erApiUsdEgp?: number | null;
  egx0UsdEgp?: number | null;
  fallbackUsdEgp?: number;
}

function isReasonablePositive(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

/**
 * Reconciles live spot XAU/USD across TradingView TVC:GOLD, OANDA:XAUUSD, and Yahoo GC=F.
 * Prefers true spot feeds (TVC:GOLD + OANDA:XAUUSD median/average when consistent) over dated futures.
 */
export function reconcileLiveSpotGoldUsd(input: SpotGoldReconciliationInput): number {
  const tv = isReasonablePositive(input.tvSpotGold, 1500, 12000) ? input.tvSpotGold : null;
  const oanda = isReasonablePositive(input.oandaSpotGold, 1500, 12000) ? input.oandaSpotGold : null;
  const yf = isReasonablePositive(input.yahooFuturesGold, 1500, 12000) ? input.yahooFuturesGold : null;

  if (tv !== null && oanda !== null) {
    const relDiff = Math.abs(tv - oanda) / Math.max(tv, oanda);
    if (relDiff <= 0.015) {
      return Number(((tv + oanda) / 2).toFixed(2));
    }
    return Number(tv.toFixed(2));
  }
  if (tv !== null) return Number(tv.toFixed(2));
  if (oanda !== null) return Number(oanda.toFixed(2));
  if (yf !== null) return Number(yf.toFixed(2));
  return Number((input.fallbackSpotGold ?? 3793.65).toFixed(2));
}

/**
 * Reconciles USD/EGP FX rate across TradingView FX_IDC:USDEGP, Yahoo EGP=X, and Open Exchange Rates.
 * Preserves 4-decimal precision so every widget, chart, report, and bullion calculator stays 100% synced.
 */
export function reconcileLiveUsdEgp(input: UsdEgpReconciliationInput): number {
  const tv = isReasonablePositive(input.tvUsdEgp, 15, 150) ? input.tvUsdEgp : null;
  const yf = isReasonablePositive(input.yahooUsdEgp, 15, 150) ? input.yahooUsdEgp : null;
  const er = isReasonablePositive(input.erApiUsdEgp, 15, 150) ? input.erApiUsdEgp : null;
  const egx0 = isReasonablePositive(input.egx0UsdEgp, 15, 150) ? input.egx0UsdEgp : null;

  // When TradingView FX_IDC:USDEGP and Yahoo EGP=X agree closely, average/use them as live market mid
  if (tv !== null && yf !== null) {
    const relDiff = Math.abs(tv - yf) / Math.max(tv, yf);
    if (relDiff <= 0.01) {
      return Number(((tv + yf) / 2).toFixed(4));
    }
    return Number(tv.toFixed(4));
  }
  if (tv !== null) return Number(tv.toFixed(4));
  if (yf !== null) return Number(yf.toFixed(4));
  if (er !== null) return Number(er.toFixed(4));
  if (egx0 !== null) return Number(egx0.toFixed(4));
  return Number((input.fallbackUsdEgp ?? 53.96).toFixed(4));
}

/**
 * Computes exact bullion per-gram & sovereign coin prices anchored to 24K pure spot gold (999.9).
 * Standard formula:
 *   24K / gram = (Spot XAU USD / 31.1034768) * (1 + premiumPct/100)
 *   21K / gram = 24K * (21 / 24)
 *   18K / gram = 24K * (18 / 24)
 *   Egyptian Gold Pound = 21K * 8 grams
 */
export function computeGoldKaratsFromSpot(params: {
  spotGoldUsdPerOz: number;
  usdEgpRate: number;
  spotSilverUsdPerOz?: number;
  localPremiumPct?: number;
}): GoldKaratsValuation {
  const spotGoldUsdPerOz = Math.max(100, params.spotGoldUsdPerOz);
  const usdEgpRate = Math.max(1, params.usdEgpRate);
  const spotSilverUsdPerOz = Math.max(1, params.spotSilverUsdPerOz ?? 42.5);
  const mult = 1 + (params.localPremiumPct ?? 0) / 100;

  const gold24kUsdPerGram = (spotGoldUsdPerOz / TROY_OZ_GRAMS) * mult;
  const gold21kUsdPerGram = gold24kUsdPerGram * (21 / 24);
  const gold18kUsdPerGram = gold24kUsdPerGram * (18 / 24);
  const goldPound21k8gUsd = gold21kUsdPerGram * 8;

  const silver999UsdPerGram = (spotSilverUsdPerOz / TROY_OZ_GRAMS) * mult;
  const silver925UsdPerGram = silver999UsdPerGram * 0.925;

  return {
    spotGoldUsdPerOz: Number(spotGoldUsdPerOz.toFixed(2)),
    usdEgpRate: Number(usdEgpRate.toFixed(4)),
    gold24kUsdPerGram: Number(gold24kUsdPerGram.toFixed(4)),
    gold21kUsdPerGram: Number(gold21kUsdPerGram.toFixed(4)),
    gold18kUsdPerGram: Number(gold18kUsdPerGram.toFixed(4)),
    goldPound21k8gUsd: Number(goldPound21k8gUsd.toFixed(2)),
    gold24kEgpPerGram: Number((gold24kUsdPerGram * usdEgpRate).toFixed(2)),
    gold21kEgpPerGram: Number((gold21kUsdPerGram * usdEgpRate).toFixed(2)),
    gold18kEgpPerGram: Number((gold18kUsdPerGram * usdEgpRate).toFixed(2)),
    goldPound21k8gEgp: Number((goldPound21k8gUsd * usdEgpRate).toFixed(2)),
    silver999UsdPerGram: Number(silver999UsdPerGram.toFixed(4)),
    silver925UsdPerGram: Number(silver925UsdPerGram.toFixed(4)),
    silver925EgpPerGram: Number((silver925UsdPerGram * usdEgpRate).toFixed(2)),
  };
}

export interface ParsedCbePolicyRates {
  depositRatePct: number;
  lendingRatePct: number;
  interbankRatePct: number | null;
  spreadPct: number;
  previousDepositRatePct: number | null;
  decisionDate: string;
  nextMeetingDate: string | null;
  source: string;
}

/**
 * Parses Central Bank of Egypt (CBE) policy rates (Overnight Deposit, Overnight Lending, Interbank, and MPC dates)
 * from Trading Economics structured table HTML without hardcoded stale numbers.
 */
export function parseCbePolicyRatesFromHtml(html: string): ParsedCbePolicyRates | null {
  if (!html || typeof html !== 'string') return null;
  const plain = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const depMatch = plain.match(/\bInterest Rate\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+percent/i);
  const lendMatch = plain.match(/\bOvernight Lending Rate\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+percent/i);
  const ibMatch = plain.match(/\bInterbank Rate\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+percent/i);

  const calRegex =
    /(\d{4}-\d{2}-\d{2})\s+\d{1,2}:\d{2}\s+[AP]M\s+Interest Rate Decision\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%(?:\s+(\d+(?:\.\d+)?)%)?/gi;

  let latestActualDecision: { date: string; actual: number; prev: number } | null = null;
  let upcomingDecisionDate: string | null = null;

  for (const m of plain.matchAll(calRegex)) {
    const date = m[1];
    const col1 = Number(m[2]);
    const col2 = Number(m[3]);
    const hasFourPctCols = typeof m[5] === 'string' && m[5].length > 0;
    if (hasFourPctCols && Number.isFinite(col1)) {
      if (!latestActualDecision || date >= latestActualDecision.date) {
        latestActualDecision = { date, actual: col1, prev: col2 };
      }
    } else if (!hasFourPctCols) {
      if (!upcomingDecisionDate || date > upcomingDecisionDate) {
        upcomingDecisionDate = date;
      }
    }
  }

  const deposit = depMatch ? Number(depMatch[1]) : latestActualDecision?.actual ?? null;
  if (deposit === null || !Number.isFinite(deposit) || deposit <= 0 || deposit > 80) {
    return null;
  }

  const lending = lendMatch ? Number(lendMatch[1]) : Number((deposit + 1).toFixed(2));
  const interbank = ibMatch ? Number(ibMatch[1]) : null;
  const previousDeposit =
    latestActualDecision?.prev ?? (depMatch ? Number(depMatch[2]) : null);

  return {
    depositRatePct: Number(deposit.toFixed(2)),
    lendingRatePct: Number(lending.toFixed(2)),
    interbankRatePct: interbank !== null && Number.isFinite(interbank) ? Number(interbank.toFixed(2)) : null,
    spreadPct: Number((lending - deposit).toFixed(2)),
    previousDepositRatePct:
      previousDeposit !== null && Number.isFinite(previousDeposit) ? Number(previousDeposit.toFixed(2)) : null,
    decisionDate: latestActualDecision?.date ?? new Date().toISOString().slice(0, 10),
    nextMeetingDate: upcomingDecisionDate,
    source: 'CBE / Trading Economics Live Wire',
  };
}

export function computeEgxCrossRates(params: {
  usdEgp: number;
  eurEgp?: number | null;
  gbpEgp?: number | null;
  gbpUsd?: number | null;
  sarUsd?: number | null;
  aedUsd?: number | null;
}): {
  usdEgp: number;
  eurEgp: number;
  gbpEgp: number;
  sarEgp: number;
  aedEgp: number;
} {
  const usdEgp = Math.max(1, params.usdEgp);
  const eurEgp =
    params.eurEgp && params.eurEgp > 0 ? params.eurEgp : Number((usdEgp * 1.08).toFixed(4));
  const gbpEgp =
    params.gbpEgp && params.gbpEgp > 0
      ? params.gbpEgp
      : Number((usdEgp / Math.max(0.1, params.gbpUsd ?? 0.784)).toFixed(4));
  const sarEgp = Number((usdEgp / Math.max(1, params.sarUsd ?? 3.75)).toFixed(4));
  const aedEgp = Number((usdEgp / Math.max(1, params.aedUsd ?? 3.6725)).toFixed(4));
  return {
    usdEgp: Number(usdEgp.toFixed(4)),
    eurEgp: Number(eurEgp.toFixed(4)),
    gbpEgp,
    sarEgp,
    aedEgp,
  };
}

