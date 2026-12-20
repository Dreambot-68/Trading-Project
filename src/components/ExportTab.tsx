import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { MACRO_EVENTS } from '../data/deskData';
import type {
  BiasSummary,
  DriverItem,
  FeedDiagnostics,
  MacroKey,
  MacroQuote,
  RiskCalcResult,
  StructureAnalysis,
  SymbolKey,
  TickerQuote,
  TimeframeKey,
} from '../types/desk';
import {
  buildDriversCsv,
  buildExportSummaryText,
  formatIsoDateFile,
  formatPktTime,
} from '../utils/format';
import { startAlignedSecondTimer } from '../utils/marketBus';

interface ExportTabProps {
  tickers: Record<SymbolKey, TickerQuote>;
  macroQuotes: Record<MacroKey, MacroQuote>;
  activeSymbol: SymbolKey;
  timeframe: TimeframeKey;
  structure: StructureAnalysis;
  drivers: DriverItem[];
  bias: BiasSummary;
  execNote: string;
  risk: RiskCalcResult;
  diagnostics: FeedDiagnostics;
  onCopySummary: (text: string) => Promise<boolean>;
  onDownloadTxt: (filename: string, text: string) => void;
  onDownloadCsv: (filename: string, csv: string) => void;
}

export function ExportTab({
  tickers,
  macroQuotes,
  activeSymbol,
  timeframe,
  structure,
  drivers,
  bias,
  execNote,
  risk,
  diagnostics,
  onCopySummary,
  onDownloadTxt,
  onDownloadCsv,
}: ExportTabProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [previewMode, setPreviewMode] = useState<'txt' | 'csv'>('txt');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return startAlignedSecondTimer((d) => setNow(d));
  }, []);

  const summaryText = useMemo(
    () =>
      buildExportSummaryText({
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
        events: MACRO_EVENTS,
        diagnostics,
      }),
    [now, tickers, macroQuotes, activeSymbol, timeframe, structure, drivers, bias, execNote, risk, diagnostics]
  );

  const driversCsv = useMemo(() => buildDriversCsv(drivers), [drivers]);

  const dateStamp = formatIsoDateFile(now);
  const txtFilename = `xauusd-desk-summary-${dateStamp}.txt`;
  const csvFilename = `xauusd-drivers-matrix-${dateStamp}.csv`;

  const activeContent = previewMode === 'txt' ? summaryText : driversCsv;
  const lineCount = activeContent.split(/\r?\n/).length;
  const charCount = activeContent.length;

  const handleCopy = async () => {
    const ok = await onCopySummary(summaryText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section
      aria-label="Export Desk Summary and Drivers CSV"
      className="overflow-hidden rounded-xl border border-obsidian-700/95 bg-obsidian-900 shadow-lg shadow-black/20"
    >
      {/* Header & Action Buttons */}
      <div className="flex flex-col justify-between gap-3 border-b border-obsidian-700 bg-obsidian-850 px-4 py-3.5 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <FileDown className="h-4 w-4 text-gold-500" />
            <h2 className="text-sm font-bold tracking-[0.04em] text-[#EDF1F7]">
              EXPORT BRIEFING &amp; DRIVERS
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#8D9BB0]">
            Live snapshot includes active quotes, PDH/PDL structure, your current risk ticket, all
            13 drivers, and session catalysts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
              copied
                ? 'border-bull-500/50 bg-bull-500/18 text-bull-400'
                : 'border-gold-500/50 bg-gold-500 text-[#07090D] hover:bg-gold-400'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied Summary
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Summary
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onDownloadTxt(txtFilename, summaryText)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-obsidian-600 bg-obsidian-800 px-3 py-2 text-xs font-semibold text-[#EDF1F7] transition hover:border-gold-500/45 hover:bg-obsidian-700"
          >
            <FileText className="h-3.5 w-3.5 text-gold-400" />
            Download .TXT
          </button>

          <button
            type="button"
            onClick={() => onDownloadCsv(csvFilename, driversCsv)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-obsidian-600 bg-obsidian-800 px-3 py-2 text-xs font-semibold text-[#EDF1F7] transition hover:border-sky-400/45 hover:bg-obsidian-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-sky-400" />
            Download Drivers .CSV
          </button>
        </div>
      </div>

      {/* Preview Mode & Meta Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obsidian-700/80 bg-[#0A0E14] px-4 py-2">
        <div
          className="inline-flex items-center rounded-lg border border-obsidian-700 bg-[#080B10] p-0.5"
          role="group"
          aria-label="Preview format"
        >
          <button
            type="button"
            onClick={() => setPreviewMode('txt')}
            aria-pressed={previewMode === 'txt'}
            className={`rounded-md px-2.5 py-1 font-mono text-[10.5px] font-semibold tracking-wider transition ${
              previewMode === 'txt'
                ? 'bg-obsidian-700 text-[#EDF1F7]'
                : 'text-[#7D8BA1] hover:text-[#CBD5E1]'
            }`}
          >
            LIVE PREVIEW · .TXT
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('csv')}
            aria-pressed={previewMode === 'csv'}
            className={`rounded-md px-2.5 py-1 font-mono text-[10.5px] font-semibold tracking-wider transition ${
              previewMode === 'csv'
                ? 'bg-obsidian-700 text-[#EDF1F7]'
                : 'text-[#7D8BA1] hover:text-[#CBD5E1]'
            }`}
          >
            DRIVERS · .CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[10px] text-[#6D7B91]">
          <span className="text-[#9AA8BD]">
            {previewMode === 'txt' ? txtFilename : csvFilename}
          </span>
          <span>•</span>
          <span>{lineCount} lines</span>
          <span>•</span>
          <span>{charCount.toLocaleString()} chars</span>
          <span>•</span>
          <span className="inline-flex items-center gap-1 text-bull-400">
            <span className="h-1.5 w-1.5 rounded-full bg-bull-400" />
            {formatPktTime(now)} PKT
          </span>
        </div>
      </div>

      {/* Monospaced Live Preview */}
      <div className="max-h-[540px] overflow-auto bg-[#070A0F] p-4">
        <pre className="font-mono text-[11.5px] leading-[1.62] whitespace-pre text-[#C9D4E3] sm:text-xs">
          {activeContent}
        </pre>
      </div>
    </section>
  );
}
