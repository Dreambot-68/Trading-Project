import { useMemo } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Copy,
  Info,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type { BiasSummary, DailyLevels, RiskCalcInputs, RiskCalcResult } from '../types/desk';
import { formatCurrency, formatPrice } from '../utils/format';

interface ScalpRiskTabProps {
  xauSpot: number;
  xauDaily: DailyLevels;
  bias: BiasSummary;
  inputs: RiskCalcInputs;
  result: RiskCalcResult;
  onChangeInputs: (next: RiskCalcInputs) => void;
  onCopyTicket: (text: string) => void;
  onScenarioApplied: (label: string) => void;
}

const ACCOUNT_PRESETS = [
  { label: '$1K', value: '1000' },
  { label: '$5K', value: '5000' },
  { label: '$10K', value: '10000' },
  { label: '$25K', value: '25000' },
  { label: '$50K', value: '50000' },
  { label: '$100K', value: '100000' },
];

const RISK_PRESETS = ['0.25', '0.5', '1', '1.5', '2'];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function ScalpRiskTab({
  xauSpot,
  xauDaily,
  bias,
  inputs,
  result,
  onChangeInputs,
  onCopyTicket,
  onScenarioApplied,
}: ScalpRiskTabProps) {
  // Dynamically anchor Bearish & Bullish scalp setups to live XAU/USD spot & PDH/PDL levels
  const scenarios = useMemo(() => {
    const spot = Number.isFinite(xauSpot) && xauSpot > 0 ? xauSpot : 3686.0;
    const pdh = Number.isFinite(xauDaily.pdh) ? xauDaily.pdh : spot + 22;
    const pdl = Number.isFinite(xauDaily.pdl) ? xauDaily.pdl : spot - 68;

    const nearPdh = pdh > spot + 3 && pdh < spot + 32;
    const bearEntry = round2(nearPdh ? pdh - 4.5 : spot + 9.5);
    const bearSl = round2(nearPdh ? Math.max(bearEntry + 8.5, pdh + 3.5) : bearEntry + 9.0);
    const bearRisk = bearSl - bearEntry;
    const bearTp1 = round2(bearEntry - bearRisk * 1.5);
    const bearTp2 = round2(bearEntry - bearRisk * 2.5);

    const nearPdl = pdl < spot - 3 && pdl > spot - 35;
    const bullEntry = round2(nearPdl ? pdl + 4.5 : spot - 8.5);
    const bullSl = round2(nearPdl ? Math.min(bullEntry - 8.5, pdl - 3.5) : bullEntry - 8.5);
    const bullRisk = bullEntry - bullSl;
    const bullTp1 = round2(bullEntry + bullRisk * 1.5);
    const bullTp2 = round2(bullEntry + bullRisk * 2.5);

    const bearBadge =
      bias.macro.tone === 'bear' && bias.intraday.tone === 'bear'
        ? 'ALIGNED SHORT'
        : bias.macro.tone === 'bear'
          ? 'MACRO D1 BIAS'
          : bias.intraday.tone === 'bear'
            ? 'INTRADAY BIAS'
            : 'COUNTER-TREND';

    const bullBadge =
      bias.macro.tone === 'bull' && bias.intraday.tone === 'bull'
        ? 'ALIGNED LONG'
        : bias.intraday.tone === 'bull'
          ? 'INTRADAY MOMENTUM'
          : bias.macro.tone === 'bull'
            ? 'MACRO D1 BIAS'
            : 'COUNTER-TREND';

    return {
      bearish: {
        title: nearPdh
          ? 'Bearish Fade · PDH / Supply Rejection'
          : 'Bearish Fade · LH Supply / Intraday Resistance',
        badge: bearBadge,
        entry: bearEntry,
        sl: bearSl,
        riskDist: bearRisk,
        tp1: bearTp1,
        tp2: bearTp2,
        note:
          bias.intraday.tone === 'bull'
            ? 'Wait for the live intraday bounce to sweep resistance & show a 5M/15M bearish displacement close before fading. Invalidated above SL buffer.'
            : 'Wait for a liquidity sweep into resistance followed by a 5M/15M bearish displacement close. Invalidated above PDH buffer.',
      },
      bullish: {
        title: nearPdl
          ? 'Bullish Reclaim · PDL / Demand Bounce'
          : 'Bullish Pullback · HL Demand Continuation',
        badge: bullBadge,
        entry: bullEntry,
        sl: bullSl,
        riskDist: bullRisk,
        tp1: bullTp1,
        tp2: bullTp2,
        note:
          bias.macro.tone === 'bear' && bias.intraday.tone === 'bull'
            ? 'Rides live intraday momentum on a higher-low dip & reclaim. Trim partials near PDH and consider 0.5%–0.75% risk while Macro D1 stays bearish.'
            : 'Tactical long on a clean higher-low pullback & bullish displacement close. Protect strictly below the demand/SL buffer.',
      },
    };
  }, [xauSpot, xauDaily, bias.macro.tone, bias.intraday.tone]);

  const applyScenario = (side: 'bearish' | 'bullish') => {
    const s = scenarios[side];
    onChangeInputs({
      ...inputs,
      entry: s.entry.toFixed(2),
      stopLoss: s.sl.toFixed(2),
      activeScenario: side,
    });
    onScenarioApplied(
      side === 'bearish'
        ? `Bearish scenario loaded (Entry ${s.entry.toFixed(2)} / SL ${s.sl.toFixed(2)})`
        : `Bullish scenario loaded (Entry ${s.entry.toFixed(2)} / SL ${s.sl.toFixed(2)})`
    );
  };

  const handleField = (field: 'account' | 'riskPct' | 'entry' | 'stopLoss', value: string) => {
    onChangeInputs({
      ...inputs,
      [field]: value,
      activeScenario:
        field === 'entry' || field === 'stopLoss' ? 'custom' : inputs.activeScenario,
    });
  };

  const handleReset = () => {
    const s = scenarios.bearish;
    onChangeInputs({
      account: '10000',
      riskPct: '1',
      entry: s.entry.toFixed(2),
      stopLoss: s.sl.toFixed(2),
      activeScenario: 'bearish',
    });
    onScenarioApplied('Calculator reset to $10,000 · 1% · Bearish scenario');
  };

  const handleCopyTicket = () => {
    if (!result.valid) return;
    const text = [
      `XAU/USD ${result.direction} SCALP TICKET`,
      `Account: ${formatCurrency(result.accountNum)} | Risk: ${result.riskPctNum.toFixed(2)}% (${formatCurrency(result.riskAmount)})`,
      `Entry: ${formatPrice(result.entryNum, 2)} | SL: ${formatPrice(result.slNum, 2)} | Dist: $${formatPrice(result.slDistance, 2)} (${result.slPips.toFixed(1)} pips)`,
      `Est. Lots: ${result.rawLots.toFixed(3)} (Floor: ${result.standardLots.toFixed(2)} lots | ${result.ounces.toFixed(2)} oz)`,
      `Targets: ${result.targets.map((t) => `${t.label} ${formatPrice(t.price, 2)} (+$${formatPrice(t.profit, 0)})`).join(' | ')}`,
    ].join('\n');
    onCopyTicket(text);
  };

  return (
    <section aria-label="Scalp and Risk Calculator" className="space-y-3.5">
      {/* Clickable Bearish & Bullish Scenario Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Bearish Card */}
        <button
          type="button"
          onClick={() => applyScenario('bearish')}
          aria-pressed={inputs.activeScenario === 'bearish'}
          className={`group relative flex flex-col justify-between rounded-lg border p-4 text-left transition ${
            inputs.activeScenario === 'bearish'
              ? 'border-bear-500/60 bg-gradient-to-br from-[#1C0E13] to-obsidian-900 shadow-[inset_0_0_0_1px_rgba(234,57,67,0.22)]'
              : 'border-obsidian-700 bg-obsidian-900 hover:border-bear-500/40 hover:bg-[#120E14]'
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded border border-bear-500/45 bg-bear-500/18 px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-[0.08em] text-[#FF6B74]">
                  <TrendingDown className="h-3 w-3" />
                  BEARISH SHORT
                </span>
                <span className="rounded border border-gold-500/30 bg-gold-500/10 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-gold-400">
                  {scenarios.bearish.badge}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold ${
                  inputs.activeScenario === 'bearish'
                    ? 'text-bear-400'
                    : 'text-[#6D7B91] group-hover:text-bear-400'
                }`}
              >
                {inputs.activeScenario === 'bearish' ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    LOADED
                  </>
                ) : (
                  <>
                    <Zap className="h-3 w-3" />
                    AUTO-FILL
                  </>
                )}
              </span>
            </div>

            <h3 className="mt-2.5 text-sm font-bold text-[#EDF1F7]">{scenarios.bearish.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#8D9BB0]">{scenarios.bearish.note}</p>
          </div>

          <div className="mt-3.5 grid grid-cols-4 gap-2 border-t border-obsidian-700/75 pt-3 font-mono tabular-nums">
            <div>
              <span className="block text-[9.5px] text-[#6D7B91]">ENTRY</span>
              <span className="text-xs font-bold text-[#EDF1F7]">
                {formatPrice(scenarios.bearish.entry, 2)}
              </span>
            </div>
            <div>
              <span className="block text-[9.5px] text-[#6D7B91]">STOP LOSS</span>
              <span className="text-xs font-bold text-bear-400">
                {formatPrice(scenarios.bearish.sl, 2)}
              </span>
            </div>
            <div>
              <span className="block text-[9.5px] text-[#6D7B91]">TP1 (1.5R)</span>
              <span className="text-xs font-bold text-bull-400">
                {formatPrice(scenarios.bearish.tp1, 2)}
              </span>
            </div>
            <div>
              <span className="block text-[9.5px] text-[#6D7B91]">SL DIST</span>
              <span className="text-xs font-semibold text-[#CBD5E1]">
                ${formatPrice(scenarios.bearish.riskDist, 2)}
              </span>
            </div>
          </div>
        </button>

        {/* Bullish Card */}
        <button
          type="button"
          onClick={() => applyScenario('bullish')}
          aria-pressed={inputs.activeScenario === 'bullish'}
          className={`group relative flex flex-col justify-between rounded-lg border p-4 text-left transition ${
            inputs.activeScenario === 'bullish'
              ? 'border-bull-500/60 bg-gradient-to-br from-[#0C1B17] to-obsidian-900 shadow-[inset_0_0_0_1px_rgba(22,199,132,0.22)]'
              : 'border-obsidian-700 bg-obsidian-900 hover:border-bull-500/40 hover:bg-[#0D1516]'
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded border border-bull-500/45 bg-bull-500/18 px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-[0.08em] text-[#4ADE9D]">
                  <TrendingUp className="h-3 w-3" />
                  BULLISH LONG
                </span>
                <span className="rounded border border-obsidian-600 bg-obsidian-800 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#9AA8BD]">
                  {scenarios.bullish.badge}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold ${
                  inputs.activeScenario === 'bullish'
                    ? 'text-bull-400'
                    : 'text-[#6D7B91] group-hover:text-bull-400'
                }`}
              >
                {inputs.activeScenario === 'bullish' ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    LOADED
                  </>
                ) : (
                  <>
                    <Zap className="h-3 w-3" />
                    AUTO-FILL
                  </>
                )}
              </span>
            </div>

            <h3 className="mt-2.5 text-sm font-bold text-[#EDF1F7]">{scenarios.bullish.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#8D9BB0]">{scenarios.bullish.note}</p>
          </div>

          <div className="mt-3.5 grid grid-cols-4 gap-2 border-t border-obsidian-700/75 pt-3 font-mono tabular-nums">
            <div>
              <span className="block text-[9.5px] text-[#6D7B91]">ENTRY</span>
              <span className="text-xs font-bold text-[#EDF1F7]">
                {formatPrice(scenarios.bullish.entry, 2)}
              </span>
            </div>
            <div>
              <span className="block text-[9.5px] text-[#6D7B91]">STOP LOSS</span>
              <span className="text-xs font-bold text-bear-400">
                {formatPrice(scenarios.bullish.sl, 2)}
              </span>
            </div>
            <div>
              <span className="block text-[9.5px] text-[#6D7B91]">TP1 (1.5R)</span>
              <span className="text-xs font-bold text-bull-400">
                {formatPrice(scenarios.bullish.tp1, 2)}
              </span>
            </div>
            <div>
              <span className="block text-[9.5px] text-[#6D7B91]">SL DIST</span>
              <span className="text-xs font-semibold text-[#CBD5E1]">
                ${formatPrice(scenarios.bullish.riskDist, 2)}
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Main Calculator Panel: Inputs + Outputs */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* Left: Inputs */}
        <div className="rounded-lg border border-obsidian-700 bg-obsidian-900 p-4 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-obsidian-700 pb-3">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-gold-500" />
              <h2 className="text-sm font-bold tracking-[0.04em] text-[#EDF1F7]">
                POSITION SIZING INPUTS
              </h2>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded border border-obsidian-700 bg-obsidian-800 px-2 py-1 font-mono text-[10px] font-semibold text-[#9AA8BD] transition hover:border-obsidian-600 hover:text-[#EDF1F7]"
            >
              <RotateCcw className="h-3 w-3" />
              RESET
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {/* Account ($) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="risk-account"
                  className="font-mono text-[11px] font-semibold tracking-[0.07em] text-[#9AA8BD]"
                >
                  ACCOUNT ($)
                </label>
                <span className="font-mono text-[10px] text-[#5F6D82]">USD Equity</span>
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm text-[#6D7B91]">
                  $
                </span>
                <input
                  id="risk-account"
                  type="number"
                  min="1"
                  step="100"
                  value={inputs.account}
                  onChange={(e) => handleField('account', e.target.value)}
                  className="w-full rounded-md border border-obsidian-700 bg-[#080B10] py-2.5 pr-3 pl-7 font-mono tabular-nums text-sm font-semibold text-[#EDF1F7] transition focus:border-gold-500/60 focus:outline-none"
                  placeholder="10000"
                />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {ACCOUNT_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => handleField('account', p.value)}
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                      inputs.account === p.value
                        ? 'border-gold-500/45 bg-gold-500/15 text-gold-400'
                        : 'border-obsidian-700 bg-obsidian-850 text-[#7D8BA1] hover:border-obsidian-600 hover:text-[#CBD5E1]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Risk (%) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="risk-pct"
                  className="font-mono text-[11px] font-semibold tracking-[0.07em] text-[#9AA8BD]"
                >
                  RISK (%)
                </label>
                <span className="font-mono text-[10px] text-[#5F6D82]">Per Trade</span>
              </div>
              <div className="relative">
                <input
                  id="risk-pct"
                  type="number"
                  min="0.05"
                  max="100"
                  step="0.25"
                  value={inputs.riskPct}
                  onChange={(e) => handleField('riskPct', e.target.value)}
                  className="w-full rounded-md border border-obsidian-700 bg-[#080B10] py-2.5 pr-8 pl-3 font-mono tabular-nums text-sm font-semibold text-[#EDF1F7] transition focus:border-gold-500/60 focus:outline-none"
                  placeholder="1.0"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-sm text-[#6D7B91]">
                  %
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {RISK_PRESETS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleField('riskPct', r)}
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                      inputs.riskPct === r
                        ? 'border-gold-500/45 bg-gold-500/15 text-gold-400'
                        : 'border-obsidian-700 bg-obsidian-850 text-[#7D8BA1] hover:border-obsidian-600 hover:text-[#CBD5E1]'
                    }`}
                  >
                    {r}%
                  </button>
                ))}
              </div>
            </div>

            {/* Entry & Stop Loss Grid */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <label
                    htmlFor="risk-entry"
                    className="font-mono text-[11px] font-semibold tracking-[0.07em] text-[#9AA8BD]"
                  >
                    ENTRY PRICE
                  </label>
                  <button
                    type="button"
                    onClick={() => handleField('entry', xauSpot.toFixed(2))}
                    className="font-mono text-[9.5px] font-semibold text-gold-400 hover:underline"
                  >
                    Spot ({xauSpot.toFixed(2)})
                  </button>
                </div>
                <input
                  id="risk-entry"
                  type="number"
                  step="0.01"
                  value={inputs.entry}
                  onChange={(e) => handleField('entry', e.target.value)}
                  className="w-full rounded-md border border-obsidian-700 bg-[#080B10] px-3 py-2.5 font-mono tabular-nums text-sm font-semibold text-[#EDF1F7] transition focus:border-gold-500/60 focus:outline-none"
                  placeholder="3696.00"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <label
                    htmlFor="risk-sl"
                    className="font-mono text-[11px] font-semibold tracking-[0.07em] text-[#9AA8BD]"
                  >
                    STOP LOSS
                  </label>
                  <div className="flex items-center gap-1.5 font-mono text-[9.5px]">
                    <button
                      type="button"
                      onClick={() => handleField('stopLoss', (xauDaily.pdh + 3).toFixed(2))}
                      className="text-sky-300 hover:underline"
                    >
                      PDH+3
                    </button>
                    <span className="text-obsidian-600">/</span>
                    <button
                      type="button"
                      onClick={() => handleField('stopLoss', (xauDaily.pdl - 3).toFixed(2))}
                      className="text-violet-300 hover:underline"
                    >
                      PDL-3
                    </button>
                  </div>
                </div>
                <input
                  id="risk-sl"
                  type="number"
                  step="0.01"
                  value={inputs.stopLoss}
                  onChange={(e) => handleField('stopLoss', e.target.value)}
                  className="w-full rounded-md border border-obsidian-700 bg-[#080B10] px-3 py-2.5 font-mono tabular-nums text-sm font-semibold text-[#EDF1F7] transition focus:border-gold-500/60 focus:outline-none"
                  placeholder="3704.50"
                />
              </div>
            </div>

            {result.highRiskWarning && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Risk exceeds standard institutional desk cap (<strong>2.0%</strong>). Consider
                  sizing down ahead of BoE / ECB / US Claims volatility.
                </span>
              </div>
            )}

            {!result.valid && result.error && (
              <div className="flex items-start gap-2 rounded-md border border-bear-500/40 bg-bear-500/12 px-3 py-2 text-xs text-bear-400">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{result.error}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Outputs & R-Multiple Target Ladder */}
        <div className="flex flex-col justify-between rounded-lg border border-obsidian-700 bg-obsidian-900 p-4 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obsidian-700 pb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold tracking-[0.04em] text-[#EDF1F7]">
                  EXECUTION &amp; LOT SIZE OUTPUT
                </h2>
                {result.valid && (
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-wider ${
                      result.direction === 'SHORT'
                        ? 'border-bear-500/45 bg-bear-500/15 text-bear-400'
                        : 'border-bull-500/45 bg-bull-500/15 text-bull-400'
                    }`}
                  >
                    {result.direction} XAU/USD
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleCopyTicket}
                disabled={!result.valid}
                className="inline-flex items-center gap-1.5 rounded-md border border-obsidian-700 bg-obsidian-800 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[#CBD5E1] transition hover:border-gold-500/45 hover:text-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Copy className="h-3 w-3" />
                Copy Ticket
              </button>
            </div>

            {/* 3 Primary Output Metric Cards */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border border-obsidian-700 bg-[#0A0E14] p-3.5">
                <span className="font-mono text-[10px] font-bold tracking-[0.09em] text-[#7D8BA1]">
                  RISK AMOUNT
                </span>
                <div className="mt-1.5 font-mono tabular-nums text-2xl font-extrabold text-bear-400">
                  {result.valid ? formatCurrency(result.riskAmount) : '—'}
                </div>
                <span className="mt-1 block font-mono tabular-nums text-[10.5px] text-[#6D7B91]">
                  {result.valid
                    ? `${result.riskPctNum.toFixed(2)}% of ${formatCurrency(result.accountNum, 0)}`
                    : 'Awaiting valid input'}
                </span>
              </div>

              <div className="rounded-lg border border-obsidian-700 bg-[#0A0E14] p-3.5">
                <span className="font-mono text-[10px] font-bold tracking-[0.09em] text-[#7D8BA1]">
                  SL DISTANCE
                </span>
                <div className="mt-1.5 font-mono tabular-nums text-2xl font-extrabold text-[#EDF1F7]">
                  {result.valid ? `$${formatPrice(result.slDistance, 2)}` : '—'}
                </div>
                <span className="mt-1 block font-mono tabular-nums text-[10.5px] text-[#6D7B91]">
                  {result.valid
                    ? `${result.slPips.toFixed(1)} pips · ${Math.round(result.slDistance * 100)} pts`
                    : '—'}
                </span>
              </div>

              <div className="rounded-lg border border-gold-500/40 bg-gradient-to-b from-gold-500/10 to-[#0A0E14] p-3.5">
                <span className="font-mono text-[10px] font-bold tracking-[0.09em] text-gold-400">
                  EST. XAU LOT SIZE
                </span>
                <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums text-2xl font-extrabold text-[#EDF1F7]">
                  <span>{result.valid ? result.rawLots.toFixed(3) : '—'}</span>
                  {result.valid && (
                    <span className="text-xs font-semibold text-gold-400">lots</span>
                  )}
                </div>
                <span className="mt-1 block font-mono tabular-nums text-[10.5px] text-[#9AA8BD]">
                  {result.valid
                    ? `Floor: ${result.standardLots.toFixed(2)} · ${result.ounces.toFixed(2)} oz`
                    : '1.00 lot = 100 oz'}
                </span>
              </div>
            </div>

            {/* Live Visual Risk-to-Reward Ladder Bar */}
            {result.valid && (
              <div className="mt-4 rounded-lg border border-obsidian-700 bg-[#0A0E14] px-3.5 py-3">
                {(() => {
                  const sign = result.direction === 'LONG' ? 1 : -1;
                  const rPos = ((xauSpot - result.entryNum) * sign) / result.slDistance;
                  // Scale maps -1.0R (SL) -> 0%, 0R (Entry) -> 25%, +3.0R (TP3) -> 100%
                  const spotPct = Math.max(0, Math.min(100, ((rPos + 1) / 4) * 100));
                  const distToEntry = xauSpot - result.entryNum;
                  const absDist = Math.abs(distToEntry);
                  const statusLabel =
                    rPos <= -1
                      ? 'BELOW STOP LOSS'
                      : rPos >= 0
                        ? `ACTIVE · +${rPos.toFixed(2)}R`
                        : `$${absDist.toFixed(2)} TO ENTRY`;
                  const statusColor =
                    rPos <= -1
                      ? 'text-bear-400'
                      : rPos >= 0
                        ? 'text-bull-400'
                        : 'text-gold-400';

                  return (
                    <>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="font-bold tracking-[0.08em] text-[#7D8BA1]">
                          LIVE SPOT VS SETUP
                        </span>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <span className="text-[#6D7B91]">
                            XAU <strong className="text-[#EDF1F7]">${formatPrice(xauSpot, 2)}</strong>
                          </span>
                          <span className="text-obsidian-600">·</span>
                          <span className={`font-bold ${statusColor}`}>{statusLabel}</span>
                        </span>
                      </div>

                      <div className="relative h-2.5 w-full rounded-full bg-obsidian-800">
                        {/* Risk zone (-1R to 0R) */}
                        <div className="absolute inset-y-0 left-0 w-1/4 rounded-l-full bg-bear-500/40" />
                        {/* Reward zone (0R to +3R) */}
                        <div className="absolute inset-y-0 right-0 w-3/4 rounded-r-full bg-gradient-to-r from-bull-500/25 via-bull-500/40 to-bull-500/55" />
                        {/* Entry marker tick (25%) */}
                        <div className="absolute -top-0.5 -bottom-0.5 left-1/4 w-0.5 bg-[#EDF1F7]" />
                        {/* 1R (50%) & 2R (75%) divider ticks */}
                        <div className="absolute inset-y-0 left-1/2 w-px bg-obsidian-600/80" />
                        <div className="absolute inset-y-0 left-3/4 w-px bg-obsidian-600/80" />
                        {/* Live pulsing XAU spot marker */}
                        <div
                          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-all duration-150"
                          style={{ left: `${spotPct}%` }}
                          title={`Live XAU: $${formatPrice(xauSpot, 2)} (${rPos.toFixed(2)}R)`}
                        >
                          <span className="animate-live-ping absolute inset-0 h-3 w-3 rounded-full bg-gold-400 opacity-75" />
                          <span className="relative block h-3 w-3 rounded-full border-2 border-[#080B10] bg-gold-400 shadow" />
                        </div>
                      </div>

                      <div className="mt-1.5 flex justify-between font-mono text-[9.5px] font-semibold">
                        <span className="text-bear-400">SL (-1R)</span>
                        <span className="text-[#EDF1F7]">ENTRY</span>
                        <span className="text-bull-400/80">1R</span>
                        <span className="text-gold-400">2R</span>
                        <span className="text-bull-400">3R</span>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {/* R-Multiple Target Ladder */}
            <div className="mt-4 overflow-hidden rounded-lg border border-obsidian-700 bg-[#0A0E14]">
              <div className="flex items-center justify-between border-b border-obsidian-700/80 px-3.5 py-2">
                <span className="font-mono text-[10px] font-bold tracking-[0.09em] text-[#7D8BA1]">
                  R-MULTIPLE TARGET LADDER
                </span>
                {result.valid && (
                  <span className="font-mono tabular-nums text-[10px] text-[#6D7B91]">
                    Notional: {formatCurrency(result.notionalUsd, 0)}
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono tabular-nums text-xs">
                  <thead>
                    <tr className="border-b border-obsidian-700/60 text-[10px] text-[#5F6D82]">
                      <th className="px-3.5 py-2 font-semibold">TARGET</th>
                      <th className="px-3.5 py-2 font-semibold">PRICE</th>
                      <th className="px-3.5 py-2 font-semibold">MOVE ($)</th>
                      <th className="px-3.5 py-2 text-right font-semibold">PROJECTED P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-obsidian-700/50">
                    {result.valid ? (
                      result.targets.map((t) => (
                        <tr key={t.label} className="hover:bg-obsidian-800/40">
                          <td className="px-3.5 py-2">
                            <span
                              className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                t.multiple === 2
                                  ? 'bg-gold-500/15 text-gold-400'
                                  : 'bg-obsidian-800 text-[#CBD5E1]'
                              }`}
                            >
                              {t.label}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 font-bold text-[#EDF1F7]">
                            ${formatPrice(t.price, 2)}
                          </td>
                          <td className="px-3.5 py-2 text-[#8D9BB0]">
                            ${formatPrice(t.distance, 2)}
                          </td>
                          <td className="px-3.5 py-2 text-right font-bold text-bull-400">
                            +{formatCurrency(t.profit)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3.5 py-6 text-center text-xs text-[#5F6D82]"
                        >
                          Select a scenario card or enter valid Entry &amp; Stop Loss levels.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="mt-3.5 flex items-start gap-2 rounded-md border border-obsidian-700/80 bg-[#090C12] px-3 py-2 text-[11px] text-[#6D7B91]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D7B91]" />
            <span>
              Formula: <span className="font-mono text-[#9AA8BD]">Lots = Risk ($) ÷ (SL Distance × 100)</span>.
              Assumes standard 100 troy oz XAU/USD contract ($1.00 move = $100 per 1.00 lot; 1 pip =
              $0.10). Confirm your broker’s exact contract size, spread, and commission.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
