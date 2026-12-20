import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { SYMBOLS, TIMEFRAME_MAP } from '../data/deskData';
import type {
  Candle,
  PivotLabel,
  StructureAnalysis,
  SymbolKey,
  TimeframeKey,
} from '../types/desk';
import { formatCandleAxisTime, formatSymbolPrice } from '../utils/format';
import { type MarketEventBus, startAlignedSecondTimer } from '../utils/marketBus';
import { formatCandleCountdown } from '../utils/structure';

interface AutoStructureCanvasProps {
  bus: MarketEventBus;
  symbol: SymbolKey;
  timeframe: TimeframeKey;
  candles: Candle[];
  structure: StructureAnalysis;
  spotPrice: number;
  showOverlay: boolean;
  isLive: boolean;
  ohlcSourceLabel: string;
}

function getPivotPalette(label: PivotLabel, isLatest: boolean) {
  switch (label) {
    case 'HH':
      return {
        bg: isLatest ? 'rgba(16, 185, 129, 0.34)' : 'rgba(12, 42, 33, 0.90)',
        border: '#10D48E',
        text: '#5BF2BA',
        dot: '#16C784',
      };
    case 'HL':
      return {
        bg: isLatest ? 'rgba(52, 211, 153, 0.28)' : 'rgba(12, 38, 32, 0.88)',
        border: '#34D399',
        text: '#86F5CB',
        dot: '#34D399',
      };
    case 'LH':
      return {
        bg: isLatest ? 'rgba(244, 63, 94, 0.34)' : 'rgba(46, 15, 22, 0.90)',
        border: '#F43F5E',
        text: '#FF8598',
        dot: '#EA3943',
      };
    case 'LL':
      return {
        bg: isLatest ? 'rgba(234, 57, 67, 0.32)' : 'rgba(44, 15, 20, 0.88)',
        border: '#FB7185',
        text: '#FFA3B0',
        dot: '#F87171',
      };
    default:
      return {
        bg: 'rgba(30, 41, 59, 0.88)',
        border: '#64748B',
        text: '#CBD5E1',
        dot: '#94A3B8',
      };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function overlaps(a: Box, b: Box, padX = 4, padY = 2): boolean {
  return !(
    a.x2 + padX < b.x1 ||
    a.x1 - padX > b.x2 ||
    a.y2 + padY < b.y1 ||
    a.y1 - padY > b.y2
  );
}

export const AutoStructureCanvas = memo(function AutoStructureCanvas({
  bus,
  symbol,
  timeframe,
  candles,
  structure,
  spotPrice,
  showOverlay,
  isLive,
  ohlcSourceLabel,
}: AutoStructureCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulseRef = useRef<HTMLDivElement | null>(null);

  // Direct DOM refs for 0-lag OHLCV crosshair readout (zero React re-renders on mousemove!)
  const oRef = useRef<HTMLSpanElement | null>(null);
  const hRef = useRef<HTMLSpanElement | null>(null);
  const lRef = useRef<HTMLSpanElement | null>(null);
  const cRef = useRef<HTMLSpanElement | null>(null);
  const chgRef = useRef<HTMLSpanElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);

  // Only triggers React re-render when user enters/leaves custom pan/zoom state
  const [isCustomView, setIsCustomView] = useState(false);

  // Mutable ref holding latest props so rAF draw function is always fresh with zero effect teardown
  const propsRef = useRef({
    symbol,
    timeframe,
    candles,
    structure,
    spotPrice,
    showOverlay,
    isLive,
  });
  propsRef.current = { symbol, timeframe, candles, structure, spotPrice, showOverlay, isLive };

  // 0.00ms synchronous live tip override populated directly from WebSocket bus (bypasses React commit)
  const liveTipRef = useRef<{
    symbol: SymbolKey;
    timeframe: TimeframeKey;
    spot: number | null;
    candlePrice: number | null;
    candle: Candle | null;
  }>({
    symbol,
    timeframe,
    spot: null,
    candlePrice: null,
    candle: null,
  });

  // Clear stale tip when symbol/timeframe changes
  if (liveTipRef.current.symbol !== symbol || liveTipRef.current.timeframe !== timeframe) {
    liveTipRef.current = { symbol, timeframe, spot: null, candlePrice: null, candle: null };
  }

  // Mutable interactive viewport refs (60-120fps pan/zoom/crosshair without React churn)
  const viewRef = useRef({
    width: 900,
    height: 480,
    dpr: 1,
    visibleCount: TIMEFRAME_MAP[timeframe].defaultVisible,
    rightOffset: 0,
    hoverX: -1,
    hoverY: -1,
    isHovering: false,
    isDragging: false,
    dragStartX: 0,
    dragStartOffset: 0,
    customFlag: false,
  });

  const rafRef = useRef<number | null>(null);

  const syncOhlcReadout = useCallback((candle: Candle | undefined, sym: SymbolKey, tf: TimeframeKey) => {
    if (!candle) return;
    const isBull = candle.close >= candle.open;
    const color = isBull ? '#34D399' : '#F87171';
    if (oRef.current) {
      oRef.current.textContent = formatSymbolPrice(sym, candle.open);
      oRef.current.style.color = color;
    }
    if (hRef.current) {
      hRef.current.textContent = formatSymbolPrice(sym, candle.high);
      hRef.current.style.color = color;
    }
    if (lRef.current) {
      lRef.current.textContent = formatSymbolPrice(sym, candle.low);
      lRef.current.style.color = color;
    }
    if (cRef.current) {
      cRef.current.textContent = formatSymbolPrice(sym, candle.close);
      cRef.current.style.color = color;
    }
    if (chgRef.current) {
      const diff = candle.close - candle.open;
      const pct = candle.open > 0 ? (diff / candle.open) * 100 : 0;
      const dec = SYMBOLS[sym].decimals;
      const sign = diff >= 0 ? '+' : '-';
      chgRef.current.textContent = `${sign}${Math.abs(diff).toFixed(dec)} (${sign}${Math.abs(pct).toFixed(2)}%)`;
      chgRef.current.style.color = color;
    }
    if (timeRef.current) {
      timeRef.current.textContent = `${formatCandleAxisTime(candle.time, tf)} PKT`;
    }
  }, []);

  const drawFrame = useCallback(() => {
    rafRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const v = viewRef.current;
    const {
      symbol: sym,
      timeframe: tf,
      candles: rawData,
      structure: struct,
      spotPrice: propSpot,
      showOverlay: overlay,
      isLive: live,
    } = propsRef.current;

    const tip = liveTipRef.current;
    const hasTip = tip.symbol === sym && tip.timeframe === tf;
    const spot = hasTip && tip.spot !== null ? tip.spot : propSpot;

    const { width, height, dpr } = v;
    if (width <= 0 || height <= 0) return;

    const targetW = Math.floor(width * dpr);
    const targetH = Math.floor(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Rich dark obsidian canvas backdrop
    ctx.fillStyle = '#080B11';
    ctx.fillRect(0, 0, width, height);

    if (!rawData.length) return;

    // Resolve O(1) effective candle reader with instant zero-delay live tip bar overlaid
    const baseLen = rawData.length;
    const baseLast = rawData[baseLen - 1];
    let data = rawData;
    if (hasTip && (tip.candle !== null || tip.candlePrice !== null)) {
      const tfSec = TIMEFRAME_MAP[tf].seconds;
      const nowBucket = Math.floor(Date.now() / 1000);
      const bucket = nowBucket - (nowBucket % tfSec);
      const tipBar = tip.candle;
      const tipP = tip.candlePrice;

      let effectiveLast: Candle = baseLast;
      let appendBar: Candle | null = null;

      if (tipBar && tipBar.time >= baseLast.time) {
        if (tipBar.time === baseLast.time) {
          effectiveLast = tipBar;
        } else if (tipBar.time - baseLast.time <= tfSec * 4) {
          appendBar = tipBar;
        }
      }
      if (tipP !== null && Number.isFinite(tipP)) {
        if (appendBar) {
          appendBar = {
            ...appendBar,
            high: Math.max(appendBar.high, tipP),
            low: Math.min(appendBar.low, tipP),
            close: tipP,
          };
        } else if (bucket > effectiveLast.time && bucket - effectiveLast.time <= tfSec * 4) {
          appendBar = {
            time: bucket,
            open: effectiveLast.close,
            high: Math.max(effectiveLast.close, tipP),
            low: Math.min(effectiveLast.close, tipP),
            close: tipP,
            volume: 0,
          };
        } else {
          effectiveLast = {
            ...effectiveLast,
            high: Math.max(effectiveLast.high, tipP),
            low: Math.min(effectiveLast.low, tipP),
            close: tipP,
          };
        }
      }
      if (appendBar || effectiveLast !== baseLast) {
        data = rawData.slice();
        data[baseLen - 1] = effectiveLast;
        if (appendBar) data.push(appendBar);
      }
    }

    const padLeft = 10;
    const padRight = width < 520 ? 74 : 88;
    const padTop = 38;
    const padBottom = 30;
    const plotW = Math.max(100, width - padLeft - padRight);
    const plotH = Math.max(120, height - padTop - padBottom);

    const total = data.length;
    const vis = Math.max(22, Math.min(v.visibleCount, total));
    const maxOffset = Math.max(0, total - vis);
    const clampedOffset = Math.max(0, Math.min(v.rightOffset, maxOffset));
    const endIdx = total - clampedOffset;
    const startIdx = Math.max(0, endIdx - vis);
    const sliceLen = endIdx - startIdx;
    if (sliceLen <= 0) return;

    // Breathing margin on right edge so latest candle + live pulse + tags stay spacious
    const rightGapBars = 5;
    const stepX = plotW / (sliceLen + rightGapBars);
    const bodyW = Math.max(2, Math.min(14, Math.floor(stepX * 0.68)));

    let minP = Infinity;
    let maxP = -Infinity;
    let maxVol = 0;
    for (let i = startIdx; i < endIdx; i++) {
      const c = data[i];
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (c.volume > maxVol) maxVol = c.volume;
    }

    if (clampedOffset === 0 && Number.isFinite(spot)) {
      if (spot < minP) minP = spot;
      if (spot > maxP) maxP = spot;
    }

    // Gently keep PDH/PDL framed if they are reasonably close to the active range (within 40% span)
    const rawSpan = Math.max(maxP - minP, (maxP || 1) * 0.0005);
    if (overlay) {
      if (Number.isFinite(struct.pdh) && struct.pdh <= maxP + rawSpan * 0.42 && struct.pdh >= minP) {
        maxP = Math.max(maxP, struct.pdh);
      }
      if (Number.isFinite(struct.pdl) && struct.pdl >= minP - rawSpan * 0.42 && struct.pdl <= maxP) {
        minP = Math.min(minP, struct.pdl);
      }
    }

    // Extra vertical headroom so HH/LH/HL/LL badges never clip at the top/bottom border
    const span = Math.max(maxP - minP, (maxP || 1) * 0.0005);
    const padPrice = span * 0.16;
    const yMin = minP - padPrice;
    const yMax = maxP + padPrice;
    const yRange = yMax - yMin || 1;

    const priceToY = (p: number) => padTop + (1 - (p - yMin) / yRange) * plotH;
    const yToPrice = (y: number) => yMax - ((y - padTop) / plotH) * yRange;
    const idxToX = (localIdx: number) => padLeft + (localIdx + 0.5) * stepX;

    // 1. Subtle Grid & Price Axis Labels
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.52)';
    ctx.lineWidth = 1;
    const hTicks = Math.max(4, Math.min(7, Math.floor(plotH / 68)));
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= hTicks; i++) {
      const p = yMin + (i / hTicks) * yRange;
      const y = Math.round(priceToY(p)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#6B7B93';
      ctx.fillText(formatSymbolPrice(sym, p), padLeft + plotW + 8, y);
    }

    const vTickEvery = Math.max(5, Math.round(98 / Math.max(stepX, 2)));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let local = sliceLen - 1; local >= 0; local -= vTickEvery) {
      const x = Math.round(idxToX(local)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, padTop + plotH);
      ctx.stroke();

      ctx.fillStyle = '#607087';
      ctx.fillText(formatCandleAxisTime(data[startIdx + local].time, tf), x, padTop + plotH + 9);
    }

    // Clip to plot area for volume, candlesticks, and structure overlays (NO EMA!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, padTop, plotW, plotH);
    ctx.clip();

    // 2. Subtle Volume Histogram (bottom 12% of plot)
    if (maxVol > 0) {
      const volMaxH = plotH * 0.12;
      for (let local = 0; local < sliceLen; local++) {
        const c = data[startIdx + local];
        const vh = (c.volume / maxVol) * volMaxH;
        if (vh < 0.8) continue;
        const x = Math.round(idxToX(local) - bodyW / 2);
        const isBull = c.close >= c.open;
        ctx.fillStyle = isBull ? 'rgba(22, 199, 132, 0.14)' : 'rgba(234, 57, 67, 0.14)';
        ctx.fillRect(x, padTop + plotH - vh, bodyW, vh);
      }
    }

    // 3. Candlesticks (crisp wicks & bodies, no EMA lines)
    for (let local = 0; local < sliceLen; local++) {
      const c = data[startIdx + local];
      const cx = Math.round(idxToX(local)) + 0.5;
      const yO = priceToY(c.open);
      const yC = priceToY(c.close);
      const yH = priceToY(c.high);
      const yL = priceToY(c.low);
      const isBull = c.close >= c.open;
      const wickColor = isBull ? '#1BD490' : '#F44A54';
      const bodyColor = isBull ? '#16C784' : '#EA3943';

      // Wick
      ctx.strokeStyle = wickColor;
      ctx.lineWidth = stepX >= 10 ? 1.25 : 1;
      ctx.beginPath();
      ctx.moveTo(cx, yH);
      ctx.lineTo(cx, yL);
      ctx.stroke();

      // Body
      const top = Math.min(yO, yC);
      const bh = Math.max(1.5, Math.abs(yC - yO));
      ctx.fillStyle = bodyColor;
      ctx.fillRect(Math.round(cx - bodyW / 2), top, bodyW, bh);
    }

    // 4. Auto Structure Overlay: PDH, PDL, BOS/CHoCH, Latest Swing Rays, Color-Coded ZigZag, HH/HL/LH/LL Pills
    let hoveredPivot: (typeof struct.pivots)[number] | null = null;
    let hoveredPivotDist = 24;

    if (overlay) {
      // 4a. PDH & PDL Horizontal Lines
      const drawDailyLine = (
        price: number,
        label: string,
        stroke: string,
        bg: string,
        border: string,
        textColor: string
      ) => {
        if (!Number.isFinite(price) || price < yMin || price > yMax) return;
        const y = Math.round(priceToY(price)) + 0.5;
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();
        ctx.restore();

        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        const tag = `${label} ${formatSymbolPrice(sym, price)}`;
        const tw = ctx.measureText(tag).width + 12;
        drawRoundedRect(ctx, padLeft + 8, y - 9, tw, 17, 4);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = textColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, padLeft + 14, y - 0.2);
      };

      drawDailyLine(
        struct.pdh,
        'PDH',
        'rgba(56, 189, 248, 0.85)',
        'rgba(9, 29, 44, 0.94)',
        'rgba(56, 189, 248, 0.6)',
        '#7DD3FC'
      );
      drawDailyLine(
        struct.pdl,
        'PDL',
        'rgba(167, 139, 250, 0.85)',
        'rgba(27, 19, 48, 0.94)',
        'rgba(167, 139, 250, 0.6)',
        '#C4B5FD'
      );

      // 4b. BOS / CHoCH Horizontal Break Lines
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const br of struct.breaks) {
        if (br.toIndex < startIdx || br.fromIndex >= endIdx) continue;
        if (br.price < yMin || br.price > yMax) continue;
        const x1 = Math.max(padLeft, idxToX(br.fromIndex - startIdx));
        const x2 = Math.min(padLeft + plotW, idxToX(br.toIndex - startIdx));
        if (x2 - x1 < 28) continue;
        const y = Math.round(priceToY(br.price)) + 0.5;
        const isBullBr = br.direction === 'bull';
        const lineCol = isBullBr ? 'rgba(16, 212, 142, 0.58)' : 'rgba(244, 63, 94, 0.58)';
        const textCol = isBullBr ? '#5BF2BA' : '#FF8598';
        const pillBg = isBullBr ? 'rgba(8, 32, 24, 0.92)' : 'rgba(38, 12, 18, 0.92)';

        ctx.save();
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = lineCol;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();
        ctx.restore();

        const midX = (x1 + x2) / 2;
        const tw = ctx.measureText(br.kind).width + 8;
        drawRoundedRect(ctx, midX - tw / 2, y - 6.5, tw, 13, 3);
        ctx.fillStyle = pillBg;
        ctx.fill();
        ctx.strokeStyle = lineCol;
        ctx.lineWidth = 0.85;
        ctx.stroke();
        ctx.fillStyle = textCol;
        ctx.fillText(br.kind, midX, y + 0.2);
      }

      // 4c. Latest Confirmed Swing H & Swing L Extended Rays to Right Edge
      const drawSwingRay = (idx: number, price: number, color: string) => {
        if (!Number.isFinite(price) || price < yMin || price > yMax) return;
        const startX = Math.max(padLeft, idxToX(idx - startIdx));
        if (startX >= padLeft + plotW - 10) return;
        const y = Math.round(priceToY(price)) + 0.5;
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();
        ctx.restore();
      };
      drawSwingRay(
        struct.swingHighIndex,
        struct.swingHigh,
        struct.swingHighLabel === 'HH' ? 'rgba(22, 199, 132, 0.34)' : 'rgba(244, 63, 94, 0.36)'
      );
      drawSwingRay(
        struct.swingLowIndex,
        struct.swingLow,
        struct.swingLowLabel === 'HL' ? 'rgba(22, 199, 132, 0.34)' : 'rgba(244, 63, 94, 0.36)'
      );

      // 4d. Color-Coded ZigZag Connecting Confirmed Swings (emerald up-legs, crimson down-legs)
      const pivots = struct.pivots;
      if (pivots.length >= 2) {
        ctx.save();
        ctx.lineWidth = 1.5;
        for (let k = 1; k < pivots.length; k++) {
          const a = pivots[k - 1];
          const b = pivots[k];
          if (b.index < startIdx - 15 || a.index > endIdx + 15) continue;
          const ax = idxToX(a.index - startIdx);
          const ay = priceToY(a.price);
          const bx = idxToX(b.index - startIdx);
          const by = priceToY(b.price);
          const isUpLeg = b.price >= a.price;
          const isRecent = k >= pivots.length - 4;
          ctx.strokeStyle = isUpLeg
            ? isRecent
              ? 'rgba(22, 199, 132, 0.68)'
              : 'rgba(22, 199, 132, 0.38)'
            : isRecent
              ? 'rgba(244, 63, 94, 0.68)'
              : 'rgba(244, 63, 94, 0.38)';
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4e. Live Forming Dashed Leg (last confirmed pivot -> current unconfirmed extreme)
      const lastPv = pivots[pivots.length - 1];
      if (lastPv && struct.pendingExtreme && struct.pendingExtreme.index >= startIdx) {
        const ax = idxToX(lastPv.index - startIdx);
        const ay = priceToY(lastPv.price);
        const bx = idxToX(struct.pendingExtreme.index - startIdx);
        const by = priceToY(struct.pendingExtreme.price);
        const isUp = struct.pendingExtreme.price >= lastPv.price;

        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = isUp ? 'rgba(52, 211, 153, 0.55)' : 'rgba(251, 113, 133, 0.55)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.restore();

        // Hollow tip circle showing live developing leg (not yet confirmed)
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#080B11';
        ctx.fill();
        ctx.strokeStyle = isUp ? '#34D399' : '#FB7185';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // 4f. Smart Non-Overlapping HH / HL / LH / LL Badges (newest-first priority!)
      const placedBoxes: Box[] = [];
      ctx.font = '800 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let k = pivots.length - 1; k >= 0; k--) {
        const p = pivots[k];
        if (p.index < startIdx || p.index >= endIdx) continue;
        const x = idxToX(p.index - startIdx);
        const y = priceToY(p.price);

        if (p.label === 'H' || p.label === 'L') continue;

        // Hover hit test for crisp pivot price tooltip (only on visible labeled HH/HL/LH/LL pivots)
        if (v.isHovering) {
          const d = Math.hypot(v.hoverX - x, v.hoverY - y);
          if (d < hoveredPivotDist) {
            hoveredPivotDist = d;
            hoveredPivot = p;
          }
        }

        const isLatest = p.index === struct.swingHighIndex || p.index === struct.swingLowIndex;
        const pal = getPivotPalette(p.label, isLatest);

        // Always draw clean anchor dot on the exact candle wick
        ctx.beginPath();
        ctx.arc(x, y, isLatest ? 3.5 : 2.7, 0, Math.PI * 2);
        ctx.fillStyle = pal.dot;
        ctx.fill();
        if (isLatest) {
          ctx.beginPath();
          ctx.arc(x, y, 6.2, 0, Math.PI * 2);
          ctx.strokeStyle = pal.border;
          ctx.globalAlpha = 0.4;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        const bw = isLatest ? 28 : 25;
        const bh = 16;
        const rawBy = p.type === 'high' ? y - bh - 7 : y + 7;
        const by = Math.max(padTop + 3, Math.min(padTop + plotH - bh - 3, rawBy));
        const bx = Math.max(padLeft + 2, Math.min(padLeft + plotW - bw - 2, x - bw / 2));
        const box: Box = { x1: bx, y1: by, x2: bx + bw, y2: by + bh };

        // Skip older pill if it would overlap a newer/higher-priority pill
        let collides = false;
        for (let bIdx = 0; bIdx < placedBoxes.length; bIdx++) {
          if (overlaps(box, placedBoxes[bIdx], 3, 2)) {
            collides = true;
            break;
          }
        }
        if (collides && !isLatest) continue;
        placedBoxes.push(box);

        // Tiny stem connecting wick dot to badge
        ctx.strokeStyle = pal.border;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, p.type === 'high' ? y - 3 : y + 3);
        ctx.lineTo(x, p.type === 'high' ? by + bh : by);
        ctx.stroke();
        ctx.globalAlpha = 1;

        drawRoundedRect(ctx, bx, by, bw, bh, 4);
        ctx.fillStyle = pal.bg;
        ctx.fill();
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = isLatest ? 1.3 : 1;
        ctx.stroke();

        ctx.fillStyle = pal.text;
        ctx.fillText(p.label, bx + bw / 2, by + bh / 2 + 0.4);
      }
    }

    // 5. Live Spot Price Line & GPU-Composited Pulsing Dot Position
    const lastBar = data[endIdx - 1];
    const latestGlobalBar = data[total - 1];
    const livePrice = Number.isFinite(spot) ? spot : latestGlobalBar.close;
    const spotIsBull = latestGlobalBar ? livePrice >= latestGlobalBar.open : true;
    const spotY = priceToY(livePrice);

    if (spotY >= padTop && spotY <= padTop + plotH) {
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = spotIsBull ? 'rgba(22, 199, 132, 0.8)' : 'rgba(244, 63, 94, 0.8)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(padLeft, Math.round(spotY) + 0.5);
      ctx.lineTo(padLeft + plotW, Math.round(spotY) + 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // Move smooth CSS pulsing dot directly onto latest candle tip when at right edge
    if (pulseRef.current) {
      const showDot =
        live && clampedOffset === 0 && spotY >= padTop + 4 && spotY <= padTop + plotH - 4;
      if (showDot) {
        const dotX = idxToX(sliceLen - 1);
        pulseRef.current.style.opacity = '1';
        pulseRef.current.style.transform = `translate3d(${dotX.toFixed(1)}px, ${spotY.toFixed(1)}px, 0)`;
        pulseRef.current.style.setProperty('--dot-color', spotIsBull ? '#16C784' : '#F43F5E');
      } else {
        pulseRef.current.style.opacity = '0';
      }
    }

    // 6. Crosshair & Hovered Pivot Tooltip
    let activeLocalIdx = -1;
    if (
      v.isHovering &&
      v.hoverX >= padLeft &&
      v.hoverX <= padLeft + plotW &&
      v.hoverY >= padTop &&
      v.hoverY <= padTop + plotH
    ) {
      const approx = Math.round((v.hoverX - padLeft) / stepX - 0.5);
      activeLocalIdx = Math.max(0, Math.min(sliceLen - 1, approx));
      const snapX = Math.round(idxToX(activeLocalIdx)) + 0.5;
      const snapY = Math.round(v.hoverY) + 0.5;

      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(snapX, padTop);
      ctx.lineTo(snapX, padTop + plotH);
      ctx.moveTo(padLeft, snapY);
      ctx.lineTo(padLeft + plotW, snapY);
      ctx.stroke();
      ctx.restore();

      syncOhlcReadout(data[startIdx + activeLocalIdx], sym, tf);
    } else {
      syncOhlcReadout(lastBar, sym, tf);
    }

    // Pivot detail tooltip when hovering near a confirmed HH/HL/LH/LL dot
    if (hoveredPivot) {
      const px = idxToX(hoveredPivot.index - startIdx);
      const py = priceToY(hoveredPivot.price);
      const pal = getPivotPalette(hoveredPivot.label, true);
      const labelTxt = `${hoveredPivot.label}  $${formatSymbolPrice(sym, hoveredPivot.price)}  ·  ${formatCandleAxisTime(hoveredPivot.time, tf)}`;
      ctx.font = '700 10px "JetBrains Mono", monospace';
      const tw = ctx.measureText(labelTxt).width + 16;
      const th = 22;
      const tx = Math.max(padLeft + 8, Math.min(padLeft + plotW - tw - 8, px - tw / 2));
      const ty =
        hoveredPivot.type === 'high'
          ? Math.max(padTop + 6, py - 48)
          : Math.min(padTop + plotH - th - 6, py + 28);

      drawRoundedRect(ctx, tx, ty, tw, th, 5);
      ctx.fillStyle = 'rgba(10, 14, 22, 0.96)';
      ctx.fill();
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#EDF1F7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelTxt, tx + tw / 2, ty + th / 2 + 0.3);
    }

    ctx.restore(); // End plot clip

    // 7. Crisp Axis Border Hairlines
    ctx.strokeStyle = '#1E2736';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft + plotW + 0.5, padTop);
    ctx.lineTo(padLeft + plotW + 0.5, padTop + plotH + 0.5);
    ctx.lineTo(padLeft, padTop + plotH + 0.5);
    ctx.stroke();

    // Right-axis level pill helper (with collision guard so tight 1M levels never stack on top of each other)
    const axisOccupiedY: number[] = [];
    const drawAxisPill = (price: number, bg: string, text: string) => {
      if (!Number.isFinite(price)) return;
      const y = priceToY(price);
      if (y < padTop + 8 || y > padTop + plotH - 8) return;
      for (let i = 0; i < axisOccupiedY.length; i++) {
        if (Math.abs(axisOccupiedY[i] - y) < 17) return;
      }
      axisOccupiedY.push(y);
      const ph = 16;
      const pw = padRight - 6;
      const px = padLeft + plotW + 3;
      drawRoundedRect(ctx, px, y - ph / 2, pw, ph, 3);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.fillStyle = text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatSymbolPrice(sym, price), px + pw / 2, y + 0.4);
    };

    if (overlay) {
      // Reserve live spot pill zone first, then prioritize PDH/PDL, then SWING H/L
      const liveClamped = Math.max(padTop + 14, Math.min(padTop + plotH - 14, spotY));
      axisOccupiedY.push(liveClamped - 7, liveClamped + 7);
      drawAxisPill(struct.pdh, '#0E7490', '#ECFEFF');
      drawAxisPill(struct.pdl, '#6D28D9', '#F5F3FF');
      drawAxisPill(
        struct.swingHigh,
        struct.swingHighLabel === 'HH' ? '#0D5C43' : '#6E1D2B',
        struct.swingHighLabel === 'HH' ? '#A7F3D0' : '#FECDD3'
      );
      drawAxisPill(
        struct.swingLow,
        struct.swingLowLabel === 'HL' ? '#0D5C43' : '#6E1D2B',
        struct.swingLowLabel === 'HL' ? '#A7F3D0' : '#FECDD3'
      );
    }

    // 8. Two-Line Live Spot Price + Candle-Close Countdown Axis Pill
    const clampedSpotY = Math.max(padTop + 14, Math.min(padTop + plotH - 14, spotY));
    const pillH = 29;
    const pillW = padRight - 5;
    const pillX = padLeft + plotW + 2.5;
    const pillY = clampedSpotY - pillH / 2;

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 4);
    ctx.fillStyle = spotIsBull ? '#16C784' : '#EA3943';
    ctx.fill();

    ctx.font = '800 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#06090D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatSymbolPrice(sym, livePrice), pillX + pillW / 2, pillY + 10);

    // Subtle countdown strip inside the bottom half of the live pill
    const cd = formatCandleCountdown(tf);
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(6, 9, 13, 0.78)';
    ctx.fillText(live ? cd : 'PAUSED', pillX + pillW / 2, pillY + 21.5);

    // Crosshair axis labels (drawn on top)
    if (v.isHovering && activeLocalIdx >= 0) {
      const hp = yToPrice(v.hoverY);
      drawRoundedRect(ctx, pillX, v.hoverY - 8.5, pillW, 17, 3);
      ctx.fillStyle = '#2B384E';
      ctx.fill();
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#EDF1F7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatSymbolPrice(sym, hp), pillX + pillW / 2, v.hoverY + 0.4);

      const hc = data[startIdx + activeLocalIdx];
      if (hc) {
        const label = `${formatCandleAxisTime(hc.time, tf)} PKT`;
        const lw = Math.max(78, ctx.measureText(label).width + 14);
        const lx = Math.max(padLeft, Math.min(padLeft + plotW - lw, idxToX(activeLocalIdx) - lw / 2));
        drawRoundedRect(ctx, lx, padTop + plotH + 4, lw, 19, 4);
        ctx.fillStyle = '#2B384E';
        ctx.fill();
        ctx.fillStyle = '#EDF1F7';
        ctx.fillText(label, lx + lw / 2, padTop + plotH + 14);
      }
    }

    // 9. Off-screen PDH / PDL Directional Edge Hints
    if (overlay) {
      ctx.font = '700 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      if (Number.isFinite(struct.pdh) && struct.pdh > yMax) {
        const txt = `▲ PDH ${formatSymbolPrice(sym, struct.pdh)}`;
        const tw = ctx.measureText(txt).width + 12;
        drawRoundedRect(ctx, padLeft + plotW - tw - 8, padTop + 6, tw, 17, 4);
        ctx.fillStyle = 'rgba(14, 116, 144, 0.34)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.fillStyle = '#7DD3FC';
        ctx.fillText(txt, padLeft + plotW - 14, padTop + 14.8);
      }
      if (Number.isFinite(struct.pdl) && struct.pdl < yMin) {
        const txt = `▼ PDL ${formatSymbolPrice(sym, struct.pdl)}`;
        const tw = ctx.measureText(txt).width + 12;
        drawRoundedRect(ctx, padLeft + plotW - tw - 8, padTop + plotH - 23, tw, 17, 4);
        ctx.fillStyle = 'rgba(109, 40, 217, 0.34)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.45)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.fillStyle = '#C4B5FD';
        ctx.fillText(txt, padLeft + plotW - 14, padTop + plotH - 14.2);
      }
    }
  }, [syncOhlcReadout]);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(drawFrame);
    }
  }, [drawFrame]);

  const updateCustomFlag = useCallback(() => {
    const v = viewRef.current;
    const def = TIMEFRAME_MAP[propsRef.current.timeframe].defaultVisible;
    const next = v.rightOffset !== 0 || v.visibleCount !== def;
    if (next !== v.customFlag) {
      v.customFlag = next;
      setIsCustomView(next);
    }
  }, []);

  // Reset zoom/pan when symbol or timeframe changes
  useEffect(() => {
    const v = viewRef.current;
    v.visibleCount = TIMEFRAME_MAP[timeframe].defaultVisible;
    v.rightOffset = 0;
    v.isHovering = false;
    v.isDragging = false;
    updateCustomFlag();
    scheduleDraw();
  }, [symbol, timeframe, scheduleDraw, updateCustomFlag]);

  // Redraw immediately on fresh candles, structure, spot price, or overlay toggle
  useEffect(() => {
    const tip = liveTipRef.current;
    const last = candles[candles.length - 1];
    if (last && tip.candle && tip.candle.time < last.time) {
      tip.candle = null;
    }
    if (last && tip.candlePrice !== null && Math.abs(last.close - tip.candlePrice) / (last.close || 1) > 0.001) {
      tip.candlePrice = null;
      tip.candle = null;
    }
    scheduleDraw();
  }, [candles, structure, spotPrice, showOverlay, isLive, scheduleDraw]);

  // 0.00ms synchronous WebSocket subscription -> paints straight onto next GPU frame (bypasses React!)
  useEffect(() => {
    const offTick = bus.onTick((e) => {
      const p = propsRef.current;
      if (e.symbol !== p.symbol) return;
      const tip = liveTipRef.current;
      tip.symbol = p.symbol;
      tip.timeframe = p.timeframe;
      tip.spot = e.price;
      tip.candlePrice = e.candlePrice;
      scheduleDraw();
    });
    const offCandle = bus.onCandle((e) => {
      const p = propsRef.current;
      if (e.symbol !== p.symbol || e.timeframe !== p.timeframe) return;
      const tip = liveTipRef.current;
      tip.symbol = p.symbol;
      tip.timeframe = p.timeframe;
      tip.candle = e.candle;
      tip.candlePrice = e.candle.close;
      scheduleDraw();
    });
    return () => {
      offTick();
      offCandle();
    };
  }, [bus, scheduleDraw]);

  // Exact wall-clock-aligned candle-close countdown refresh (zero React re-render!)
  useEffect(() => {
    const stopTimer = startAlignedSecondTimer(() => {
      if (document.visibilityState === 'visible') {
        scheduleDraw();
      }
    });
    return () => {
      stopTimer();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [scheduleDraw]);

  // Responsive ResizeObserver
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        viewRef.current.width = Math.floor(rect.width);
        viewRef.current.height = Math.floor(rect.height);
        viewRef.current.dpr = Math.min(window.devicePixelRatio || 1, 2);
        scheduleDraw();
      }
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [scheduleDraw]);

  // Non-passive wheel zoom listener (no console warning, ultra-smooth zoom)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      const total = propsRef.current.candles.length;
      const factor = e.deltaY > 0 ? 1.12 : 0.88;
      v.visibleCount = Math.max(24, Math.min(Math.max(total, 40), Math.round(v.visibleCount * factor)));
      v.rightOffset = Math.max(0, Math.min(Math.max(0, total - v.visibleCount), v.rightOffset));
      updateCustomFlag();
      scheduleDraw();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [scheduleDraw, updateCustomFlag]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const v = viewRef.current;
    v.isDragging = true;
    v.dragStartX = e.clientX;
    v.dragStartOffset = v.rightOffset;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const v = viewRef.current;
    v.hoverX = e.clientX - rect.left;
    v.hoverY = e.clientY - rect.top;
    v.isHovering = true;

    if (v.isDragging) {
      const total = propsRef.current.candles.length;
      const padRight = rect.width < 520 ? 74 : 88;
      const plotW = Math.max(100, rect.width - 10 - padRight);
      const vis = Math.max(22, Math.min(v.visibleCount, total));
      const stepX = plotW / (vis + 5);
      const deltaBars = Math.round((e.clientX - v.dragStartX) / Math.max(stepX, 2));
      const maxOffset = Math.max(0, total - vis);
      v.rightOffset = Math.max(0, Math.min(maxOffset, v.dragStartOffset + deltaBars));
      updateCustomFlag();
    }
    scheduleDraw();
  };

  const handlePointerUp = () => {
    viewRef.current.isDragging = false;
  };

  const handlePointerLeave = () => {
    const v = viewRef.current;
    v.isDragging = false;
    v.isHovering = false;
    scheduleDraw();
  };

  const handleResetView = () => {
    const v = viewRef.current;
    v.visibleCount = TIMEFRAME_MAP[timeframe].defaultVisible;
    v.rightOffset = 0;
    updateCustomFlag();
    scheduleDraw();
  };

  const handleZoomStep = (direction: 'in' | 'out') => {
    const v = viewRef.current;
    const total = propsRef.current.candles.length;
    const factor = direction === 'in' ? 0.78 : 1.28;
    v.visibleCount = Math.max(24, Math.min(Math.max(total, 40), Math.round(v.visibleCount * factor)));
    v.rightOffset = Math.max(0, Math.min(Math.max(0, total - v.visibleCount), v.rightOffset));
    updateCustomFlag();
    scheduleDraw();
  };

  return (
    <div ref={wrapRef} className="relative h-full w-full select-none overflow-hidden bg-[#080B11]">
      {/* Top OHLCV Readout (owned strictly by DOM refs — 0ms React lag, zero hover flicker, NO EMA!) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#080B11]/95 via-[#080B11]/70 to-transparent px-3 py-2 font-mono tabular-nums text-[10.5px]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#EDF1F7]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: SYMBOLS[symbol].accent }}
            />
            {SYMBOLS[symbol].pair} · {timeframe}
          </span>
          <span className="text-[#6D7B91]">
            O <span ref={oRef} />
          </span>
          <span className="text-[#6D7B91]">
            H <span ref={hRef} />
          </span>
          <span className="text-[#6D7B91]">
            L <span ref={lRef} />
          </span>
          <span className="text-[#6D7B91]">
            C <span ref={cRef} />
          </span>
          <span ref={chgRef} className="hidden font-semibold sm:inline" />
          <span ref={timeRef} className="hidden text-[10px] text-[#5B687C] md:inline" />
        </div>

        <div className="flex items-center gap-2 pr-[78px] text-[9.5px] text-[#65748A] sm:pr-[92px]">
          <span className="hidden sm:inline">{ohlcSourceLabel}</span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
              isLive
                ? 'border-bull-500/35 bg-bull-500/12 text-bull-400'
                : 'border-amber-500/35 bg-amber-500/12 text-amber-300'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${isLive ? 'bg-bull-400' : 'bg-amber-400'}`} />
            {isLive ? 'LIVE STREAM' : 'PAUSED'}
          </span>
        </div>
      </div>

      {/* GPU-Composited Live Pulsing Dot anchored to current candle close */}
      <div
        ref={pulseRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-10 -mt-[4px] -ml-[4px] h-2 w-2 opacity-0 will-change-transform"
        style={{ ['--dot-color' as string]: '#16C784' }}
      >
        <span
          className="animate-live-ping absolute inset-0 rounded-full opacity-75"
          style={{ backgroundColor: 'var(--dot-color)' }}
        />
        <span
          className="relative block h-2 w-2 rounded-full ring-2 ring-[#080B11]"
          style={{ backgroundColor: 'var(--dot-color)' }}
        />
      </div>

      {/* Friendly Bottom-Left Structure Legend & Hint */}
      {showOverlay && (
        <div className="pointer-events-none absolute bottom-[36px] left-[16px] z-10 hidden items-center gap-2.5 rounded-md border border-obsidian-700/80 bg-[#080B11]/84 px-2.5 py-1 font-mono text-[9.5px] text-[#8D9BB0] backdrop-blur-sm md:inline-flex">
          <span className="inline-flex items-center gap-1 text-bull-400">
            <span className="h-1.5 w-1.5 rounded-full bg-bull-400" />
            HH / HL
          </span>
          <span className="inline-flex items-center gap-1 text-bear-400">
            <span className="h-1.5 w-1.5 rounded-full bg-bear-400" />
            LH / LL
          </span>
          <span className="inline-flex items-center gap-1 text-sky-300">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
            PDH
          </span>
          <span className="inline-flex items-center gap-1 text-violet-300">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
            PDL
          </span>
          <span className="text-[#4F5D73]">·</span>
          <span className="text-[#6D7B91]">Hover dot for price · Drag · Scroll</span>
        </div>
      )}

      {/* Friendly Quick Zoom / Reset Controls (bottom-right inside plot) */}
      <div className="absolute right-[84px] bottom-[36px] z-20 flex items-center gap-1 sm:right-[98px]">
        <button
          type="button"
          onClick={() => handleZoomStep('in')}
          title="Zoom in"
          aria-label="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-md border border-obsidian-700 bg-obsidian-900/90 text-[#9AA8BD] backdrop-blur-sm transition hover:border-gold-500/45 hover:text-[#EDF1F7]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleZoomStep('out')}
          title="Zoom out"
          aria-label="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-md border border-obsidian-700 bg-obsidian-900/90 text-[#9AA8BD] backdrop-blur-sm transition hover:border-gold-500/45 hover:text-[#EDF1F7]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        {isCustomView && (
          <button
            type="button"
            onClick={handleResetView}
            title="Reset zoom & jump to live candle (double-click chart)"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-gold-500/40 bg-obsidian-900/95 px-2 font-mono text-[10px] font-semibold text-gold-400 backdrop-blur-sm transition hover:bg-gold-500/15"
          >
            <RotateCcw className="h-3 w-3" />
            Fit
          </button>
        )}
      </div>

      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onDoubleClick={handleResetView}
        className="block h-full w-full cursor-crosshair touch-none"
        aria-label={`Live interactive candlestick chart for ${SYMBOLS[symbol].pair} ${timeframe}`}
      />
    </div>
  );
});
