import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Clock, Flame, Radio } from 'lucide-react';
import type { ImpactType, MacroEvent } from '../types/desk';
import { formatSessionDateUpper } from '../utils/format';
import { startAlignedSecondTimer } from '../utils/marketBus';

interface MacroEventsTabProps {
  events: MacroEvent[];
}

type EventFilter = 'ALL' | 'HIGH' | 'ASIA' | 'LONDON' | 'OVERLAP' | 'NEW YORK';

function impactBadge(impact: ImpactType): string {
  switch (impact) {
    case 'HIGH':
      return 'border-bear-500/45 bg-bear-500/15 text-[#FF6B74]';
    case 'MED':
      return 'border-amber-500/40 bg-amber-500/12 text-amber-300';
    case 'LOW':
      return 'border-obsidian-600 bg-obsidian-800 text-[#8D9BB0]';
  }
}

function formatDeltaMinutes(diffMin: number): string {
  if (diffMin <= 0) return 'NOW';
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h === 0) return `IN ${m}m`;
  if (m === 0) return `IN ${h}h`;
  return `IN ${h}h ${m}m`;
}

function formatLiveCountdownSec(totalSec: number): string {
  if (totalSec <= 0) return 'LIVE NOW';
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function MacroEventsTab({ events }: MacroEventsTabProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [filter, setFilter] = useState<EventFilter>('ALL');

  useEffect(() => {
    return startAlignedSecondTimer((d) => setNow(d));
  }, []);

  const nowUtcSeconds =
    now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();
  const nowUtcMinutes = Math.floor(nowUtcSeconds / 60);

  const nextEvent = useMemo(() => {
    return events.find((e) => e.utcMinutes >= nowUtcMinutes) ?? null;
  }, [events, nowUtcMinutes]);

  const nextEventSec = nextEvent ? Math.max(0, nextEvent.utcMinutes * 60 - nowUtcSeconds) : 0;

  const filtered = useMemo(() => {
    if (filter === 'ALL') return events;
    if (filter === 'HIGH') return events.filter((e) => e.impact === 'HIGH');
    return events.filter((e) => e.session === filter);
  }, [events, filter]);

  const highCount = events.filter((e) => e.impact === 'HIGH').length;

  const filters: Array<{ key: EventFilter; label: string }> = [
    { key: 'ALL', label: `ALL (${events.length})` },
    { key: 'HIGH', label: `HIGH IMPACT (${highCount})` },
    { key: 'ASIA', label: 'ASIA' },
    { key: 'LONDON', label: 'LONDON' },
    { key: 'OVERLAP', label: 'LDN/NY' },
    { key: 'NEW YORK', label: 'NEW YORK' },
  ];

  return (
    <section aria-label="Macro Events and Session Catalysts" className="space-y-3.5">
      {/* Next Catalyst Spotlight */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-gold-500/30 bg-gradient-to-r from-[#18130B] via-obsidian-900 to-obsidian-900 px-4 py-3.5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gold-500/40 bg-gold-500/12 text-gold-400">
            <Radio className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-[0.09em] text-gold-400">
              <span>NEXT SESSION CATALYST</span>
              <span className="text-obsidian-600">•</span>
              <span className="text-[#8D9BB0]">{formatSessionDateUpper(now)}</span>
            </div>
            {nextEvent ? (
              <>
                <h2 className="mt-0.5 text-sm font-bold text-[#EDF1F7] sm:text-base">
                  {nextEvent.title}
                </h2>
                <p className="mt-0.5 text-xs text-[#8D9BB0]">{nextEvent.note}</p>
              </>
            ) : (
              <p className="mt-0.5 text-sm font-semibold text-[#CBD5E1]">
                All scheduled session catalysts completed — preparing for next Asia rollover.
              </p>
            )}
          </div>
        </div>

        {nextEvent && (
          <div className="flex shrink-0 items-center gap-2.5 self-start sm:self-center">
            <div className="rounded-md border border-obsidian-700 bg-[#080B10] px-3 py-2 text-right font-mono tabular-nums">
              <div className="text-xs font-bold text-[#EDF1F7]">{nextEvent.timePkt} PKT</div>
              <div className="text-[10px] text-[#6D7B91]">{nextEvent.timeUtc} UTC</div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-gold-500/45 bg-gold-500/15 px-3 py-2 font-mono tabular-nums text-xs font-extrabold text-gold-400">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-live-ping absolute inset-0 rounded-full bg-gold-400 opacity-75" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-gold-400" />
              </span>
              {formatLiveCountdownSec(nextEventSec)}
            </span>
          </div>
        )}
      </div>

      {/* Main Calendar Container */}
      <div className="overflow-hidden rounded-lg border border-obsidian-700 bg-obsidian-900">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-obsidian-700 bg-obsidian-850 px-4 py-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-gold-500" />
            <h3 className="text-sm font-bold tracking-[0.04em] text-[#EDF1F7]">
              SESSION &amp; MACRO CATALYSTS
            </h3>
            <span className="hidden font-mono text-[10px] text-[#6D7B91] sm:inline">
              · TIMES IN PKT (UTC+5)
            </span>
          </div>

          <div
            className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-md border border-obsidian-700 bg-[#080B10] p-0.5"
            role="group"
            aria-label="Filter macro events"
          >
            {filters.map((f) => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  aria-pressed={active}
                  className={`shrink-0 rounded px-2.5 py-1 font-mono text-[10.5px] font-semibold tracking-wider transition ${
                    active
                      ? f.key === 'HIGH'
                        ? 'bg-bear-500/25 text-[#FF6B74] ring-1 ring-inset ring-bear-500/50'
                        : 'bg-gold-500 text-[#07090D]'
                      : 'text-[#8D9BB0] hover:bg-obsidian-800 hover:text-[#CBD5E1]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Column Header (Desktop) */}
        <div className="hidden grid-cols-12 items-center gap-3 border-b border-obsidian-700/80 bg-[#0A0E14] px-4 py-2 font-mono text-[10px] font-semibold tracking-[0.09em] text-[#5F6D82] md:grid">
          <div className="col-span-2">TIME (PKT / UTC)</div>
          <div className="col-span-1 text-center">IMPACT</div>
          <div className="col-span-4">CATALYST &amp; SESSION</div>
          <div className="col-span-5">DESK EXECUTION NOTE</div>
        </div>

        {/* Events List */}
        <div className="divide-y divide-obsidian-700/75">
          {filtered.map((ev) => {
            const isNext = nextEvent?.id === ev.id;
            const isPassed = ev.utcMinutes < nowUtcMinutes;
            const diffMin = ev.utcMinutes - nowUtcMinutes;

            return (
              <div
                key={ev.id}
                className={`grid grid-cols-1 gap-2.5 px-4 py-3.5 transition md:grid-cols-12 md:items-center md:gap-3 ${
                  isNext
                    ? 'bg-gold-500/[0.045] ring-1 ring-inset ring-gold-500/20'
                    : isPassed
                      ? 'opacity-65 hover:opacity-90'
                      : 'hover:bg-[#0D121B]'
                }`}
              >
                {/* Time + Status */}
                <div className="flex items-center justify-between gap-2 md:col-span-2 md:block">
                  <div className="flex items-center gap-1.5 font-mono tabular-nums">
                    <Clock className={`h-3.5 w-3.5 ${isNext ? 'text-gold-400' : 'text-[#5F6D82]'}`} />
                    <span className="text-xs font-bold text-[#EDF1F7]">{ev.timePkt} PKT</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono tabular-nums text-[10px] text-[#6D7B91] md:pl-5">
                    <span>{ev.timeUtc} UTC</span>
                    {isNext && (
                      <span className="rounded bg-gold-500/20 px-1 py-px text-[9px] font-bold text-gold-400">
                        {formatDeltaMinutes(diffMin)}
                      </span>
                    )}
                    {isPassed && (
                      <span className="rounded bg-obsidian-800 px-1 py-px text-[9px] text-[#5F6D82]">
                        DONE
                      </span>
                    )}
                  </div>
                </div>

                {/* Impact Badge */}
                <div className="flex items-center gap-2 md:col-span-1 md:justify-center">
                  <span
                    className={`inline-flex min-w-[54px] items-center justify-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider ${impactBadge(
                      ev.impact
                    )}`}
                  >
                    {ev.impact === 'HIGH' && <Flame className="h-2.5 w-2.5" />}
                    {ev.impact}
                  </span>
                  <span className="rounded bg-obsidian-800 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#7D8BA1] md:hidden">
                    {ev.session === 'OVERLAP' ? 'LDN/NY' : ev.session} · {ev.region}
                  </span>
                </div>

                {/* Title & Forecast/Prior */}
                <div className="md:col-span-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-semibold text-[#EDF1F7]">{ev.title}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#6D7B91]">
                    <span className="hidden rounded bg-obsidian-800 px-1.5 py-px font-semibold text-[#8D9BB0] md:inline">
                      {ev.session === 'OVERLAP' ? 'LDN/NY' : ev.session} · {ev.region}
                    </span>
                    {ev.forecast && (
                      <span>
                        FCST <span className="font-semibold text-[#CBD5E1]">{ev.forecast}</span>
                      </span>
                    )}
                    {ev.prior && (
                      <span>
                        PRIOR <span className="text-[#9AA8BD]">{ev.prior}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Note */}
                <div className="text-xs leading-relaxed text-[#A9B6C9] md:col-span-5">
                  {ev.note}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
