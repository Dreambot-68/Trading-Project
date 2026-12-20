import type {
  BiasSummary,
  DailyLevels,
  DailyTechnicals,
  DriverItem,
  MacroEvent,
  MacroKey,
  MacroQuote,
  SubRegime,
  SymbolKey,
  SymbolMeta,
  TickerQuote,
  TimeframeKey,
} from '../types/desk';

export const SYMBOL_ORDER: SymbolKey[] = ['XAU', 'XAG', 'BTC'];

export const SYMBOLS: Record<SymbolKey, SymbolMeta> = {
  XAU: {
    key: 'XAU',
    pair: 'XAU/USD',
    name: 'Gold Spot',
    shortName: 'GOLD',
    tvSymbol: 'OANDA:XAUUSD',
    exchange: 'OANDA',
    decimals: 2,
    accent: '#E5B454',
    accentBg: 'rgba(229, 180, 84, 0.12)',
    accentBorder: 'rgba(229, 180, 84, 0.45)',
    accentGlow: 'rgba(229, 180, 84, 0.14)',
    unit: 'oz',
    bitgetSymbol: 'XAUUSDT',
    binanceSymbol: 'PAXGUSDT',
    krakenPair: 'PAXGUSD',
  },
  XAG: {
    key: 'XAG',
    pair: 'XAG/USD',
    name: 'Silver Spot',
    shortName: 'SILVER',
    tvSymbol: 'OANDA:XAGUSD',
    exchange: 'OANDA',
    decimals: 3,
    accent: '#B4C3D8',
    accentBg: 'rgba(180, 195, 216, 0.12)',
    accentBorder: 'rgba(180, 195, 216, 0.45)',
    accentGlow: 'rgba(180, 195, 216, 0.12)',
    unit: 'oz',
    bitgetSymbol: 'XAGUSDT',
  },
  BTC: {
    key: 'BTC',
    pair: 'BTC/USD',
    name: 'Bitcoin',
    shortName: 'BITCOIN',
    tvSymbol: 'BITSTAMP:BTCUSD',
    exchange: 'BITSTAMP',
    decimals: 1,
    accent: '#F59E42',
    accentBg: 'rgba(245, 158, 66, 0.12)',
    accentBorder: 'rgba(245, 158, 66, 0.45)',
    accentGlow: 'rgba(245, 158, 66, 0.14)',
    unit: 'BTC',
    bitgetSymbol: 'BTCUSDT',
    binanceSymbol: 'BTCUSDT',
    krakenPair: 'XXBTZUSD',
  },
};

export interface MacroMeta {
  key: MacroKey;
  bitgetSymbol: string;
  label: string;
  name: string;
  decimals: number;
  useIndexPrice: boolean;
  inverseForGold?: boolean;
  showInStrip?: boolean;
  wsStream?: boolean;
}

