import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChartPanel } from './components/ChartPanel';
import { DiagnosticsToast } from './components/DiagnosticsToast';
import { DriversMatrix } from './components/DriversMatrix';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExportTab } from './components/ExportTab';
import { FxssiOrderBookTab } from './components/FxssiOrderBookTab';
import { HeaderTickerStrip } from './components/HeaderTickerStrip';
import { LiveTweetsWidget, type TweetsDockMode } from './components/LiveTweetsWidget';
import { MacroEventsTab } from './components/MacroEventsTab';
import { NavTabs } from './components/NavTabs';
import { ScalpRiskTab } from './components/ScalpRiskTab';
import { TopStatusBar } from './components/TopStatusBar';
import {
  INITIAL_DAILY_LEVELS,
  MACRO_EVENTS,
  SYMBOLS,
  computeBiasSummary,
} from './data/deskData';
import { useLiveMarketFeed } from './hooks/useLiveMarketFeed';
import { useLiveTweets } from './hooks/useLiveTweets';
import type {
  ChartMode,
  DiagnosticEntry,
  RiskCalcInputs,
  SwingSensitivity,
  SymbolKey,
  TabKey,
  TimeframeKey,
  ToastNotice,
} from './types/desk';
import {
  calculateRisk,
  copyTextToClipboard,
  downloadTextFile,
  formatSessionDateUpper,
  formatSymbolPrice,
  getActiveSessionInfo,
} from './utils/format';
import { buildExecutiveNote, buildLiveDrivers } from './utils/liveDrivers';
import { analyzeStructure } from './utils/structure';

const HIGH_IMPACT_COUNT = MACRO_EVENTS.filter((e) => e.impact === 'HIGH').length;

function buildInitialRiskInputs(): RiskCalcInputs {
  const pdh = INITIAL_DAILY_LEVELS.XAU.pdh;
  const entry = Math.round((pdh - 4.5) * 100) / 100;
  const sl = Math.round((pdh + 3.5) * 100) / 100;
  return {
    account: '10000',
    riskPct: '1',
    entry: entry.toFixed(2),
    stopLoss: sl.toFixed(2),
    activeScenario: 'bearish',
  };
}

function getInitialChartMode(): ChartMode {
  try {
    const saved = window.sessionStorage.getItem('xauusd_desk_chart_mode');
    if (saved === 'tv-overlay' || saved === 'auto-canvas') return saved;
  } catch {
    // ignore storage errors
  }
  return 'auto-canvas';
}

function getInitialTweetsMode(): TweetsDockMode {
  try {
    const saved = window.sessionStorage.getItem('xauusd_desk_tweets_mode');
    if (saved === 'minimized' || saved === 'compact' || saved === 'expanded') return saved;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.innerWidth < 768) return 'minimized';
  return 'compact';
}

function readSessionMeta() {
  const d = new Date();
  return {
    dateLabel: formatSessionDateUpper(d),
    sessionName: getActiveSessionInfo(d).name,
  };
}

