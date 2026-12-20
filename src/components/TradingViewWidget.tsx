import { memo, useEffect, useRef, useState } from 'react';
import { AlertCircle, Layers, Loader2 } from 'lucide-react';

interface TradingViewWidgetProps {
  tvSymbol: string;
  tvInterval: string;
  onSwitchToCanvas: () => void;
  onStatusChange?: (status: 'loading' | 'ready' | 'unavailable') => void;
}

export const TradingViewWidget = memo(function TradingViewWidget({
  tvSymbol,
  tvInterval,
  onSwitchToCanvas,
  onStatusChange,
}: TradingViewWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onStatusRef = useRef(onStatusChange);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  useEffect(() => {
    onStatusRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    setStatus('loading');
    onStatusRef.current?.('loading');

    // Clear previous widget cleanly
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    const widgetHost = document.createElement('div');
    widgetHost.className = 'tradingview-widget-container__widget';
    widgetHost.style.height = '100%';
    widgetHost.style.width = '100%';
    container.appendChild(widgetHost);

    const markReady = () => {
      if (cancelled) return;
      setStatus('ready');
      onStatusRef.current?.('ready');
    };

    const markUnavailable = () => {
      if (cancelled) return;
      setStatus('unavailable');
      onStatusRef.current?.('unavailable');
    };

    // Watch for TradingView iframe creation so we can bind onload and hide loader crisply
    let boundIframe: HTMLIFrameElement | null = null;
    const handleIframeLoad = () => {
      markReady();
    };

    const observer = new MutationObserver(() => {
      const iframe = container.querySelector('iframe');
      if (iframe && iframe !== boundIframe) {
        boundIframe = iframe;
        iframe.style.border = '0';
        iframe.addEventListener('load', handleIframeLoad, { once: true });
        // Some browsers resolve embedded iframe load rapidly; safety reveal after 1.6s once iframe exists
        window.setTimeout(() => {
          if (!cancelled) markReady();
        }, 1600);
      }
    });

    observer.observe(container, { childList: true, subtree: true });

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.crossOrigin = 'anonymous';

    const config = {
      autosize: true,
      symbol: tvSymbol,
      interval: tvInterval,
      timezone: 'Asia/Karachi',
      theme: 'dark',
      style: '1',
      locale: 'en',
      backgroundColor: 'rgba(9, 12, 18, 1)',
      gridColor: 'rgba(30, 39, 54, 0.45)',
      hide_top_toolbar: false,
      hide_side_toolbar: false,
      hide_legend: false,
      hide_volume: false,
      allow_symbol_change: false,
      save_image: false,
      calendar: false,
      withdateranges: false,
      details: false,
      hotlist: false,
      support_host: 'https://www.tradingview.com',
    };

    script.innerHTML = JSON.stringify(config);
    script.onerror = () => {
      markUnavailable();
    };

    container.appendChild(script);

    // Timeout safeguard if TradingView CDN is blocked by firewall/offline
    const timeoutId = window.setTimeout(() => {
      if (!cancelled && !boundIframe) {
        markUnavailable();
      }
    }, 9000);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      observer.disconnect();
      if (boundIframe) {
        boundIframe.removeEventListener('load', handleIframeLoad);
      }
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
    };
  }, [tvSymbol, tvInterval]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090C12]">
      <div
        ref={containerRef}
        className="tradingview-widget-container h-full w-full"
        aria-label={`TradingView chart for ${tvSymbol}`}
      />

      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[#090C12]/90">
          <Loader2 className="h-5 w-5 animate-spin text-gold-500" />
          <div className="text-center">
            <p className="font-mono text-xs font-semibold tracking-wider text-[#CBD5E1]">
              LOADING {tvSymbol}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6D7B91]">
              Connecting TradingView live feed (PKT timezone)…
            </p>
          </div>
        </div>
      )}

      {status === 'unavailable' && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#090C12] px-6 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-500/35 bg-amber-500/10 text-amber-400">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="max-w-sm space-y-1">
            <p className="text-sm font-semibold text-[#EDF1F7]">
              TradingView Embed Blocked or Offline
            </p>
            <p className="text-xs leading-relaxed text-[#8D9BB0]">
              Your network or browser privacy shield prevented loading{' '}
              <span className="font-mono text-[#CBD5E1]">tradingview.com</span>. Switch to the
              built-in <span className="font-semibold text-gold-400">Auto Canvas</span> chart for
              exact candle-locked PDH/PDL and HH/HL/LH/LL overlays.
            </p>
          </div>
          <button
            type="button"
            onClick={onSwitchToCanvas}
            className="inline-flex items-center gap-1.5 rounded-md border border-gold-500/45 bg-gold-500/15 px-3.5 py-2 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/25"
          >
            <Layers className="h-3.5 w-3.5" />
            Switch to Auto Canvas
          </button>
        </div>
      )}
    </div>
  );
});