export const MACRO_META: Record<MacroKey, MacroMeta> = {
  DXY: {
    key: 'DXY',
    bitgetSymbol: 'DXYUSDT',
    label: 'DXY',
    name: 'US Dollar Index',
    decimals: 2,
    useIndexPrice: true,
    inverseForGold: true,
    showInStrip: true,
    wsStream: true,
  },
  TLT: {
    key: 'TLT',
    bitgetSymbol: 'TLTUSDT',
    label: 'TLT',
    name: 'US 20+Y Treasury ETF (inverse yields)',
    decimals: 2,
    useIndexPrice: true,
    showInStrip: true,
    wsStream: true,
  },
  GDX: {
    key: 'GDX',
    bitgetSymbol: 'GDXUSDT',
    label: 'GDX',
    name: 'Gold Miners ETF',
    decimals: 2,
    useIndexPrice: true,
    showInStrip: true,
    wsStream: true,
  },
  SPY: {
    key: 'SPY',
    bitgetSymbol: 'SPYUSDT',
    label: 'SPY',
    name: 'S&P 500 ETF',
    decimals: 2,
    useIndexPrice: true,
    showInStrip: true,
    wsStream: true,
  },
  QQQ: {
    key: 'QQQ',
    bitgetSymbol: 'QQQUSDT',
    label: 'QQQ',
    name: 'Nasdaq 100 ETF',
    decimals: 2,
    useIndexPrice: true,
    showInStrip: false,
    wsStream: true,
  },
  UVXY: {
    key: 'UVXY',
    bitgetSymbol: 'UVXYUSDT',
    label: 'UVXY',
    name: 'VIX Short-Term Futures (1.5x)',
    decimals: 2,
    useIndexPrice: true,
    showInStrip: true,
    wsStream: true,
  },
  CL: {
    key: 'CL',
    bitgetSymbol: 'CLUSDT',
    label: 'WTI',
    name: 'WTI Crude Oil',
    decimals: 2,
    useIndexPrice: true,
    showInStrip: true,
    wsStream: true,
  },
  EURUSD: {
    key: 'EURUSD',
    bitgetSymbol: 'EURUSDUSDT',
    label: 'EUR/USD',
    name: 'Euro / US Dollar',
    decimals: 4,
    useIndexPrice: false,
    showInStrip: true,
    wsStream: true,
  },
  GBPUSD: {
    key: 'GBPUSD',
    bitgetSymbol: 'GBPUSDUSDT',
    label: 'GBP/USD',
    name: 'British Pound / US Dollar',
    decimals: 4,
    useIndexPrice: false,
    showInStrip: false,
    wsStream: false,
  },
  USDJPY: {
    key: 'USDJPY',
    bitgetSymbol: 'USDJPYUSDT',
    label: 'USD/JPY',
    name: 'US Dollar / Japanese Yen',
    decimals: 2,
    useIndexPrice: true,
    inverseForGold: true,
    showInStrip: true,
    wsStream: false,
  },
  XPT: {
    key: 'XPT',
    bitgetSymbol: 'XPTUSDT',
    label: 'XPT',
    name: 'Platinum Spot-Index',
    decimals: 1,
    useIndexPrice: true,
    showInStrip: false,
    wsStream: true,
  },
  XPD: {
    key: 'XPD',
    bitgetSymbol: 'XPDUSDT',
    label: 'XPD',
    name: 'Palladium Spot-Index',
    decimals: 1,
    useIndexPrice: true,
    showInStrip: false,
    wsStream: false,
  },
  XAUT: {
    key: 'XAUT',
    bitgetSymbol: 'XAUTUSDT',
    label: 'XAUT',
    name: 'Tether Gold',
    decimals: 2,
    useIndexPrice: true,
    showInStrip: false,
    wsStream: false,
  },
};

export const MACRO_STRIP_ORDER: MacroKey[] = [
  'DXY',
  'TLT',
  'GDX',
  'CL',
  'SPY',
  'UVXY',
  'EURUSD',
  'USDJPY',
];

export const BITGET_TO_MACRO: Record<string, MacroKey> = Object.values(MACRO_META).reduce(
  (acc, m) => {
    acc[m.bitgetSymbol] = m.key;
    return acc;
  },
  {} as Record<string, MacroKey>
);

export const WS_MACRO_SYMBOLS: string[] = Object.values(MACRO_META)
  .filter((m) => m.wsStream)
  .map((m) => m.bitgetSymbol);

export interface TimeframeMeta {
  key: TimeframeKey;
  label: string;
  tvInterval: string;
  bitgetGranularity: string;
  bitgetWsChannel: string;
  binanceInterval: string;
  krakenInterval: number;
  seconds: number;
  defaultVisible: number;
}

