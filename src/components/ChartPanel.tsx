import { memo, useCallback, useMemo } from 'react';
import {
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Monitor,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { SYMBOLS, TIMEFRAMES, TIMEFRAME_MAP } from '../data/deskData';
import type {
  Candle,
  ChartMode,
  PivotLabel,
  StructureAnalysis,
  SwingSensitivity,
  SymbolKey,
  TimeframeKey,
} from '../types/desk';
import { formatDistance, formatSymbolPrice } from '../utils/format';
import type { MarketEventBus } from '../utils/marketBus';
import { AutoStructureCanvas } from './AutoStructureCanvas';
import { ErrorBoundary } from './ErrorBoundary';
import { TradingViewWidget } from './TradingViewWidget';

interface ChartPanelProps {
  bus: MarketEventBus;
  symbol: SymbolKey;
  timeframe: TimeframeKey;
  onChangeTimeframe: (tf: TimeframeKey) => void;
  candles: Candle[];
  structure: StructureAnalysis;
  spotPrice: number;
  isLive: boolean;
  showOverlay: boolean;
  onToggleOverlay: () => void;
  swingSensitivity: SwingSensitivity;
  onChangeSensitivity: (s: SwingSensitivity) => void;
  chartMode: ChartMode;
  onSetChartMode: (mode: ChartMode) => void;
  chartVisible: boolean;
  onToggleChartVisible: () => void;
  isLoadingOhlc: boolean;
  ohlcSourceLabel: string;
  onCopyLevel: (label: string, value: number) => void;
  onTvStatusChange: (status: 'loading' | 'ready' | 'unavailable') => void;
  onChartError: (err: Error) => void;
}

function pivotStyle(label: PivotLabel) {
  switch (label) {
    case 'HH':
      return {
        fill: 'rgba(16, 185, 129, 0.28)',
        stroke: '#10D48E',
        text: '#5BF2BA',
        chip: 'border-bull-500/40 bg-bull-500/15 text-bull-400',
      };
    case 'HL':
      return {
        fill: 'rgba(52, 211, 153, 0.22)',
        stroke: '#34D399',
        text: '#86F5CB',
        chip: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
      };
    case 'LH':
      return {
        fill: 'rgba(244, 63, 94, 0.28)',
        stroke: '#F43F5E',
        text: '#FF8598',
        chip: 'border-bear-500/40 bg-bear-500/15 text-bear-400',
      };
    case 'LL':
      return {
        fill: 'rgba(251, 113, 133, 0.22)',
        stroke: '#FB7185',
        text: '#FFA3B0',
        chip: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
      };
    default:
      return {
        fill: 'rgba(148, 163, 184, 0.2)',
        stroke: '#64748B',
        text: '#CBD5E1',
        chip: 'border-obsidian-600 bg-obsidian-800 text-[#CBD5E1]',
      };
  }
}

/**
 * Transparent pointer-events-none structure overlay laid over TradingView (Option A).
 * Keeps 100% mouse interaction intact with TradingView while showing live PDH/PDL & HH/HL/LH/LL.
 */
function TransparentStructureOverlay({
  symbol,
  timeframe,
  candles,
  structure,
  spotPrice,
}: {
  symbol: SymbolKey;
  timeframe: TimeframeKey;
  candles: Candle[];
  structure: StructureAnalysis;
  spotPrice: number;
}) {
  const projected = useMemo(() => {
    const visCount = Math.min(TIMEFRAME_MAP[timeframe].defaultVisible, candles.length);
    if (visCount < 6) return null;
    const startIdx = candles.length - visCount;

    let minP = Infinity;
    let maxP = -Infinity;
    for (let i = startIdx; i < candles.length; i++) {
      const c = candles[i];
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
    }
    if (Number.isFinite(spotPrice)) {
      if (spotPrice < minP) minP = spotPrice;
      if (spotPrice > maxP) maxP = spotPrice;
    }

    const rawSpan = Math.max(maxP - minP, (maxP || 1) * 0.0008);
    const includePdh =
      Number.isFinite(structure.pdh) &&
      structure.pdh <= maxP + rawSpan * 0.55 &&
      structure.pdh >= minP - rawSpan * 0.1;
    const includePdl =
      Number.isFinite(structure.pdl) &&
      structure.pdl >= minP - rawSpan * 0.55 &&
      structure.pdl <= maxP + rawSpan * 0.1;

    if (includePdh) maxP = Math.max(maxP, structure.pdh);
    if (includePdl) minP = Math.min(minP, structure.pdl);

    const span = Math.max(maxP - minP, (maxP || 1) * 0.0008);
    const yMin = minP - span * 0.16;
    const yMax = maxP + span * 0.16;
    const yRange = yMax - yMin || 1;

    const toY = (p: number) => 22 + (1 - (p - yMin) / yRange) * 456;
    const toX = (localIdx: number) => 24 + (localIdx / (visCount + 5)) * 930;

    const visiblePivots = structure.pivots
      .filter((p) => p.index >= startIdx && p.label !== 'H' && p.label !== 'L')
      .map((p) => ({
        ...p,
        x: toX(p.index - startIdx),
        y: Math.max(24, Math.min(476, toY(p.price))),
      }));

    // Keep latest 10 pivots cleanly without crowding
    const trimmed = visiblePivots.slice(-10);
    const segments = trimmed.slice(1).map((p, idx) => ({
      a: trimmed[idx],
      b: p,
      isUp: p.price >= trimmed[idx].price,
    }));

    return {
      pdhY: includePdh ? toY(structure.pdh) : structure.pdh > maxP ? 18 : null,
      pdhPinnedTop: !includePdh && structure.pdh > maxP,
      pdlY: includePdl ? toY(structure.pdl) : structure.pdl < minP ? 482 : null,
      pdlPinnedBottom: !includePdl && structure.pdl < minP,
      pivots: trimmed,
      segments,
    };
  }, [candles, structure, timeframe, spotPrice]);

  if (!projected) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute top-[48px] right-[62px] bottom-[38px] left-[8px] sm:right-[74px] sm:left-[54px]">
        <svg
          viewBox="0 0 1000 500"
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
        >
          {projected.pdhY !== null && !projected.pdhPinnedTop && (
            <line
              x1="0"
              y1={projected.pdhY}
              x2="1000"
              y2={projected.pdhY}
              stroke="#38BDF8"
              strokeOpacity="0.82"
              strokeWidth="1.4"
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {projected.pdlY !== null && !projected.pdlPinnedBottom && (
            <line
              x1="0"
              y1={projected.pdlY}
              x2="1000"
              y2={projected.pdlY}
              stroke="#A78BFA"
              strokeOpacity="0.82"
              strokeWidth="1.4"
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {projected.segments.map((seg) => (
            <line
              key={`${seg.a.index}-${seg.b.index}`}
              x1={seg.a.x}
              y1={seg.a.y}
              x2={seg.b.x}
              y2={seg.b.y}
              stroke={seg.isUp ? '#16C784' : '#F43F5E'}
              strokeOpacity="0.58"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}

        </svg>

        {projected.pdhY !== null && (
          <div
            className="absolute right-1 -translate-y-1/2 rounded border border-sky-400/55 bg-[#0A1E2E]/90 px-1.5 py-0.5 font-mono tabular-nums text-[9.5px] font-bold text-sky-300 shadow-sm"
            style={{ top: `${projected.pdhPinnedTop ? 2.5 : (projected.pdhY / 500) * 100}%` }}
          >
            {projected.pdhPinnedTop ? '▲ ' : ''}PDH {formatSymbolPrice(symbol, structure.pdh)}
          </div>
        )}

        {projected.pdlY !== null && (
          <div
            className="absolute right-1 -translate-y-1/2 rounded border border-violet-400/55 bg-[#1B1330]/90 px-1.5 py-0.5 font-mono tabular-nums text-[9.5px] font-bold text-violet-300 shadow-sm"
            style={{ top: `${projected.pdlPinnedBottom ? 97.5 : (projected.pdlY / 500) * 100}%` }}
          >
            {projected.pdlPinnedBottom ? '▼ ' : ''}PDL {formatSymbolPrice(symbol, structure.pdl)}
          </div>
        )}

        {projected.pivots.map((p) => {
          const st = pivotStyle(p.label);
          return (
            <div
              key={`${p.index}-${p.label}`}
              className="absolute"
              style={{
                left: `${(p.x / 1000) * 100}%`,
                top: `${(p.y / 500) * 100}%`,
                transform:
                  p.type === 'high'
                    ? 'translate(-50%, calc(-100% - 4px))'
                    : 'translate(-50%, 4px)',
              }}
            >
              <span
                className="inline-flex items-center rounded px-1 py-[1px] font-mono text-[9px] font-extrabold leading-tight tracking-tight"
                style={{
                  backgroundColor: st.fill,
                  border: `1px solid ${st.stroke}`,
                  color: st.text,
                  backdropFilter: 'blur(2px)',
                }}
              >
                {p.label}
              </span>
            </div>
          );
        })}

      </div>

      <div className="absolute bottom-[44px] left-[62px] hidden items-center gap-2 rounded border border-obsidian-700/80 bg-[#080B10]/85 px-2.5 py-0.5 font-mono text-[9px] text-[#8D9BB0] backdrop-blur-sm sm:inline-flex">
        <span className="inline-flex items-center gap-1 text-bull-400">
          <span className="h-1.5 w-1.5 rounded-full bg-bull-400" />
          HH/HL
        </span>
        <span className="inline-flex items-center gap-1 text-bear-400">
          <span className="h-1.5 w-1.5 rounded-full bg-bear-400" />
          LH/LL
        </span>
        <span className="text-[#5B687C]">• APPROX SCALE (use B for exact candle lock)</span>
      </div>
    </div>
  );
}

const SENSITIVITY_OPTIONS: Array<{ key: SwingSensitivity; label: string; tip: string }> = [
  { key: 'tight', label: 'Tight', tip: 'More swings — ideal for fast 1M micro-scalps' },
  { key: 'balanced', label: 'Balanced', tip: 'Recommended — clean swings with low noise' },
  { key: 'major', label: 'Major', tip: 'Key structural highs & lows only' },
];

export const ChartPanel = memo(function ChartPanel({
  bus,
  symbol,
  timeframe,
  onChangeTimeframe,
  candles,
  structure,
  spotPrice,
  isLive,
  showOverlay,
  onToggleOverlay,
  swingSensitivity,
  onChangeSensitivity,
  chartMode,
  onSetChartMode,
  chartVisible,
  onToggleChartVisible,
  isLoadingOhlc,
  ohlcSourceLabel,
  onCopyLevel,
  onTvStatusChange,
  onChartError,
}: ChartPanelProps) {
  const meta = SYMBOLS[symbol];
  const tfMeta = TIMEFRAME_MAP[timeframe];
  const handleSwitchToCanvas = useCallback(() => onSetChartMode('auto-canvas'), [onSetChartMode]);

  const pdhDist = formatDistance(structure.pdh, spotPrice, meta.decimals);
  const pdlDist = formatDistance(structure.pdl, spotPrice, meta.decimals);
  const shDist = formatDistance(structure.swingHigh, spotPrice, meta.decimals);
  const slDist = formatDistance(structure.swingLow, spotPrice, meta.decimals);

  const structTone =
    structure.structBias === 'BEARISH'
      ? 'border-bear-500/40 bg-bear-500/14 text-[#FF8598]'
      : structure.structBias === 'BULLISH'
        ? 'border-bull-500/40 bg-bull-500/14 text-[#5BF2BA]'
        : 'border-amber-500/35 bg-amber-500/12 text-amber-300';

  const hintDot =
    structure.structBias === 'BEARISH'
      ? 'bg-bear-400'
      : structure.structBias === 'BULLISH'
        ? 'bg-bull-400'
        : 'bg-amber-400';

  const recentTrail = useMemo(
    () => structure.pivots.filter((p) => p.label !== 'H' && p.label !== 'L').slice(-6),
    [structure.pivots]
  );

  const levelCards = [
    {
      label: 'PDH',
      value: structure.pdh,
      dist: pdhDist,
      accent: 'text-sky-300',
      dot: 'bg-sky-400',
      tag: null as string | null,
    },
    {
      label: 'PDL',
      value: structure.pdl,
      dist: pdlDist,
      accent: 'text-violet-300',
      dot: 'bg-violet-400',
      tag: null as string | null,
    },
    {
      label: 'SWING H',
      value: structure.swingHigh,
      dist: shDist,
      accent: structure.swingHighLabel === 'HH' ? 'text-bull-400' : 'text-bear-400',
      dot: structure.swingHighLabel === 'HH' ? 'bg-bull-400' : 'bg-bear-400',
      tag: structure.swingHighLabel,
    },
    {
      label: 'SWING L',
      value: structure.swingLow,
      dist: slDist,
      accent: structure.swingLowLabel === 'HL' ? 'text-bull-400' : 'text-bear-400',
      dot: structure.swingLowLabel === 'HL' ? 'bg-bull-400' : 'bg-bear-400',
      tag: structure.swingLowLabel,
    },
  ];

  return (
    <section
      aria-label="Chart and Auto Structure Overlay"
      className="overflow-hidden rounded-xl border border-obsidian-700/95 bg-obsidian-900 shadow-lg shadow-black/25"
    >
      {/* Primary Chart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-obsidian-700 bg-obsidian-850/95 px-3.5 py-2.5">
        {/* Left: Symbol + Timeframes */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: meta.accent, boxShadow: `0 0 10px ${meta.accent}` }}
            />
            <span className="font-mono text-xs font-bold tracking-wide text-[#EDF1F7]">
              {meta.tvSymbol}
            </span>
            {isLoadingOhlc && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-gold-500"
                aria-label="Syncing OHLC candles"
              />
            )}
          </div>

          <span className="hidden h-4 w-px bg-obsidian-700 sm:inline-block" />

          {/* Timeframe Selector (1M, 5M, 15M, 1H, 4H) */}
          <div
            className="inline-flex items-center rounded-lg border border-obsidian-700 bg-[#080B10] p-0.5"
            role="group"
            aria-label="Chart timeframe"
          >
            {TIMEFRAMES.map((tf) => {
              const active = timeframe === tf.key;
              return (
                <button
                  key={tf.key}
                  type="button"
                  onClick={() => onChangeTimeframe(tf.key)}
                  aria-pressed={active}
                  className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider transition ${
                    active
                      ? 'bg-gold-500 text-[#07090D] shadow-sm'
                      : 'text-[#8D9BB0] hover:bg-obsidian-800 hover:text-[#EDF1F7]'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>

          {/* Friendly Swing Sensitivity Selector (when structure overlay is ON) */}
          {showOverlay && (
            <div
              className="hidden items-center gap-1 rounded-lg border border-obsidian-700 bg-[#080B10] p-0.5 xl:inline-flex"
              role="group"
              aria-label="Swing detection sensitivity"
              title="Adjust how sensitive HH/HL/LH/LL swing detection is"
            >
              <span className="px-1.5 font-mono text-[9.5px] font-semibold tracking-wider text-[#5F6D82]">
                SWING
              </span>
              {SENSITIVITY_OPTIONS.map((opt) => {
                const active = swingSensitivity === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onChangeSensitivity(opt.key)}
                    title={opt.tip}
                    aria-pressed={active}
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                      active
                        ? 'bg-obsidian-700 text-[#EDF1F7] ring-1 ring-inset ring-gold-500/35'
                        : 'text-[#7D8BA1] hover:text-[#CBD5E1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Overlay Toggle, Sleek Option A / Option B Mode Switcher, Hide/Show */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleOverlay}
            aria-pressed={showOverlay}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold tracking-tight transition ${
              showOverlay
                ? 'border-gold-500/45 bg-gold-500/12 text-gold-400 hover:bg-gold-500/18'
                : 'border-obsidian-700 bg-obsidian-900 text-[#7D8BA1] hover:border-obsidian-600 hover:text-[#CBD5E1]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>PDH/PDL + HH/LL: {showOverlay ? 'ON' : 'OFF'}</span>
          </button>

          {/* Clear 1-Click Option A / Option B Mode Switcher */}
          <div
            className="inline-flex items-center rounded-lg border border-obsidian-700 bg-[#080B10] p-0.5"
            role="group"
            aria-label="Chart mode"
          >
            <button
              type="button"
              onClick={() => onSetChartMode('tv-overlay')}
              aria-pressed={chartMode === 'tv-overlay'}
              title="Option A: TradingView live chart with transparent structure overlay"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[10.5px] font-semibold transition ${
                chartMode === 'tv-overlay'
                  ? 'bg-obsidian-700 text-[#EDF1F7] ring-1 ring-inset ring-gold-500/40'
                  : 'text-[#7D8BA1] hover:text-[#CBD5E1]'
              }`}
            >
              <Monitor className={`h-3 w-3 ${chartMode === 'tv-overlay' ? 'text-gold-400' : ''}`} />
              <span className="hidden sm:inline">TV + Auto Overlay</span>
              <span className="sm:hidden">TV</span>
            </button>
            <button
              type="button"
              onClick={() => onSetChartMode('auto-canvas')}
              aria-pressed={chartMode === 'auto-canvas'}
              title="Option B: Zero-lag live Auto Canvas with exact candle-locked HH/HL/LH/LL"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[10.5px] font-semibold transition ${
                chartMode === 'auto-canvas'
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-inset ring-sky-400/50'
                  : 'text-[#7D8BA1] hover:text-[#CBD5E1]'
              }`}
            >
              <Layers className={`h-3 w-3 ${chartMode === 'auto-canvas' ? 'text-sky-300' : ''}`} />
              <span>Auto Canvas</span>
              <span
                className={`rounded px-1 py-px text-[8.5px] font-bold ${
                  chartMode === 'auto-canvas'
                    ? 'bg-sky-400/25 text-sky-200'
                    : 'bg-obsidian-800 text-[#5F6D82]'
                }`}
              >
                B
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleChartVisible}
            aria-expanded={chartVisible}
            className="inline-flex items-center gap-1.5 rounded-lg border border-obsidian-700 bg-obsidian-900 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#9AA8BD] transition hover:border-obsidian-600 hover:text-[#EDF1F7]"
          >
            {chartVisible ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 text-gold-400" />
                <span>Show</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Auto-Calculated PDH, PDL, SWING H, SWING L, STRUCT Levels Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-obsidian-700/80 border-b border-obsidian-700/80 bg-[#0A0E15] sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0">
        {levelCards.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onCopyLevel(item.label, item.value)}
            title={`Click to copy ${item.label} (${formatSymbolPrice(symbol, item.value)})`}
            className="group flex flex-col justify-between px-3.5 py-2.5 text-left transition hover:bg-obsidian-800/55"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.09em] text-[#7D8BA1]">
                <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
                {item.label}
                {item.tag && (
                  <span className="rounded bg-obsidian-800 px-1.5 py-px text-[9px] font-extrabold text-[#CBD5E1]">
                    {item.tag}
                  </span>
                )}
              </span>
              <Copy className="h-3 w-3 text-[#4C586B] opacity-0 transition group-hover:opacity-100" />
            </div>

            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span
                className={`font-mono tabular-nums text-sm font-bold sm:text-[15px] ${item.accent}`}
              >
                {formatSymbolPrice(symbol, item.value)}
              </span>
              <span className="font-mono tabular-nums text-[10px] text-[#6D7B91]">
                {item.dist.diffText}{' '}
                <span className="hidden xl:inline">({item.dist.pctText})</span>
              </span>
            </div>
          </button>
        ))}

        {/* STRUCT Cell */}
        <div className="col-span-2 flex flex-col justify-between px-3.5 py-2.5 sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold tracking-[0.09em] text-[#7D8BA1]">
              STRUCT ({timeframe})
            </span>
            <span className="font-mono tabular-nums text-[9.5px] text-[#5F6D82]">
              ATR ${formatSymbolPrice(symbol, structure.atr)}
            </span>
          </div>
          <div className="mt-1 flex items-center">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide ${structTone}`}
            >
              {structure.structLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Friendly Plain-English Structure Guide + Live Swing Trail */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obsidian-700 bg-[#080C12] px-3.5 py-2 text-[11px]">
        <div className="flex items-center gap-2 text-[#B4C0D2]">
          <span className={`h-2 w-2 shrink-0 rounded-full ${hintDot}`} />
          <span className="font-medium">{structure.structHint}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile/tablet swing sensitivity pills */}
          {showOverlay && (
            <div className="inline-flex items-center gap-0.5 rounded-md border border-obsidian-700 bg-obsidian-900 p-0.5 xl:hidden">
              {SENSITIVITY_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onChangeSensitivity(opt.key)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold transition ${
                    swingSensitivity === opt.key
                      ? 'bg-obsidian-700 text-[#EDF1F7]'
                      : 'text-[#6D7B91] hover:text-[#CBD5E1]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Last 6 Confirmed Swings Sequence */}
          {recentTrail.length > 0 && (
            <div
              className="hidden items-center gap-1 sm:flex"
              title="Latest confirmed swing sequence (oldest → newest)"
            >
              <Sparkles className="mr-0.5 h-3 w-3 text-[#5F6D82]" />
              {recentTrail.map((p, idx) => {
                const st = pivotStyle(p.label);
                const isLast = idx === recentTrail.length - 1;
                return (
                  <span key={`${p.index}-${p.label}`} className="inline-flex items-center gap-1">
                    <span
                      title={`${p.label} @ $${formatSymbolPrice(symbol, p.price)}`}
                      className={`rounded border px-1.5 py-px font-mono text-[9.5px] font-bold ${st.chip} ${
                        isLast ? 'ring-1 ring-white/25' : 'opacity-80'
                      }`}
                    >
                      {p.label}
                    </span>
                    {!isLast && <ChevronRight className="h-2.5 w-2.5 text-[#424E61]" />}
                  </span>
                );
              })}
            </div>
          )}

        </div>
      </div>

      {/* Chart Viewport */}
      {chartVisible ? (
        <ErrorBoundary label="Chart Engine" onError={(err) => onChartError(err)}>
          <div className="relative h-[420px] w-full bg-[#080B11] sm:h-[490px] lg:h-[530px]">
            {chartMode === 'tv-overlay' ? (
              <>
                <TradingViewWidget
                  tvSymbol={meta.tvSymbol}
                  tvInterval={tfMeta.tvInterval}
                  onSwitchToCanvas={handleSwitchToCanvas}
                  onStatusChange={onTvStatusChange}
                />
                {showOverlay && (
                  <TransparentStructureOverlay
                    symbol={symbol}
                    timeframe={timeframe}
                    candles={candles}
                    structure={structure}
                    spotPrice={spotPrice}
                  />
                )}
              </>
            ) : (
              <AutoStructureCanvas
                bus={bus}
                symbol={symbol}
                timeframe={timeframe}
                candles={candles}
                structure={structure}
                spotPrice={spotPrice}
                showOverlay={showOverlay}
                isLive={isLive}
                ohlcSourceLabel={ohlcSourceLabel}
              />
            )}
          </div>
        </ErrorBoundary>
      ) : (
        <div className="flex items-center justify-between bg-[#080B11] px-4 py-2.5 text-xs text-[#6D7B91]">
          <span className="font-mono text-[11px]">
            Chart collapsed — live ticks &amp; auto-structure levels stay active above.
          </span>
          <button
            type="button"
            onClick={onToggleChartVisible}
            className="font-mono text-[11px] font-semibold text-gold-400 hover:underline"
          >
            Show Chart
          </button>
        </div>
      )}
    </section>
  );
});
