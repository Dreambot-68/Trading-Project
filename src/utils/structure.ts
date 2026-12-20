import { SYMBOLS, TIMEFRAME_MAP } from '../data/deskData';
import type {
  Candle,
  DailyLevels,
  PivotLabel,
  PivotPoint,
  StructureAnalysis,
  StructureBias,
  StructureBreak,
  SwingSensitivity,
  SymbolKey,
  TimeframeKey,
} from '../types/desk';

function roundTo(val: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

// Fast deterministic PRNG (Mulberry32) so seed candles are realistic & non-jittery
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates realistic OHLC candles ending exactly at `anchorPrice` with clear swing structure.
 * Used as instant initial frame (<150ms) before live Bitget/Binance/Kraken OHLC arrives.
 */
export function generateSeedCandles(
  symbol: SymbolKey,
  tf: TimeframeKey,
  anchorPrice: number,
  _daily: DailyLevels,
  count = 160
): Candle[] {
  const tfMeta = TIMEFRAME_MAP[tf];
  const decimals = SYMBOLS[symbol].decimals;
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedNow = nowSec - (nowSec % tfMeta.seconds);

  const seedBase =
    (symbol === 'XAU' ? 101 : symbol === 'XAG' ? 202 : 303) * 1000 + tfMeta.krakenInterval;
  const rand = mulberry32(seedBase);

  const baseVolPct =
    symbol === 'BTC' ? 0.0022 : symbol === 'XAG' ? 0.0014 : 0.00085;
  const tfScale = Math.sqrt(Math.max(tfMeta.krakenInterval, 1) / 15);
  const barVol = anchorPrice * baseVolPct * tfScale;

  const closes = new Array<number>(count);
  closes[count - 1] = anchorPrice;

  const trendSlope =
    symbol === 'XAU' ? -0.04 * barVol : symbol === 'XAG' ? 0.025 * barVol : 0.03 * barVol;

  for (let i = count - 2; i >= 0; i--) {
    const progress = i / count;
    const wave =
      Math.sin(progress * Math.PI * 8.4) * barVol * 0.72 +
      Math.cos(progress * Math.PI * 19.2) * barVol * 0.36;
    const noise = (rand() - 0.5) * 2 * barVol * 1.05;
    const prev = closes[i + 1] - trendSlope - wave * 0.3 + noise;
    closes[i] = Math.max(anchorPrice * 0.9, Math.min(anchorPrice * 1.1, prev));
  }

  const candles: Candle[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const time = alignedNow - (count - 1 - i) * tfMeta.seconds;
    const close = closes[i];
    const open = i === 0 ? close + (rand() - 0.5) * barVol * 0.5 : closes[i - 1];
    const body = Math.abs(close - open);
    const wickUp = (0.2 + rand() * 0.85) * Math.max(body * 0.65, barVol * 0.4);
    const wickDown = (0.2 + rand() * 0.85) * Math.max(body * 0.65, barVol * 0.4);
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;
    const volume = roundTo(
      (symbol === 'BTC' ? 42 : symbol === 'XAG' ? 950 : 65) * (0.4 + rand() * 1.8),
      2
    );

    candles[i] = {
      time,
      open: roundTo(open, decimals),
      high: roundTo(high, decimals),
      low: roundTo(low, decimals),
      close: roundTo(close, decimals),
      volume,
    };
  }

  const last = candles[count - 1];
  last.close = roundTo(anchorPrice, decimals);
  last.high = Math.max(last.high, last.open, last.close);
  last.low = Math.min(last.low, last.open, last.close);

  return candles;
}

/**
 * Applies additive basis shift so perpetual/proxy candles match live spot exactly.
 */
export function shiftCandlesByBasis(candles: Candle[], basis: number, decimals: number): Candle[] {
  if (!candles.length || !Number.isFinite(basis) || Math.abs(basis) < 1e-6) return candles;
  return candles.map((c) => ({
    time: c.time,
    open: roundTo(c.open + basis, decimals),
    high: roundTo(c.high + basis, decimals),
    low: roundTo(c.low + basis, decimals),
    close: roundTo(c.close + basis, decimals),
    volume: c.volume,
  }));
}

/**
 * Fallback: derives spot-anchored Silver (XAG/USD) candles from live Gold candles
 * only if direct Bitget XAGUSDT OHLC is unreachable.
 */
export function deriveSilverCandlesFromGold(goldCandles: Candle[], spotXag: number): Candle[] {
  if (!goldCandles.length || !Number.isFinite(spotXag) || spotXag <= 0) return [];
  const lastGold = goldCandles[goldCandles.length - 1].close;
  if (!Number.isFinite(lastGold) || lastGold <= 0) return [];

  const beta = 1.25;
  const decimals = SYMBOLS.XAG.decimals;
  const rand = mulberry32(43219);

  return goldCandles.map((g, idx) => {
    const relOpen = (g.open - lastGold) / lastGold;
    const relHigh = (g.high - lastGold) / lastGold;
    const relLow = (g.low - lastGold) / lastGold;
    const relClose = (g.close - lastGold) / lastGold;
    const micro = idx === goldCandles.length - 1 ? 0 : (rand() - 0.5) * 0.00035;

    const open = spotXag * (1 + relOpen * beta + micro);
    const close = idx === goldCandles.length - 1 ? spotXag : spotXag * (1 + relClose * beta + micro);
    const high = Math.max(open, close, spotXag * (1 + relHigh * beta + Math.abs(micro)));
    const low = Math.min(open, close, spotXag * (1 + relLow * beta - Math.abs(micro)));

    return {
      time: g.time,
      open: roundTo(open, decimals),
      high: roundTo(high, decimals),
      low: roundTo(low, decimals),
      close: roundTo(close, decimals),
      volume: roundTo(g.volume * 6.5, 1),
    };
  });
}

/**
 * Updates the rightmost candle (or appends a new bar) from a live price tick.
 * Returns the SAME array reference if nothing changed (prevents useless re-renders).
 */
export function applyTickToCandles(
  candles: Candle[],
  price: number,
  tf: TimeframeKey,
  decimals: number
): Candle[] {
  if (!candles.length || !Number.isFinite(price)) return candles;
  const tfSec = TIMEFRAME_MAP[tf].seconds;
  const nowSec = Math.floor(Date.now() / 1000);
  const bucket = nowSec - (nowSec % tfSec);
  const rounded = roundTo(price, decimals);

  const last = candles[candles.length - 1];
  if (bucket <= last.time) {
    const nextHigh = Math.max(last.high, rounded);
    const nextLow = Math.min(last.low, rounded);
    if (last.close === rounded && last.high === nextHigh && last.low === nextLow) {
      return candles;
    }
    const next = candles.slice();
    next[next.length - 1] = {
      ...last,
      high: nextHigh,
      low: nextLow,
      close: rounded,
    };
    return next;
  }

  // New candle bucket opened
  const next = candles.slice();
  if (bucket - last.time <= tfSec * 4) {
    next.push({
      time: bucket,
      open: last.close,
      high: Math.max(last.close, rounded),
      low: Math.min(last.close, rounded),
      close: rounded,
      volume: 0,
    });
    if (next.length > 240) next.shift();
  } else {
    next[next.length - 1] = {
      ...last,
      high: Math.max(last.high, rounded),
      low: Math.min(last.low, rounded),
      close: rounded,
    };
  }
  return next;
}

/**
 * Merges a streaming live OHLC bar from WebSocket (preserves exact intrabar high/low wicks & volume).
 */
export function mergeLiveCandle(
  candles: Candle[],
  incoming: Candle,
  decimals: number
): Candle[] {
  if (!Number.isFinite(incoming.time) || !Number.isFinite(incoming.close)) return candles;
  const bar: Candle = {
    time: incoming.time,
    open: roundTo(incoming.open, decimals),
    high: roundTo(incoming.high, decimals),
    low: roundTo(incoming.low, decimals),
    close: roundTo(incoming.close, decimals),
    volume: Number.isFinite(incoming.volume) ? incoming.volume : 0,
  };

  if (!candles.length) return [bar];
  const last = candles[candles.length - 1];

  if (bar.time === last.time) {
    if (
      last.open === bar.open &&
      last.high === bar.high &&
      last.low === bar.low &&
      last.close === bar.close &&
      Math.abs(last.volume - bar.volume) < 0.0001
    ) {
      return candles;
    }
    const next = candles.slice();
    next[next.length - 1] = bar;
    return next;
  }

  if (bar.time > last.time) {
    const next = candles.slice();
    next.push(bar);
    if (next.length > 240) next.shift();
    return next;
  }

  return candles;
}

/**
 * Computes 14-bar Average True Range (ATR) for scale-aware swing filtering.
 */
export function computeATR(candles: Candle[], period = 14): number {
  const n = candles.length;
  if (n < 2) return 0;
  const start = Math.max(1, n - period * 3);
  let trSum = 0;
  let count = 0;
  for (let i = start; i < n; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
    if (tr > 0) {
      trSum += tr;
      count++;
    }
  }
  if (count === 0) {
    // Fallback strictly to visible high-low span / 20 if all bars are flat
    let hi = -Infinity;
    let lo = Infinity;
    for (let i = Math.max(0, n - 50); i < n; i++) {
      if (candles[i].high > hi) hi = candles[i].high;
      if (candles[i].low < lo) lo = candles[i].low;
    }
    return Math.max((hi - lo) / 20, (candles[n - 1].close || 1) * 0.00005);
  }
  return trSum / count;
}

interface SwingSettings {
  left: number;
  right: number;
  atrMult: number;
  minBars: number;
}

/**
 * Tuned specifically for crisp, responsive HH/HL/LH/LL detection across 1M, 5M, 15M, 1H, 4H.
 * Uses right=2 on 1M/5M balanced (instead of 4) so fresh swings appear quickly with zero lag feel.
 */
export function getSwingSettings(
  tf: TimeframeKey,
  sensitivity: SwingSensitivity
): SwingSettings {
  if (tf === '1M') {
    if (sensitivity === 'tight') return { left: 2, right: 1, atrMult: 0.75, minBars: 2 };
    if (sensitivity === 'major') return { left: 5, right: 4, atrMult: 2.15, minBars: 6 };
    return { left: 3, right: 2, atrMult: 1.25, minBars: 3 }; // balanced
  }
  if (tf === '5M') {
    if (sensitivity === 'tight') return { left: 2, right: 1, atrMult: 0.7, minBars: 2 };
    if (sensitivity === 'major') return { left: 5, right: 4, atrMult: 2.0, minBars: 5 };
    return { left: 3, right: 2, atrMult: 1.15, minBars: 3 }; // balanced
  }
  if (tf === '15M') {
    if (sensitivity === 'tight') return { left: 2, right: 1, atrMult: 0.6, minBars: 2 };
    if (sensitivity === 'major') return { left: 4, right: 3, atrMult: 1.8, minBars: 5 };
    return { left: 3, right: 2, atrMult: 1.0, minBars: 3 };
  }
  if (tf === '1H') {
    if (sensitivity === 'tight') return { left: 2, right: 1, atrMult: 0.55, minBars: 2 };
    if (sensitivity === 'major') return { left: 4, right: 3, atrMult: 1.65, minBars: 4 };
    return { left: 2, right: 2, atrMult: 0.9, minBars: 3 };
  }
  // 4H
  if (sensitivity === 'tight') return { left: 1, right: 1, atrMult: 0.45, minBars: 2 };
  if (sensitivity === 'major') return { left: 3, right: 3, atrMult: 1.5, minBars: 4 };
  return { left: 2, right: 2, atrMult: 0.85, minBars: 3 };
}

/**
 * Plateau-safe, ATR-filtered alternating swing detector (HH, HL, LH, LL).
 * Fixes both classic 1M/5M bugs:
 *  1) Equal-high / equal-low / flat-top candles no longer drop valid swing highs/lows.
 *  2) ATR prominence + bar-spacing filter removes noisy micro-wobbles while keeping real swings crisp.
 */
export function detectPivots(
  candles: Candle[],
  tf: TimeframeKey,
  sensitivity: SwingSensitivity = 'balanced'
): { pivots: PivotPoint[]; atr: number } {
  const n = candles.length;
  const atr = computeATR(candles, 14);
  const cfg = getSwingSettings(tf, sensitivity);
  if (n < cfg.left + cfg.right + 4) return { pivots: [], atr };

  const minMove = Math.max(atr * cfg.atrMult, (candles[n - 1].close || 1) * 0.00008);

  // Step 1: Collect plateau-safe fractal swing candidates
  // Left allows equal (<= / >=), right requires strictly lower/higher so flat double-tops
  // select their clean rightmost edge instead of rejecting every bar.
  const candidates: Array<{ index: number; time: number; price: number; type: 'high' | 'low' }> = [];

  for (let i = cfg.left; i < n - cfg.right; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    let isHigh = true;
    let isLow = true;
    let minLeftH = h;
    let maxLeftL = l;

    for (let j = i - cfg.left; j < i; j++) {
      const ch = candles[j].high;
      const cl = candles[j].low;
      if (ch > h) isHigh = false;
      if (cl < l) isLow = false;
      if (ch < minLeftH) minLeftH = ch;
      if (cl > maxLeftL) maxLeftL = cl;
      if (!isHigh && !isLow) break;
    }

    if (isHigh || isLow) {
      let strictlyDropsRight = false;
      let strictlyRisesRight = false;
      for (let j = i + 1; j <= i + cfg.right; j++) {
        const ch = candles[j].high;
        const cl = candles[j].low;
        if (ch > h) isHigh = false;
        else if (ch < h) strictlyDropsRight = true;
        if (cl < l) isLow = false;
        else if (cl > l) strictlyRisesRight = true;
        // For equal-right plateaus, defer peak selection to the rightmost bar of the plateau
        if (j === i + 1 && ch === h) isHigh = false;
        if (j === i + 1 && cl === l) isLow = false;
        if (!isHigh && !isLow) break;
      }
      if (!strictlyDropsRight && minLeftH === h) isHigh = false;
      if (!strictlyRisesRight && maxLeftL === l) isLow = false;
    }

    if (isHigh && !isLow) {
      candidates.push({ index: i, time: candles[i].time, price: h, type: 'high' });
    } else if (isLow && !isHigh) {
      candidates.push({ index: i, time: candles[i].time, price: l, type: 'low' });
    } else if (isHigh && isLow) {
      // Outside engulfing bar — classify by whichever wick extends farther
      const mid = (candles[i].open + candles[i].close) / 2;
      if (h - mid >= mid - l) {
        candidates.push({ index: i, time: candles[i].time, price: h, type: 'high' });
      } else {
        candidates.push({ index: i, time: candles[i].time, price: l, type: 'low' });
      }
    }
  }

  // Step 2: Also run a direct ATR ZigZag merge so fast V-reversals inside noisy 1M/5M
  // moves are never missed and consecutive pivots strictly alternate with real leg size.
  const zigzag: Array<{ index: number; time: number; price: number; type: 'high' | 'low' }> = [];
  for (const c of candidates) {
    const prev = zigzag[zigzag.length - 1];
    if (!prev) {
      zigzag.push(c);
      continue;
    }

    if (prev.type === c.type) {
      // Same-side pivot: always push to the more extreme high/low
      if (
        (c.type === 'high' && c.price >= prev.price) ||
        (c.type === 'low' && c.price <= prev.price)
      ) {
        zigzag[zigzag.length - 1] = c;
      }
      continue;
    }

    // Opposite-side pivot: require real ATR reversal distance OR strong enough bar distance
    const dist = Math.abs(c.price - prev.price);
    const barGap = c.index - prev.index;
    const isStrongReversal = dist >= minMove * 1.45;
    if (dist >= minMove && (barGap >= cfg.minBars || isStrongReversal)) {
      zigzag.push(c);
    }
  }

  // Safety check: if a strict filter returned too few swings on an ultra-quiet chart (<4),
  // soften prominence automatically once so the trader always sees clean structure.
  let finalSwings = zigzag;
  if (zigzag.length < 4 && candidates.length >= 4) {
    const softMove = minMove * 0.45;
    const alt: typeof zigzag = [];
    for (const c of candidates) {
      const prev = alt[alt.length - 1];
      if (!prev) {
        alt.push(c);
      } else if (prev.type === c.type) {
        if (
          (c.type === 'high' && c.price >= prev.price) ||
          (c.type === 'low' && c.price <= prev.price)
        ) {
          alt[alt.length - 1] = c;
        }
      } else if (Math.abs(c.price - prev.price) >= softMove) {
        alt.push(c);
      }
    }
    if (alt.length > zigzag.length) finalSwings = alt;
  }

  // Step 3: Classify each swing strictly against the prior swing of the SAME type (HH/LH, HL/LL)
  let prevHigh: number | null = null;
  let prevLow: number | null = null;
  let prevAny: number | null = null;

  const pivots: PivotPoint[] = finalSwings.map((p) => {
    let label: PivotLabel;
    if (p.type === 'high') {
      if (prevHigh === null) label = 'H';
      else label = p.price >= prevHigh ? 'HH' : 'LH';
      prevHigh = p.price;
    } else {
      if (prevLow === null) label = 'L';
      else label = p.price >= prevLow ? 'HL' : 'LL';
      prevLow = p.price;
    }
    const prominence = prevAny !== null && atr > 0 ? Math.abs(p.price - prevAny) / atr : 1;
    prevAny = p.price;
    return { ...p, label, prominence };
  });

  return { pivots, atr };
}

/**
 * Detects clean BOS (Break of Structure) & CHoCH (Change of Character) horizontal breaks
 * when a candle closes beyond the most recent confirmed swing high or swing low.
 */
function detectStructureBreaks(candles: Candle[], pivots: PivotPoint[]): StructureBreak[] {
  if (pivots.length < 3 || candles.length < 10) return [];
  const breaks: StructureBreak[] = [];

  // Track the active unbroken swing high and swing low
  let activeHigh: PivotPoint | null = null;
  let activeLow: PivotPoint | null = null;
  let activeTrend: 'bull' | 'bear' | null = null;
  let pCursor = 0;

  for (let i = 0; i < candles.length; i++) {
    while (pCursor < pivots.length && pivots[pCursor].index < i - 1) {
      const pv = pivots[pCursor];
      if (pv.type === 'high') activeHigh = pv;
      else activeLow = pv;
      pCursor++;
    }

    const close = candles[i].close;
    if (activeHigh && close > activeHigh.price) {
      const kind: 'BOS' | 'CHoCH' = activeTrend === 'bear' ? 'CHoCH' : 'BOS';
      breaks.push({
        fromIndex: activeHigh.index,
        toIndex: i,
        price: activeHigh.price,
        direction: 'bull',
        kind,
      });
      activeTrend = 'bull';
      activeHigh = null; // consume once broken
    } else if (activeLow && close < activeLow.price) {
      const kind: 'BOS' | 'CHoCH' = activeTrend === 'bull' ? 'CHoCH' : 'BOS';
      breaks.push({
        fromIndex: activeLow.index,
        toIndex: i,
        price: activeLow.price,
        direction: 'bear',
        kind,
      });
      activeTrend = 'bear';
      activeLow = null; // consume once broken
    }
  }

  // Keep only the most recent 4 breaks so the chart stays clean & readable
  return breaks.slice(-4);
}

export function analyzeStructure(
  candles: Candle[],
  daily: DailyLevels,
  tf: TimeframeKey,
  spotPrice: number,
  sensitivity: SwingSensitivity = 'balanced'
): StructureAnalysis {
  const { pivots, atr } = detectPivots(candles, tf, sensitivity);
  const breaks = detectStructureBreaks(candles, pivots);

  let latestHigh: PivotPoint | undefined;
  let latestLow: PivotPoint | undefined;
  for (let i = pivots.length - 1; i >= 0; i--) {
    if (!latestHigh && pivots[i].type === 'high') latestHigh = pivots[i];
    if (!latestLow && pivots[i].type === 'low') latestLow = pivots[i];
    if (latestHigh && latestLow) break;
  }

  const n = candles.length;
  const fallbackStart = Math.max(0, n - 40);
  let fallbackHigh = Math.max(spotPrice, daily.todayHigh);
  let fallbackLow = Math.min(spotPrice, daily.todayLow);
  let fallbackHighIdx = Math.max(0, n - 1);
  let fallbackLowIdx = Math.max(0, n - 1);
  if (n > 0) {
    fallbackHigh = -Infinity;
    fallbackLow = Infinity;
    for (let i = fallbackStart; i < n; i++) {
      if (candles[i].high > fallbackHigh) {
        fallbackHigh = candles[i].high;
        fallbackHighIdx = i;
      }
      if (candles[i].low < fallbackLow) {
        fallbackLow = candles[i].low;
        fallbackLowIdx = i;
      }
    }
  }

  const swingHigh = latestHigh ? latestHigh.price : fallbackHigh;
  const swingHighIndex = latestHigh ? latestHigh.index : fallbackHighIdx;
  const swingLow = latestLow ? latestLow.price : fallbackLow;
  const swingLowIndex = latestLow ? latestLow.index : fallbackLowIdx;
  const swingHighLabel: PivotLabel = latestHigh ? latestHigh.label : 'H';
  const swingLowLabel: PivotLabel = latestLow ? latestLow.label : 'L';

  // Find live unconfirmed extreme after the last confirmed pivot (for dashed live forming leg)
  let pendingExtreme: StructureAnalysis['pendingExtreme'] = null;
  const lastPivot = pivots[pivots.length - 1];
  if (lastPivot && n > lastPivot.index + 1) {
    const wantType: 'high' | 'low' = lastPivot.type === 'high' ? 'low' : 'high';
    let bestIdx = lastPivot.index + 1;
    let bestPrice = wantType === 'high' ? candles[bestIdx].high : candles[bestIdx].low;
    for (let i = lastPivot.index + 2; i < n; i++) {
      const v = wantType === 'high' ? candles[i].high : candles[i].low;
      if ((wantType === 'high' && v >= bestPrice) || (wantType === 'low' && v <= bestPrice)) {
        bestPrice = v;
        bestIdx = i;
      }
    }
    if (Math.abs(bestPrice - lastPivot.price) >= atr * 0.35) {
      pendingExtreme = { index: bestIdx, price: bestPrice, type: wantType };
    }
  }

  const lastBreak = breaks[breaks.length - 1];
  let structBias: StructureBias = 'RANGING';
  let structLabel = 'RANGING (MIXED)';
  let structHint = 'Price is rotating sideways — wait for a clean swing break.';

  if (spotPrice < swingLow) {
    structBias = 'BEARISH';
    structLabel = 'BEAR BOS (BREAK)';
    structHint = 'Sellers broke below the latest Swing Low — downside momentum active.';
  } else if (spotPrice > swingHigh) {
    structBias = 'BULLISH';
    structLabel = 'BULL BOS (BREAK)';
    structHint = 'Buyers broke above the latest Swing High — upside momentum active.';
  } else if (swingHighLabel === 'LH' && swingLowLabel === 'LL') {
    structBias = 'BEARISH';
    structLabel = 'BEARISH (LH/LL)';
    structHint = 'Downtrend intact — price is printing Lower Highs & Lower Lows.';
  } else if (swingHighLabel === 'HH' && swingLowLabel === 'HL') {
    structBias = 'BULLISH';
    structLabel = 'BULLISH (HH/HL)';
    structHint = 'Uptrend intact — price is printing Higher Highs & Higher Lows.';
  } else if (swingHighLabel === 'LH' && swingLowLabel === 'HL') {
    structBias = 'RANGING';
    structLabel = 'COMPRESS (LH/HL)';
    structHint = 'Tightening triangle — watch for expansion above LH or below HL.';
  } else if (swingHighLabel === 'HH' && swingLowLabel === 'LL') {
    structBias = 'RANGING';
    structLabel = 'EXPAND (HH/LL)';
    structHint = 'Both sides swept — wait for the next clean close to confirm direction.';
  } else if (lastBreak) {
    if (lastBreak.direction === 'bear') {
      structBias = 'BEARISH';
      structLabel = `BEARISH (${lastBreak.kind})`;
      structHint = `Recent bearish ${lastBreak.kind} — pullbacks into resistance favored for shorts.`;
    } else {
      structBias = 'BULLISH';
      structLabel = `BULLISH (${lastBreak.kind})`;
      structHint = `Recent bullish ${lastBreak.kind} — pullbacks into support favored for longs.`;
    }
  }

  return {
    pdh: daily.pdh,
    pdl: daily.pdl,
    swingHigh,
    swingHighIndex,
    swingHighLabel,
    swingLow,
    swingLowIndex,
    swingLowLabel,
    structLabel,
    structHint,
    structBias,
    pivots,
    breaks,
    pendingExtreme,
    lastPivotLabel: lastPivot ? lastPivot.label : '—',
    atr,
  };
}

/**
 * Formats remaining time until the current candle closes (e.g. "00:42" on 1M, "03:18" on 5M).
 */
export function formatCandleCountdown(tf: TimeframeKey, nowMs = Date.now()): string {
  const tfSec = TIMEFRAME_MAP[tf].seconds;
  const elapsed = Math.floor(nowMs / 1000) % tfSec;
  const rem = Math.max(0, tfSec - elapsed);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (tfSec >= 3600) {
    const h = Math.floor(rem / 3600);
    const m = Math.floor((rem % 3600) / 60);
    const s = rem % 60;
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }
  const m = Math.floor(rem / 60);
  const s = rem % 60;
  return `${pad(m)}:${pad(s)}`;
}
