import { MACRO_STRIP_ORDER, SYMBOLS } from '../data/deskData';
import type {
  BiasSummary,
  DriverItem,
  FeedDiagnostics,
  MacroEvent,
  MacroKey,
  MacroQuote,
  RiskCalcInputs,
  RiskCalcResult,
  StructureAnalysis,
  SymbolKey,
  TickerQuote,
  TimeframeKey,
} from '../types/desk';

const NUM_FMT_CACHE = new Map<number, Intl.NumberFormat>();

export function formatPrice(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  let fmt = NUM_FMT_CACHE.get(decimals);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    NUM_FMT_CACHE.set(decimals, fmt);
  }
  return fmt.format(value);
}

export function formatSymbolPrice(symbol: SymbolKey, value: number): string {
  return formatPrice(value, SYMBOLS[symbol].decimals);
}

export function formatSigned(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${formatPrice(Math.abs(value), decimals)}`;
}

export function formatCurrency(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '$0.00';
  return `$${formatPrice(value, decimals)}`;
}

export function formatDistance(target: number, spot: number, decimals = 2): {
  diffText: string;
  pctText: string;
  above: boolean;
} {
  if (!Number.isFinite(target) || !Number.isFinite(spot) || spot === 0) {
    return { diffText: '—', pctText: '—', above: true };
  }
  const diff = target - spot;
  const pct = (diff / spot) * 100;
  return {
    diffText: formatSigned(diff, decimals),
    pctText: `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`,
    above: diff >= 0,
  };
}

const ZONE_FMT_CACHE = new Map<string, Intl.DateTimeFormat>();

function getZoneParts(date: Date, timeZone: string): Record<string, string> {
  try {
    let fmt = ZONE_FMT_CACHE.get(timeZone);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        weekday: 'short',
      });
      ZONE_FMT_CACHE.set(timeZone, fmt);
    }
    const parts = fmt.formatToParts(date);
    const out: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') out[p.type] = p.value;
    }
    if (out.hour === '24') out.hour = '00';
    return out;
  } catch {
    // Fallback strictly to UTC+5 if runtime lacks IANA data
    const shifted = new Date(date.getTime() + 5 * 3600 * 1000);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      year: String(shifted.getUTCFullYear()),
      month: months[shifted.getUTCMonth()],
      day: pad(shifted.getUTCDate()),
      hour: pad(shifted.getUTCHours()),
      minute: pad(shifted.getUTCMinutes()),
      second: pad(shifted.getUTCSeconds()),
      weekday: 'Thu',
    };
  }
}

export function formatPktTime(date: Date | number): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  const p = getZoneParts(d, 'Asia/Karachi');
  return `${p.hour}:${p.minute}:${p.second}`;
}

export function formatUtcTime(date: Date | number): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function formatSessionDateUpper(date: Date): string {
  const p = getZoneParts(date, 'Asia/Karachi');
  return `${p.month.toUpperCase()} ${Number(p.day)}, ${p.year}`;
}

export function formatIsoDateFile(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function getActiveSessionInfo(date: Date): {
  name: string;
  short: string;
  utcMinutes: number;
} {
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes();
  if (utcMinutes >= 0 && utcMinutes < 8 * 60) {
    return { name: 'ASIA SESSION', short: 'ASIA', utcMinutes };
  }
  if (utcMinutes >= 8 * 60 && utcMinutes < 13 * 60) {
    return { name: 'LONDON SESSION', short: 'LONDON', utcMinutes };
  }
  if (utcMinutes >= 13 * 60 && utcMinutes < 17 * 60) {
    return { name: 'LONDON / NY OVERLAP', short: 'LDN/NY', utcMinutes };
  }
  if (utcMinutes >= 17 * 60 && utcMinutes < 22 * 60) {
    return { name: 'NEW YORK SESSION', short: 'NEW YORK', utcMinutes };
  }
  return { name: 'ROLLOVER / SYDNEY', short: 'ROLLOVER', utcMinutes };
}

/**
 * Computes live countdown to 08:00 Europe/London time (DST-aware: 08:00 GMT / 13:00 PKT in winter,
 * 07:00 UTC / 12:00 PKT in BST). Also reports whether London cash session (08:00–16:30 London) is open.
 */
export function getLondonOpenStatus(now: Date): {
  isOpen: boolean;
  countdown: string;
  label: string;
  openPktLabel: string;
} {
  const ldn = getZoneParts(now, 'Europe/London');
  const h = Number(ldn.hour);
  const m = Number(ldn.minute);
  const s = Number(ldn.second);
  const secOfDay = h * 3600 + m * 60 + s;

  const openSec = 8 * 3600; // 08:00 London
  const closeSec = 16 * 3600 + 30 * 60; // 16:30 London

  // Check UTC offset of Europe/London to show exact PKT equivalent (12:00 or 13:00 PKT)
  const utcSecOfDay = now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();
  let offsetHours = Math.round((secOfDay - utcSecOfDay) / 3600);
  if (offsetHours < -12) offsetHours += 24;
  if (offsetHours > 12) offsetHours -= 24;
  const isBst = offsetHours === 1;
  const openPktLabel = isBst ? '12:00 PKT' : '13:00 PKT';

  const isWeekend = ldn.weekday === 'Sat' || ldn.weekday === 'Sun';
  const isOpen = !isWeekend && secOfDay >= openSec && secOfDay < closeSec;

  let diffSec = openSec - secOfDay;
  if (diffSec <= 0) {
    diffSec += 24 * 3600;
  }

  const hh = Math.floor(diffSec / 3600);
  const mm = Math.floor((diffSec % 3600) / 60);
  const ss = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return {
    isOpen,
    countdown: `${pad(hh)}:${pad(mm)}:${pad(ss)}`,
    label: isOpen ? 'LONDON LIVE · NEXT' : 'LONDON OPEN',
    openPktLabel,
  };
}

export interface UpcomingSessionInfo {
  name: 'ASIA' | 'LONDON' | 'NEW YORK';
  countdown: string;
  pktTime: string;
  opensAt: number;
}

const UPCOMING_SESSIONS = [
  { name: 'ASIA' as const, timeZone: 'Asia/Tokyo', hour: 9, minute: 0 },
  { name: 'LONDON' as const, timeZone: 'Europe/London', hour: 8, minute: 0 },
  { name: 'NEW YORK' as const, timeZone: 'America/New_York', hour: 8, minute: 0 },
];

function numericCalendarParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const p = getZoneParts(date, timeZone);
  const month = new Date(Date.parse(`${p.month} 1, 2000`)).getMonth() + 1;
  return {
    year: Number(p.year),
    month,
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

// Converts a local wall-clock time to UTC using IANA time-zone rules (including DST).
function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): number {
  const targetWallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = targetWallAsUtc;
  for (let i = 0; i < 3; i++) {
    const observed = numericCalendarParts(new Date(guess), timeZone);
    const observedWallAsUtc = Date.UTC(
      observed.year,
      observed.month - 1,
      observed.day,
      observed.hour,
      observed.minute,
      observed.second
    );
    const correction = targetWallAsUtc - observedWallAsUtc;
    guess += correction;
    if (Math.abs(correction) < 1000) break;
  }
  return guess;
}

/** Returns the next weekday FX session open, with a DST-aware PKT time & live countdown. */
export function getUpcomingSession(now: Date): UpcomingSessionInfo {
  const nowMs = now.getTime();
  let next: { name: UpcomingSessionInfo['name']; opensAt: number } | null = null;

  for (const session of UPCOMING_SESSIONS) {
    const local = numericCalendarParts(now, session.timeZone);
    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
      // Use the target zone's local calendar date, then resolve its UTC offset independently.
      const localDate = new Date(Date.UTC(local.year, local.month - 1, local.day + dayOffset));
      const weekday = localDate.getUTCDay();
      if (weekday === 0 || weekday === 6) continue;

      const opensAt = zonedWallTimeToUtc(
        localDate.getUTCFullYear(),
        localDate.getUTCMonth() + 1,
        localDate.getUTCDate(),
        session.hour,
        session.minute,
        session.timeZone
      );
      if (opensAt <= nowMs) continue;
      if (!next || opensAt < next.opensAt) next = { name: session.name, opensAt };
      break;
    }
  }

  // The next weekday session is never more than a few days away, but keep a safe fallback.
  const opensAt = next?.opensAt ?? nowMs + 3600_000;
  const remaining = Math.max(0, Math.ceil((opensAt - nowMs) / 1000));
  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return {
    name: next?.name ?? 'ASIA',
    countdown: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    pktTime: `${formatPktTime(opensAt)} PKT`,
    opensAt,
  };
}

export function formatCandleAxisTime(unixSec: number, tf: TimeframeKey): string {
  const d = new Date(unixSec * 1000);
  const p = getZoneParts(d, 'Asia/Karachi');
  if (tf === '4H' || tf === '1H') {
    return `${p.day} ${p.month} ${p.hour}:${p.minute}`;
  }
  return `${p.hour}:${p.minute}`;
}

export function calculateRisk(inputs: RiskCalcInputs): RiskCalcResult {
  const accountNum = Number.parseFloat(inputs.account);
  const riskPctNum = Number.parseFloat(inputs.riskPct);
  const entryNum = Number.parseFloat(inputs.entry);
  const slNum = Number.parseFloat(inputs.stopLoss);

  const empty: RiskCalcResult = {
    valid: false,
    error: null,
    accountNum: Number.isFinite(accountNum) ? accountNum : 0,
    riskPctNum: Number.isFinite(riskPctNum) ? riskPctNum : 0,
    entryNum: Number.isFinite(entryNum) ? entryNum : 0,
    slNum: Number.isFinite(slNum) ? slNum : 0,
    direction: 'NONE',
    riskAmount: 0,
    slDistance: 0,
    slPips: 0,
    rawLots: 0,
    standardLots: 0,
    ounces: 0,
    notionalUsd: 0,
    highRiskWarning: false,
    targets: [],
  };

  if (!Number.isFinite(accountNum) || accountNum <= 0) {
    return { ...empty, error: 'Enter a valid account balance greater than $0.' };
  }
  if (!Number.isFinite(riskPctNum) || riskPctNum <= 0 || riskPctNum > 100) {
    return { ...empty, error: 'Risk % must be between 0.01% and 100%.' };
  }
  if (!Number.isFinite(entryNum) || entryNum <= 0) {
    return { ...empty, error: 'Enter a valid Entry Price.' };
  }
  if (!Number.isFinite(slNum) || slNum <= 0) {
    return { ...empty, error: 'Enter a valid Stop Loss price.' };
  }

  const slDistance = Math.abs(entryNum - slNum);
  if (slDistance < 0.05) {
    return { ...empty, error: 'Stop Loss must differ from Entry Price (min $0.05).' };
  }

  const direction: 'SHORT' | 'LONG' = slNum > entryNum ? 'SHORT' : 'LONG';
  const riskAmount = accountNum * (riskPctNum / 100);
  // Standard XAU/USD contract = 100 troy oz -> $1.00 move = $100 per 1.00 lot
  const ounces = riskAmount / slDistance;
  const rawLots = ounces / 100;
  const standardLots = Math.max(0, Math.floor(rawLots * 100 + 1e-9) / 100);
  const slPips = slDistance * 10; // $0.10 = 1 XAU pip
  const notionalUsd = ounces * entryNum;

  const sign = direction === 'LONG' ? 1 : -1;
  const multiples = [1, 1.5, 2, 3];
  const targets = multiples.map((multiple) => {
    const distance = slDistance * multiple;
    return {
      multiple,
      label: `${multiple.toFixed(1)}R`,
      price: entryNum + sign * distance,
      distance,
      profit: riskAmount * multiple,
    };
  });

  return {
    valid: true,
    error: null,
    accountNum,
    riskPctNum,
    entryNum,
    slNum,
    direction,
    riskAmount,
    slDistance,
    slPips,
    rawLots,
    standardLots,
    ounces,
    notionalUsd,
    highRiskWarning: riskPctNum > 2,
    targets,
  };
}

export function buildExportSummaryText(params: {
  now: Date;
  tickers: Record<SymbolKey, TickerQuote>;
  macroQuotes: Record<MacroKey, MacroQuote>;
  activeSymbol: SymbolKey;
  timeframe: TimeframeKey;
  structure: StructureAnalysis;
  drivers: DriverItem[];
  bias: BiasSummary;
  execNote: string;
  risk: RiskCalcResult;
  events: MacroEvent[];
  diagnostics: FeedDiagnostics;
}): string {
  const {
    now,
    tickers,
    macroQuotes,
    activeSymbol,
    timeframe,
    structure,
    drivers,
    bias,
    execNote,
    risk,
    events,
    diagnostics,
  } = params;
  const session = getActiveSessionInfo(now);
  const london = getLondonOpenStatus(now);
  const meta = SYMBOLS[activeSymbol];
  const gsr = tickers.XAG.price > 0 ? (tickers.XAU.price / tickers.XAG.price).toFixed(2) : '—';

  const padR = (s: string, n: number) => (s.length >= n ? s : s + ' '.repeat(n - s.length));
  const divider = '='.repeat(78);
  const sub = '-'.repeat(78);

  const macroLine = MACRO_STRIP_ORDER.map((k) => {
    const q = macroQuotes[k];
    const sign = q.changePct >= 0 ? '+' : '';
    return `${q.label} ${formatPrice(q.price, q.decimals)} (${sign}${q.changePct.toFixed(2)}%)`;
  }).join(' | ');

  const lines: string[] = [
    divider,
    `XAU/USD DESK — LIVE INSTITUTIONAL METALS & MACRO BRIEFING`,
    divider,
    `Date / Session : ${formatSessionDateUpper(now)} • ${session.name}`,
    `Timestamp      : ${formatPktTime(now)} PKT (UTC+5) | ${formatUtcTime(now)} UTC`,
    `London Open    : ${london.label} ${london.countdown} (${london.openPktLabel})`,
    `Feed Status    : ${diagnostics.sourceLabel} | Ticks: ${diagnostics.totalTicks}`,
    '',
    `[1] LIVE EXECUTIVE BIAS & DESK NOTE`,
    sub,
    `Net Desk Bias  : ${bias.label} (Conviction: ${bias.conviction} | Net Score: ${bias.netScore > 0 ? '+' : ''}${bias.netScore})`,
    `Regime Split   : MACRO D1 ${bias.macro.shortLabel} (${bias.macro.score > 0 ? '+' : ''}${bias.macro.score})  |  INTRADAY ${bias.intraday.shortLabel} (${bias.intraday.score > 0 ? '+' : ''}${bias.intraday.score})`,
    `Driver Count   : ${bias.bearCount} BEARISH · ${bias.neutralCount} NEUTRAL · ${bias.bullCount} BULLISH (${bias.liveDriverCount}/13 LIVE)`,
    `Exec Note      : ${execNote}`,
    '',
    `[2] LIVE MARKET & MACRO SNAPSHOT`,
    sub,
    `XAU/USD (GOLD) : $${formatSymbolPrice('XAU', tickers.XAU.price)}  (${formatSigned(tickers.XAU.change, 2)} / ${formatSigned(tickers.XAU.changePct, 2)}%)  [${tickers.XAU.source}]`,
    `XAG/USD (SILV) : $${formatSymbolPrice('XAG', tickers.XAG.price)}  (${formatSigned(tickers.XAG.change, 3)} / ${formatSigned(tickers.XAG.changePct, 2)}%)  [${tickers.XAG.source}]`,
    `BTC/USD (BTC)  : $${formatSymbolPrice('BTC', tickers.BTC.price)}  (${formatSigned(tickers.BTC.change, 1)} / ${formatSigned(tickers.BTC.changePct, 2)}%)  [${tickers.BTC.source}]`,
    `Gold/Silver    : ${gsr} ratio`,
    `Macro Pulse    : ${macroLine}`,
    '',
    `[3] AUTO STRUCTURE LEVELS — ${meta.tvSymbol} (${timeframe})`,
    sub,
    `PDH            : $${formatSymbolPrice(activeSymbol, structure.pdh)}`,
    `PDL            : $${formatSymbolPrice(activeSymbol, structure.pdl)}`,
    `SWING H        : $${formatSymbolPrice(activeSymbol, structure.swingHigh)} (${structure.swingHighLabel})`,
    `SWING L        : $${formatSymbolPrice(activeSymbol, structure.swingLow)} (${structure.swingLowLabel})`,
    `STRUCT         : ${structure.structLabel} (ATR $${formatSymbolPrice(activeSymbol, structure.atr)})`,
    '',
    `[4] SCALP & RISK EXECUTION PLAN (XAU/USD)`,
    sub,
  ];

  if (risk.valid) {
    lines.push(
      `Direction      : ${risk.direction}   |   Account: ${formatCurrency(risk.accountNum)}   |   Risk: ${risk.riskPctNum.toFixed(2)}%`,
      `Entry Price    : $${formatPrice(risk.entryNum, 2)}   |   Stop Loss: $${formatPrice(risk.slNum, 2)}`,
      `Risk Amount    : ${formatCurrency(risk.riskAmount)}   |   SL Distance: $${formatPrice(risk.slDistance, 2)} (${risk.slPips.toFixed(1)} pips)`,
      `Est. Lot Size  : ${risk.rawLots.toFixed(3)} lots (Broker Floor: ${risk.standardLots.toFixed(2)} lots | ${risk.ounces.toFixed(2)} oz)`,
      `Targets        : ` +
        risk.targets.map((t) => `${t.label} $${formatPrice(t.price, 2)} (+$${formatPrice(t.profit, 0)})`).join(' | ')
    );
  } else {
    lines.push(`Status         : Incomplete parameters (${risk.error ?? 'check Scalp & Risk tab'})`);
  }

  lines.push('', `[5] 13 INSTITUTIONAL DRIVERS MATRIX (LIVE + OFFICIAL RELEASES)`, sub);
  for (const d of drivers) {
    const num = String(d.id).padStart(2, '0');
    lines.push(
      `${num}. ${padR(d.title, 38)} [${padR(d.weight, 4)}] [${padR(d.bias, 7)}]  ${padR(d.metric, 12)} (${d.sourceTag})`
    );
  }

  lines.push('', `[6] KEY SESSION & MACRO CATALYSTS (PKT / UTC)`, sub);
  for (const ev of events) {
    const extra = ev.forecast ? `  [Fcst ${ev.forecast} / Prior ${ev.prior ?? '—'}]` : '';
    lines.push(
      `${ev.timePkt} PKT (${ev.timeUtc} UTC)  [${padR(ev.impact, 4)}]  ${ev.title}${extra}`
    );
  }

  lines.push(divider, `Generated by XAU/USD DESK — For institutional analysis & risk planning only.`);
  return lines.join('\n');
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildDriversCsv(drivers: DriverItem[]): string {
  const header = [
    'ID',
    'Driver',
    'Category',
    'Source',
    'Live',
    'Weight',
    'Bias',
    'Metric',
    'Delta',
    'Horizon',
    'Summary',
    'Details',
    'Trigger / Invalidation',
  ];
  const rows = drivers.map((d) => [
    d.id,
    d.title,
    d.category,
    d.sourceTag,
    d.isLive ? 'YES' : 'NO',
    d.weight,
    d.bias,
    d.metric,
    d.metricDelta,
    d.horizon,
    d.summary,
    d.details,
    d.trigger,
  ]);

  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function downloadTextFile(filename: string, content: string, mimeType: string): boolean {
  try {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