export const TIMEFRAMES: TimeframeMeta[] = [
  {
    key: '1M',
    label: '1M',
    tvInterval: '1',
    bitgetGranularity: '1m',
    bitgetWsChannel: 'candle1m',
    binanceInterval: '1m',
    krakenInterval: 1,
    seconds: 60,
    defaultVisible: 76,
  },
  {
    key: '5M',
    label: '5M',
    tvInterval: '5',
    bitgetGranularity: '5m',
    bitgetWsChannel: 'candle5m',
    binanceInterval: '5m',
    krakenInterval: 5,
    seconds: 300,
    defaultVisible: 78,
  },
  {
    key: '15M',
    label: '15M',
    tvInterval: '15',
    bitgetGranularity: '15m',
    bitgetWsChannel: 'candle15m',
    binanceInterval: '15m',
    krakenInterval: 15,
    seconds: 900,
    defaultVisible: 82,
  },
  {
    key: '1H',
    label: '1H',
    tvInterval: '60',
    bitgetGranularity: '1H',
    bitgetWsChannel: 'candle1H',
    binanceInterval: '1h',
    krakenInterval: 60,
    seconds: 3600,
    defaultVisible: 78,
  },
  {
    key: '4H',
    label: '4H',
    tvInterval: '240',
    bitgetGranularity: '4H',
    bitgetWsChannel: 'candle4H',
    binanceInterval: '4h',
    krakenInterval: 240,
    seconds: 14400,
    defaultVisible: 72,
  },
];

export const TIMEFRAME_MAP: Record<TimeframeKey, TimeframeMeta> = TIMEFRAMES.reduce(
  (acc, tf) => {
    acc[tf.key] = tf;
    return acc;
  },
  {} as Record<TimeframeKey, TimeframeMeta>
);

const NOW_SEED = Date.now();

// Verified Dec 17, 2026 spot & previous-UTC-day anchors (immediately replaced by live feeds)
export const INITIAL_DAILY_LEVELS: Record<SymbolKey, DailyLevels> = {
  XAU: {
    pdh: 3708.0,
    pdl: 3617.2,
    pdc: 3664.6,
    todayOpen: 3664.6,
    todayHigh: 3691.2,
    todayLow: 3656.8,
  },
  XAG: {
    pdh: 42.88,
    pdl: 41.41,
    pdc: 42.58,
    todayOpen: 42.58,
    todayHigh: 43.53,
    todayLow: 42.38,
  },
  BTC: {
    pdh: 45219.8,
    pdl: 42482.4,
    pdc: 44017.5,
    todayOpen: 44017.5,
    todayHigh: 45368.4,
    todayLow: 43844.7,
  },
};

export const INITIAL_DAILY_TECHNICALS: DailyTechnicals = {
  sma21: 3713.86,
  sma50: 3796.08,
  rsi14: 46.1,
  bars: 90,
};

export const INITIAL_TICKERS: Record<SymbolKey, TickerQuote> = {
  XAU: {
    symbol: 'XAU',
    price: 3686.26,
    prevPrice: 3686.26,
    bid: 3686.0,
    ask: 3686.2,
    open24h: 3664.6,
    high24h: 3691.2,
    low24h: 3617.2,
    change: 21.66,
    changePct: 0.59,
    flash: 'none',
    tickId: 0,
    updatedAt: NOW_SEED,
    source: 'SYNCING',
  },
  XAG: {
    symbol: 'XAG',
    price: 43.42,
    prevPrice: 43.42,
    bid: 43.41,
    ask: 43.42,
    open24h: 42.58,
    high24h: 43.53,
    low24h: 41.41,
    change: 0.84,
    changePct: 1.97,
    flash: 'none',
    tickId: 0,
    updatedAt: NOW_SEED,
    source: 'SYNCING',
  },
  BTC: {
    symbol: 'BTC',
    price: 44981.0,
    prevPrice: 44981.0,
    bid: 44980.0,
    ask: 44981.0,
    open24h: 44017.5,
    high24h: 45368.4,
    low24h: 42482.4,
    change: 963.5,
    changePct: 2.19,
    flash: 'none',
    tickId: 0,
    updatedAt: NOW_SEED,
    source: 'SYNCING',
  },
};