export default function App() {
  // Only updates when the calendar date or trading session boundary actually changes (not every 1s!)
  const [sessionMeta, setSessionMeta] = useState(readSessionMeta);
  const [isLive, setIsLive] = useState(true);
  const [activeSymbol, setActiveSymbol] = useState<SymbolKey>('XAU');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('15M');
  const [activeTab, setActiveTab] = useState<TabKey>('chart');

  // Chart controls
  // Keep PDH/PDL + HH/LL clean by default on every fresh page load.
  const [showOverlay, setShowOverlay] = useState(false);
  const [swingSensitivity, setSwingSensitivity] = useState<SwingSensitivity>('balanced');
  const [chartMode, setChartMode] = useState<ChartMode>(getInitialChartMode);
  const [chartVisible, setChartVisible] = useState(true);
  const [tvStatus, setTvStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [tweetsMode, setTweetsMode] = useState<TweetsDockMode>(getInitialTweetsMode);

  // Risk calculator state (shared with Export tab)
  const [riskInputs, setRiskInputs] = useState<RiskCalcInputs>(buildInitialRiskInputs);
  const hasSyncedInitialRiskRef = useRef(false);

  // Diagnostics & Toast state (strictly 0 errors by default)
  const [errorCount, setErrorCount] = useState(0);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const logIdRef = useRef(1);
  const toastIdRef = useRef(1);
  const activeSymbolRef = useRef(activeSymbol);
  activeSymbolRef.current = activeSymbol;

  const [logs, setLogs] = useState<DiagnosticEntry[]>(() => [
    {
      id: 0,
      time: Date.now(),
      level: 'info',
      source: 'DESK',
      message: 'XAU/USD DESK initialized. Low-latency live stream starting (0 errors).',
    },
  ]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: ToastNotice['tone'], title: string, detail?: string, durationMs = 2800) => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, tone, title, detail }]);
      window.setTimeout(() => dismissToast(id), durationMs);
    },
    [dismissToast]
  );

  const pushLog = useCallback(
    (level: DiagnosticEntry['level'], source: string, message: string) => {
      const id = logIdRef.current++;
      setLogs((prev) => [{ id, time: Date.now(), level, source, message }, ...prev].slice(0, 60));
    },
    []
  );

  const recordRuntimeError = useCallback(
    (source: string, message: string) => {
      setErrorCount((c) => c + 1);
      pushLog('error', source, message);
      pushToast('error', `Runtime error (${source})`, message, 4500);
    },
    [pushLog, pushToast]
  );

  // Lightweight 30-second check for date/session name rollout (1-second clocks live inside TopStatusBar/Macro/Export)
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = readSessionMeta();
      setSessionMeta((prev) =>
        prev.dateLabel === next.dateLabel && prev.sessionName === next.sessionName ? prev : next
      );
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  // Global error & unhandled rejection capture (ignores opaque cross-origin & AbortError)
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const msg = event.message || '';
      if (!msg || msg === 'Script error.' || msg.includes('ResizeObserver loop')) return;
      recordRuntimeError('RUNTIME', msg);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as { name?: string; message?: string } | string | undefined;
      if (typeof reason === 'object' && reason?.name === 'AbortError') return;
      const msg =
        typeof reason === 'string'
          ? reason
          : reason?.message || 'Unhandled asynchronous rejection.';
      recordRuntimeError('ASYNC', msg);
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, [recordRuntimeError]);

  // Keyboard shortcuts [1..5] to switch tabs when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '1') setActiveTab('chart');
      else if (e.key === '2') setActiveTab('risk');
      else if (e.key === '3') setActiveTab('macro');
      else if (e.key === '4') setActiveTab('export');
      else if (e.key === '5') setActiveTab('fxssi');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Zero-buffer direct WebSocket market feed (Bitget ticker + books1 + 13 macro + 200-bar OHLC)
  const {
    bus,
    tickers,
    macroQuotes,
    dailyLevels,
    dailySynced,
    dailyTech,
    candles,
    xauCandles,
    xauCandles4H,
    sparklines,
    diagnostics,
    isLoadingOhlc,
    refreshNow,
  } = useLiveMarketFeed({
    isLive,
    activeSymbol,
    timeframe,
    onLog: pushLog,
  });

  // Real-time X/Twitter & breaking Gold/Macro wire feed (bottom-right corner dock)
  const tweets = useLiveTweets({
    isLive,
    isExpanded: tweetsMode === 'expanded',
    onLog: pushLog,
  });

  // Keep browser tab title updated live with the active price (light 200ms OS IPC gate)
  useEffect(() => {
    let lastWrite = 0;
    const off = bus.onTick((e) => {
      if (e.symbol !== activeSymbolRef.current) return;
      const now = performance.now();
      if (now - lastWrite < 200) return;
      lastWrite = now;
      const arrow = e.direction === 'up' ? '▲' : e.direction === 'down' ? '▼' : '';
      document.title = `${formatSymbolPrice(e.symbol, e.price)} ${arrow} ${SYMBOLS[e.symbol].pair} · DESK`;
    });
    return off;
  }, [bus]);

  // Align default scenario only AFTER both live XAU spot AND true daily PDH/PDL have synced
  useEffect(() => {
    if (hasSyncedInitialRiskRef.current) return;
    if (!dailySynced || tickers.XAU.source === 'SYNCING') return;
    hasSyncedInitialRiskRef.current = true;
    setRiskInputs((prev) => {
      if (prev.activeScenario !== 'bearish') return prev;
      const spot = tickers.XAU.price;
      const pdh = dailyLevels.XAU.pdh;
      const nearPdh = pdh > spot + 3 && pdh < spot + 32;
      const entry = Math.round((nearPdh ? pdh - 4.5 : spot + 9.5) * 100) / 100;
      const sl = Math.round((nearPdh ? Math.max(entry + 8.5, pdh + 3.5) : entry + 9.0) * 100) / 100;
      return {
        ...prev,
        entry: entry.toFixed(2),
        stopLoss: sl.toFixed(2),
      };
    });
  }, [dailySynced, tickers.XAU.source, tickers.XAU.price, dailyLevels.XAU.pdh]);

  const activePrice = tickers[activeSymbol].price;
  const activeDaily = dailyLevels[activeSymbol];
  const xauPrice = tickers.XAU.price;
  const xauDaily = dailyLevels.XAU;
  const activeOhlcSource = diagnostics.ohlcSource[activeSymbol];

  // Auto-calculated market structure for active chart (plateau-safe ATR-filtered HH/HL/LH/LL + BOS/CHoCH)
  const structure = useMemo(
    () => analyzeStructure(candles, activeDaily, timeframe, activePrice, swingSensitivity),
    [candles, activeDaily, timeframe, activePrice, swingSensitivity]
  );

  // Live XAU structure on active timeframe (reuses `structure` when viewing XAU)
  const xauStructActive = useMemo(() => {
    if (activeSymbol === 'XAU') return structure;
    return analyzeStructure(xauCandles, xauDaily, timeframe, xauPrice, swingSensitivity);
  }, [activeSymbol, structure, xauCandles, xauDaily, timeframe, xauPrice, swingSensitivity]);

  // Live XAU 4H HTF structure for Driver #4 (reuses `structure` when viewing XAU 4H)
  const xauStruct4H = useMemo(() => {
    if (activeSymbol === 'XAU' && timeframe === '4H') return structure;
    return analyzeStructure(xauCandles4H, xauDaily, '4H', xauPrice, 'balanced');
  }, [activeSymbol, timeframe, structure, xauCandles4H, xauDaily, xauPrice]);

  // All 13 Institutional Drivers computed dynamically from live streaming quotes + verified releases
  const liveDrivers = useMemo(
    () =>
      buildLiveDrivers({
        tickers,
        dailyLevels,
        macro: macroQuotes,
        dailyTech,
        xauStruct4H,
        xauStructActive,
        activeTimeframe: timeframe,
      }),
    [tickers, dailyLevels, macroQuotes, dailyTech, xauStruct4H, xauStructActive, timeframe]
  );

  const biasSummary = useMemo(() => computeBiasSummary(liveDrivers), [liveDrivers]);

  const execNote = useMemo(
    () =>
      buildExecutiveNote({
        bias: biasSummary,
        xau: tickers.XAU,
        xag: tickers.XAG,
        xauDaily,
        macro: macroQuotes,
        dailyTech,
        activeTimeframe: timeframe,
      }),
    [biasSummary, tickers.XAU, tickers.XAG, xauDaily, macroQuotes, dailyTech, timeframe]
  );

  // Risk calculator outputs (recomputed only when inputs change)
  const riskResult = useMemo(() => calculateRisk(riskInputs), [riskInputs]);

  // Stable memoized callbacks to preserve React.memo across all heavy panels
  const handleToggleLive = useCallback(() => {
    setIsLive((prev) => {
      const next = !prev;
      pushLog('info', 'STREAM', next ? 'Live market stream resumed.' : 'Live market stream paused.');
      pushToast(
        next ? 'ok' : 'warn',
        next ? 'Stream Resumed (LIVE)' : 'Stream Paused',
        next ? 'Streaming real-time WebSocket ticks & candles.' : 'Prices frozen until resumed.'
      );
      return next;
    });
  }, [pushLog, pushToast]);

  const handleToggleDiagnostics = useCallback(() => {
    setDiagnosticsOpen((o) => !o);
  }, []);

  const handleChangeTweetsMode = useCallback((next: TweetsDockMode) => {
    setTweetsMode(next);
    try {
      window.sessionStorage.setItem('xauusd_desk_tweets_mode', next);
    } catch {
      // ignore
    }
  }, []);

  const handleCloseDiagnostics = useCallback(() => {
    setDiagnosticsOpen(false);
  }, []);

  const handleSelectSymbol = useCallback(
    (sym: SymbolKey) => {
      setActiveSymbol(sym);
      pushLog('info', 'SYMBOL', `Switched chart to ${SYMBOLS[sym].tvSymbol}.`);
    },
    [pushLog]
  );

  const handleChangeTimeframe = useCallback(
    (tf: TimeframeKey) => {
      setTimeframe(tf);
      pushLog('info', 'CHART', `Timeframe set to ${tf} (${SYMBOLS[activeSymbolRef.current].pair}).`);
    },
    [pushLog]
  );

  const handleSetChartMode = useCallback(
    (mode: ChartMode) => {
      setChartMode(mode);
      try {
        window.sessionStorage.setItem('xauusd_desk_chart_mode', mode);
      } catch {
        // ignore
      }
      pushLog(
        'info',
        'CHART',
        `Switched mode to ${mode === 'tv-overlay' ? 'TV + Auto Overlay' : 'Auto Canvas (Option B)'}.`
      );
    },
    [pushLog]
  );

  const handleToggleOverlay = useCallback(() => setShowOverlay((v) => !v), []);
  const handleToggleChartVisible = useCallback(() => setChartVisible((v) => !v), []);

  const handleCopyLevel = useCallback(
    async (label: string, value: number) => {
      const sym = activeSymbolRef.current;
      const formatted = formatSymbolPrice(sym, value);
      const ok = await copyTextToClipboard(formatted.replace(/,/g, ''));
      if (ok) {
        pushToast('ok', `Copied ${label}`, `${SYMBOLS[sym].pair} · $${formatted}`, 1800);
      } else {
        pushToast('warn', 'Clipboard unavailable', `Value: ${formatted}`);
      }
    },
    [pushToast]
  );

  const handleChartError = useCallback(
    (err: Error) => recordRuntimeError('CHART', err.message),
    [recordRuntimeError]
  );

  const handleCopyTicket = useCallback(
    async (text: string) => {
      const ok = await copyTextToClipboard(text);
      if (ok) {
        pushToast('ok', 'Order Ticket Copied', 'Ready to paste into journal or desk chat.');
      } else {
        pushToast('warn', 'Copy failed', 'Browser blocked clipboard access.');
      }
    },
    [pushToast]
  );

  const handleScenarioApplied = useCallback(
    (msg: string) => pushToast('info', 'Scenario Applied', msg, 2200),
    [pushToast]
  );

  const handleCopySummary = useCallback(
    async (text: string): Promise<boolean> => {
      const ok = await copyTextToClipboard(text);
      if (ok) {
        pushToast('ok', 'Summary Copied', 'Full institutional briefing copied to clipboard.');
        pushLog('ok', 'EXPORT', 'Copied briefing summary to clipboard.');
      } else {
        pushToast('warn', 'Copy failed', 'Select and copy directly from the preview window.');
      }
      return ok;
    },
    [pushLog, pushToast]
  );

  const handleDownloadTxt = useCallback(
    (filename: string, text: string) => {
      const ok = downloadTextFile(filename, text, 'text/plain');
      if (ok) {
        pushToast('ok', 'Downloaded .TXT', filename);
        pushLog('ok', 'EXPORT', `Downloaded ${filename}.`);
      } else {
        recordRuntimeError('EXPORT', 'Failed to generate .TXT download.');
      }
    },
    [pushLog, pushToast, recordRuntimeError]
  );

  const handleDownloadCsv = useCallback(
    (filename: string, csv: string) => {
      const ok = downloadTextFile(filename, csv, 'text/csv');
      if (ok) {
        pushToast('ok', 'Downloaded Drivers .CSV', filename);
        pushLog('ok', 'EXPORT', `Downloaded ${filename}.`);
      } else {
        recordRuntimeError('EXPORT', 'Failed to generate .CSV download.');
      }
    },
    [pushLog, pushToast, recordRuntimeError]
  );

  const handleRunHealthCheck = useCallback(async () => {
    const res = await refreshNow();
    pushToast(
      res.ok ? 'ok' : 'warn',
      res.ok ? 'Diagnostics: All Systems Nominal' : 'Diagnostics: Fallback Mode',
      res.message
    );
  }, [refreshNow, pushToast]);

  const handleClearLogs = useCallback(() => {
    setLogs([
      {
        id: logIdRef.current++,
        time: Date.now(),
        level: 'info',
        source: 'DESK',
        message: 'Diagnostic log cleared.',
      },
    ]);
    setErrorCount(0);
    pushToast('info', 'Diagnostics Cleared', 'Error counter reset to 0.', 1800);
  }, [pushToast]);

  return (
    <ErrorBoundary
      label="XAU/USD DESK"
      onError={(err) => recordRuntimeError('BOUNDARY', err.message)}
    >
      <div className="flex min-h-screen flex-col bg-[#07090D] text-[#EDF1F7]">
        {/* Minimal header: live pulse + the next FX session only */}
        <TopStatusBar
          isLive={isLive}
          onToggleLive={handleToggleLive}
          diagnostics={diagnostics}
        />

        {/* Main Terminal Container */}
        <main className="mx-auto flex w-full max-w-[1480px] flex-1 flex-col gap-3.5 px-3 py-3.5 pb-16 sm:px-5 sm:py-4 sm:pb-24">
          {/* Header & Clickable Ticker Strip + Live Macro Pulse */}
          <HeaderTickerStrip
            bus={bus}
            dateLabel={sessionMeta.dateLabel}
            sessionName={sessionMeta.sessionName}
            tickers={tickers}
            macroQuotes={macroQuotes}
            sparklines={sparklines}
            activeSymbol={activeSymbol}
            bias={biasSummary}
            execNote={execNote}
            onSelectSymbol={handleSelectSymbol}
          />

          {/* 4 Navigation Tabs */}
          <NavTabs
            activeTab={activeTab}
            onChangeTab={setActiveTab}
            driverCount={liveDrivers.length}
            eventCount={MACRO_EVENTS.length}
            highImpactCount={HIGH_IMPACT_COUNT}
          />

          {/* Tab 1: Chart & Matrix (kept mounted via hidden so TradingView drawings persist) */}
          <div className={activeTab === 'chart' ? 'space-y-3.5' : 'hidden'}>
            <ChartPanel
              bus={bus}
              symbol={activeSymbol}
              timeframe={timeframe}
              onChangeTimeframe={handleChangeTimeframe}
              candles={candles}
              structure={structure}
              spotPrice={activePrice}
              isLive={isLive}
              showOverlay={showOverlay}
              onToggleOverlay={handleToggleOverlay}
              swingSensitivity={swingSensitivity}
              onChangeSensitivity={setSwingSensitivity}
              chartMode={chartMode}
              onSetChartMode={handleSetChartMode}
              chartVisible={chartVisible}
              onToggleChartVisible={handleToggleChartVisible}
              isLoadingOhlc={isLoadingOhlc}
              ohlcSourceLabel={activeOhlcSource}
              onCopyLevel={handleCopyLevel}
              onTvStatusChange={setTvStatus}
              onChartError={handleChartError}
            />

            <DriversMatrix drivers={liveDrivers} bias={biasSummary} />
          </div>

          {/* Tab 2: Scalp & Risk Calculator */}
          {activeTab === 'risk' && (
            <ScalpRiskTab
              xauSpot={tickers.XAU.price}
              xauDaily={dailyLevels.XAU}
              bias={biasSummary}
              inputs={riskInputs}
              result={riskResult}
              onChangeInputs={setRiskInputs}
              onCopyTicket={handleCopyTicket}
              onScenarioApplied={handleScenarioApplied}
            />
          )}

          {/* Tab 3: Macro Events */}
          {activeTab === 'macro' && <MacroEventsTab events={MACRO_EVENTS} />}

          {/* Tab 4: Export (computes live preview only when mounted) */}
          {activeTab === 'export' && (
            <ExportTab
              tickers={tickers}
              macroQuotes={macroQuotes}
              activeSymbol={activeSymbol}
              timeframe={timeframe}
              structure={structure}
              drivers={liveDrivers}
              bias={biasSummary}
              execNote={execNote}
              risk={riskResult}
              diagnostics={diagnostics}
              onCopySummary={handleCopySummary}
              onDownloadTxt={handleDownloadTxt}
              onDownloadCsv={handleDownloadCsv}
            />
          )}

          {activeTab === 'fxssi' && <FxssiOrderBookTab />}

        </main>

        {/* Compact Institutional Footer */}
        <footer className="border-t border-obsidian-700/70 bg-[#06080C]">
          <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2 px-3 py-3 font-mono text-[10px] text-[#5B687C] sm:px-5 lg:pr-[390px]">
            <span>
              <strong className="text-[#8D9BB0]">XAU/USD DESK</strong> · Direct WS: Bitget
              (ticker + books1 + Macro) &amp; Tree News · Failover: Binance / Gold-API / Kraken /
              FX · Wire: Investing / FXStreet
            </span>
            <span>
              For analytical &amp; risk-sizing use only — verify broker quotes, spreads &amp;
              contract size prior to execution.
            </span>
            <button
              type="button"
              onClick={handleToggleDiagnostics}
              aria-expanded={diagnosticsOpen}
              className={`rounded border px-2 py-1 font-mono text-[9px] font-bold tracking-wider transition ${
                errorCount > 0
                  ? 'border-bear-500/40 bg-bear-500/10 text-bear-400'
                  : 'border-obsidian-700 bg-obsidian-900 text-[#7D8BA1] hover:border-obsidian-600 hover:text-[#CBD5E1]'
              }`}
            >
              ERRORS {errorCount} · DIAG
            </button>
          </div>
        </footer>

        {/* Bottom-Right Corner Live Tweets & Breaking Wire Dock */}
        <ErrorBoundary label="Live Tweets" onError={(err) => recordRuntimeError('TWEETS', err.message)}>
          <LiveTweetsWidget
            posts={tweets.posts}
            mode={tweetsMode}
            onChangeMode={handleChangeTweetsMode}
            wsConnected={tweets.wsConnected}
            isLive={isLive}
            isLoading={tweets.isLoading}
            unreadCount={tweets.unreadCount}
            soundEnabled={tweets.soundEnabled}
            onToggleSound={tweets.toggleSound}
            onRefresh={tweets.refreshNow}
          />
        </ErrorBoundary>

        {/* Floating Diagnostics Drawer (top-right) & Action Toasts (bottom-left) */}
        <DiagnosticsToast
          open={diagnosticsOpen}
          onClose={handleCloseDiagnostics}
          errorCount={errorCount}
          logs={logs}
          onClearLogs={handleClearLogs}
          onRunHealthCheck={handleRunHealthCheck}
          diagnostics={diagnostics}
          chartMode={chartMode}
          tvStatus={tvStatus}
          toasts={toasts}
          onDismissToast={dismissToast}
        />
      </div>
    </ErrorBoundary>
  );
}
