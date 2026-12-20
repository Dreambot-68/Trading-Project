import { memo, useMemo, useState } from 'react';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Crosshair, Layers3 } from 'lucide-react';
import type {
  BiasSummary,
  BiasType,
  DriverFilter,
  DriverItem,
  WeightType,
} from '../types/desk';

interface DriversMatrixProps {
  drivers: DriverItem[];
  bias: BiasSummary;
}

function weightBadgeClass(weight: WeightType): string {
  switch (weight) {
    case 'HIGH':
      return 'border-gold-500/40 bg-gold-500/12 text-gold-400';
    case 'MED':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-300';
    case 'LOW':
      return 'border-obsidian-600 bg-obsidian-800 text-[#8D9BB0]';
  }
}

function biasBadgeClass(bias: BiasType): string {
  switch (bias) {
    case 'BEARISH':
      return 'border-bear-500/40 bg-bear-500/14 text-bear-400';
    case 'BULLISH':
      return 'border-bull-500/40 bg-bull-500/14 text-bull-400';
    case 'NEUTRAL':
      return 'border-obsidian-600 bg-obsidian-800 text-[#A9B6C9]';
  }
}

export const DriversMatrix = memo(function DriversMatrix({
  drivers,
  bias: summary,
}: DriversMatrixProps) {
  const [filter, setFilter] = useState<DriverFilter>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set([2, 4]));

  const filtered = useMemo(() => {
    if (filter === 'ALL') return drivers;
    return drivers.filter((d) => d.bias === filter);
  }, [drivers, filter]);

  const toggleRow = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allExpanded = filtered.length > 0 && filtered.every((d) => expandedIds.has(d.id));
  const handleToggleAll = () => {
    if (allExpanded) setExpandedIds(new Set());
    else setExpandedIds(new Set(filtered.map((d) => d.id)));
  };

  const filters: Array<{ key: DriverFilter; label: string; count: number }> = [
    { key: 'ALL', label: 'ALL', count: drivers.length },
    { key: 'BEARISH', label: 'BEARISH', count: summary.bearCount },
    { key: 'NEUTRAL', label: 'NEUTRAL', count: summary.neutralCount },
    { key: 'BULLISH', label: 'BULLISH', count: summary.bullCount },
  ];

  const bearPct = (summary.bearWeight / summary.totalWeight) * 100;
  const neutPct = (summary.neutralWeight / summary.totalWeight) * 100;
  const bullPct = (summary.bullWeight / summary.totalWeight) * 100;

  return (
    <section
      aria-label="13 Institutional Drivers Matrix"
      className="overflow-hidden rounded-xl border border-obsidian-700/95 bg-obsidian-900 shadow-lg shadow-black/20"
    >
      {/* Header & Filter Toolbar */}
      <div className="flex flex-col gap-3 border-b border-obsidian-700 bg-obsidian-850 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Layers3 className="h-4 w-4 text-gold-500" />
            <h2 className="text-sm font-bold tracking-[0.04em] text-[#EDF1F7]">
              13 INSTITUTIONAL DRIVERS MATRIX
            </h2>
            <span className="inline-flex items-center gap-1 rounded border border-bull-500/30 bg-bull-500/10 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-bull-400">
              <span className="h-1.5 w-1.5 rounded-full bg-bull-400" />
              {summary.liveDriverCount} LIVE
            </span>
            <span className="hidden rounded border border-obsidian-600 bg-obsidian-800 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#8D9BB0] sm:inline">
              {drivers.length - summary.liveDriverCount} OFFICIAL RELEASE
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex flex-wrap items-center gap-1 rounded-lg border border-obsidian-700 bg-[#080B10] p-0.5"
              role="group"
              aria-label="Filter drivers by bias"
            >
              {filters.map((f) => {
                const active = filter === f.key;
                let activeCls = 'bg-obsidian-700 text-[#EDF1F7]';
                if (active && f.key === 'ALL') activeCls = 'bg-gold-500 text-[#07090D]';
                if (active && f.key === 'BEARISH')
                  activeCls = 'bg-bear-500/25 text-[#FF6B74] ring-1 ring-inset ring-bear-500/50';
                if (active && f.key === 'NEUTRAL')
                  activeCls = 'bg-obsidian-700 text-[#EDF1F7] ring-1 ring-inset ring-obsidian-600';
                if (active && f.key === 'BULLISH')
                  activeCls = 'bg-bull-500/25 text-[#4ADE9D] ring-1 ring-inset ring-bull-500/50';

                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilter(f.key)}
                    aria-pressed={active}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider transition ${
                      active ? activeCls : 'text-[#8D9BB0] hover:bg-obsidian-800 hover:text-[#CBD5E1]'
                    }`}
                  >
                    {f.label} ({f.count})
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleToggleAll}
              className="inline-flex items-center gap-1 rounded-lg border border-obsidian-700 bg-obsidian-900 px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-[#8D9BB0] transition hover:border-obsidian-600 hover:text-[#EDF1F7]"
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="h-3.5 w-3.5" />
                  COLLAPSE
                </>
              ) : (
                <>
                  <ChevronsUpDown className="h-3.5 w-3.5" />
                  EXPAND ALL
                </>
              )}
            </button>
          </div>
        </div>

        {/* Weighted Macro Distribution Bar */}
        <div className="space-y-1.5">
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-obsidian-800">
            <div
              className="h-full bg-bear-500 transition-all duration-300"
              style={{ width: `${bearPct}%` }}
              title={`Bearish weight: ${summary.bearWeight}/${summary.totalWeight}`}
            />
            <div
              className="h-full bg-[#4B586E] transition-all duration-300"
              style={{ width: `${neutPct}%` }}
              title={`Neutral weight: ${summary.neutralWeight}/${summary.totalWeight}`}
            />
            <div
              className="h-full bg-bull-500 transition-all duration-300"
              style={{ width: `${bullPct}%` }}
              title={`Bullish weight: ${summary.bullWeight}/${summary.totalWeight}`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-[10px] text-[#6D7B91]">
            <span>
              BEAR{' '}
              <span className="font-semibold text-bear-400">
                {summary.bearWeight} ({Math.round(bearPct)}%)
              </span>{' '}
              · NEUT{' '}
              <span className="font-semibold text-[#A9B6C9]">
                {summary.neutralWeight} ({Math.round(neutPct)}%)
              </span>{' '}
              · BULL{' '}
              <span className="font-semibold text-bull-400">
                {summary.bullWeight} ({Math.round(bullPct)}%)
              </span>{' '}
              <span className="hidden text-[#4F5D73] sm:inline">(HIGH=3 · MED=2 · LOW=1)</span>
            </span>
            <span>
              Showing <span className="font-semibold text-[#CBD5E1]">{filtered.length}</span> of{' '}
              {drivers.length} · Click any row for full thesis &amp; invalidation
            </span>
          </div>
        </div>
      </div>

      {/* Column Subheader (Desktop) */}
      <div className="hidden grid-cols-12 items-center gap-3 border-b border-obsidian-700/80 bg-[#0A0E14] px-4 py-2 font-mono text-[10px] font-semibold tracking-[0.09em] text-[#5F6D82] md:grid">
        <div className="col-span-6"># &amp; INSTITUTIONAL DRIVER</div>
        <div className="col-span-2 text-right">READING</div>
        <div className="col-span-1 text-center">WEIGHT</div>
        <div className="col-span-2 text-center">BIAS</div>
        <div className="col-span-1 text-right">DETAIL</div>
      </div>

      {/* Expandable Rows */}
      <div className="divide-y divide-obsidian-700/75">
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center font-mono text-xs text-[#6D7B91]">
            No drivers currently match the <strong>{filter}</strong> filter.
          </div>
        ) : (
          filtered.map((driver) => {
            const isOpen = expandedIds.has(driver.id);

            return (
              <div
                key={driver.id}
                className={`transition-colors ${isOpen ? 'bg-[#0F141E]' : 'hover:bg-[#0D121B]'}`}
              >
                <button
                  type="button"
                  onClick={() => toggleRow(driver.id)}
                  aria-expanded={isOpen}
                  className="grid w-full grid-cols-12 items-center gap-x-2 gap-y-2 px-4 py-3 text-left md:gap-x-3"
                >
                  {/* Index + Title + Source Tag + Summary */}
                  <div className="col-span-10 flex items-start gap-3 md:col-span-6 md:items-center">
                    <span
                      className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono tabular-nums text-[11px] font-bold md:mt-0 ${
                        isOpen
                          ? 'border-gold-500/45 bg-gold-500/12 text-gold-400'
                          : 'border-obsidian-700 bg-obsidian-800 text-[#8D9BB0]'
                      }`}
                    >
                      {String(driver.id).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-[#EDF1F7]">
                          {driver.title}
                        </span>
                        <span className="rounded bg-obsidian-800 px-1.5 py-px font-mono text-[9px] font-semibold tracking-wider text-[#6D7B91]">
                          {driver.category}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-px font-mono text-[8.5px] font-bold tracking-wider ${
                            driver.isLive
                              ? 'border-bull-500/30 bg-bull-500/10 text-bull-400'
                              : 'border-obsidian-700 bg-obsidian-850 text-[#6D7B91]'
                          }`}
                        >
                          {driver.sourceTag}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#7D8BA1]">{driver.summary}</p>
                    </div>
                  </div>

                  {/* Mobile chevron */}
                  <div className="col-span-2 flex justify-end md:hidden">
                    <ChevronDown
                      className={`h-4 w-4 text-[#7D8BA1] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-gold-400' : ''
                      }`}
                    />
                  </div>

                  {/* Reading */}
                  <div className="col-span-5 pl-9 md:col-span-2 md:pl-0 md:text-right">
                    <div className="inline-flex items-center gap-1.5 font-mono tabular-nums text-xs font-semibold text-[#EDF1F7]">
                      {driver.isLive && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-bull-400"
                          title="Streaming live market data"
                        />
                      )}
                      {driver.metric}
                    </div>
                    <div className="font-mono tabular-nums text-[10px] text-[#6D7B91]">
                      {driver.metricDelta}
                    </div>
                  </div>

                  {/* Weight Badge */}
                  <div className="col-span-3 flex justify-center md:col-span-1">
                    <span
                      className={`inline-flex min-w-[44px] items-center justify-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider ${weightBadgeClass(
                        driver.weight
                      )}`}
                    >
                      {driver.weight}
                    </span>
                  </div>

                  {/* Bias Tag (dynamically flips live!) */}
                  <div className="col-span-4 flex justify-end md:col-span-2 md:justify-center">
                    <span
                      className={`inline-flex min-w-[74px] items-center justify-center rounded border px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.07em] transition-colors ${biasBadgeClass(
                        driver.bias
                      )}`}
                    >
                      {driver.bias}
                    </span>
                  </div>

                  {/* Desktop chevron */}
                  <div className="hidden justify-end md:col-span-1 md:flex">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-obsidian-700 bg-obsidian-800/70 text-[#8D9BB0]">
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-gold-400' : ''
                        }`}
                      />
                    </span>
                  </div>
                </button>

                {/* Expanded Institutional Detail Drawer */}
                {isOpen && (
                  <div className="border-t border-obsidian-700/60 bg-[#0A0E15] px-4 py-3.5 md:pl-[52px]">
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                      <div className="space-y-1.5 lg:col-span-8">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.08em] text-[#6D7B91]">
                          <span>INSTITUTIONAL THESIS</span>
                          <span className="text-obsidian-600">•</span>
                          <span className="text-[#9AA8BD]">HORIZON: {driver.horizon}</span>
                          <span className="text-obsidian-600">•</span>
                          <span className={driver.isLive ? 'text-bull-400' : 'text-[#8D9BB0]'}>
                            SOURCE: {driver.sourceTag}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#C2CDDC] sm:text-[13px]">
                          {driver.details}
                        </p>
                      </div>
                      <div className="flex flex-col justify-center rounded-lg border border-obsidian-700 bg-obsidian-900 px-3 py-2.5 lg:col-span-4">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.08em] text-gold-400">
                          <Crosshair className="h-3 w-3" />
                          TRIGGER / INVALIDATION
                        </span>
                        <p className="mt-1 text-xs leading-snug text-[#A9B6C9]">{driver.trigger}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
});