function makeMacroSeed(
  key: MacroKey,
  price: number,
  openUtc: number,
  high24h = price,
  low24h = price
): MacroQuote {
  const m = MACRO_META[key];
  const changePct = openUtc > 0 ? ((price - openUtc) / openUtc) * 100 : 0;
  return {
    key,
    label: m.label,
    price,
    openUtc,
    high24h,
    low24h,
    changePct,
    decimals: m.decimals,
    isLive: false,
    updatedAt: NOW_SEED,
  };
}

export const INITIAL_MACRO_QUOTES: Record<MacroKey, MacroQuote> = {
  DXY: makeMacroSeed('DXY', 106.12, 106.51, 106.72, 105.01),
  TLT: makeMacroSeed('TLT', 81.09, 81.52, 82.44, 81.17),
  GDX: makeMacroSeed('GDX', 77.27, 76.06, 77.8, 75.4),
  SPY: makeMacroSeed('SPY', 705.39, 698.75, 705.88, 688.62),
  QQQ: makeMacroSeed('QQQ', 651.82, 641.96, 653.0, 636.0),
  UVXY: makeMacroSeed('UVXY', 21.34, 22.17, 22.9, 21.1),
  CL: makeMacroSeed('CL', 79.38, 78.45, 79.9, 77.6),
  EURUSD: makeMacroSeed('EURUSD', 1.0724, 1.0692, 1.074, 1.066),
  GBPUSD: makeMacroSeed('GBPUSD', 1.2785, 1.2761, 1.281, 1.272),
  USDJPY: makeMacroSeed('USDJPY', 161.93, 162.06, 162.6, 160.9),
  XPT: makeMacroSeed('XPT', 1318.8, 1300.9, 1326.0, 1288.0),
  XPD: makeMacroSeed('XPD', 913.3, 893.1, 920.0, 882.0),
  XAUT: makeMacroSeed('XAUT', 3667.78, 3645.79, 3672.0, 3602.0),
};

/**
 * Verified official published macro releases (non-streaming policy & daily Treasury closes).
 * Source dates are displayed transparently on every card.
 */
export const PUBLISHED_MACRO = {
  treasuryDate: 'DEC 16',
  tips10y: 2.81, // % (US Treasury Par Real Yield Curve, 12/16/2026)
  tips10yChgBps: 4, // vs 2.77% on 12/15/2026
  nominal10y: 4.9, // % (US Treasury Par Yield Curve, 12/16/2026)
  nominal10yChgBps: 6, // vs 4.84% on 12/15/2026
  nominal2y: 4.71, // % (12/16/2026)
  nominal2yChgBps: 4, // vs 4.67% on 12/15/2026
  spread2s10sBps: 19, // 4.90 - 4.71 = +19 bps (+2 bps vs Dec 15)
  breakeven10y: 2.09, // 4.90 - 2.81 = 2.09%
  fedFundsRange: '4.00%–4.25%', // FOMC Dec 9, 2026 (+25 bps hike, 12-0 unanimous)
  fedDot2027Median: '4.60%', // +50 bps from Sept 4.1% -> 2 more 25bp hikes projected
  coreCpiYoY: '2.9%', // Nov 2026 CPI (released Dec 10)
  vixClose: 23.77, // CBOE VIX Dec 16, 2026 close (-6.4%)
  spxClose: 6974.08, // S&P 500 Dec 16, 2026 close (+1.17%)
  wgcEtfNovTonnes: -21, // WGC Nov 2026 (-$1.6B, 4,254t total, YTD +225t / +$40B)
  wgcComexNetLongs: 471, // tonnes end-Nov (-89t m/m)
  wgcCbQ3Tonnes: 321, // +42% YoY, 675t 9M 2026, +40t Oct 2026
} as const;

