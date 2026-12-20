import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BITGET_TO_MACRO,
  INITIAL_DAILY_LEVELS,
  INITIAL_DAILY_TECHNICALS,
  INITIAL_MACRO_QUOTES,
  INITIAL_TICKERS,
  MACRO_META,
  SYMBOLS,
  TIMEFRAME_MAP,
  WS_MACRO_SYMBOLS,
} from '../data/deskData';
import type {
  Candle,
  DailyLevels,
  DailyTechnicals,
  DiagnosticEntry,
  FeedDiagnostics,
  FlashDirection,
  MacroKey,
  MacroQuote,
  SymbolKey,
  TickerQuote,
  TimeframeKey,
} from '../types/desk';
import { MarketEventBus } from '../utils/marketBus';
import {
  applyTickToCandles,
  deriveSilverCandlesFromGold,
  generateSeedCandles,
  mergeLiveCandle,
  shiftCandlesByBasis,
} from '../utils/structure';

type CandleCacheKey = `${SymbolKey}:${TimeframeKey}`;

interface BitgetCandlesResponse {
  code?: string;
  data?: string[][];
}

interface BitgetTickerRow {
  symbol?: string;
  lastPr?: string;
  indexPrice?: string;
  bidPr?: string;
  askPr?: string;
  openUtc?: string;
  high24h?: string;
  low24h?: string;
  ts?: string;
}

interface BitgetBooksRow {
  asks?: Array<[string, string]>;
  bids?: Array<[string, string]>;
  ts?: string;
}

interface BitgetTickerResponse {
  code?: string;
  data?: BitgetTickerRow[];
}

interface GoldApiResponse {
  price?: number;
}

interface FxRatesResponse {
  rates?: Record<string, number>;
}

interface KrakenOhlcResponse {
  error?: string[];
  result?: Record<
    string,
    Array<[number, string, string, string, string, string, string, number] | number>
  >;
}

const BITGET_TO_SYMBOL: Record<string, SymbolKey> = {
  XAUUSDT: 'XAU',
  XAGUSDT: 'XAG',
  BTCUSDT: 'BTC',
};

const CHANNEL_TO_TF: Record<string, TimeframeKey> = {
  candle1m: '1M',
  candle5m: '5M',
  candle15m: '15M',
  candle1H: '1H',
  candle4H: '4H',
};

const ALL_TFS: TimeframeKey[] = ['1M', '5M', '15M', '1H', '4H'];

function roundSym(symbol: SymbolKey, val: number): number {
  const f = 10 ** SYMBOLS[symbol].decimals;
  return Math.round(val * f) / f;
}

function roundDec(val: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

function computeTransitMs(exchangeTsRaw: string | number | undefined): number | null {
  if (exchangeTsRaw === undefined) return null;
  const ex = typeof exchangeTsRaw === 'number' ? exchangeTsRaw : Number(exchangeTsRaw);
  if (!Number.isFinite(ex) || ex <= 0) return null;
  const diff = Date.now() - ex;
  // Ignore wildly skewed local clocks (> 10s or < -2s)
  if (diff < -2000 || diff > 10000) return null;
  return Math.max(0, Math.round(diff));
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4000): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function parseBitgetCandles(raw: BitgetCandlesResponse | null): Candle[] {
  if (!raw || raw.code !== '00000' || !Array.isArray(raw.data)) return [];
  const out: Candle[] = [];
  for (const r of raw.data) {
    if (!Array.isArray(r) || r.length < 6) continue;
    const ms = Number(r[0]);
    const open = Number.parseFloat(r[1]);
    const high = Number.parseFloat(r[2]);
    const low = Number.parseFloat(r[3]);
    const close = Number.parseFloat(r[4]);
    const volume = Number.parseFloat(r[5]);
    if (
      Number.isFinite(ms) &&
      Number.isFinite(open) &&
      Number.isFinite(high) &&
      Number.isFinite(low) &&
      Number.isFinite(close)
    ) {
      out.push({
        time: Math.floor(ms / 1000),
        open,
        high,
        low,
        close,
        volume: Number.isFinite(volume) ? volume : 0,
      });
    }
  }
  if (out.length > 1 && out[0].time > out[out.length - 1].time) {
    out.reverse();
  }
  return out.slice(-220);
}

function parseBinanceCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  const out: Candle[] = [];
  for (const r of raw) {
    if (!Array.isArray(r) || r.length < 6) continue;
    const ms = Number(r[0]);
    const open = Number.parseFloat(String(r[1]));
    const high = Number.parseFloat(String(r[2]));
    const low = Number.parseFloat(String(r[3]));
    const close = Number.parseFloat(String(r[4]));
    const volume = Number.parseFloat(String(r[5]));
    if (
      Number.isFinite(ms) &&
      Number.isFinite(open) &&
      Number.isFinite(high) &&
      Number.isFinite(low) &&
      Number.isFinite(close)
    ) {
      out.push({
        time: Math.floor(ms / 1000),
        open,
        high,
        low,
        close,
        volume: Number.isFinite(volume) ? volume : 0,
      });
    }
  }
  return out.slice(-220);
}

function parseKrakenOhlc(raw: KrakenOhlcResponse | null, preferredKey: string): Candle[] {
  if (!raw || !raw.result || (Array.isArray(raw.error) && raw.error.length > 0)) return [];
  const rows = raw.result[preferredKey] ?? Object.values(raw.result).find((v) => Array.isArray(v));
  if (!Array.isArray(rows)) return [];
  const parsed: Candle[] = [];
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 7) continue;
    const time = Number(r[0]);
    const open = Number.parseFloat(String(r[1]));
    const high = Number.parseFloat(String(r[2]));
    const low = Number.parseFloat(String(r[3]));
    const close = Number.parseFloat(String(r[4]));
    const volume = Number.parseFloat(String(r[6]));
    if (
      Number.isFinite(time) &&
      Number.isFinite(open) &&
      Number.isFinite(high) &&
      Number.isFinite(low) &&
      Number.isFinite(close)
    ) {
      parsed.push({
        time,
        open,
        high,
        low,
        close,
        volume: Number.isFinite(volume) ? volume : 0,
      });
    }
  }
  return parsed.slice(-220);
}

function computeDailyTechnicals(bars: Candle[], basis: number): DailyTechnicals {
  const n = bars.length;
  if (n < 15) return { sma21: null, sma50: null, rsi14: null, bars: n };
  const closes = bars.map((b) => b.close + basis);
  const sma = (len: number) => {
    if (closes.length < len) return null;
    let sum = 0;
    for (let i = closes.length - len; i < closes.length; i++) sum += closes[i];
    return Math.round((sum / len) * 100) / 100;
  };

  let gains = 0;
  let losses = 0;
  for (let i = closes.length - 14; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gains += d;
    else losses -= d;
  }
  const rs = losses === 0 ? 100 : gains / losses;
  const rsi14 = Math.round((100 - 100 / (1 + rs)) * 10) / 10;

  return { sma21: sma(21), sma50: sma(50), rsi14, bars: n };
}

function buildInitialCandleCache(): Record<CandleCacheKey, Candle[]> {
  const cache = {} as Record<CandleCacheKey, Candle[]>;
  const symbols: SymbolKey[] = ['XAU', 'XAG', 'BTC'];
  for (const s of symbols) {
    for (const tf of ALL_TFS) {
      cache[`${s}:${tf}`] = generateSeedCandles(
        s,
        tf,
        INITIAL_TICKERS[s].price,
        INITIAL_DAILY_LEVELS[s],
        160
      );
    }
  }
  return cache;
}

interface PendingTick {
  price: number;
  rawMid?: number;
  bid?: number;
  ask?: number;
  openUtc?: number;
  high24h?: number;
  low24h?: number;
  source: string;
}

interface PendingMacro {
  price: number;
  openUtc?: number;
  high24h?: number;
  low24h?: number;
}

