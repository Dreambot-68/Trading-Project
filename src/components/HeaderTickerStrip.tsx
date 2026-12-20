import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  MACRO_META,
  MACRO_STRIP_ORDER,
  SYMBOLS,
  SYMBOL_ORDER,
} from '../data/deskData';
import type {
  BiasSummary,
  MacroKey,
  MacroQuote,
  SubRegime,
  SymbolKey,
  TickerQuote,
} from '../types/desk';
import { formatPrice, formatSigned, formatSymbolPrice } from '../utils/format';
import type { MarketEventBus } from '../utils/marketBus';

interface HeaderTickerStripProps {
  bus: MarketEventBus;
  dateLabel: string;
  sessionName: string;
  tickers: Record<SymbolKey, TickerQuote>;
  macroQuotes: Record<MacroKey, MacroQuote>;
  sparklines: Record<SymbolKey, number[]>;
  activeSymbol: SymbolKey;
  bias: BiasSummary;
  execNote: string;
  onSelectSymbol: (symbol: SymbolKey) => void;
}

const MiniSparkline = memo(function MiniSparkline({
  values,
  color,
  idKey,
}: {
  values: number[];
  color: string;
  idKey: string;
}) {
  if (values.length < 2) return null;
  const w = 80;
  const h = 28;
  const pad = 2.5;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    if (values[i] < min) min = values[i];
    if (values[i] > max) max = values[i];
  }
  const range = max - min || 1;

  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (v - min) / range) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const last = pts[pts.length - 1].split(',');
  const areaPath = `M ${pts[0]} L ${pts.slice(1).join(' L ')} L ${(w - pad).toFixed(1)},${h} L ${pad},${h} Z`;
  const gradId = `spark-${idKey}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-7 w-[80px] shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.26" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
      <circle cx={last[0]} cy={last[1]} r="2.2" fill={color} />
    </svg>
  );
});

const TickerCard = memo(function TickerCard({
  bus,
  sym,
  quote,
  sparkline,
  isActive,
  onSelect,
}: {
  bus: MarketEventBus;
  sym: SymbolKey;
  quote: TickerQuote;
  sparkline: number[];
  isActive: boolean;
  onSelect: (symbol: SymbolKey) => void;
}) {
  const meta = SYMBOLS[sym];
  const isUp = quote.change >= 0;
  const flashBoxRef = useRef<HTMLDivElement | null>(null);
  const priceTextRef = useRef<HTMLSpanElement | null>(null);
  const bidAskRef = useRef<HTMLSpanElement | null>(null);
  const chgValRef = useRef<HTMLSpanElement | null>(null);
  const chgPctRef = useRef<HTMLSpanElement | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  // 0.00ms synchronous DOM updates straight from WebSocket bus (no React render delay or node remount!)
  useEffect(() => {
    const dec = meta.decimals;
    const off = bus.onTick((e) => {
      if (e.symbol !== sym) return;
      if (priceTextRef.current) {
        priceTextRef.current.textContent = formatSymbolPrice(sym, e.price);
      }
      if (bidAskRef.current && e.bid !== undefined && e.ask !== undefined) {
        bidAskRef.current.textContent = `${formatSymbolPrice(sym, e.bid)} / ${formatSymbolPrice(sym, e.ask)}`;
      }
      if (chgValRef.current) {
        chgValRef.current.textContent = formatSigned(e.change, dec);
      }
      if (chgPctRef.current) {
        chgPctRef.current.textContent = ` (${e.changePct >= 0 ? '+' : ''}${e.changePct.toFixed(2)}%)`;
      }
      if (flashBoxRef.current && e.direction !== 'flat') {
        const el = flashBoxRef.current;
        el.classList.remove('animate-flash-up', 'animate-flash-down');
        // Force single micro-reflow to retrigger CSS keyframe cleanly without unmounting node
        void el.offsetWidth;
        el.classList.add(e.direction === 'up' ? 'animate-flash-up' : 'animate-flash-down');
        if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => {
          el.classList.remove('animate-flash-up', 'animate-flash-down');
        }, 420);
      }
    });
    return () => {
      off();
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, [bus, sym, meta.decimals]);

  // Seed initial text synchronously before paint & keep aligned after non-bus React updates
  useLayoutEffect(() => {
    if (priceTextRef.current) {
      priceTextRef.current.textContent = formatSymbolPrice(sym, quote.price);
    }
    if (bidAskRef.current && quote.bid !== undefined && quote.ask !== undefined) {
      bidAskRef.current.textContent = `${formatSymbolPrice(sym, quote.bid)} / ${formatSymbolPrice(sym, quote.ask)}`;
    }
    if (chgValRef.current) {
      chgValRef.current.textContent = formatSigned(quote.change, meta.decimals);
    }
    if (chgPctRef.current) {
      chgPctRef.current.textContent = ` (${quote.changePct >= 0 ? '+' : ''}${quote.changePct.toFixed(2)}%)`;
    }
  }, [sym, meta.decimals, quote.price, quote.bid, quote.ask, quote.change, quote.changePct]);

  const rangeSpan = quote.high24h - quote.low24h;
  const rangePct =
    rangeSpan > 0
      ? Math.max(2, Math.min(98, ((quote.price - quote.low24h) / rangeSpan) * 100))
      : 50;

  return (
    <button
      type="button"
      onClick={() => onSelect(sym)}
      aria-pressed={isActive}
      className={`group relative flex flex-col overflow-hidden rounded-xl border px-4 py-3 text-left transition-all duration-150 ${
        isActive
          ? 'bg-gradient-to-b from-[#131A27] to-[#0D121A]'
          : 'border-obsidian-700/95 bg-obsidian-900 hover:border-obsidian-600 hover:bg-[#101621]'
      }`}
      style={
        isActive
          ? {
              borderColor: meta.accentBorder,
              boxShadow: `0 8px 26px -14px ${meta.accentGlow}, inset 0 1px 0 0 rgba(255,255,255,0.04)`,
            }
          : undefined
      }
    >
      <span
        className={`absolute inset-x-0 top-0 h-[2px] transition-opacity ${
          isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-45'
        }`}
        style={{ backgroundColor: meta.accent }}
      />

      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: meta.accent,
                boxShadow: isActive ? `0 0 8px ${meta.accent}` : undefined,
              }}
            />
            <span className="text-sm font-extrabold tracking-tight text-[#EDF1F7]">
              {meta.pair}
            </span>
            {' '}
            <span className="rounded bg-obsidian-800/90 px-1.5 py-px font-mono text-[9.5px] font-semibold tracking-[0.07em] text-[#7D8BA1]">
              {meta.shortName}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-[#5F6D82]">
            <span>{meta.exchange}</span>
            <span> • </span>
            <span className={quote.source === 'LIVE WS' ? 'text-bull-400/85' : ''}>
              {quote.source}
            </span>
            {quote.bid !== undefined && quote.ask !== undefined && (
              <>
                <span className="hidden text-obsidian-600 xl:inline"> • </span>
                <span ref={bidAskRef} className="hidden tabular-nums text-[#6D7B91] xl:inline" />
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          {isActive ? (
            <span
              className="rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.09em]"
              style={{
                backgroundColor: meta.accentBg,
                color: meta.accent,
                border: `1px solid ${meta.accentBorder}`,
              }}
            >
              VIEWING
            </span>
          ) : (
            <span className="font-mono text-[9px] font-medium tracking-wider text-[#4C586B] opacity-0 transition group-hover:opacity-100">
              CLICK TO VIEW
            </span>
          )}
          <MiniSparkline idKey={sym} values={sparkline} color={isUp ? '#16C784' : '#EA3943'} />
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
        <div
          ref={flashBoxRef}
          className="-ml-1.5 inline-flex items-baseline rounded-md px-1.5 py-0.5 font-mono tabular-nums text-[22px] font-extrabold tracking-tight text-[#EDF1F7] sm:text-2xl"
        >
          <span className="mr-0.5 text-sm font-medium text-[#7D8BA1]">$</span>
          <span ref={priceTextRef} />
        </div>

        <div
          className={`inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5 font-mono tabular-nums text-[11px] font-bold ${
            isUp
              ? 'border-bull-500/30 bg-bull-500/12 text-bull-400'
              : 'border-bear-500/30 bg-bear-500/12 text-bear-400'
          }`}
        >
          {isUp ? (
            <ArrowUpRight className="h-3.5 w-3.5" />
          ) : (
            <ArrowDownRight className="h-3.5 w-3.5" />
          )}
          <span ref={chgValRef} />
          <span ref={chgPctRef} className="ml-0.5 opacity-90" />
        </div>
      </div>

      <div className="mt-2.5 space-y-1 border-t border-obsidian-700/60 pt-2">
        <div className="relative h-1 w-full overflow-visible rounded-full bg-obsidian-800">
          <div
            className="h-full rounded-full opacity-55"
            style={{
              width: `${rangePct}%`,
              background: isUp
                ? 'linear-gradient(90deg, rgba(22,199,132,0.2), #16C784)'
                : 'linear-gradient(90deg, rgba(234,57,67,0.2), #EA3943)',
            }}
          />
          <span
            className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[#0D121A]"
            style={{
              left: `${rangePct}%`,
              backgroundColor: isUp ? '#34D399' : '#FB7185',
            }}
          />
        </div>
        <div className="flex items-center justify-between font-mono tabular-nums text-[10px] text-[#6D7B91]">
          <span>
            L <span className="text-[#A9B6C9]">{formatSymbolPrice(sym, quote.low24h)}</span>
          </span>
          <span className="text-[9px] tracking-wider text-[#4C586B]">24H RANGE</span>
          <span>
            H <span className="text-[#A9B6C9]">{formatSymbolPrice(sym, quote.high24h)}</span>
          </span>
        </div>
      </div>
    </button>
  );
});

const MacroPulseItem = memo(function MacroPulseItem({ quote }: { quote: MacroQuote }) {
  const meta = MACRO_META[quote.key];
  const isUp = quote.changePct > 0.005;
  const isDown = quote.changePct < -0.005;
  const pctColor = isUp ? 'text-bull-400' : isDown ? 'text-bear-400' : 'text-[#8D9BB0]';
  const sign = quote.changePct > 0 ? '+' : '';
  const hint = meta.inverseForGold
    ? `${meta.name} — moves inverse to Gold (down = bullish XAU)`
    : meta.name;

  return (
    <div
      title={hint}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-obsidian-700/80 bg-[#0A0E15] px-2.5 py-1 font-mono tabular-nums text-[10.5px]"
    >
      <span className="font-bold tracking-wider text-[#8D9BB0]">{quote.label}</span>
      <span className="font-semibold text-[#EDF1F7]">
        {formatPrice(quote.price, quote.decimals)}
      </span>
      <span className={`font-semibold ${pctColor}`}>
        {sign}
        {quote.changePct.toFixed(2)}%
      </span>
    </div>
  );
});

function getBannerPalette(tone: BiasSummary['tone']) {
  switch (tone) {
    case 'strong-bear':
    case 'bear':
      return {
        card: 'border-bear-500/35 bg-gradient-to-r from-[#1E0E14] via-[#13121B] to-obsidian-900',
        badge: 'border-bear-500/55 bg-bear-500/20 text-[#FF7882]',
        score: 'text-bear-400',
        Icon: TrendingDown,
      };
    case 'strong-bull':
    case 'bull':
      return {
        card: 'border-bull-500/35 bg-gradient-to-r from-[#0C1D16] via-[#10151C] to-obsidian-900',
        badge: 'border-bull-500/55 bg-bull-500/20 text-[#5BF2BA]',
        score: 'text-bull-400',
        Icon: TrendingUp,
      };
    default:
      return {
        card: 'border-gold-500/30 bg-gradient-to-r from-[#19140C] via-[#11151E] to-obsidian-900',
        badge: 'border-gold-500/50 bg-gold-500/18 text-gold-400',
        score: 'text-gold-400',
        Icon: Minus,
      };
  }
}

function subRegimeChipClass(sub: SubRegime): string {
  if (sub.tone === 'bull') return 'border-bull-500/35 bg-bull-500/12 text-bull-400';
  if (sub.tone === 'bear') return 'border-bear-500/35 bg-bear-500/12 text-bear-400';
  return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
}

export const HeaderTickerStrip = memo(function HeaderTickerStrip({
  bus,
  dateLabel,
  sessionName,
  tickers,
  macroQuotes,
  sparklines,
  activeSymbol,
  bias,
  execNote,
  onSelectSymbol,
}: HeaderTickerStripProps) {
  const pal = getBannerPalette(bias.tone);
  const BiasIcon = pal.Icon;
  const anyMacroLive = MACRO_STRIP_ORDER.some((k) => macroQuotes[k].isLive);

  return (
    <header className="space-y-3">
      {/* Title Row + Live Dynamic Bias & Executive Summary */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-stretch">
        {/* Desk Identity */}
        <div className="flex flex-col justify-between rounded-xl border border-obsidian-700/95 bg-gradient-to-br from-[#121722] via-obsidian-900 to-obsidian-900 px-4 py-3.5 lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gold-500/40 bg-gradient-to-b from-gold-500/18 to-gold-500/6 shadow-[0_0_20px_-8px_rgba(229,180,84,0.6)]">
                <svg viewBox="0 0 28 28" className="h-6 w-6" aria-hidden="true">
                  <path
                    d="M4.5 19.5L9.5 9.5H18.5L23.5 19.5H4.5Z"
                    fill="#E5B454"
                    fillOpacity="0.95"
                  />
                  <path d="M9.5 9.5L12 14.5H16L18.5 9.5" fill="#07090D" fillOpacity="0.32" />
                  <path d="M7.5 19.5L10 14.5H18L20.5 19.5" fill="#FFF3D1" fillOpacity="0.22" />
                </svg>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-extrabold tracking-[-0.025em] text-[#EDF1F7] sm:text-2xl">
                    XAU/USD <span className="text-gold-400">DESK</span>
                  </h1>
                  {' '}
                  <span className="rounded-md border border-obsidian-600 bg-obsidian-800/90 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.09em] text-[#9AA8BD]">
                    PRO TERMINAL
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] font-medium tracking-[0.09em] text-[#8D9BB0]">
                  {dateLabel} <span className="mx-1 text-gold-500/80">•</span> {sessionName}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-obsidian-700/75 pt-2.5 text-[11px]">
            <span className="text-[#7D8BA1]">
              Active Chart:{' '}
              <span className="font-mono font-bold text-[#EDF1F7]">
                {SYMBOLS[activeSymbol].tvSymbol}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#7D8BA1]">
              <span className="h-1.5 w-1.5 rounded-full bg-bull-400" title="Live ratio" />
              GSR{' '}
              <span className="font-bold text-[#CBD5E1]">
                {tickers.XAG.price > 0 ? (tickers.XAU.price / tickers.XAG.price).toFixed(2) : '—'}
              </span>
            </span>
          </div>
        </div>

        {/* Live Dynamic Bias Badge, Macro vs Intraday Split & Executive Summary Note */}
        <div
          className={`flex flex-col justify-center rounded-xl border px-4 py-3.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] transition-colors duration-300 lg:col-span-7 ${pal.card}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-extrabold tracking-[0.08em] ${pal.badge}`}
              >
                <BiasIcon className="h-3.5 w-3.5" />
                {bias.label}
              </span>
              {' '}
              <span className="font-mono text-[10px] font-semibold tracking-[0.07em] text-[#8D9BB0]">
                CONVICTION: <span className="text-[#EDF1F7]">{bias.conviction}</span>
              </span>
              {' '}
              <span className="hidden text-obsidian-600 sm:inline">|</span>
              {' '}
              <span className="font-mono tabular-nums text-[10px] font-semibold tracking-[0.06em] text-[#8D9BB0]">
                NET{' '}
                <span className={`font-bold ${pal.score}`}>
                  {bias.netScore > 0 ? `+${bias.netScore}` : bias.netScore}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[10px] font-bold">
              <span className="rounded-md bg-bear-500/15 px-2 py-0.5 text-bear-400">
                {bias.bearCount} BEAR
              </span>
              {' '}
              <span className="rounded-md bg-obsidian-700/90 px-2 py-0.5 text-[#A9B6C9]">
                {bias.neutralCount} NEUT
              </span>
              {' '}
              <span className="rounded-md bg-bull-500/15 px-2 py-0.5 text-bull-400">
                {bias.bullCount} BULL
              </span>
            </div>
          </div>

          {/* Dual Timeframe Regime Chips: MACRO D1 vs LIVE INTRADAY */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[9.5px] font-bold tracking-wider">
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${subRegimeChipClass(
                bias.macro
              )}`}
              title="Weighted score of 1–5 day & structural drivers (Fed, TIPS, 10Y, 4H/D1 trend, CB buying)"
            >
              MACRO D1: {bias.macro.shortLabel} ({bias.macro.score > 0 ? `+${bias.macro.score}` : bias.macro.score})
            </span>
            {' '}
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${subRegimeChipClass(
                bias.intraday
              )}`}
              title="Weighted score of live intraday drivers (DXY, XAU momentum, GDX, XAG, SPY/UVXY, PGMs)"
            >
              INTRADAY: {bias.intraday.shortLabel} ({bias.intraday.score > 0 ? `+${bias.intraday.score}` : bias.intraday.score})
            </span>
            {' '}
            <span className="inline-flex items-center gap-1 rounded border border-obsidian-700 bg-obsidian-900/80 px-1.5 py-0.5 text-[#7D8BA1]">
              <span className="h-1.5 w-1.5 rounded-full bg-bull-400" />
              {bias.liveDriverCount}/13 LIVE
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[#C6D1E0] sm:text-[13px]">
            <span className="mr-1.5 inline-block rounded bg-obsidian-800/90 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.08em] text-[#9AA8BD]">
              EXEC NOTE
            </span>
            {' '}
            {execNote}
          </p>
        </div>
      </div>

      {/* Clickable XAU, XAG, BTC Ticker Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {SYMBOL_ORDER.map((sym) => (
          <TickerCard
            key={sym}
            bus={bus}
            sym={sym}
            quote={tickers[sym]}
            sparkline={sparklines[sym]}
            isActive={activeSymbol === sym}
            onSelect={onSelectSymbol}
          />
        ))}
      </div>

      {/* Compact Live Macro Pulse Strip (DXY, TLT, GDX, WTI, SPY, UVXY, EUR/USD, USD/JPY) */}
      <div className="flex items-center gap-2 overflow-hidden rounded-lg border border-obsidian-700/85 bg-obsidian-900/85 px-3 py-1.5">
        <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[9.5px] font-bold tracking-[0.09em] text-[#7D8BA1]">
          <Activity className={`h-3 w-3 ${anyMacroLive ? 'text-bull-400' : 'text-[#5F6D82]'}`} />
          MACRO PULSE
        </span>
        <span className="h-3.5 w-px shrink-0 bg-obsidian-700" />
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {MACRO_STRIP_ORDER.map((mk) => (
            <MacroPulseItem key={mk} quote={macroQuotes[mk]} />
          ))}
        </div>
      </div>
    </header>
  );
});
