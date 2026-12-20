import type { Candle, MacroKey, SymbolKey, TimeframeKey } from '../types/desk';

export interface FastTickEvent {
  symbol: SymbolKey;
  price: number;
  candlePrice: number;
  bid?: number;
  ask?: number;
  change: number;
  changePct: number;
  direction: 'up' | 'down' | 'flat';
  ts: number;
  transitMs: number | null;
  source: string;
}

export interface FastCandleEvent {
  symbol: SymbolKey;
  timeframe: TimeframeKey;
  candle: Candle;
  ts: number;
}

export interface FastMacroEvent {
  key: MacroKey;
  price: number;
  changePct: number;
}

export interface FastTelemetryEvent {
  rttMs: number | null;
  transitMs: number | null;
  lastTickAt: number;
  totalTicks: number;
}

type TickListener = (e: FastTickEvent) => void;
type CandleListener = (e: FastCandleEvent) => void;
type MacroListener = (e: FastMacroEvent) => void;
type TelemetryListener = (e: FastTelemetryEvent) => void;

/**
 * Zero-delay synchronous event bus bridging WebSocket frames straight to
 * HTML5 Canvas and direct DOM ticker nodes (0ms setTimeout, bypasses React reconciliation).
 */
export class MarketEventBus {
  private tickListeners = new Set<TickListener>();
  private candleListeners = new Set<CandleListener>();
  private macroListeners = new Set<MacroListener>();
  private telemetryListeners = new Set<TelemetryListener>();

  onTick(fn: TickListener): () => void {
    this.tickListeners.add(fn);
    return () => {
      this.tickListeners.delete(fn);
    };
  }

  onCandle(fn: CandleListener): () => void {
    this.candleListeners.add(fn);
    return () => {
      this.candleListeners.delete(fn);
    };
  }

  onMacro(fn: MacroListener): () => void {
    this.macroListeners.add(fn);
    return () => {
      this.macroListeners.delete(fn);
    };
  }

  onTelemetry(fn: TelemetryListener): () => void {
    this.telemetryListeners.add(fn);
    return () => {
      this.telemetryListeners.delete(fn);
    };
  }

  emitTick(event: FastTickEvent): void {
    for (const fn of this.tickListeners) fn(event);
  }

  emitCandle(event: FastCandleEvent): void {
    for (const fn of this.candleListeners) fn(event);
  }

  emitMacro(event: FastMacroEvent): void {
    for (const fn of this.macroListeners) fn(event);
  }

  emitTelemetry(event: FastTelemetryEvent): void {
    for (const fn of this.telemetryListeners) fn(event);
  }
}

/**
 * Runs a callback aligned to the exact wall-clock second boundary (:00.000ms)
 * instead of drifting up to 999ms like a raw setInterval(..., 1000).
 */
export function startAlignedSecondTimer(callback: (now: Date) => void): () => void {
  let timerId: number | null = null;
  let stopped = false;

  const scheduleNext = () => {
    if (stopped) return;
    const nowMs = Date.now();
    const delay = Math.max(16, 1000 - (nowMs % 1000) + 2);
    timerId = window.setTimeout(() => {
      if (stopped) return;
      callback(new Date());
      scheduleNext();
    }, delay);
  };

  scheduleNext();
  return () => {
    stopped = true;
    if (timerId !== null) window.clearTimeout(timerId);
  };
}