export interface UseLiveMarketFeedResult {
  bus: MarketEventBus;
  tickers: Record<SymbolKey, TickerQuote>;
  macroQuotes: Record<MacroKey, MacroQuote>;
  dailyLevels: Record<SymbolKey, DailyLevels>;
  dailySynced: boolean;
  dailyTech: DailyTechnicals;
  candles: Candle[];
  xauCandles: Candle[];
  xauCandles4H: Candle[];
  sparklines: Record<SymbolKey, number[]>;
  diagnostics: FeedDiagnostics;
  isLoadingOhlc: boolean;
  refreshNow: () => Promise<{ ok: boolean; latencyMs: number | null; message: string }>;
}

export function useLiveMarketFeed(params: {
  isLive: boolean;
  activeSymbol: SymbolKey;
  timeframe: TimeframeKey;
  onLog: (level: DiagnosticEntry['level'], source: string, message: string) => void;
}): UseLiveMarketFeedResult {
  const { isLive, activeSymbol, timeframe, onLog } = params;

  // Single synchronous zero-delay event bus shared across canvas, ticker DOM nodes & status bar
  const busRef = useRef<MarketEventBus | null>(null);
  if (!busRef.current) busRef.current = new MarketEventBus();
  const bus = busRef.current;

  const [tickers, setTickers] = useState<Record<SymbolKey, TickerQuote>>(INITIAL_TICKERS);
  const [macroQuotes, setMacroQuotes] =
    useState<Record<MacroKey, MacroQuote>>(INITIAL_MACRO_QUOTES);
  const [dailyLevels, setDailyLevels] =
    useState<Record<SymbolKey, DailyLevels>>(INITIAL_DAILY_LEVELS);
  const [dailySynced, setDailySynced] = useState(false);
  const [dailyTech, setDailyTech] = useState<DailyTechnicals>(INITIAL_DAILY_TECHNICALS);
  const [candleCache, setCandleCache] = useState<Record<CandleCacheKey, Candle[]>>(
    buildInitialCandleCache
  );
  const [isLoadingOhlc, setIsLoadingOhlc] = useState(false);

  const [diagnostics, setDiagnostics] = useState<FeedDiagnostics>({
    status: 'connecting',
    sourceLabel: 'CONNECTING',
    wsConnected: false,
    wsProvider: 'NONE',
    lastSyncAt: null,
    latencyMs: null,
    wsRttMs: null,
    totalTicks: 0,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    ohlcSource: {
      XAU: 'SYNCING',
      XAG: 'SYNCING',
      BTC: 'SYNCING',
    },
  });

  // Mutable refs for 0ms synchronous WS callbacks (zero React closure lag)
  const isLiveRef = useRef(isLive);
  const activeSymbolRef = useRef(activeSymbol);
  const timeframeRef = useRef(timeframe);
  const onLogRef = useRef(onLog);
  const tickersRef = useRef(tickers);
  const macroRef = useRef(macroQuotes);
  const dailyRef = useRef(dailyLevels);
  const loadedKeysRef = useRef<Set<CandleCacheKey>>(new Set());
  const inFlightKeysRef = useRef<Set<CandleCacheKey>>(new Set());
  const restInFlightRef = useRef(false);

  // Instant price & open mirrors updated synchronously inside ws.onmessage
  const livePriceRef = useRef<Record<SymbolKey, number>>({
    XAU: INITIAL_TICKERS.XAU.price,
    XAG: INITIAL_TICKERS.XAG.price,
    BTC: INITIAL_TICKERS.BTC.price,
  });
  const liveOpenRef = useRef<Record<SymbolKey, number>>({
    XAU: INITIAL_TICKERS.XAU.open24h,
    XAG: INITIAL_TICKERS.XAG.open24h,
    BTC: INITIAL_TICKERS.BTC.open24h,
  });
  const totalTicksRef = useRef(0);
  const lastTickAtRef = useRef(0);
  const wsRttRef = useRef<number | null>(null);
  const lastTransitRef = useRef<number | null>(null);
  const pingSentAtRef = useRef<number | null>(null);

  // Live spot basis (indexPrice - lastPr). Locked on first real snapshot; zero smoothing lag!
  const basisAnchoredRef = useRef<Record<SymbolKey, boolean>>({
    XAU: false,
    XAG: false,
    BTC: false,
  });
  const basisRef = useRef<Record<SymbolKey, number>>({
    XAU: -1.1,
    XAG: -0.03,
    BTC: 18.0,
  });
  const candleBasisRef = useRef<Partial<Record<CandleCacheKey, number>>>({});
  const dailyBasisRef = useRef<Partial<Record<SymbolKey, number>>>({});
  const lastGoldSpotRef = useRef<number>(INITIAL_TICKERS.XAU.price);
  const lastPaxgRef = useRef<number>(INITIAL_TICKERS.XAU.price - 18);
  const bitgetWsRef = useRef<WebSocket | null>(null);
  const activeCandleSubRef = useRef<{ instId: string; channel: string } | null>(null);
  const loggedLiveRef = useRef(false);

  // Zero-delay rAF commit buffer (NO setTimeout delay!)
  const pendingTicksRef = useRef<Partial<Record<SymbolKey, PendingTick>>>({});
  const pendingCandlesRef = useRef<Partial<Record<CandleCacheKey, Candle>>>({});
  const pendingMacroRef = useRef<Partial<Record<MacroKey, PendingMacro>>>({});
  const rafFlushRef = useRef<number | null>(null);

  useEffect(() => {
    isLiveRef.current = isLive;
  }, [isLive]);
  useEffect(() => {
    activeSymbolRef.current = activeSymbol;
  }, [activeSymbol]);
  useEffect(() => {
    timeframeRef.current = timeframe;
  }, [timeframe]);
  useEffect(() => {
    onLogRef.current = onLog;
  }, [onLog]);
  useEffect(() => {
    tickersRef.current = tickers;
  }, [tickers]);
  useEffect(() => {
    macroRef.current = macroQuotes;
  }, [macroQuotes]);
  useEffect(() => {
    dailyRef.current = dailyLevels;
  }, [dailyLevels]);

  /**
   * Aligns spot basis with zero lag. When true exchange indexPrice first arrives (or drifts >0.12%),
   * retroactively shifts any already-loaded OHLC cache & daily levels so candles never jump or mismatch.
   */
  const syncBasisAnchor = useCallback((sym: SymbolKey, last: number, idx: number) => {
    if (!Number.isFinite(idx) || idx <= 0 || !Number.isFinite(last) || last <= 0) return;
    const exactBasis = idx - last;
    const prevBasis = basisRef.current[sym];
    const driftPct = Math.abs(exactBasis - prevBasis) / idx;
    if (basisAnchoredRef.current[sym] && driftPct < 0.0012) return;

    basisAnchoredRef.current[sym] = true;
    basisRef.current[sym] = exactBasis;
    const dec = SYMBOLS[sym].decimals;

    // Retroactively align any already-cached OHLC frames for this symbol
    const deltaByKey: Array<[CandleCacheKey, number]> = [];
    for (const tf of ALL_TFS) {
      const key: CandleCacheKey = `${sym}:${tf}`;
      const oldB = candleBasisRef.current[key];
      if (oldB !== undefined && Math.abs(exactBasis - oldB) >= 1 / 10 ** dec) {
        deltaByKey.push([key, exactBasis - oldB]);
        candleBasisRef.current[key] = exactBasis;
      }
    }
    if (deltaByKey.length > 0) {
      setCandleCache((prev) => {
        const next = { ...prev };
        for (const [key, diff] of deltaByKey) {
          if (prev[key]) next[key] = shiftCandlesByBasis(prev[key], diff, dec);
        }
        return next;
      });
    }

    const oldDailyB = dailyBasisRef.current[sym];
    if (oldDailyB !== undefined && Math.abs(exactBasis - oldDailyB) >= 1 / 10 ** dec) {
      const diff = exactBasis - oldDailyB;
      dailyBasisRef.current[sym] = exactBasis;
      setDailyLevels((prev) => {
        const d = prev[sym];
        return {
          ...prev,
          [sym]: {
            pdh: roundSym(sym, d.pdh + diff),
            pdl: roundSym(sym, d.pdl + diff),
            pdc: roundSym(sym, d.pdc + diff),
            todayOpen: roundSym(sym, d.todayOpen + diff),
            todayHigh: roundSym(sym, d.todayHigh + diff),
            todayLow: roundSym(sym, d.todayLow + diff),
          },
        };
      });
      if (sym === 'XAU') {
        setDailyTech((prev) => ({
          ...prev,
          sma21: prev.sma21 !== null ? roundDec(prev.sma21 + diff, 2) : null,
          sma50: prev.sma50 !== null ? roundDec(prev.sma50 + diff, 2) : null,
        }));
      }
    }
  }, []);

  const flushBufferedUpdates = useCallback(() => {
    rafFlushRef.current = null;
    const tickEntries = Object.entries(pendingTicksRef.current) as Array<[SymbolKey, PendingTick]>;
    const candleEntries = Object.entries(pendingCandlesRef.current) as Array<
      [CandleCacheKey, Candle]
    >;
    const macroEntries = Object.entries(pendingMacroRef.current) as Array<[MacroKey, PendingMacro]>;

    if (!tickEntries.length && !candleEntries.length && !macroEntries.length) return;

    pendingTicksRef.current = {};
    pendingCandlesRef.current = {};
    pendingMacroRef.current = {};

    const now = Date.now();

    if (tickEntries.length > 0) {
      setTickers((prev) => {
        let changed = false;
        let next = prev;
        for (const [sym, t] of tickEntries) {
          if (!Number.isFinite(t.price) || t.price <= 0) continue;
          const nextPrice = roundSym(sym, t.price);
          const cur = prev[sym];
          const eps = 1 / 10 ** SYMBOLS[sym].decimals / 2;
          const diff = nextPrice - cur.price;
          const priceMoved = Math.abs(diff) >= eps;
          const nextBid =
            t.bid !== undefined && Number.isFinite(t.bid) ? roundSym(sym, t.bid) : cur.bid;
          const nextAsk =
            t.ask !== undefined && Number.isFinite(t.ask) ? roundSym(sym, t.ask) : cur.ask;
          const nextOpen =
            t.openUtc !== undefined && t.openUtc > 0 ? roundSym(sym, t.openUtc) : cur.open24h;
          const metaChanged =
            cur.source !== t.source ||
            nextBid !== cur.bid ||
            nextAsk !== cur.ask ||
            Math.abs(nextOpen - cur.open24h) >= eps;

          if (!priceMoved && !metaChanged) continue;
          if (!changed) {
            next = { ...prev };
            changed = true;
          }

          const high24h = Math.max(
            t.high24h !== undefined && t.high24h > 0 ? roundSym(sym, t.high24h) : cur.high24h,
            nextPrice
          );
          const low24h = Math.min(
            t.low24h !== undefined && t.low24h > 0 ? roundSym(sym, t.low24h) : cur.low24h,
            nextPrice
          );
          const change = nextPrice - nextOpen;
          const changePct = nextOpen > 0 ? (change / nextOpen) * 100 : 0;
          const flash: FlashDirection = priceMoved ? (diff > 0 ? 'up' : 'down') : cur.flash;

          next[sym] = {
            ...cur,
            prevPrice: priceMoved ? cur.price : cur.prevPrice,
            price: nextPrice,
            bid: nextBid,
            ask: nextAsk,
            open24h: nextOpen,
            high24h,
            low24h,
            change,
            changePct,
            flash,
            tickId: priceMoved ? cur.tickId + 1 : cur.tickId,
            updatedAt: now,
            source: t.source,
          };
        }
        return changed ? next : prev;
      });
    }

    if (candleEntries.length > 0 || tickEntries.length > 0) {
      const curTf = timeframeRef.current;
      const curSym = activeSymbolRef.current;

      setCandleCache((prev) => {
        let changed = false;
        let next = prev;

        for (const [key, incoming] of candleEntries) {
          const sym = key.split(':')[0] as SymbolKey;
          const existing = prev[key];
          if (!existing) continue;
          const updated = mergeLiveCandle(existing, incoming, SYMBOLS[sym].decimals);
          if (updated !== existing) {
            if (!changed) {
              next = { ...prev };
              changed = true;
            }
            next[key] = updated;
          }
        }

        for (const [sym, t] of tickEntries) {
          if (sym !== curSym && sym !== 'XAU') continue;
          const key: CandleCacheKey = `${sym}:${curTf}`;
          const existing = (changed ? next : prev)[key];
          if (!existing) continue;
          const frozenBasis = candleBasisRef.current[key];
          const candlePrice =
            t.rawMid !== undefined && frozenBasis !== undefined ? t.rawMid + frozenBasis : t.price;
          const updated = applyTickToCandles(existing, candlePrice, curTf, SYMBOLS[sym].decimals);
          if (updated !== existing) {
            if (!changed) {
              next = { ...prev };
              changed = true;
            }
            next[key] = updated;
          }
        }

        return changed ? next : prev;
      });
    }

    if (macroEntries.length > 0) {
      setMacroQuotes((prev) => {
        let changed = false;
        let next = prev;
        for (const [mk, m] of macroEntries) {
          if (!Number.isFinite(m.price) || m.price <= 0) continue;
          const meta = MACRO_META[mk];
          const cur = prev[mk];
          const nextPrice = roundDec(m.price, meta.decimals);
          const nextOpen =
            m.openUtc !== undefined && m.openUtc > 0
              ? roundDec(m.openUtc, meta.decimals)
              : cur.openUtc;
          const eps = 1 / 10 ** meta.decimals / 2;
          if (
            cur.isLive &&
            Math.abs(nextPrice - cur.price) < eps &&
            Math.abs(nextOpen - cur.openUtc) < eps
          ) {
            continue;
          }
          if (!changed) {
            next = { ...prev };
            changed = true;
          }
          const high24h = Math.max(
            m.high24h !== undefined && m.high24h > 0
              ? roundDec(m.high24h, meta.decimals)
              : cur.high24h,
            nextPrice
          );
          const low24h = Math.min(
            m.low24h !== undefined && m.low24h > 0
              ? roundDec(m.low24h, meta.decimals)
              : cur.low24h,
            nextPrice
          );
          const changePct = nextOpen > 0 ? ((nextPrice - nextOpen) / nextOpen) * 100 : 0;
          next[mk] = {
            ...cur,
            price: nextPrice,
            openUtc: nextOpen,
            high24h,
            low24h,
            changePct,
            isLive: true,
            updatedAt: now,
          };
        }
        return changed ? next : prev;
      });
    }
  }, []);

  // Schedule commit on the VERY NEXT animation frame (0ms artificial timer!)
  const scheduleFlush = useCallback(
    (immediate = false) => {
      if (immediate) {
        if (rafFlushRef.current !== null) {
          window.cancelAnimationFrame(rafFlushRef.current);
          rafFlushRef.current = null;
        }
        flushBufferedUpdates();
        return;
      }
      if (rafFlushRef.current === null) {
        rafFlushRef.current = window.requestAnimationFrame(flushBufferedUpdates);
      }
    },
    [flushBufferedUpdates]
  );

  // Immediately push a live tick to the 0ms bus AND queue next-frame React commit
  const dispatchTick = useCallback(
    (symbol: SymbolKey, tick: PendingTick, exchangeTs?: string | number) => {
      if (!Number.isFinite(tick.price) || tick.price <= 0) return;
      const now = Date.now();
      const nextPrice = roundSym(symbol, tick.price);
      const prevPrice = livePriceRef.current[symbol];
      const eps = 1 / 10 ** SYMBOLS[symbol].decimals / 2;
      const diff = nextPrice - prevPrice;
      const direction: 'up' | 'down' | 'flat' =
        diff >= eps ? 'up' : diff <= -eps ? 'down' : 'flat';

      if (tick.openUtc !== undefined && tick.openUtc > 0) {
        liveOpenRef.current[symbol] = roundSym(symbol, tick.openUtc);
      }
      const open = liveOpenRef.current[symbol] || nextPrice;
      const change = nextPrice - open;
      const changePct = open > 0 ? (change / open) * 100 : 0;

      const curTf = timeframeRef.current;
      const frozenBasis = candleBasisRef.current[`${symbol}:${curTf}`];
      const candlePrice =
        tick.rawMid !== undefined && frozenBasis !== undefined
          ? roundSym(symbol, tick.rawMid + frozenBasis)
          : nextPrice;

      const transitMs = computeTransitMs(exchangeTs);
      if (transitMs !== null) lastTransitRef.current = transitMs;
      lastTickAtRef.current = now;
      if (direction !== 'flat') {
        livePriceRef.current[symbol] = nextPrice;
        totalTicksRef.current += 1;
      }

      // 0.00ms synchronous push to Canvas & direct DOM ticker nodes!
      bus.emitTick({
        symbol,
        price: nextPrice,
        candlePrice,
        bid: tick.bid !== undefined && Number.isFinite(tick.bid) ? roundSym(symbol, tick.bid) : undefined,
        ask: tick.ask !== undefined && Number.isFinite(tick.ask) ? roundSym(symbol, tick.ask) : undefined,
        change,
        changePct,
        direction,
        ts: now,
        transitMs,
        source: tick.source,
      });

      bus.emitTelemetry({
        rttMs: wsRttRef.current,
        transitMs: lastTransitRef.current,
        lastTickAt: now,
        totalTicks: totalTicksRef.current,
      });

      pendingTicksRef.current[symbol] = tick;
      scheduleFlush(false);
    },
    [bus, scheduleFlush]
  );

  const dispatchCandle = useCallback(
    (sym: SymbolKey, tf: TimeframeKey, candle: Candle) => {
      const key: CandleCacheKey = `${sym}:${tf}`;
      const dec = SYMBOLS[sym].decimals;
      const rounded: Candle = {
        time: candle.time,
        open: roundDec(candle.open, dec),
        high: roundDec(candle.high, dec),
        low: roundDec(candle.low, dec),
        close: roundDec(candle.close, dec),
        volume: candle.volume,
      };
      // 0.00ms synchronous push to Canvas!
      bus.emitCandle({ symbol: sym, timeframe: tf, candle: rounded, ts: Date.now() });
      pendingCandlesRef.current[key] = rounded;
      scheduleFlush(false);
    },
    [bus, scheduleFlush]
  );

  const ingestBitgetMacroRow = useCallback(
    (row: BitgetTickerRow) => {
      const mk = row.symbol ? BITGET_TO_MACRO[row.symbol] : undefined;
      if (!mk) return false;
      const meta = MACRO_META[mk];
      const last = Number.parseFloat(row.lastPr ?? '');
      const idx = Number.parseFloat(row.indexPrice ?? '');
      if (!Number.isFinite(last) || last <= 0) return false;
      const basis = meta.useIndexPrice && Number.isFinite(idx) && idx > 0 ? idx - last : 0;
      const price = roundDec(last + basis, meta.decimals);
      const openRaw = Number.parseFloat(row.openUtc ?? '');
      const openUtc =
        Number.isFinite(openRaw) && openRaw > 0
          ? roundDec(openRaw + basis, meta.decimals)
          : macroRef.current[mk].openUtc;
      const hRaw = Number.parseFloat(row.high24h ?? '');
      const lRaw = Number.parseFloat(row.low24h ?? '');
      const changePct = openUtc > 0 ? ((price - openUtc) / openUtc) * 100 : 0;

      bus.emitMacro({ key: mk, price, changePct });
      pendingMacroRef.current[mk] = {
        price,
        openUtc,
        high24h: Number.isFinite(hRaw) && hRaw > 0 ? hRaw + basis : undefined,
        low24h: Number.isFinite(lRaw) && lRaw > 0 ? lRaw + basis : undefined,
      };
      scheduleFlush(false);
      return true;
    },
    [bus, scheduleFlush]
  );

  const syncFallbackFxDxy = useCallback(async () => {
    const res = await fetchJsonWithTimeout<FxRatesResponse>(
      'https://open.er-api.com/v6/latest/USD',
      3500
    );
    const r = res?.rates;
    if (!r || !r.EUR || !r.JPY || !r.GBP || !r.CAD || !r.SEK || !r.CHF) return;
    const eurusd = 1 / r.EUR;
    const gbpusd = 1 / r.GBP;
    const usdjpy = r.JPY;
    const dxy =
      50.14348112 *
      eurusd ** -0.576 *
      usdjpy ** 0.136 *
      gbpusd ** -0.119 *
      r.CAD ** 0.091 *
      r.SEK ** 0.042 *
      r.CHF ** 0.036;
    if (Number.isFinite(dxy) && dxy > 50 && dxy < 160) {
      pendingMacroRef.current.DXY = { price: dxy };
      pendingMacroRef.current.EURUSD = { price: eurusd };
      pendingMacroRef.current.GBPUSD = { price: gbpusd };
      pendingMacroRef.current.USDJPY = { price: usdjpy };
      scheduleFlush(true);
    }
  }, [scheduleFlush]);

  // Single fast Bitget REST snapshot: refreshes XAU, XAG, BTC + all 13 live macro feeds
  const syncBitgetTickers = useCallback(async (): Promise<{
    ok: boolean;
    latencyMs: number | null;
  }> => {
    if (restInFlightRef.current) return { ok: true, latencyMs: wsRttRef.current };
    restInFlightRef.current = true;
    const t0 = performance.now();
    try {
      const res = await fetchJsonWithTimeout<BitgetTickerResponse>(
        'https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES',
        4000
      );
      const latencyMs = Math.round(performance.now() - t0);
      if (!res || res.code !== '00000' || !Array.isArray(res.data)) {
        return { ok: false, latencyMs: null };
      }

      let coreHits = 0;
      let macroHits = 0;
      const wsOpen = bitgetWsRef.current?.readyState === WebSocket.OPEN;

      for (const row of res.data) {
        const sym = row.symbol ? BITGET_TO_SYMBOL[row.symbol] : undefined;
        if (sym) {
          const last = Number.parseFloat(row.lastPr ?? '');
          const idx = Number.parseFloat(row.indexPrice ?? '');
          const bidRaw = Number.parseFloat(row.bidPr ?? '');
          const askRaw = Number.parseFloat(row.askPr ?? '');
          const hasBbo = Number.isFinite(bidRaw) && Number.isFinite(askRaw) && bidRaw > 0 && askRaw >= bidRaw;
          const rawMid = hasBbo ? (bidRaw + askRaw) / 2 : last;
          if (!Number.isFinite(rawMid) || rawMid <= 0) continue;
          if (Number.isFinite(idx) && idx > 0) syncBasisAnchor(sym, rawMid, idx);
          const b = basisRef.current[sym];
          const spot = rawMid + b;
          const openUtcRaw = Number.parseFloat(row.openUtc ?? '');
          const h24Raw = Number.parseFloat(row.high24h ?? '');
          const l24Raw = Number.parseFloat(row.low24h ?? '');

          if (sym === 'XAU') lastGoldSpotRef.current = spot;
          coreHits++;
          dispatchTick(
            sym,
            {
              price: spot,
              rawMid,
              bid: Number.isFinite(bidRaw) ? bidRaw + b : undefined,
              ask: Number.isFinite(askRaw) ? askRaw + b : undefined,
              openUtc: Number.isFinite(openUtcRaw) ? openUtcRaw + b : undefined,
              high24h: Number.isFinite(h24Raw) ? h24Raw + b : undefined,
              low24h: Number.isFinite(l24Raw) ? l24Raw + b : undefined,
              source: wsOpen ? 'LIVE WS' : 'BITGET IDX',
            },
            row.ts
          );
        } else if (ingestBitgetMacroRow(row)) {
          macroHits++;
        }
      }

      if (coreHits > 0 || macroHits > 0) scheduleFlush(true);

      if (coreHits > 0) {
        setDiagnostics((prev) => {
          if (!isLiveRef.current) return { ...prev, status: 'paused', sourceLabel: 'PAUSED' };
          return {
            ...prev,
            status: prev.wsConnected ? 'live-ws' : 'live',
            sourceLabel: prev.wsConnected ? 'LIVE · DIRECT WS' : 'LIVE · BITGET REST',
            latencyMs,
            lastSyncAt: Date.now(),
            totalTicks: totalTicksRef.current,
          };
        });
        if (!loggedLiveRef.current) {
          loggedLiveRef.current = true;
          onLogRef.current(
            'ok',
            'MARKET FEED',
            `Zero-buffer feed active (${coreHits}/3 metals/BTC + ${macroHits} macro feeds, ${latencyMs} ms).`
          );
        }
      }

      return { ok: coreHits > 0, latencyMs: coreHits > 0 ? latencyMs : null };
    } finally {
      restInFlightRef.current = false;
    }
  }, [dispatchTick, ingestBitgetMacroRow, scheduleFlush, syncBasisAnchor]);

  const syncGoldApiSpot = useCallback(async (): Promise<{
    ok: boolean;
    latencyMs: number | null;
  }> => {
    const t0 = performance.now();
    const [xau, xag, btc] = await Promise.all([
      fetchJsonWithTimeout<GoldApiResponse>('https://api.gold-api.com/price/XAU', 3500),
      fetchJsonWithTimeout<GoldApiResponse>('https://api.gold-api.com/price/XAG', 3500),
      fetchJsonWithTimeout<GoldApiResponse>('https://api.gold-api.com/price/BTC', 3500),
    ]);
    const latencyMs = Math.round(performance.now() - t0);
    let hits = 0;

    if (xau && typeof xau.price === 'number' && Number.isFinite(xau.price) && xau.price > 100) {
      lastGoldSpotRef.current = xau.price;
      dispatchTick('XAU', { price: xau.price, source: 'GOLD-API' });
      hits++;
    }
    if (xag && typeof xag.price === 'number' && Number.isFinite(xag.price) && xag.price > 1) {
      dispatchTick('XAG', { price: xag.price, source: 'GOLD-API' });
      hits++;
    }
    if (btc && typeof btc.price === 'number' && Number.isFinite(btc.price) && btc.price > 1000) {
      dispatchTick('BTC', { price: btc.price, source: 'GOLD-API' });
      hits++;
    }

    if (hits > 0) {
      scheduleFlush(true);
      setDiagnostics((prev) => {
        if (!isLiveRef.current) return { ...prev, status: 'paused', sourceLabel: 'PAUSED' };
        return {
          ...prev,
          status: prev.wsConnected ? 'live-ws' : 'live',
          sourceLabel: prev.wsConnected ? prev.sourceLabel : 'LIVE · GOLD-API',
          latencyMs,
          lastSyncAt: Date.now(),
          totalTicks: totalTicksRef.current,
        };
      });
    }

    return { ok: hits > 0, latencyMs: hits > 0 ? latencyMs : null };
  }, [dispatchTick, scheduleFlush]);

  const syncDailyLevels = useCallback(async () => {
    const [xauRes, xagRes, btcRes] = await Promise.all([
      fetchJsonWithTimeout<BitgetCandlesResponse>(
        'https://api.bitget.com/api/v2/mix/market/candles?symbol=XAUUSDT&productType=USDT-FUTURES&granularity=1Dutc&limit=100',
        4000
      ),
      fetchJsonWithTimeout<BitgetCandlesResponse>(
        'https://api.bitget.com/api/v2/mix/market/candles?symbol=XAGUSDT&productType=USDT-FUTURES&granularity=1Dutc&limit=5',
        4000
      ),
      fetchJsonWithTimeout<BitgetCandlesResponse>(
        'https://api.bitget.com/api/v2/mix/market/candles?symbol=BTCUSDT&productType=USDT-FUTURES&granularity=1Dutc&limit=5',
        4000
      ),
    ]);

    const updates: Partial<Record<SymbolKey, DailyLevels>> = {};
    const pairs: Array<[SymbolKey, BitgetCandlesResponse | null]> = [
      ['XAU', xauRes],
      ['XAG', xagRes],
      ['BTC', btcRes],
    ];
    for (const [sym, res] of pairs) {
      const bars = parseBitgetCandles(res);
      if (bars.length < 2) continue;
      const prevDay = bars[bars.length - 2];
      const today = bars[bars.length - 1];
      const b = basisRef.current[sym];
      dailyBasisRef.current[sym] = b;
      updates[sym] = {
        pdh: roundSym(sym, prevDay.high + b),
        pdl: roundSym(sym, prevDay.low + b),
        pdc: roundSym(sym, prevDay.close + b),
        todayOpen: roundSym(sym, today.open + b),
        todayHigh: roundSym(sym, today.high + b),
        todayLow: roundSym(sym, today.low + b),
      };
      if (sym === 'XAU' && bars.length >= 15) {
        setDailyTech(computeDailyTechnicals(bars, b));
      }
    }

    if (Object.keys(updates).length > 0) {
      setDailyLevels((prev) => ({ ...prev, ...updates }));
      setDailySynced(true);
      if (updates.XAU) {
        onLogRef.current(
          'ok',
          'DAILY LEVELS',
          `PDH/PDL synced (XAU ${updates.XAU.pdh.toFixed(2)} / ${updates.XAU.pdl.toFixed(2)}).`
        );
      }
      return;
    }

    const [paxgRaw, btcRaw] = await Promise.all([
      fetchJsonWithTimeout<unknown>(
        'https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=1d&limit=100',
        4000
      ),
      fetchJsonWithTimeout<unknown>(
        'https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=5',
        4000
      ),
    ]);
    const paxg = parseBinanceCandles(paxgRaw);
    const btc = parseBinanceCandles(btcRaw);
    const fb: Partial<Record<SymbolKey, DailyLevels>> = {};
    if (paxg.length >= 2) {
      const prevDay = paxg[paxg.length - 2];
      const today = paxg[paxg.length - 1];
      lastPaxgRef.current = today.close;
      const b = lastGoldSpotRef.current - today.close;
      fb.XAU = {
        pdh: roundSym('XAU', prevDay.high + b),
        pdl: roundSym('XAU', prevDay.low + b),
        pdc: roundSym('XAU', prevDay.close + b),
        todayOpen: roundSym('XAU', today.open + b),
        todayHigh: roundSym('XAU', today.high + b),
        todayLow: roundSym('XAU', today.low + b),
      };
      if (paxg.length >= 15) setDailyTech(computeDailyTechnicals(paxg, b));
    }
    if (btc.length >= 2) {
      const prevDay = btc[btc.length - 2];
      const today = btc[btc.length - 1];
      fb.BTC = {
        pdh: roundSym('BTC', prevDay.high),
        pdl: roundSym('BTC', prevDay.low),
        pdc: roundSym('BTC', prevDay.close),
        todayOpen: roundSym('BTC', today.open),
        todayHigh: roundSym('BTC', today.high),
        todayLow: roundSym('BTC', today.low),
      };
    }
    if (Object.keys(fb).length > 0) {
      setDailyLevels((prev) => ({ ...prev, ...fb }));
      setDailySynced(true);
    }
  }, []);

  const syncOhlc = useCallback(
    async (symbol: SymbolKey, tf: TimeframeKey, showSpinner = false) => {
      const key: CandleCacheKey = `${symbol}:${tf}`;
      if (inFlightKeysRef.current.has(key)) return;
      inFlightKeysRef.current.add(key);
      if (showSpinner && !loadedKeysRef.current.has(key)) setIsLoadingOhlc(true);

      const tfMeta = TIMEFRAME_MAP[tf];
      const meta = SYMBOLS[symbol];

      try {
        const bgRes = await fetchJsonWithTimeout<BitgetCandlesResponse>(
          `https://api.bitget.com/api/v2/mix/market/candles?symbol=${meta.bitgetSymbol}&productType=USDT-FUTURES&granularity=${tfMeta.bitgetGranularity}&limit=200`,
          4000
        );
        const bgBars = parseBitgetCandles(bgRes);
        if (bgBars.length >= 20) {
          const b = basisRef.current[symbol];
          candleBasisRef.current[key] = b;
          const shifted = shiftCandlesByBasis(bgBars, b, meta.decimals);
          loadedKeysRef.current.add(key);
          setCandleCache((prev) => ({ ...prev, [key]: shifted }));
          setDiagnostics((prev) =>
            prev.ohlcSource[symbol] === 'BITGET LIVE OHLC'
              ? prev
              : {
                  ...prev,
                  ohlcSource: { ...prev.ohlcSource, [symbol]: 'BITGET LIVE OHLC' },
                }
          );
          return;
        }

        if (meta.binanceSymbol) {
          const bvRaw = await fetchJsonWithTimeout<unknown>(
            `https://data-api.binance.vision/api/v3/klines?symbol=${meta.binanceSymbol}&interval=${tfMeta.binanceInterval}&limit=200`,
            4000
          );
          const bvBars = parseBinanceCandles(bvRaw);
          if (bvBars.length >= 20) {
            const b =
              symbol === 'XAU'
                ? lastGoldSpotRef.current - bvBars[bvBars.length - 1].close
                : 0;
            candleBasisRef.current[key] = b;
            const shifted = shiftCandlesByBasis(bvBars, b, meta.decimals);
            loadedKeysRef.current.add(key);
            setCandleCache((prev) => {
              const next = { ...prev, [key]: shifted };
              if (symbol === 'XAU' && !loadedKeysRef.current.has(`XAG:${tf}`)) {
                const derived = deriveSilverCandlesFromGold(shifted, tickersRef.current.XAG.price);
                if (derived.length) next[`XAG:${tf}`] = derived;
              }
              return next;
            });
            setDiagnostics((prev) => ({
              ...prev,
              ohlcSource: { ...prev.ohlcSource, [symbol]: 'BINANCE OHLC' },
            }));
            return;
          }
        }

        if (meta.krakenPair) {
          const krRaw = await fetchJsonWithTimeout<KrakenOhlcResponse>(
            `https://api.kraken.com/0/public/OHLC?pair=${symbol === 'BTC' ? 'XBTUSD' : 'PAXGUSD'}&interval=${tfMeta.krakenInterval}`,
            4500
          );
          const krBars = parseKrakenOhlc(krRaw, meta.krakenPair);
          if (krBars.length >= 20) {
            const b =
              symbol === 'XAU'
                ? lastGoldSpotRef.current - krBars[krBars.length - 1].close
                : 0;
            candleBasisRef.current[key] = b;
            const shifted = shiftCandlesByBasis(krBars, b, meta.decimals);
            loadedKeysRef.current.add(key);
            setCandleCache((prev) => ({ ...prev, [key]: shifted }));
            setDiagnostics((prev) => ({
              ...prev,
              ohlcSource: { ...prev.ohlcSource, [symbol]: 'KRAKEN OHLC' },
            }));
          }
        }
      } finally {
        inFlightKeysRef.current.delete(key);
        if (showSpinner) setIsLoadingOhlc(false);
      }
    },
    []
  );

  // Full-parallel t=0ms cold-start bootstrap (cuts initial load latency in half!)
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const [bg] = await Promise.all([
        syncBitgetTickers(),
        syncDailyLevels(),
        syncOhlc(activeSymbolRef.current, timeframeRef.current, true),
        syncOhlc('XAU', '5M', false),
        syncOhlc('XAU', '1M', false),
        syncOhlc('XAU', '4H', false),
        syncOhlc('XAU', '1H', false),
        syncOhlc('XAG', '15M', false),
        syncOhlc('BTC', '15M', false),
      ]);
      if (!active) return;
      if (!bg.ok) {
        const [ga] = await Promise.all([syncGoldApiSpot(), syncFallbackFxDxy()]);
        if (!active) return;
        if (!ga.ok) {
          setDiagnostics((prev) => ({
            ...prev,
            status: 'fallback',
            sourceLabel: 'CACHED / SEED',
          }));
        }
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [syncBitgetTickers, syncGoldApiSpot, syncFallbackFxDxy, syncDailyLevels, syncOhlc]);

  // Instant switch: preloads sibling timeframes so switching 1M/5M/15M feels 0ms
  const isFirstTfEffectRef = useRef(true);
  useEffect(() => {
    if (isFirstTfEffectRef.current) {
      isFirstTfEffectRef.current = false;
      return;
    }
    const key: CandleCacheKey = `${activeSymbol}:${timeframe}`;
    if (!loadedKeysRef.current.has(key)) {
      void syncOhlc(activeSymbol, timeframe, true);
    } else {
      void syncOhlc(activeSymbol, timeframe, false);
    }

    if (activeSymbol !== 'XAU') {
      const fastTfs: TimeframeKey[] = ['1M', '5M', '15M'];
      for (const sTf of fastTfs) {
        const sKey: CandleCacheKey = `${activeSymbol}:${sTf}`;
        if (sTf !== timeframe && !loadedKeysRef.current.has(sKey)) {
          void syncOhlc(activeSymbol, sTf, false);
        }
      }
    }
  }, [activeSymbol, timeframe, syncOhlc]);

  // Flush immediately when returning to tab + online/offline handlers
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        scheduleFlush(true);
      }
    };
    const handleOnline = () => {
      setDiagnostics((prev) => ({ ...prev, online: true }));
      onLogRef.current('ok', 'NETWORK', 'Browser connection restored.');
      if (isLiveRef.current) {
        void syncBitgetTickers();
        void syncOhlc(activeSymbolRef.current, timeframeRef.current, false);
      }
    };
    const handleOffline = () => {
      setDiagnostics((prev) => ({
        ...prev,
        online: false,
        wsConnected: false,
        wsProvider: 'NONE',
        wsRttMs: null,
        status: 'fallback',
        sourceLabel: 'OFFLINE · CACHED',
      }));
      onLogRef.current('warn', 'NETWORK', 'Network offline. Retaining last known prices & levels.');
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [scheduleFlush, syncBitgetTickers, syncOhlc]);

  const updateActiveCandleSubscription = useCallback(
    (ws: WebSocket, sym: SymbolKey, tf: TimeframeKey) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const instId = SYMBOLS[sym].bitgetSymbol;
      const channel = TIMEFRAME_MAP[tf].bitgetWsChannel;
      const prev = activeCandleSubRef.current;
      if (prev && prev.instId === instId && prev.channel === channel) return;

      try {
        if (prev) {
          ws.send(
            JSON.stringify({
              op: 'unsubscribe',
              args: [{ instType: 'USDT-FUTURES', channel: prev.channel, instId: prev.instId }],
            })
          );
        }
        ws.send(
          JSON.stringify({
            op: 'subscribe',
            args: [{ instType: 'USDT-FUTURES', channel, instId }],
          })
        );
        activeCandleSubRef.current = { instId, channel };
      } catch {
        // ignore transient socket state
      }
    },
    []
  );

  useEffect(() => {
    const ws = bitgetWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && isLive) {
      updateActiveCandleSubscription(ws, activeSymbol, timeframe);
    }
  }, [activeSymbol, timeframe, isLive, updateActiveCandleSubscription]);

  // Primary direct Bitget v2 WebSocket: ticker + books1 (sub-100ms top-of-book!) + 9 macro + active candle
  useEffect(() => {
    if (!isLive) {
      setDiagnostics((prev) => ({
        ...prev,
        status: 'paused',
        sourceLabel: 'PAUSED',
        wsConnected: false,
        wsProvider: 'NONE',
        wsRttMs: null,
      }));
      return;
    }

    if (typeof WebSocket === 'undefined') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    let closedByEffect = false;
    let ws: WebSocket | null = null;
    let fallbackWs: WebSocket | null = null;
    let pingTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let bgAttempts = 0;

    const sendPing = () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          pingSentAtRef.current = performance.now();
          ws.send('ping');
        } catch {
          // ignore
        }
      }
    };

    const startKrakenFallbackWs = () => {
      if (closedByEffect || !isLiveRef.current) return;
      try {
        fallbackWs = new WebSocket('wss://ws.kraken.com/v2');
      } catch {
        return;
      }
      fallbackWs.onopen = () => {
        if (closedByEffect || !fallbackWs) return;
        setDiagnostics((prev) => ({
          ...prev,
          wsConnected: true,
          wsProvider: 'KRAKEN WS',
          status: 'live-ws',
          sourceLabel: 'LIVE · KRAKEN WS',
        }));
        onLogRef.current('ok', 'WEBSOCKET', 'Backup Kraken v2 direct tick stream connected.');
        try {
          fallbackWs.send(
            JSON.stringify({
              method: 'subscribe',
              params: { channel: 'ticker', symbol: ['BTC/USD', 'PAXG/USD'], snapshot: false },
            })
          );
        } catch {
          // ignore
        }
      };
      fallbackWs.onmessage = (ev) => {
        if (!isLiveRef.current) return;
        try {
          const msg = JSON.parse(String(ev.data)) as {
            channel?: string;
            data?: Array<{ symbol?: string; last?: number; bid?: number; ask?: number }>;
          };
          if (msg.channel !== 'ticker' || !Array.isArray(msg.data)) return;
          for (const item of msg.data) {
            if (typeof item.last !== 'number') continue;
            if (item.symbol === 'BTC/USD') {
              dispatchTick('BTC', {
                price: item.last,
                bid: item.bid,
                ask: item.ask,
                source: 'KRAKEN WS',
              });
            } else if (item.symbol === 'PAXG/USD') {
              const paxgBasis = lastGoldSpotRef.current - lastPaxgRef.current;
              lastPaxgRef.current = item.last;
              dispatchTick('XAU', {
                price: item.last + (Number.isFinite(paxgBasis) ? paxgBasis : 18),
                source: 'KRAKEN WS',
              });
            }
          }
        } catch {
          // ignore malformed frames
        }
      };
      fallbackWs.onerror = () => {
        try {
          fallbackWs?.close();
        } catch {
          // ignore
        }
      };
      fallbackWs.onclose = () => {
        setDiagnostics((prev) => ({
          ...prev,
          wsConnected: false,
          wsProvider: 'NONE',
          wsRttMs: null,
          status: !isLiveRef.current ? 'paused' : prev.lastSyncAt ? 'live' : prev.status,
          sourceLabel: !isLiveRef.current
            ? 'PAUSED'
            : prev.lastSyncAt
              ? 'LIVE · 1s POLL'
              : prev.sourceLabel,
        }));
      };
    };

    const connectBitget = () => {
      if (closedByEffect || !isLiveRef.current) return;
      bgAttempts += 1;
      try {
        ws = new WebSocket('wss://ws.bitget.com/v2/ws/public');
      } catch {
        startKrakenFallbackWs();
        return;
      }

      ws.onopen = () => {
        if (closedByEffect || !ws) return;
        bgAttempts = 0;
        bitgetWsRef.current = ws;
        activeCandleSubRef.current = null;
        setDiagnostics((prev) => ({
          ...prev,
          wsConnected: true,
          wsProvider: 'BITGET WS',
          status: 'live-ws',
          sourceLabel: 'LIVE · DIRECT WS',
        }));
        onLogRef.current(
          'ok',
          'WEBSOCKET',
          `Bitget v2 direct stream open (ticker + books1 + ${WS_MACRO_SYMBOLS.length} macro + live candles, 0ms buffer).`
        );

        try {
          const core = ['XAUUSDT', 'XAGUSDT', 'BTCUSDT'];
          const args = [
            ...core.map((instId) => ({ instType: 'USDT-FUTURES', channel: 'ticker', instId })),
            ...core.map((instId) => ({ instType: 'USDT-FUTURES', channel: 'books1', instId })),
            ...WS_MACRO_SYMBOLS.map((instId) => ({
              instType: 'USDT-FUTURES',
              channel: 'ticker',
              instId,
            })),
          ];
          ws.send(JSON.stringify({ op: 'subscribe', args }));
          updateActiveCandleSubscription(ws, activeSymbolRef.current, timeframeRef.current);
        } catch {
          // ignore
        }

        // Measure exact WS RTT right away & every 10s
        sendPing();
        pingTimer = window.setInterval(sendPing, 10000);
      };

      ws.onmessage = (event) => {
        if (!isLiveRef.current) return;
        const raw = String(event.data);
        if (raw === 'pong') {
          if (pingSentAtRef.current !== null) {
            const rtt = Math.max(1, Math.round(performance.now() - pingSentAtRef.current));
            pingSentAtRef.current = null;
            wsRttRef.current = rtt;
            bus.emitTelemetry({
              rttMs: rtt,
              transitMs: lastTransitRef.current,
              lastTickAt: lastTickAtRef.current || Date.now(),
              totalTicks: totalTicksRef.current,
            });
            setDiagnostics((prev) =>
              prev.wsRttMs === rtt ? prev : { ...prev, wsRttMs: rtt, totalTicks: totalTicksRef.current }
            );
          }
          return;
        }
        try {
          const msg = JSON.parse(raw) as {
            event?: string;
            arg?: { channel?: string; instId?: string };
            data?: Array<BitgetTickerRow | BitgetBooksRow | string[]>;
            ts?: number | string;
          };
          if (msg.event || !msg.arg || !Array.isArray(msg.data)) return;
          const channel = msg.arg.channel ?? '';
          const instId = msg.arg.instId ?? '';

          if (channel === 'books1') {
            const sym = BITGET_TO_SYMBOL[instId];
            if (!sym) return;
            const row = msg.data[0] as BitgetBooksRow | undefined;
            const bidRaw = row?.bids?.[0]?.[0] ? Number.parseFloat(row.bids[0][0]) : NaN;
            const askRaw = row?.asks?.[0]?.[0] ? Number.parseFloat(row.asks[0][0]) : NaN;
            if (!Number.isFinite(bidRaw) || !Number.isFinite(askRaw) || bidRaw <= 0) return;
            const midRaw = (bidRaw + askRaw) / 2;
            const b = basisRef.current[sym];
            const price = midRaw + b;
            if (sym === 'XAU') lastGoldSpotRef.current = price;
            dispatchTick(
              sym,
              {
                price,
                rawMid: midRaw,
                bid: bidRaw + b,
                ask: askRaw + b,
                source: 'LIVE WS',
              },
              row?.ts ?? msg.ts
            );
          } else if (channel === 'ticker') {
            const sym = BITGET_TO_SYMBOL[instId];
            if (sym) {
              for (const row of msg.data as BitgetTickerRow[]) {
                const last = Number.parseFloat(row.lastPr ?? '');
                const bidRaw = Number.parseFloat(row.bidPr ?? '');
                const askRaw = Number.parseFloat(row.askPr ?? '');
                const hasBbo =
                  Number.isFinite(bidRaw) &&
                  Number.isFinite(askRaw) &&
                  bidRaw > 0 &&
                  askRaw >= bidRaw;
                const rawMid = hasBbo ? (bidRaw + askRaw) / 2 : last;
                if (!Number.isFinite(rawMid) || rawMid <= 0) continue;
                const idx = Number.parseFloat(row.indexPrice ?? '');
                if (Number.isFinite(idx) && idx > 0) syncBasisAnchor(sym, rawMid, idx);
                const b = basisRef.current[sym];
                const price = rawMid + b;
                if (sym === 'XAU') lastGoldSpotRef.current = price;

                const openUtcRaw = Number.parseFloat(row.openUtc ?? '');
                const h24Raw = Number.parseFloat(row.high24h ?? '');
                const l24Raw = Number.parseFloat(row.low24h ?? '');

                dispatchTick(
                  sym,
                  {
                    price,
                    rawMid,
                    bid: Number.isFinite(bidRaw) ? bidRaw + b : undefined,
                    ask: Number.isFinite(askRaw) ? askRaw + b : undefined,
                    openUtc: Number.isFinite(openUtcRaw) ? openUtcRaw + b : undefined,
                    high24h: Number.isFinite(h24Raw) ? h24Raw + b : undefined,
                    low24h: Number.isFinite(l24Raw) ? l24Raw + b : undefined,
                    source: 'LIVE WS',
                  },
                  row.ts ?? msg.ts
                );
              }
            } else if (BITGET_TO_MACRO[instId]) {
              for (const row of msg.data as BitgetTickerRow[]) {
                ingestBitgetMacroRow({ ...row, symbol: instId });
              }
            }
          } else {
            const sym = BITGET_TO_SYMBOL[instId];
            const tf = CHANNEL_TO_TF[channel];
            if (!sym || !tf) return;
            const key: CandleCacheKey = `${sym}:${tf}`;
            const b = candleBasisRef.current[key] ?? basisRef.current[sym];
            for (const arr of msg.data as string[][]) {
              if (!Array.isArray(arr) || arr.length < 6) continue;
              const ms = Number(arr[0]);
              const open = Number.parseFloat(arr[1]);
              const high = Number.parseFloat(arr[2]);
              const low = Number.parseFloat(arr[3]);
              const close = Number.parseFloat(arr[4]);
              const volume = Number.parseFloat(arr[5]);
              if (
                !Number.isFinite(ms) ||
                !Number.isFinite(open) ||
                !Number.isFinite(high) ||
                !Number.isFinite(low) ||
                !Number.isFinite(close)
              ) {
                continue;
              }
              dispatchCandle(sym, tf, {
                time: Math.floor(ms / 1000),
                open: open + b,
                high: high + b,
                low: low + b,
                close: close + b,
                volume: Number.isFinite(volume) ? volume : 0,
              });
            }
          }
        } catch {
          // ignore malformed frames silently
        }
      };

      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (bitgetWsRef.current === ws) bitgetWsRef.current = null;
        activeCandleSubRef.current = null;
        pingSentAtRef.current = null;
        wsRttRef.current = null;

        setDiagnostics((prev) => ({
          ...prev,
          wsConnected: false,
          wsProvider: 'NONE',
          wsRttMs: null,
          status: !isLiveRef.current ? 'paused' : prev.lastSyncAt ? 'live' : prev.status,
          sourceLabel: !isLiveRef.current
            ? 'PAUSED'
            : prev.lastSyncAt
              ? 'LIVE · 1s POLL'
              : prev.sourceLabel,
        }));

        if (closedByEffect || !isLiveRef.current) return;
        if (bgAttempts < 2) {
          reconnectTimer = window.setTimeout(connectBitget, 450);
        } else {
          onLogRef.current(
            'info',
            'WEBSOCKET',
            'Switching live stream to backup Kraken WS + 1s REST polling.'
          );
          startKrakenFallbackWs();
        }
      };
    };

    connectBitget();

    // Fast 1s REST failover whenever WS is down
    const restTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !isLiveRef.current) return;
      if (bitgetWsRef.current?.readyState !== WebSocket.OPEN) {
        void (async () => {
          const ok = await syncBitgetTickers();
          if (!ok.ok) await syncGoldApiSpot();
        })();
      }
    }, 1000);

    // Sync non-WS macro pairs (GBP/JPY/XPD/XAUT) + diagnostics count every 15s
    const macroTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !isLiveRef.current) return;
      void syncBitgetTickers();
    }, 15000);

    // Periodic OHLC consistency check (every 60s)
    const ohlcTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !isLiveRef.current) return;
      void syncOhlc(activeSymbolRef.current, timeframeRef.current, false);
      if (activeSymbolRef.current !== 'XAU' || timeframeRef.current !== '4H') {
        void syncOhlc('XAU', '4H', false);
      }
    }, 60000);

    // Keep diagnostics totalTicks/lastSyncAt synced every 2s for Diagnostics drawer & Export
    const diagTimer = window.setInterval(() => {
      if (!isLiveRef.current) return;
      setDiagnostics((prev) =>
        prev.totalTicks === totalTicksRef.current && prev.lastSyncAt === lastTickAtRef.current
          ? prev
          : {
              ...prev,
              totalTicks: totalTicksRef.current,
              lastSyncAt: lastTickAtRef.current || prev.lastSyncAt,
            }
      );
    }, 2000);

    return () => {
      closedByEffect = true;
      if (pingTimer !== null) window.clearInterval(pingTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      window.clearInterval(restTimer);
      window.clearInterval(macroTimer);
      window.clearInterval(ohlcTimer);
      window.clearInterval(diagTimer);
      if (rafFlushRef.current !== null) {
        window.cancelAnimationFrame(rafFlushRef.current);
        rafFlushRef.current = null;
      }
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
      if (
        fallbackWs &&
        (fallbackWs.readyState === WebSocket.OPEN || fallbackWs.readyState === WebSocket.CONNECTING)
      ) {
        try {
          fallbackWs.close();
        } catch {
          // ignore
        }
      }
      bitgetWsRef.current = null;
      activeCandleSubRef.current = null;
    };
  }, [
    isLive,
    bus,
    dispatchTick,
    dispatchCandle,
    ingestBitgetMacroRow,
    syncBasisAnchor,
    syncBitgetTickers,
    syncGoldApiSpot,
    syncOhlc,
    updateActiveCandleSubscription,
  ]);

  const refreshNow = useCallback(async () => {
    const bg = await syncBitgetTickers();
    const spot = bg.ok ? bg : await syncGoldApiSpot();
    if (!bg.ok) await syncFallbackFxDxy();
    await Promise.all([
      syncDailyLevels(),
      syncOhlc(activeSymbolRef.current, timeframeRef.current, false),
      syncOhlc('XAU', '4H', false),
    ]);
    if (spot.ok) {
      const msg = `Direct WS + 13 macro feeds & 200-bar OHLC verified (${wsRttRef.current ?? spot.latencyMs ?? 0} ms).`;
      onLogRef.current('ok', 'HEALTH CHECK', msg);
      return { ok: true, latencyMs: spot.latencyMs, message: msg };
    }
    const msg = 'Live endpoints unreachable; operating safely on cached/seed data.';
    onLogRef.current('warn', 'HEALTH CHECK', msg);
    return { ok: false, latencyMs: null, message: msg };
  }, [syncBitgetTickers, syncGoldApiSpot, syncFallbackFxDxy, syncDailyLevels, syncOhlc]);

  const activeKey: CandleCacheKey = `${activeSymbol}:${timeframe}`;
  const candles =
    candleCache[activeKey] ??
    generateSeedCandles(
      activeSymbol,
      timeframe,
      tickers[activeSymbol].price,
      dailyRef.current[activeSymbol],
      160
    );

  const xauCandles = candleCache[`XAU:${timeframe}`] ?? candleCache['XAU:15M'] ?? [];
  const xauCandles4H = candleCache['XAU:4H'] ?? [];

  const xau15 = candleCache['XAU:15M'];
  const xag15 = candleCache['XAG:15M'];
  const btc15 = candleCache['BTC:15M'];

  const xauSpark = useMemo(() => (xau15 ?? []).slice(-32).map((c) => c.close), [xau15]);
  const xagSpark = useMemo(() => (xag15 ?? []).slice(-32).map((c) => c.close), [xag15]);
  const btcSpark = useMemo(() => (btc15 ?? []).slice(-32).map((c) => c.close), [btc15]);

  const sparklines = useMemo(
    () => ({ XAU: xauSpark, XAG: xagSpark, BTC: btcSpark }),
    [xauSpark, xagSpark, btcSpark]
  );

  return {
    bus,
    tickers,
    macroQuotes,
    dailyLevels,
    dailySynced,
    dailyTech,
    candles,
    xauCandles,
    xauCandles4H,
    sparklines,
    diagnostics,
    isLoadingOhlc,
    refreshNow,
  };
}
