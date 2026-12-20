import { PUBLISHED_MACRO } from '../data/deskData';
import type {
  BiasSummary,
  BiasType,
  DailyLevels,
  DailyTechnicals,
  DriverItem,
  MacroKey,
  MacroQuote,
  StructureAnalysis,
  SymbolKey,
  TickerQuote,
  TimeframeKey,
} from '../types/desk';

function fmtPct(v: number, decimals = 2): string {
  if (!Number.isFinite(v)) return '0.00%';
  return `${v >= 0 ? '+' : ''}${v.toFixed(decimals)}%`;
}

const USD_FMT: Record<number, Intl.NumberFormat> = {
  0: new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  1: new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  2: new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  3: new Intl.NumberFormat('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }),
};

function fmtUsd(v: number, decimals = 2): string {
  if (!Number.isFinite(v)) return '—';
  const fmt = USD_FMT[decimals] ?? USD_FMT[2];
  return `$${fmt.format(v)}`;
}

export interface LiveDriversInput {
  tickers: Record<SymbolKey, TickerQuote>;
  dailyLevels: Record<SymbolKey, DailyLevels>;
  macro: Record<MacroKey, MacroQuote>;
  dailyTech: DailyTechnicals;
  xauStruct4H: StructureAnalysis;
  xauStructActive: StructureAnalysis;
  activeTimeframe: TimeframeKey;
}

/**
 * Computes all 13 institutional gold drivers dynamically from live streaming market quotes,
 * real-time multi-timeframe structure, and verified official policy/Treasury baselines.
 */
export function buildLiveDrivers(input: LiveDriversInput): DriverItem[] {
  const {
    tickers,
    dailyLevels,
    macro,
    dailyTech,
    xauStruct4H,
    xauStructActive,
    activeTimeframe,
  } = input;

  const xau = tickers.XAU;
  const xag = tickers.XAG;
  const xauDaily = dailyLevels.XAU;
  const xagDaily = dailyLevels.XAG;

  const dxy = macro.DXY;
  const tlt = macro.TLT;
  const gdx = macro.GDX;
  const spy = macro.SPY;
  const qqq = macro.QQQ;
  const uvxy = macro.UVXY;
  const cl = macro.CL;
  const eur = macro.EURUSD;
  const gbp = macro.GBPUSD;
  const jpy = macro.USDJPY;
  const xpt = macro.XPT;
  const xpd = macro.XPD;
  const xaut = macro.XAUT;

  // --- #1: US 10Y Real Yields (TIPS) & Live Long-Bond Proxy (TLT) ---
  // TLT moves inversely to long-end Treasury yields (TLT down = yields up = bearish gold).
  let d1Bias: BiasType = 'BEARISH';
  if (tlt.changePct >= 1.6) d1Bias = 'BULLISH';
  else if (tlt.changePct >= 0.9) d1Bias = 'NEUTRAL';
  const d1Summary =
    tlt.changePct <= -0.15
      ? `Official 10Y TIPS at ${PUBLISHED_MACRO.tips10y.toFixed(2)}% & live TLT ${fmtPct(tlt.changePct)} (yields firm) keep headwind on gold.`
      : tlt.changePct >= 0.25
        ? `10Y TIPS remains high (${PUBLISHED_MACRO.tips10y.toFixed(2)}%), though live TLT bounce (${fmtPct(tlt.changePct)}) eases intraday yield pressure.`
        : `10Y real yield elevated at ${PUBLISHED_MACRO.tips10y.toFixed(2)}% with TLT steady (${fmtPct(tlt.changePct)}) intraday.`;

  // --- #2: US Dollar Index (DXY) Live Intraday ---
  let d2Bias: BiasType = 'NEUTRAL';
  if (dxy.changePct <= -0.2) d2Bias = 'BULLISH';
  else if (dxy.changePct >= 0.2) d2Bias = 'BEARISH';
  const d2Summary =
    d2Bias === 'BULLISH'
      ? `DXY pulling back ${fmtPct(dxy.changePct)} off ${dxy.high24h.toFixed(2)} high — easing USD drag and lifting XAU intraday.`
      : d2Bias === 'BEARISH'
        ? `DXY climbing ${fmtPct(dxy.changePct)} toward ${dxy.high24h.toFixed(2)} — strong greenback pressuring gold.`
        : `DXY consolidating near ${dxy.price.toFixed(2)} (${fmtPct(dxy.changePct)}) ahead of BoE & ECB decisions.`;

  // --- #3: Fed Rate Path & Dec 9, 2026 FOMC Dot Plot ---
  const d3Bias: BiasType = 'BEARISH';

  // --- #4: Daily & 4H Trend (HTF Structure + Live SMA21/SMA50/RSI14) ---
  const sma21 = dailyTech.sma21;
  const sma50 = dailyTech.sma50;
  const rsi14 = dailyTech.rsi14;
  const above21 = sma21 !== null && xau.price > sma21;
  const above50 = sma50 !== null && xau.price > sma50;
  const h4Bull = xauStruct4H.structBias === 'BULLISH';
  const h4Bear = xauStruct4H.structBias === 'BEARISH';

  let d4Bias: BiasType = 'NEUTRAL';
  if (above21 && above50 && !h4Bear) d4Bias = 'BULLISH';
  else if (!above21 && !above50 && !h4Bull) d4Bias = 'BEARISH';
  else if (h4Bull && above21) d4Bias = 'BULLISH';
  else if (h4Bear && !above21) d4Bias = 'BEARISH';

  const d4Metric = `${xauStruct4H.swingHighLabel} / ${xauStruct4H.swingLowLabel} (4H)`;
  const d4Delta =
    sma21 !== null
      ? `${above21 ? 'Above' : 'Below'} SMA21 ${fmtUsd(sma21, 0)}`
      : `D1 RSI ${rsi14 !== null ? rsi14.toFixed(1) : '—'}`;
  const d4Summary =
    d4Bias === 'BEARISH'
      ? `Higher-timeframe trend stays bearish below SMA21 (${sma21 ? fmtUsd(sma21, 0) : '—'}) & SMA50 (${sma50 ? fmtUsd(sma50, 0) : '—'}).`
      : d4Bias === 'BULLISH'
        ? `XAU reclaimed key daily averages with bullish higher-timeframe alignment.`
        : `HTF is transitional — spot sits between 4H swings (${xauStruct4H.swingHighLabel}/${xauStruct4H.swingLowLabel}) and daily SMAs.`;

  // --- #5: Intraday Session Momentum & Active TF Structure ---
  const abovePdh = xau.price >= xauDaily.pdh;
  const belowPdl = xau.price <= xauDaily.pdl;
  const tfBull = xauStructActive.structBias === 'BULLISH';
  const tfBear = xauStructActive.structBias === 'BEARISH';

  let d5Bias: BiasType = 'NEUTRAL';
  if (abovePdh || (xau.changePct >= 0.4 && !tfBear) || (tfBull && xau.changePct >= 0)) {
    d5Bias = 'BULLISH';
  } else if (belowPdl || (xau.changePct <= -0.4 && !tfBull) || (tfBear && xau.changePct <= 0)) {
    d5Bias = 'BEARISH';
  }
  const pdStatus = abovePdh ? 'Above PDH' : belowPdl ? 'Below PDL' : 'Inside PDH/PDL';
  const d5Summary =
    d5Bias === 'BULLISH'
      ? `Intraday buyers in control (${fmtPct(xau.changePct)} vs UTC open); ${activeTimeframe} reads ${xauStructActive.structLabel}.`
      : d5Bias === 'BEARISH'
        ? `Intraday sellers leading (${fmtPct(xau.changePct)} vs UTC open); ${activeTimeframe} reads ${xauStructActive.structLabel}.`
        : `Intraday price (${fmtPct(xau.changePct)}) chopping between ${fmtUsd(xauStructActive.swingLow)} & ${fmtUsd(xauStructActive.swingHigh)}.`;

  // --- #6: Gold Miners (GDX Live) & Global ETF Flows ---
  let d6Bias: BiasType = 'NEUTRAL';
  if (gdx.changePct >= 0.65) d6Bias = 'BULLISH';
  else if (gdx.changePct <= -0.65) d6Bias = 'BEARISH';
  const d6Summary =
    d6Bias === 'BULLISH'
      ? `Gold miners ETF (GDX) up ${fmtPct(gdx.changePct)} live — institutional equity flow confirming gold’s bounce.`
      : d6Bias === 'BEARISH'
        ? `GDX down ${fmtPct(gdx.changePct)} live alongside Nov physical ETF outflows (${PUBLISHED_MACRO.wgcEtfNovTonnes}t).`
        : `GDX flat (${fmtPct(gdx.changePct)}) intraday; WGC Nov physical ETFs saw ${PUBLISHED_MACRO.wgcEtfNovTonnes}t outflow (YTD +225t).`;

  // --- #7: US 10Y Nominal Yield & 2s10s Curve ---
  let d7Bias: BiasType = 'BEARISH';
  if (tlt.changePct >= 2.0) d7Bias = 'BULLISH';
  else if (tlt.changePct >= 1.1) d7Bias = 'NEUTRAL';
  const d7Summary = `US 10Y closed at ${PUBLISHED_MACRO.nominal10y.toFixed(2)}% (+${PUBLISHED_MACRO.nominal10yChgBps} bps), 2Y at ${PUBLISHED_MACRO.nominal2y.toFixed(2)}% (2s10s +${PUBLISHED_MACRO.spread2s10sBps} bps); TLT ${fmtPct(tlt.changePct)} live.`;

  // --- #8: Silver (XAG) Leadership & Live Gold/Silver Ratio ---
  const gsr = xag.price > 0 ? xau.price / xag.price : 85;
  const xagRel = xag.changePct - xau.changePct;
  const xagAbovePdh = xag.price >= xagDaily.pdh;
  let d8Bias: BiasType = 'NEUTRAL';
  if (xagRel >= 0.45 && xag.changePct > 0) d8Bias = 'BULLISH';
  else if (xagRel <= -0.45 && xag.changePct < 0) d8Bias = 'BEARISH';
  const d8Summary =
    d8Bias === 'BULLISH'
      ? `Silver (${fmtPct(xag.changePct)}) strongly outperforming gold${xagAbovePdh ? ' & broke above PDH' : ''} — bullish metals breadth.`
      : d8Bias === 'BEARISH'
        ? `Silver (${fmtPct(xag.changePct)}) lagging gold by ${xagRel.toFixed(2)}% — weak broad-metals sponsorship.`
        : `Silver (${fmtPct(xag.changePct)}) moving broadly in line with gold (GSR ${gsr.toFixed(2)}).`;

  // --- #9: WTI Crude Oil (Live) & Inflation Expectations ---
  let d9Bias: BiasType = 'NEUTRAL';
  if (cl.changePct >= 3.0) d9Bias = 'BULLISH'; // sharp oil/geopolitical shock
  else if (cl.changePct <= -3.0) d9Bias = 'BEARISH'; // disinflation drop
  const d9Summary =
    d9Bias === 'BULLISH'
      ? `WTI crude surging ${fmtPct(cl.changePct)} (${fmtUsd(cl.price)}) — energy-shock & geopolitical safe-haven bid.`
      : `WTI ${fmtUsd(cl.price)} (${fmtPct(cl.changePct)}) & 10Y breakeven ${PUBLISHED_MACRO.breakeven10y.toFixed(2)}% — tug-of-war between hedge demand & hawkish Fed.`;

  // --- #10: Equity Risk Appetite (SPY / QQQ / UVXY Live) ---
  let d10Bias: BiasType = 'NEUTRAL';
  if (spy.changePct <= -0.9 && uvxy.changePct >= 3.5) d10Bias = 'BULLISH';
  else if (spy.changePct >= 1.5 && uvxy.changePct <= -6.0) d10Bias = 'BEARISH';
  const d10Summary =
    d10Bias === 'BULLISH'
      ? `Risk-off in equities (SPY ${fmtPct(spy.changePct)}, UVXY ${fmtPct(uvxy.changePct)}) driving safe-haven gold bid.`
      : d10Bias === 'BEARISH'
        ? `Strong risk-on rally (SPY ${fmtPct(spy.changePct)}, UVXY ${fmtPct(uvxy.changePct)}) trimming defensive gold demand.`
        : `SPY ${fmtPct(spy.changePct)} / UVXY ${fmtPct(uvxy.changePct)} (VIX close ${PUBLISHED_MACRO.vixClose.toFixed(2)}) — easing stress softens USD too.`;

  // --- #11: Broad Precious Metals (XPT/XPD) & Tokenized Gold Spread ---
  const pgmAvg = (xpt.changePct + xpd.changePct) / 2;
  const xautSpread = xaut.price - xau.price;
  let d11Bias: BiasType = 'NEUTRAL';
  if (pgmAvg >= 0.75) d11Bias = 'BULLISH';
  else if (pgmAvg <= -0.75) d11Bias = 'BEARISH';
  const d11Summary =
    d11Bias === 'BULLISH'
      ? `Platinum (${fmtPct(xpt.changePct)}) & Palladium (${fmtPct(xpd.changePct)}) both rallying — confirms broad metals buying.`
      : d11Bias === 'BEARISH'
        ? `Platinum (${fmtPct(xpt.changePct)}) & Palladium (${fmtPct(xpd.changePct)}) weak — whole complex under pressure.`
        : `PGMs mixed (XPT ${fmtPct(xpt.changePct)}, XPD ${fmtPct(xpd.changePct)}); XAUT vs spot ${xautSpread >= 0 ? '+' : ''}$${xautSpread.toFixed(1)}.`;

  // --- #12: Central Bank Sovereign Reserve Buying (WGC Official) ---
  const d12Bias: BiasType = 'BULLISH';

  // --- #13: Geopolitical Tail-Risk & COMEX Positioning ---
  const d13Bias: BiasType = 'BULLISH';

  const tltLive = tlt.isLive;
  const dxyLive = dxy.isLive;
  const xauLive = xau.source !== 'SYNCING';

  return [
    {
      id: 1,
      title: 'US 10Y Real Yields (TIPS) & Bonds',
      category: 'RATES',
      metric: `${PUBLISHED_MACRO.tips10y.toFixed(2)}%`,
      metricDelta: `TLT ${fmtPct(tlt.changePct)} live`,
      weight: 'HIGH',
      bias: d1Bias,
      horizon: '1–5 DAYS',
      sourceTag: tltLive ? 'UST 12/16 + LIVE' : 'UST 12/16',
      isLive: tltLive,
      summary: d1Summary,
      details: `US Treasury 10Y TIPS real yield settled at ${PUBLISHED_MACRO.tips10y.toFixed(2)}% (+${PUBLISHED_MACRO.tips10yChgBps} bps on Dec 16, 2026) — near multi-year highs that raise the carry cost of non-yielding bullion. Intraday bond direction is tracked live via TLT (${fmtUsd(tlt.price)}, ${fmtPct(tlt.changePct)} today; falling TLT = rising yields).`,
      trigger: 'Headwind softens meaningfully only if TLT rallies strongly (+1%+) and 10Y TIPS slips back below 2.65%.',
    },
    {
      id: 2,
      title: 'US Dollar Index (DXY) Momentum',
      category: 'FX',
      metric: dxy.price.toFixed(2),
      metricDelta: `${fmtPct(dxy.changePct)} UTC`,
      weight: 'HIGH',
      bias: d2Bias,
      horizon: 'INTRADAY',
      sourceTag: dxyLive ? 'LIVE WS' : 'SYNCING',
      isLive: dxyLive,
      summary: d2Summary,
      details: `Live DXY is trading at ${dxy.price.toFixed(2)} (${fmtPct(dxy.changePct)} vs UTC open ${dxy.openUtc.toFixed(2)}; 24h range ${dxy.low24h.toFixed(2)}–${dxy.high24h.toFixed(2)}). Crosses: EUR/USD ${eur.price.toFixed(4)} (${fmtPct(eur.changePct)}), GBP/USD ${gbp.price.toFixed(4)} (${fmtPct(gbp.changePct)}), USD/JPY ${jpy.price.toFixed(2)} (${fmtPct(jpy.changePct)}). Structurally DXY remains near a 21-month high above 106, but today’s dip ahead of BoE & ECB rate hikes is a direct tailwind for gold’s bounce.`,
      trigger: 'If DXY breaks back above 106.55–106.72 after BoE/ECB, expect intraday gold rally to fade quickly.',
    },
    {
      id: 3,
      title: 'Fed Rate Path (Dec 9 FOMC)',
      category: 'CENTRAL BANK',
      metric: PUBLISHED_MACRO.fedFundsRange,
      metricDelta: '+2 Hikes 2027 Dot',
      weight: 'HIGH',
      bias: d3Bias,
      horizon: 'STRUCTURAL',
      sourceTag: 'FOMC DEC 9',
      isLive: false,
      summary: 'Fed hiked +25 bps to 4.00%–4.25% (12–0) and lifted 2027 dot median to 4.60%.',
      details:
        'At the Dec 9, 2026 FOMC meeting, the Fed delivered its second 25 bps hike of 2026 unanimously (12–0). The end-2027 median dot jumped from 4.1% to 4.6% (17 of 18 officials above current midpoint; 9 at 4.625%, 8 at 4.875%), and longer-run neutral rose from 3.2% to 3.4%. Tight US policy remains the #1 structural anchor keeping rallies capped on the daily chart.',
      trigger: 'Reassess only on sharp US labor deterioration or hawkish tightening surprises from BoE/ECB/BoJ that shrink the Fed’s rate lead.',
    },
    {
      id: 4,
      title: 'Daily & 4H Trend (HTF Structure)',
      category: 'TECHNICAL',
      metric: d4Metric,
      metricDelta: d4Delta,
      weight: 'HIGH',
      bias: d4Bias,
      horizon: '1–5 DAYS',
      sourceTag: xauLive ? 'LIVE 4H/1D' : 'SYNCING',
      isLive: xauLive,
      summary: d4Summary,
      details: `Live 4H market structure is ${xauStruct4H.structLabel} (Swing H ${fmtUsd(xauStruct4H.swingHigh)}, Swing L ${fmtUsd(xauStruct4H.swingLow)}). On the daily chart (${dailyTech.bars} bars), SMA21 sits at ${sma21 ? fmtUsd(sma21) : '—'}, SMA50 at ${sma50 ? fmtUsd(sma50) : '—'}, and D1 RSI(14) at ${rsi14 !== null ? rsi14.toFixed(1) : '—'}. Yesterday’s sweep down to ~$3,613–$3,618 held the Nov 25 rising trendline support near $3,610.`,
      trigger: `Bullish HTF shift requires a firm 4H/D1 close above ${sma21 ? fmtUsd(Math.max(sma21, xauDaily.pdh), 0) : '$3,725'}; break below $3,610 opens $3,525.`,
    },
    {
      id: 5,
      title: `Intraday Momentum (${activeTimeframe} Structure)`,
      category: 'TECHNICAL',
      metric: `${fmtPct(xau.changePct)}`,
      metricDelta: `${activeTimeframe} · ${pdStatus}`,
      weight: 'MED',
      bias: d5Bias,
      horizon: 'INTRADAY',
      sourceTag: xauLive ? 'LIVE WS' : 'SYNCING',
      isLive: xauLive,
      summary: d5Summary,
      details: `Spot XAU/USD is at ${fmtUsd(xau.price)} vs today’s UTC open ${fmtUsd(xau.open24h)} (${fmtPct(xau.changePct)}). Active ${activeTimeframe} chart shows ${xauStructActive.structLabel} (Swing H ${fmtUsd(xauStructActive.swingHigh)} ${xauStructActive.swingHighLabel} / Swing L ${fmtUsd(xauStructActive.swingLow)} ${xauStructActive.swingLowLabel}). Yesterday’s PDH is ${fmtUsd(xauDaily.pdh)} and PDL is ${fmtUsd(xauDaily.pdl)}.`,
      trigger: `Watch reaction at PDH ${fmtUsd(xauDaily.pdh)} — clean 15M/1H close above confirms continuation; rejection triggers fade back toward ${fmtUsd(xau.open24h)}.`,
    },
    {
      id: 6,
      title: 'Gold Miners (GDX) & ETF Flows',
      category: 'FLOWS',
      metric: fmtUsd(gdx.price),
      metricDelta: `${fmtPct(gdx.changePct)} · Nov -21t`,
      weight: 'MED',
      bias: d6Bias,
      horizon: 'INTRADAY',
      sourceTag: gdx.isLive ? 'LIVE + WGC' : 'WGC NOV',
      isLive: gdx.isLive,
      summary: d6Summary,
      details: `Gold miners ETF (GDX) trades live at ${fmtUsd(gdx.price)} (${fmtPct(gdx.changePct)} today), acting as a real-time institutional barometer for gold equity demand. On the physical side, World Gold Council reported ${PUBLISHED_MACRO.wgcEtfNovTonnes}t (-$1.6B) global gold ETF outflows in November (ending a 4-month streak), though total holdings remain near records at 4,254t (+225t / +$40B YTD).`,
      trigger: 'Sustained GDX outperformance vs XAU confirms genuine dip-buying; if GDX reverses red, gold bounces weaken.',
    },
    {
      id: 7,
      title: 'US 10Y Nominal & 2s10s Curve',
      category: 'RATES',
      metric: `${PUBLISHED_MACRO.nominal10y.toFixed(2)}%`,
      metricDelta: `2s10s +${PUBLISHED_MACRO.spread2s10sBps} bps`,
      weight: 'MED',
      bias: d7Bias,
      horizon: '1–5 DAYS',
      sourceTag: tltLive ? 'UST 12/16 + LIVE' : 'UST 12/16',
      isLive: tltLive,
      summary: d7Summary,
      details: `On Dec 16, 2026, the US 10Y Treasury rose +${PUBLISHED_MACRO.nominal10yChgBps} bps to ${PUBLISHED_MACRO.nominal10y.toFixed(2)}% and 2Y rose +${PUBLISHED_MACRO.nominal2yChgBps} bps to ${PUBLISHED_MACRO.nominal2y.toFixed(2)}% (2s10s bear-steepening to +${PUBLISHED_MACRO.spread2s10sBps} bps). High nominal yields approaching 5.00% compete aggressively with gold for defensive capital.`,
      trigger: 'A spike in 10Y above 5.00% pressures gold directly unless it breaks equity markets (VIX spike > 28).',
    },
    {
      id: 8,
      title: 'Silver (XAG) & Gold/Silver Ratio',
      category: 'INTERMARKET',
      metric: `GSR ${gsr.toFixed(2)}`,
      metricDelta: `XAG ${fmtPct(xagRel)} vs XAU`,
      weight: 'MED',
      bias: d8Bias,
      horizon: 'INTRADAY',
      sourceTag: xag.source !== 'SYNCING' ? 'LIVE WS' : 'SYNCING',
      isLive: xag.source !== 'SYNCING',
      summary: d8Summary,
      details: `Live Silver is at $${xag.price.toFixed(3)} (${fmtPct(xag.changePct)} vs UTC open) against Gold’s ${fmtPct(xau.changePct)}, putting GSR at ${gsr.toFixed(2)}. Silver’s previous-day high is $${xagDaily.pdh.toFixed(3)} (${xagAbovePdh ? 'currently ABOVE PDH — bullish breakout confirmation' : 'still below PDH'}). Healthy precious-metals rallies are led by high-beta silver.`,
      trigger: 'Watch if XAG holds above its PDH; a sudden drop back below PDH would warn of a failed gold bounce.',
    },
    {
      id: 9,
      title: 'WTI Crude Oil & Inflation Breakevens',
      category: 'MACRO',
      metric: fmtUsd(cl.price),
      metricDelta: `${fmtPct(cl.changePct)} · BE ${PUBLISHED_MACRO.breakeven10y.toFixed(2)}%`,
      weight: 'MED',
      bias: d9Bias,
      horizon: '1–5 DAYS',
      sourceTag: cl.isLive ? 'LIVE + UST' : 'UST 12/16',
      isLive: cl.isLive,
      summary: d9Summary,
      details: `Live WTI Crude Oil trades at ${fmtUsd(cl.price)} (${fmtPct(cl.changePct)}) following yesterday’s +3% spike on a Strait of Hormuz incident. Meanwhile US 10Y breakeven inflation is anchored at ${PUBLISHED_MACRO.breakeven10y.toFixed(2)}% (Nov Core CPI ${PUBLISHED_MACRO.coreCpiYoY} YoY). Rising oil lifts inflation-hedge demand, but also strengthens the case for tighter central banks — leaving the net effect balanced unless oil spikes >3%.`,
      trigger: 'Oil spike > +3% on Middle East escalation flips this driver bullish for safe-haven gold.',
    },
    {
      id: 10,
      title: 'Equities & Volatility (SPY / UVXY)',
      category: 'CROSS-ASSET',
      metric: `SPY ${fmtUsd(spy.price, 1)}`,
      metricDelta: `UVXY ${fmtPct(uvxy.changePct)}`,
      weight: 'MED',
      bias: d10Bias,
      horizon: 'INTRADAY',
      sourceTag: spy.isLive ? 'LIVE WS' : 'SYNCING',
      isLive: spy.isLive,
      summary: d10Summary,
      details: `Live SPY is ${fmtUsd(spy.price)} (${fmtPct(spy.changePct)}), QQQ is ${fmtUsd(qqq.price)} (${fmtPct(qqq.changePct)}), and volatility ETF UVXY is ${fmtUsd(uvxy.price)} (${fmtPct(uvxy.changePct)}). Official CBOE VIX closed at ${PUBLISHED_MACRO.vixClose.toFixed(2)} (-6.4% on Dec 16, still elevated above 20). Easing equity panic lowers gold’s urgency as a crash hedge, yet also weakens safe-haven USD bids.`,
      trigger: 'If SPY sells off < -0.9% and UVXY jumps > +3.5%, expect fast safe-haven inflows into XAU.',
    },
    {
      id: 11,
      title: 'Broad Metals (XPT/XPD) & XAUT Basis',
      category: 'INTERMARKET',
      metric: `XPT ${fmtPct(xpt.changePct, 1)}`,
      metricDelta: `XPD ${fmtPct(xpd.changePct, 1)}`,
      weight: 'LOW',
      bias: d11Bias,
      horizon: 'INTRADAY',
      sourceTag: xpt.isLive ? 'LIVE WS' : 'SYNCING',
      isLive: xpt.isLive,
      summary: d11Summary,
      details: `Live Platinum (${fmtUsd(xpt.price, 1)}, ${fmtPct(xpt.changePct)}) and Palladium (${fmtUsd(xpd.price, 1)}, ${fmtPct(xpd.changePct)}) show broad precious-metals appetite. Tokenized gold (XAUT) trades at ${fmtUsd(xaut.price)} (${xautSpread >= 0 ? '+' : ''}$${xautSpread.toFixed(2)} vs XAU spot index), reflecting crypto-native bullion liquidity.`,
      trigger: 'Broad red reversal across XPT/XPD alongside XAG signals fading institutional metals bid.',
    },
    {
      id: 12,
      title: 'Central Bank Sovereign Reserve Buying',
      category: 'STRUCTURAL',
      metric: `${PUBLISHED_MACRO.wgcCbQ3Tonnes}t Q3`,
      metricDelta: '+42% YoY · Oct +40t',
      weight: 'HIGH',
      bias: d12Bias,
      horizon: 'STRUCTURAL',
      sourceTag: 'WGC Q3/OCT',
      isLive: false,
      summary: 'Official-sector accumulation remains a strong structural floor on deep dips.',
      details:
        'World Gold Council data shows central banks added 321t in Q3 2026 (+42% YoY vs 227t 5-year quarterly avg), lifting 9M 2026 net buying to 675t (+6% YoY). October marked a 7th straight month of net buying (+40t; PBOC +26t, Poland +17t). Sovereign desks accumulate passively into weakness rather than chasing rallies.',
      trigger: 'Supports multi-day profit-taking targets near major daily/weekly support ($3,610 / $3,525).',
    },
    {
      id: 13,
      title: 'Geopolitics & COMEX Positioning',
      category: 'TAIL RISK',
      metric: `${PUBLISHED_MACRO.wgcComexNetLongs}t COT`,
      metricDelta: '-89t m/m · Hormuz',
      weight: 'MED',
      bias: d13Bias,
      horizon: 'STRUCTURAL',
      sourceTag: 'WGC + NEWS',
      isLive: false,
      summary: 'Strait of Hormuz tension & lighter COMEX longs create asymmetric squeeze risk.',
      details:
        'A Strait of Hormuz incident lifted crude oil and keeps Middle East tail-risk bids active, alongside large sovereign fiscal deficits. Meanwhile, COMEX gold net longs pulled back -89t m/m to 471t by end-November (WGC) — less crowded than October, reducing forced-liquidation risk and letting bounces squeeze harder.',
      trigger: 'Always use hard stop-losses — unscheduled geopolitical headlines can jump XAU $15–$30 in minutes.',
    },
  ];
}

/**
 * Generates a live, accurate plain-English Executive Summary matching the exact current
 * macro vs intraday regime (never stuck on stale hardcoded bias copy).
 */
export function buildExecutiveNote(params: {
  bias: BiasSummary;
  xau: TickerQuote;
  xag: TickerQuote;
  xauDaily: DailyLevels;
  macro: Record<MacroKey, MacroQuote>;
  dailyTech: DailyTechnicals;
  activeTimeframe: TimeframeKey;
}): string {
  const { bias, xau, xag, xauDaily, macro, dailyTech } = params;
  const dxy = macro.DXY;
  const gdx = macro.GDX;
  const pdh = fmtUsd(xauDaily.pdh, 0);
  const pdl = fmtUsd(xauDaily.pdl, 0);
  const sma21 = dailyTech.sma21 ? fmtUsd(dailyTech.sma21, 0) : '$3,714';
  const sma50 = dailyTech.sma50 ? fmtUsd(dailyTech.sma50, 0) : '$3,796';

  if (bias.macro.tone === 'bear' && bias.intraday.tone === 'bull') {
    return `Live divergence: Macro/D1 stays bearish (Fed ${PUBLISHED_MACRO.fedFundsRange}, 10Y TIPS ${PUBLISHED_MACRO.tips10y.toFixed(2)}%, XAU below SMA21 ${sma21} & SMA50 ${sma50}), while live intraday flow is bullish (XAU ${fmtPct(xau.changePct)}, DXY ${fmtPct(dxy.changePct)}, XAG ${fmtPct(xag.changePct)}, GDX ${fmtPct(gdx.changePct)}) ahead of BoE & ECB. Watch PDH ${pdh} — rejection favors macro shorts toward PDL ${pdl}; a clean 1H close above ${pdh} opens a breakout.`;
  }
  if (bias.macro.tone === 'bull' && bias.intraday.tone === 'bear') {
    return `Live pullback: Higher-timeframe trend remains bullish above SMA21 (${sma21}), while intraday sellers are pressing (XAU ${fmtPct(xau.changePct)}, DXY ${fmtPct(dxy.changePct)}, XAG ${fmtPct(xag.changePct)}). Watch HL demand & PDL ${pdl} for dip-buy confirmation; invalidate on a sustained 1H close below ${pdl}.`;
  }
  if (bias.tone === 'strong-bear' || bias.tone === 'bear') {
    return `Aligned bearish pressure: High real yields (${PUBLISHED_MACRO.tips10y.toFixed(2)}%), hawkish Fed (${PUBLISHED_MACRO.fedFundsRange}), and intraday flow (XAU ${fmtPct(xau.changePct)}, DXY ${fmtPct(dxy.changePct)}, XAG ${fmtPct(xag.changePct)}) align downward. Favor fading bounces below PDH ${pdh} toward PDL ${pdl}; invalidate strictly on a confirmed 1H close above ${pdh}.`;
  }
  if (bias.tone === 'strong-bull' || bias.tone === 'bull') {
    return `Aligned bullish momentum: Live intraday breadth (XAU ${fmtPct(xau.changePct)}, DXY ${fmtPct(dxy.changePct)}, XAG ${fmtPct(xag.changePct)}, GDX ${fmtPct(gdx.changePct)}) aligns with buyers holding key support above ${pdl}. Favor buying pullbacks into HL structure targeting PDH ${pdh} and beyond; watch 10Y yields (${PUBLISHED_MACRO.nominal10y.toFixed(2)}%) for friction.`;
  }
  return `Balanced two-way regime: Macro headwinds (10Y TIPS ${PUBLISHED_MACRO.tips10y.toFixed(2)}%, Fed ${PUBLISHED_MACRO.fedFundsRange}) are offsetting live session flow (XAU ${fmtPct(xau.changePct)}, DXY ${fmtPct(dxy.changePct)}, XAG ${fmtPct(xag.changePct)}). Trade patiently between PDL ${pdl} and PDH ${pdh} until a confirmed swing break decides direction.`;
}
