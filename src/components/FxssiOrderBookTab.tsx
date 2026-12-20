import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  ChevronDown,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  Video,
} from 'lucide-react';

type FxssiPair = 'XAUUSD' | 'XAGUSD';
type FxssiSource = 'source1' | 'source2';
type FxssiView = 'all' | 'net';

const FXSSI_URL = 'https://fxssi.com/tools/order-book';
const TUTORIAL_URL = 'https://youtu.be/euKPz7DV1XI?is=-SSu1961iHtp2qlx';

function buildFxssiUrl(pair: FxssiPair, source: FxssiSource, view: FxssiView): string {
  const query = new URLSearchParams({
    pair,
    view,
    period: source === 'source1' ? '1200' : '21600',
    source,
  });
  return `${FXSSI_URL}?${query.toString()}`;
}

export function FxssiOrderBookTab() {
  const [pair, setPair] = useState<FxssiPair>('XAUUSD');
  const [source, setSource] = useState<FxssiSource>('source1');
  const [view, setView] = useState<FxssiView>('all');
  const [refreshKey, setRefreshKey] = useState(0);
  const [frameState, setFrameState] = useState<'loading' | 'ready' | 'slow'>('loading');
  const [showGuide, setShowGuide] = useState(false);

  const embedUrl = useMemo(() => buildFxssiUrl(pair, source, view), [pair, source, view]);
  const pairLabel = pair === 'XAUUSD' ? 'XAU / USD · GOLD' : 'XAG / USD · SILVER';
  const sourceLabel = source === 'source1' ? 'SOURCE 1' : 'SOURCE 2';
  const snapshotWindow = source === 'source1' ? '20 MIN SNAPSHOT' : '6 HR WINDOW';
  const sourceCadence = source === 'source1' ? '≈20 MIN UPDATES' : '≈30 MIN UPDATES';

  useEffect(() => {
    setFrameState('loading');
    const timer = window.setTimeout(() => {
      setFrameState((current) => (current === 'loading' ? 'slow' : current));
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [embedUrl, refreshKey]);

  return (
    <section aria-label="FXSSI Order Book Pro" className="space-y-3.5">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-obsidian-700/95 bg-gradient-to-r from-[#111820] via-obsidian-900 to-[#15110B] px-4 py-3.5 shadow-lg shadow-black/20 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gold-500/40 bg-gold-500/10 text-gold-400">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#EDF1F7] sm:text-lg">
              FXSSI <span className="text-gold-400">ORDER BOOK PRO</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#9AA8BD]">
              Official multi-broker retail sentiment snapshots for Gold and Silver.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setFrameState('loading');
              setRefreshKey((n) => n + 1);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-obsidian-600 bg-obsidian-800 px-3 py-2 font-mono text-[10.5px] font-semibold text-[#CBD5E1] hover:border-gold-500/40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <a
            href={embedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gold-500/45 bg-gold-500 px-3 py-2 font-mono text-[10.5px] font-bold text-[#080B10] hover:bg-gold-400"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open FXSSI / Sign In
          </a>
        </div>
      </div>

      {showGuide && (
        <div className="overflow-hidden rounded-xl border border-obsidian-700 bg-[#080B11]">
          <div className="flex items-center justify-between gap-2 border-b border-obsidian-700 px-3.5 py-2.5">
            <span className="font-mono text-[10px] font-bold tracking-wider text-[#CBD5E1]">
              FXSSI ORDER BOOK · VIDEO GUIDE
            </span>
            <a href={TUTORIAL_URL} target="_blank" rel="noopener noreferrer" className="font-mono text-[9px] text-rose-300 hover:underline">
              Open YouTube <ExternalLink className="inline h-3 w-3" />
            </a>
          </div>
          <div className="aspect-video bg-black">
            <iframe
              src="https://www.youtube-nocookie.com/embed/euKPz7DV1XI?rel=0"
              title="FXSSI Order Book Pro tutorial"
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-obsidian-700 bg-obsidian-900 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <span className="mb-1 block font-mono text-[9px] font-bold tracking-wider text-[#66758B]">INSTRUMENT</span>
            <div className="inline-flex rounded-lg border border-obsidian-700 bg-[#070A10] p-0.5" role="group" aria-label="FXSSI instrument">
              {(['XAUUSD', 'XAGUSD'] as FxssiPair[]).map((p) => (
                <button key={p} type="button" onClick={() => setPair(p)} aria-pressed={pair === p}
                  className={`rounded-md px-3 py-1.5 font-mono text-[10.5px] font-bold ${pair === p ? 'bg-gold-500 text-[#080B10]' : 'text-[#8D9BB0] hover:text-[#EDF1F7]'}`}>
                  {p === 'XAUUSD' ? 'XAU / USD' : 'XAG / USD'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1 block font-mono text-[9px] font-bold tracking-wider text-[#66758B]">BROKER SOURCE</span>
            <div className="inline-flex rounded-lg border border-obsidian-700 bg-[#070A10] p-0.5" role="group" aria-label="FXSSI data source">
              {(['source1', 'source2'] as FxssiSource[]).map((s) => (
                <button key={s} type="button" onClick={() => setSource(s)} aria-pressed={source === s}
                  className={`rounded-md px-3 py-1.5 font-mono text-[10.5px] font-bold ${source === s ? 'bg-obsidian-700 text-[#EDF1F7] ring-1 ring-inset ring-sky-400/35' : 'text-[#8D9BB0] hover:text-[#EDF1F7]'}`}>
                  {s === 'source1' ? 'SOURCE 1' : 'SOURCE 2'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1 block font-mono text-[9px] font-bold tracking-wider text-[#66758B]">DISPLAY</span>
            <div className="inline-flex rounded-lg border border-obsidian-700 bg-[#070A10] p-0.5" role="group" aria-label="Order book display">
              {(['all', 'net'] as FxssiView[]).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
                  className={`rounded-md px-3 py-1.5 font-mono text-[10.5px] font-bold ${view === v ? 'bg-obsidian-700 text-[#EDF1F7] ring-1 ring-inset ring-gold-500/30' : 'text-[#8D9BB0] hover:text-[#EDF1F7]'}`}>
                  {v === 'all' ? 'ALL ORDERS' : 'NET'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/25 bg-sky-500/8 px-2.5 py-1.5 font-mono text-[9.5px] font-bold text-sky-300">
            <Clock className="h-3 w-3" />
            {snapshotWindow} · {sourceCadence}
          </span>
          <button type="button" onClick={() => setShowGuide((v) => !v)} aria-expanded={showGuide}
            className="inline-flex items-center gap-1.5 rounded-lg border border-obsidian-700 bg-[#080B11] px-3 py-2 font-mono text-[10px] font-semibold text-[#A9B6C9] hover:border-rose-500/40 hover:text-rose-300">
            <Video className="h-3.5 w-3.5" />
            {showGuide ? 'Hide Guide' : 'Watch Guide'}
          </button>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#C4CBD5]">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
        <p>
          <strong className="font-semibold text-amber-200">Snapshot data, not tick-by-tick:</strong>{' '}
          FXSSI Order Book is broker-client sentiment, not a centralized exchange Level-2 book. FXSSI documents about 20-minute updates for Source 1 and 30-minute updates for Source 2; Demo mode may be delayed 6–24 hours. FXSSI offers two source sets but does not publish the Order Book&apos;s exact contributing broker count. Its FAQ&apos;s named broker list refers to Current Ratio/Ratios. Your FXSSI login/plan controls Pro access. Desk XAU/XAG spot prices are separate live feeds.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-obsidian-700/95 bg-[#080B11] shadow-lg shadow-black/25">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obsidian-700 bg-obsidian-850 px-3.5 py-2.5">
          <span className="font-mono text-[11px] font-bold tracking-wider text-[#EDF1F7]">FXSSI OFFICIAL ORDER BOOK · {pairLabel}</span>
          <span className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${frameState === 'ready' ? 'bg-bull-500/12 text-bull-400' : frameState === 'slow' ? 'bg-amber-500/12 text-amber-300' : 'bg-sky-500/12 text-sky-300'}`}>
              {frameState === 'ready' ? `${sourceLabel} · ${sourceCadence}` : frameState === 'slow' ? 'WAITING FOR FXSSI' : 'LOADING FXSSI'}
          </span>
        </div>
        <div className="relative h-[68vh] min-h-[560px] max-h-[920px] bg-white sm:h-[74vh] sm:min-h-[650px]">
          {frameState === 'loading' && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0B0F16]">
              <Loader2 className="h-5 w-5 animate-spin text-gold-400" />
              <span className="font-mono text-xs font-bold tracking-wider text-[#CBD5E1]">CONNECTING TO FXSSI</span>
              <span className="text-[11px] text-[#6D7B91]">Loading official broker-sentiment snapshots…</span>
            </div>
          )}
          {frameState === 'slow' && (
            <div className="absolute inset-x-2 top-2 z-10 flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-[#17130B]/95 px-3 py-2 text-[11px] text-amber-100 shadow-lg">
              <span>If FXSSI is blocked or needs sign-in, open the official tool directly.</span>
              <a href={embedUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 font-semibold text-gold-300 underline underline-offset-2">Open FXSSI</a>
            </div>
          )}
          <iframe
            key={`${pair}-${source}-${view}-${refreshKey}`}
            src={embedUrl}
            title={`Official FXSSI Order Book Pro · ${pairLabel} · ${sourceLabel}`}
            loading="eager"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="clipboard-read; clipboard-write; fullscreen"
            allowFullScreen
            onLoad={() => setFrameState('ready')}
            className="h-full w-full border-0 bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-obsidian-700 bg-[#090D14] px-3.5 py-2 font-mono text-[9px] text-[#65748A]">
          <span>Official FXSSI source · 2 source sets · underlying broker count not published.</span>
          <a href={embedUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#9AA8BD] hover:text-gold-400">
            Open in new tab <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <details className="group overflow-hidden rounded-xl border border-obsidian-700 bg-obsidian-900">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 hover:bg-obsidian-850">
          <span className="inline-flex items-center gap-2 text-xs font-bold tracking-wide text-[#E2E8F0]">
            <Info className="h-4 w-4 text-gold-400" />
            HOW TO READ FXSSI ORDER BOOK <span className="font-normal text-[#738199]">· Quick guide</span>
          </span>
          <ChevronDown className="h-4 w-4 text-[#738199] transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-3 border-t border-obsidian-700 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-obsidian-700 bg-[#0A0E15] p-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-gold-300"><ArrowDownToLine className="h-3.5 w-3.5" />LEFT · PENDING</span>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#A9B6C9]">Pending orders, take-profits and stop-loss levels at different prices.</p>
          </div>
          <div className="rounded-lg border border-obsidian-700 bg-[#0A0E15] p-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-sky-300"><ArrowUpFromLine className="h-3.5 w-3.5" />RIGHT · OPEN TRADES</span>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#A9B6C9]">Retail positions split into buyers/sellers and profit/loss.</p>
          </div>
          <div className="rounded-lg border border-obsidian-700 bg-[#0A0E15] p-3">
            <span className="font-mono text-[10px] font-bold text-emerald-300">ALL ORDERS vs NET</span>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#A9B6C9]">All shows both sides; Net shows the difference. Confirm zones with your chart structure.</p>
          </div>
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.05] p-3">
            <span className="font-mono text-[10px] font-bold text-amber-200">SENTIMENT, NOT EXCHANGE DOM</span>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#A9B6C9]">FXSSI aggregates broker-client data and refreshes snapshots; it is not a tick-level centralized order book.</p>
          </div>
        </div>
      </details>
    </section>
  );
}