export const MACRO_EVENTS: MacroEvent[] = [
  {
    id: 'asia-open',
    timeUtc: '00:00',
    timePkt: '05:00',
    utcMinutes: 0,
    session: 'ASIA',
    region: 'APAC',
    title: 'Asia Session & Tokyo Liquidity Open',
    impact: 'LOW',
    note: 'Gold stabilized above yesterday’s $3,613–$3,617 low after softer US Flash Composite PMI (51.3 vs 54.9) offset strong Retail Sales (+0.7%).',
  },
  {
    id: 'sge-open',
    timeUtc: '01:15',
    timePkt: '06:15',
    utcMinutes: 75,
    session: 'ASIA',
    region: 'CN',
    title: 'Shanghai Gold Exchange (SGE) Benchmark Open',
    impact: 'MED',
    note: 'Asian dip buyers lifted XAU back above UTC open as DXY cooled off 21-month highs (106.72) ahead of BoE, ECB & BoJ.',
  },
  {
    id: 'london-open',
    timeUtc: '08:00',
    timePkt: '13:00',
    utcMinutes: 480,
    session: 'LONDON',
    region: 'UK/EU',
    title: 'London Session Open (LBMA Morning Flow)',
    impact: 'HIGH',
    note: 'Key sweep window into $3,690–$3,709 (PDH / SMA21). Watch whether London breaks above $3,709 or fades back toward $3,660.',
  },
  {
    id: 'lbma-am',
    timeUtc: '10:30',
    timePkt: '15:30',
    utcMinutes: 630,
    session: 'LONDON',
    region: 'UK',
    title: 'LBMA Gold Price AM Auction',
    impact: 'MED',
    note: 'Institutional morning clearing fix; pre-BoE positioning can produce sharp 5M mean-reversion swings.',
  },
  {
    id: 'boe-rate',
    timeUtc: '12:00',
    timePkt: '17:00',
    utcMinutes: 720,
    session: 'LONDON',
    region: 'UK',
    title: 'Bank of England (BoE) Rate Decision & Minutes',
    impact: 'HIGH',
    forecast: '4.25% (+25bp)',
    prior: '4.00%',
    note: 'Close call after softer UK CPI Wednesday (34/60 economists expect +25bp hike). A hawkish hike narrows Fed rate lead & weakens DXY (bullish XAU); a hold boosts DXY.',
  },
  {
    id: 'ecb-rate',
    timeUtc: '13:15',
    timePkt: '18:15',
    utcMinutes: 795,
    session: 'OVERLAP',
    region: 'EU',
    title: 'ECB Deposit Rate Decision (Press Conf 13:45 UTC)',
    impact: 'HIGH',
    forecast: '2.75% (+25bp)',
    prior: '2.50%',
    note: 'All 73 economists in Reuters poll expect +25bp hike to 2.75%. Because it is fully priced, watch Lagarde’s 2027 guidance: hawkish = EUR up / DXY down / XAU up.',
  },
  {
    id: 'us-claims',
    timeUtc: '13:30',
    timePkt: '18:30',
    utcMinutes: 810,
    session: 'OVERLAP',
    region: 'US',
    title: 'US Initial Jobless Claims & Building Permits',
    impact: 'HIGH',
    forecast: '221K',
    prior: '224K',
    note: 'Released 15 min after ECB! Hot labor/housing keeps 10Y yields near 4.90%+ & pressures gold; soft print fuels breakout above $3,709 PDH.',
  },
  {
    id: 'london-fix',
    timeUtc: '16:00',
    timePkt: '21:00',
    utcMinutes: 960,
    session: 'OVERLAP',
    region: 'UK/US',
    title: 'London Close & WM/Refinitiv 16:00 GMT Fix',
    impact: 'MED',
    note: 'Rebalancing window after BoE/ECB/US data; often locks in the day’s high or low before quieter NY afternoon.',
  },
  {
    id: 'comex-close',
    timeUtc: '18:30',
    timePkt: '23:30',
    utcMinutes: 1110,
    session: 'NEW YORK',
    region: 'US',
    title: 'COMEX Gold Futures Settlement',
    impact: 'LOW',
    note: 'Official futures settlement ahead of Friday’s Bank of Japan rate decision (expected hike) & US quad witching.',
  },
];

