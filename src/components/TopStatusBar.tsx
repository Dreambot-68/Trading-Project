import { memo, useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import type { FeedDiagnostics } from '../types/desk';
import { getUpcomingSession } from '../utils/format';
import { startAlignedSecondTimer } from '../utils/marketBus';

interface TopStatusBarProps {
  isLive: boolean;
  onToggleLive: () => void;
  diagnostics: FeedDiagnostics;
}

export const TopStatusBar = memo(function TopStatusBar({
  isLive,
  onToggleLive,
  diagnostics,
}: TopStatusBarProps) {
  // Keep the header quiet: only the feed indicator and next market session remain.
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => startAlignedSecondTimer(setNow), []);

  const upcoming = getUpcomingSession(now);
  const isConnected = isLive && (diagnostics.status === 'live' || diagnostics.status === 'live-ws');
  const isFallback = isLive && diagnostics.status === 'fallback';

  const dotClass = !isLive
    ? 'bg-amber-400'
    : isFallback
      ? 'bg-amber-400'
      : isConnected
        ? 'bg-bull-400'
        : 'bg-sky-400';

  return (
    <div className="sticky top-0 z-40 border-b border-obsidian-700/90 bg-[#080B10]/94 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3 px-3 py-2 sm:px-5">
        {/* One live pulse only; click the dot to pause or resume the stream. */}
        <button
          type="button"
          onClick={onToggleLive}
          aria-pressed={isLive}
          aria-label={isLive ? 'Pause live market data' : 'Resume live market data'}
          title={isLive ? 'Pause live market data' : 'Resume live market data'}
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-obsidian-700 bg-obsidian-900 px-2.5 py-1.5 transition hover:border-obsidian-600"
        >
          <span className="relative flex h-2.5 w-2.5 items-center justify-center">
            {isLive && (
              <span
                className={`animate-live-ping absolute inset-0 rounded-full opacity-80 ${dotClass}`}
              />
            )}
            <span className={`relative h-2 w-2 rounded-full ${dotClass}`} />
          </span>
          <span
            className={`font-mono text-[10px] font-bold tracking-[0.1em] ${
              isLive && !isFallback ? 'text-bull-400' : 'text-amber-300'
            }`}
          >
            {isLive ? 'LIVE' : 'PAUSED'}
          </span>
        </button>

        {/* A single clean upcoming-session countdown replaces the busy latency/session strip. */}
        <div
          className="flex min-w-0 flex-1 items-center justify-end gap-2.5 sm:justify-center"
          title={`Next FX session opens at ${upcoming.pktTime}`}
        >
          <Globe className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="hidden font-mono text-[9px] font-bold tracking-[0.12em] text-[#66758B] sm:inline">
            UPCOMING SESSION
          </span>
          <span className="truncate font-mono text-[10px] font-bold tracking-[0.06em] text-[#CBD5E1] sm:text-[11px]">
            {upcoming.name} OPEN
          </span>
          <span className="hidden font-mono tabular-nums text-[10px] text-[#75839A] md:inline">
            {upcoming.pktTime}
          </span>
          <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono tabular-nums text-[11px] font-bold text-sky-300">
            {upcoming.countdown}
          </span>
        </div>
      </div>
    </div>
  );
});