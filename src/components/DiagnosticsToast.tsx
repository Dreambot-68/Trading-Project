import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChartMode,
  DiagnosticEntry,
  FeedDiagnostics,
  ToastNotice,
} from '../types/desk';
import { formatPktTime } from '../utils/format';

interface DiagnosticsToastProps {
  open: boolean;
  onClose: () => void;
  errorCount: number;
  logs: DiagnosticEntry[];
  onClearLogs: () => void;
  onRunHealthCheck: () => Promise<void>;
  diagnostics: FeedDiagnostics;
  chartMode: ChartMode;
  tvStatus: 'loading' | 'ready' | 'unavailable';
  toasts: ToastNotice[];
  onDismissToast: (id: number) => void;
}

export function DiagnosticsToast({
  open,
  onClose,
  errorCount,
  logs,
  onClearLogs,
  onRunHealthCheck,
  diagnostics,
  chartMode,
  tvStatus,
  toasts,
  onDismissToast,
}: DiagnosticsToastProps) {
  const [checking, setChecking] = useState(false);

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onRunHealthCheck();
    } finally {
      setChecking(false);
    }
  };

  const levelColor = (lvl: DiagnosticEntry['level']) => {
    switch (lvl) {
      case 'ok':
        return 'text-bull-400';
      case 'warn':
        return 'text-amber-300';
      case 'error':
        return 'text-bear-400';
      default:
        return 'text-sky-300';
    }
  };

  const toastToneStyle = (tone: ToastNotice['tone']) => {
    switch (tone) {
      case 'ok':
        return {
          wrap: 'border-bull-500/40 bg-[#0B1713]/95',
          icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-bull-400" />,
        };
      case 'warn':
        return {
          wrap: 'border-amber-500/40 bg-[#18140B]/95',
          icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />,
        };
      case 'error':
        return {
          wrap: 'border-bear-500/45 bg-[#1B0D11]/95',
          icon: <AlertTriangle className="h-4 w-4 shrink-0 text-bear-400" />,
        };
      default:
        return {
          wrap: 'border-obsidian-600 bg-obsidian-900/95',
          icon: <Info className="h-4 w-4 shrink-0 text-gold-400" />,
        };
    }
  };

  const liveLatency = diagnostics.wsRttMs ?? diagnostics.latencyMs;

  return (
    <>
      {/* Auto-dismissing action toasts anchored bottom-left (zero overlap with bottom-right Live Tweets) */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed right-3 bottom-16 left-3 z-50 flex flex-col items-start gap-2 sm:right-auto sm:bottom-4 sm:left-4 sm:w-[360px]">
          {toasts.map((t) => {
            const st = toastToneStyle(t.tone);
            return (
              <div
                key={t.id}
                role="status"
                className={`animate-toast-in pointer-events-auto flex w-full items-start gap-2.5 rounded-lg border px-3.5 py-2.5 shadow-xl shadow-black/50 backdrop-blur-md ${st.wrap}`}
              >
                <div className="mt-0.5">{st.icon}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#EDF1F7]">{t.title}</p>
                  {t.detail && (
                    <p className="mt-0.5 font-mono text-[10.5px] leading-snug text-[#9AA8BD]">
                      {t.detail}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="rounded p-0.5 text-[#6D7B91] transition hover:bg-obsidian-800 hover:text-[#EDF1F7]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Diagnostics Toast Panel anchored top-right right below ERRORS · DIAG */}
      {open && (
        <div className="pointer-events-none fixed top-[50px] right-3 left-3 z-50 sm:left-auto sm:right-4 sm:w-[400px]">
        <div
          role="dialog"
          aria-label="Desk Diagnostics"
          className="animate-toast-in pointer-events-auto w-full overflow-hidden rounded-xl border border-obsidian-600 bg-[#0B0F16]/98 shadow-2xl shadow-black/75 backdrop-blur-md"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-obsidian-700 bg-obsidian-850 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-gold-500" />
              <span className="font-mono text-xs font-bold tracking-[0.07em] text-[#EDF1F7]">
                SYSTEM DIAGNOSTICS
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                  errorCount > 0
                    ? 'bg-bear-500/20 text-bear-400'
                    : 'bg-bull-500/15 text-bull-400'
                }`}
              >
                {errorCount === 0 ? (
                  <>
                    <ShieldCheck className="h-2.5 w-2.5" />
                    NOMINAL · 0 ERR
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {errorCount} ERROR{errorCount > 1 ? 'S' : ''}
                  </>
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close diagnostics"
              className="rounded p-1 text-[#7D8BA1] transition hover:bg-obsidian-700 hover:text-[#EDF1F7]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Telemetry Grid */}
          <div className="grid grid-cols-3 divide-x divide-y divide-obsidian-700/75 border-b border-obsidian-700 bg-[#080B10] font-mono tabular-nums text-[10px]">
            <div className="px-3 py-2">
              <span className="block text-[9px] text-[#5F6D82]">FEED</span>
              <span className="font-semibold text-[#EDF1F7]">{diagnostics.sourceLabel}</span>
            </div>
            <div className="px-3 py-2">
              <span className="block text-[9px] text-[#5F6D82]">WS RTT / BUF</span>
              <span className="font-semibold text-bull-400">
                {liveLatency !== null ? `${liveLatency} ms` : '—'}{' '}
                <span className="text-[9px] text-[#6D7B91]">· 0ms</span>
              </span>
            </div>
            <div className="px-3 py-2">
              <span className="block text-[9px] text-[#5F6D82]">LIVE TICKS</span>
              <span className="font-semibold text-gold-400">
                {diagnostics.totalTicks.toLocaleString()}
              </span>
            </div>
            <div className="px-3 py-2">
              <span className="block text-[9px] text-[#5F6D82]">WEBSOCKET</span>
              <span
                className={`font-semibold ${
                  diagnostics.wsConnected ? 'text-bull-400' : 'text-[#8D9BB0]'
                }`}
              >
                {diagnostics.wsConnected ? diagnostics.wsProvider : 'REST POLL'}
              </span>
            </div>
            <div className="px-3 py-2">
              <span className="block text-[9px] text-[#5F6D82]">CHART</span>
              <span className="font-semibold text-[#CBD5E1]">
                {chartMode === 'auto-canvas'
                  ? 'AUTO CANVAS'
                  : `TV (${tvStatus.toUpperCase()})`}
              </span>
            </div>
            <div className="px-3 py-2">
              <span className="block text-[9px] text-[#5F6D82]">LAST SYNC</span>
              <span className="font-semibold text-[#CBD5E1]">
                {diagnostics.lastSyncAt ? formatPktTime(diagnostics.lastSyncAt) : '—'}
              </span>
            </div>
          </div>

          {/* Event Log */}
          <div className="max-h-48 overflow-y-auto bg-[#070A0F] px-3 py-2 font-mono text-[10.5px]">
            {logs.length === 0 ? (
              <p className="py-4 text-center text-[#5F6D82]">
                No diagnostic events recorded.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {logs.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-2 leading-snug">
                    <span className="shrink-0 tabular-nums text-[#4E5B70]">
                      {formatPktTime(entry.time)}
                    </span>
                    <span
                      className={`shrink-0 font-bold uppercase ${levelColor(entry.level)}`}
                    >
                      [{entry.source}]
                    </span>
                    <span className="text-[#A9B6C9]">{entry.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-2 border-t border-obsidian-700 bg-obsidian-850 px-3 py-2">
            <button
              type="button"
              onClick={handleCheck}
              disabled={checking}
              className="inline-flex items-center gap-1.5 rounded-md border border-gold-500/40 bg-gold-500/12 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-gold-400 transition hover:bg-gold-500/20 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'CHECKING…' : 'RUN HEALTH CHECK'}
            </button>

            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1 rounded-md border border-obsidian-700 bg-obsidian-900 px-2 py-1 font-mono text-[10px] font-semibold text-[#8D9BB0] transition hover:border-obsidian-600 hover:text-[#EDF1F7]"
            >
              <Trash2 className="h-3 w-3" />
              CLEAR
            </button>
          </div>
        </div>
        </div>
      )}
    </>
  );
}