function weightVal(w: DriverItem['weight']): number {
  return w === 'HIGH' ? 3 : w === 'MED' ? 2 : 1;
}

function calcSubRegime(items: DriverItem[]): SubRegime {
  let bull = 0;
  let bear = 0;
  let total = 0;
  for (const d of items) {
    const w = weightVal(d.weight);
    total += w;
    if (d.bias === 'BULLISH') bull += w;
    else if (d.bias === 'BEARISH') bear += w;
  }
  const score = total > 0 ? Math.round(((bull - bear) / total) * 100) : 0;
  if (score >= 22) {
    return {
      label: 'BULLISH',
      shortLabel: score >= 55 ? 'STRONG BULL' : 'BULL',
      tone: 'bull',
      score,
    };
  }
  if (score <= -22) {
    return {
      label: 'BEARISH',
      shortLabel: score <= -55 ? 'STRONG BEAR' : 'BEAR',
      tone: 'bear',
      score,
    };
  }
  return { label: 'NEUTRAL', shortLabel: 'MIXED', tone: 'neutral', score };
}

export function computeBiasSummary(drivers: DriverItem[]): BiasSummary {
  let bearCount = 0;
  let neutralCount = 0;
  let bullCount = 0;
  let bearWeight = 0;
  let neutralWeight = 0;
  let bullWeight = 0;
  let liveDriverCount = 0;

  for (const d of drivers) {
    const w = weightVal(d.weight);
    if (d.isLive) liveDriverCount++;
    if (d.bias === 'BEARISH') {
      bearCount++;
      bearWeight += w;
    } else if (d.bias === 'BULLISH') {
      bullCount++;
      bullWeight += w;
    } else {
      neutralCount++;
      neutralWeight += w;
    }
  }

  const totalWeight = bearWeight + neutralWeight + bullWeight || 1;
  // Fair weighted net score dividing by TOTAL weight (including neutral drivers)
  const netScore = Math.round(((bullWeight - bearWeight) / totalWeight) * 100);

  const macro = calcSubRegime(drivers.filter((d) => d.horizon !== 'INTRADAY'));
  const intraday = calcSubRegime(drivers.filter((d) => d.horizon === 'INTRADAY'));
  const divergent =
    (macro.tone === 'bear' && intraday.tone === 'bull') ||
    (macro.tone === 'bull' && intraday.tone === 'bear');

  let label = 'NEUTRAL';
  let tone: BiasSummary['tone'] = 'neutral';
  let conviction: BiasSummary['conviction'] = 'LOW';

  if (netScore <= -42) {
    label = 'STRONG BEAR';
    tone = 'strong-bear';
    conviction = divergent ? 'MODERATE' : 'HIGH';
  } else if (netScore <= -18) {
    label = divergent ? 'BEAR · BOUNCE' : 'MODERATE BEAR';
    tone = 'bear';
    conviction = divergent ? 'LOW' : 'MODERATE';
  } else if (netScore >= 42) {
    label = 'STRONG BULL';
    tone = 'strong-bull';
    conviction = divergent ? 'MODERATE' : 'HIGH';
  } else if (netScore >= 18) {
    label = divergent ? 'BULL · PULLBACK' : 'MODERATE BULL';
    tone = 'bull';
    conviction = divergent ? 'LOW' : 'MODERATE';
  } else {
    label =
      macro.tone === 'bear' && intraday.tone === 'bull'
        ? 'MIXED · RELIEF BOUNCE'
        : macro.tone === 'bull' && intraday.tone === 'bear'
          ? 'MIXED · PULLBACK'
          : 'NEUTRAL · RANGE';
    tone = 'neutral';
    conviction = 'LOW';
  }

  return {
    label,
    tone,
    bearCount,
    neutralCount,
    bullCount,
    bearWeight,
    neutralWeight,
    bullWeight,
    totalWeight,
    netScore,
    conviction,
    macro,
    intraday,
    liveDriverCount,
    divergent,
  };
}
