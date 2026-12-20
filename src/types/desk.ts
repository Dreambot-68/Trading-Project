export type SymbolKey = 'XAU' | 'XAG' | 'BTC';

export type MacroKey =
  | 'DXY'
  | 'TLT'
  | 'SPY'
  | 'QQQ'
  | 'GDX'
  | 'CL'
  | 'UVXY'
  | 'EURUSD'
  | 'GBPUSD'
  | 'USDJPY'
  | 'XPT'
  | 'XPD'
  | 'XAUT';

export interface MacroQuote {
  key: MacroKey;
  label: string;
  price: number;
  openUtc: number;
  high24h: number;
  low24h: number;
  changePct: number;
  decimals: number;
  isLive: boolean;
  updatedAt: number;
}

export interface DailyTechnicals {
  sma21: number | null;
  sma50: number | null;
  rsi14: number | null;
  bars: number;
}

export type TimeframeKey = '1M' | '5M' | '15M' | '1H' | '4H';

export type TabKey = 'chart' | 'risk' | 'macro' | 'export' | 'fxssi';

export type ChartMode = 'tv-overlay' | 'auto-canvas';

export type SwingSensitivity = 'tight' | 'balanced' | 'major';

export type BiasType = 'BEARISH' | 'NEUTRAL' | 'BULLISH';

export type DriverFilter = 'ALL' | BiasType;

export type WeightType = 'HIGH' | 'MED' | 'LOW';

export type ImpactType = 'HIGH' | 'MED' | 'LOW';

export type FlashDirection = 'up' | 'down' | 'none';

export type PivotLabel = 'HH' | 'HL' | 'LH' | 'LL' | 'H' | 'L';

export type StructureBias = 'BEARISH' | 'BULLISH' | 'RANGING';

export type FeedStatus = 'connecting' | 'live' | 'live-ws' | 'paused' | 'fallback';

export interface SymbolMeta {
  key: SymbolKey;
  pair: string;
  name: string;
  shortName: string;
  tvSymbol: string;
  exchange: string;
  decimals: number;
  accent: string;
  accentBg: string;
  accentBorder: string;
  accentGlow: string;
  unit: string;
  bitgetSymbol: string;
  binanceSymbol?: string;
  krakenPair?: string;
}

export interface TickerQuote {
  symbol: SymbolKey;
  price: number;
  prevPrice: number;
  bid?: number;
  ask?: number;
  open24h: number;
  high24h: number;
  low24h: number;
  change: number;
  changePct: number;
  flash: FlashDirection;
  tickId: number;
  updatedAt: number;
  source: string;
}

export interface Candle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface PivotPoint {
  index: number;
  time: number;
  price: number;
  type: 'high' | 'low';
  label: PivotLabel;
  prominence: number; // relative move in ATR units from previous swing
}

export interface StructureBreak {
  fromIndex: number;
  toIndex: number;
  price: number;
  direction: 'bull' | 'bear';
  kind: 'BOS' | 'CHoCH';
}

export interface DailyLevels {
  pdh: number;
  pdl: number;
  pdc: number;
  todayOpen: number;
  todayHigh: number;
  todayLow: number;
}

export interface StructureAnalysis {
  pdh: number;
  pdl: number;
  swingHigh: number;
  swingHighIndex: number;
  swingHighLabel: PivotLabel;
  swingLow: number;
  swingLowIndex: number;
  swingLowLabel: PivotLabel;
  structLabel: string;
  structHint: string;
  structBias: StructureBias;
  pivots: PivotPoint[];
  breaks: StructureBreak[];
  pendingExtreme: { index: number; price: number; type: 'high' | 'low' } | null;
  lastPivotLabel: PivotLabel | '—';
  atr: number;
}

export interface DriverItem {
  id: number;
  title: string;
  category: string;
  metric: string;
  metricDelta: string;
  weight: WeightType;
  bias: BiasType;
  horizon: 'INTRADAY' | '1–5 DAYS' | 'STRUCTURAL';
  sourceTag: string;
  isLive: boolean;
  summary: string;
  details: string;
  trigger: string;
}

export interface SubRegime {
  label: 'BEARISH' | 'NEUTRAL' | 'BULLISH';
  shortLabel: string;
  tone: 'bear' | 'neutral' | 'bull';
  score: number;
}

export interface BiasSummary {
  label: string;
  tone: 'strong-bear' | 'bear' | 'neutral' | 'bull' | 'strong-bull';
  bearCount: number;
  neutralCount: number;
  bullCount: number;
  bearWeight: number;
  neutralWeight: number;
  bullWeight: number;
  totalWeight: number;
  netScore: number; // -100 to +100
  conviction: 'HIGH' | 'MODERATE' | 'LOW';
  macro: SubRegime;
  intraday: SubRegime;
  liveDriverCount: number;
  divergent: boolean;
}

export interface MacroEvent {
  id: string;
  timeUtc: string; // HH:MM UTC
  timePkt: string; // HH:MM PKT (UTC+5)
  utcMinutes: number; // minutes from 00:00 UTC for live comparison
  session: 'ASIA' | 'LONDON' | 'OVERLAP' | 'NEW YORK';
  region: string;
  title: string;
  impact: ImpactType;
  forecast?: string;
  prior?: string;
  note: string;
}

export interface RiskCalcInputs {
  account: string;
  riskPct: string;
  entry: string;
  stopLoss: string;
  activeScenario: 'bearish' | 'bullish' | 'custom';
}

export interface RiskCalcResult {
  valid: boolean;
  error: string | null;
  accountNum: number;
  riskPctNum: number;
  entryNum: number;
  slNum: number;
  direction: 'SHORT' | 'LONG' | 'NONE';
  riskAmount: number;
  slDistance: number;
  slPips: number;
  rawLots: number;
  standardLots: number; // conservative floor to 0.01
  ounces: number;
  notionalUsd: number;
  highRiskWarning: boolean;
  targets: Array<{
    multiple: number;
    label: string;
    price: number;
    distance: number;
    profit: number;
  }>;
}

export interface DiagnosticEntry {
  id: number;
  time: number;
  level: 'info' | 'ok' | 'warn' | 'error';
  source: string;
  message: string;
}

export interface ToastNotice {
  id: number;
  tone: 'ok' | 'info' | 'warn' | 'error';
  title: string;
  detail?: string;
}

export interface FeedDiagnostics {
  status: FeedStatus;
  sourceLabel: string;
  wsConnected: boolean;
  wsProvider: string;
  lastSyncAt: number | null;
  latencyMs: number | null;
  wsRttMs: number | null;
  totalTicks: number;
  online: boolean;
  ohlcSource: Record<SymbolKey, string>;
}

export type TweetTag = 'GOLD' | 'MACRO' | 'VIP' | 'OIL' | 'FX' | 'BTC';

export interface LiveFeedPost {
  id: string;
  kind: 'tweet' | 'wire' | 'gov';
  author: string;
  handle: string;
  avatar?: string;
  text: string;
  url?: string;
  time: number; // Unix ms
  tags: TweetTag[];
  isBreaking: boolean;
  isGoldRelevant: boolean;
  isPinned?: boolean;
  isNew?: boolean;
}
