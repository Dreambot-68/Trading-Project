import { useCallback, useEffect, useRef, useState } from 'react';
import type { DiagnosticEntry, LiveFeedPost, TweetTag } from '../types/desk';

interface TreeNewsItem {
  _id?: string;
  source?: string;
  title?: string;
  body?: string;
  url?: string;
  link?: string;
  icon?: string;
  time?: number;
  importance?: number;
  traders?: string;
  info?: {
    twitterId?: string;
    isReply?: boolean;
    isRetweet?: boolean;
    isQuote?: boolean;
  };
}

interface Rss2JsonResponse {
  status?: string;
  items?: Array<{
    guid?: string;
    title?: string;
    pubDate?: string;
    link?: string;
    description?: string;
  }>;
}

const VIP_HANDLES = new Set([
  'realdonaldtrump',
  'whitehouse',
  'potus',
  'secscottbessent',
  'ustreasury',
  'federalreserve',
  'ecb',
  'bankofengland',
  'elonmusk',
  'deltaone',
  'firstsquawk',
  'livesquawk',
  'financialjuice',
  'watcherguru',
  'tier10k',
  'kobeissiletter',
  'zerohedge',
  'unusual_whales',
  'nicktimiraos',
  'fxstreetnews',
  'forexlive',
  'goldtelegraph_',
  'peterschiff',
  'faststocknewss',
  'bnonews',
  'disclosetv',
  'spectatorindex',
  'reuters',
  'business',
  'wsj',
  'ft',
  'cnbc',
  'kitconewsnow',
]);

const TRUSTED_CRYPTO_NEWS_HANDLES = new Set([
  'theblockco',
  'coindesk',
  'wublockchain',
  'lookonchain',
  'cointelegraph',
  'decryptmedia',
  'whale_alert',
  'saylor',
  'cz_binance',
  'brian_armstrong',
  'vitalikbuterin',
]);

const GOLD_RE = /\b(gold|xau|xauusd|bullion|silver|xag|xagusd|gld|slv|gdx|comex|lbma|precious metal|platinum|palladium|xaut|paxg)\b/i;
const MACRO_RE = /\b(fed|fomc|federal reserve|powell|warsh|ecb|lagarde|boe|bank of england|bailey|boj|bank of japan|rba|rate hike|rate cut|interest rate|inflation|cpi|pce|ppi|gdp|pmi|jobless|payroll|nfp|recession|treasury|treasuries|yield|bond|tips|dot plot|tariff|tariffs|sanction|white house|trump|bessent|debt ceiling|deficit|central bank|retail sales|unemployment|housing)\b/i;
const OIL_GEO_RE = /\b(oil|crude|wti|brent|opec|hormuz|fujairah|tanker|iran|israel|gaza|middle east|persian gulf|missile|airstrike|tanker strike|tanker attack|ceasefire|pentagon|gas price|natural gas|lng|sanctions|russia war|ukraine war)\b/i;
const FX_RE = /\b(dxy|us dollar|u\.s\. dollar|greenback|eur\/usd|gbp\/usd|usd\/jpy|usd\/chf|usd\/cad|eurozone|euro|sterling|british pound|japanese yen|yen|swiss franc|forex|yuan|renminbi|pboc)\b/i;
const BTC_RE = /\b(bitcoin|btc|btcusd|btcusdt|crypto|etf|blackrock|ibit|coinbase|microstrategy|sec|s&p 500|spx|nasdaq|dow jones|wall street|vix|equities|stocks|nvidia|micron)\b/i;
const SPAM_RE = /\b(airdrop|bingo|charity bingo|giveaway|presale|whitelist|memecoin|producthunt|hackathon|nft mint|testnet|staking rewards|play your games|join us on discord)\b/i;
const TRUSTED_WIRE_PREFIX_RE = /^(BLOOMBERG|REUTERS|WSJ|FT|CNBC|AP|AFP|BARRON'S|MARKETWATCH|WHITEHOUSE|FED|SEC|TREASURY|FEDERAL REGISTER|COINDESK|THE BLOCK|COINTELEGRAPH|UNCHAINED|NIKKEI):/i;

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function cleanTweetBody(raw: string): string {
  let s = decodeHtmlEntities(raw);
  // Remove angle-bracket wrapped links like <https://twitter.com/...>
  s = s.replace(/<https?:\/\/[^>]+>/g, ' ');
  // Remove trailing media/pbs/t.co/status links while keeping readable text
  s = s.replace(/https?:\/\/(?:pbs\.twimg\.com|t\.co|x\.com\/\S+\/status\/\S+|twitter\.com\/\S+\/status\/\S+)\S*/gi, ' ');
  // Remove stray trailing generic URLs at the very end
  s = s.replace(/\s+https?:\/\/\S+$/gi, '');
  // Collapse repeated whitespace & blank lines
  s = s.replace(/\r?\n\s*\r?\n+/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (s.length > 280) {
    s = `${s.slice(0, 277).trimEnd()}…`;
  }
  return s;
}

function hasEnoughReadableText(text: string): boolean {
  const letters = text.replace(/[^a-zA-Z0-9]/g, '');
  return letters.length >= 16;
}

function classifyTags(text: string, isVip: boolean): TweetTag[] {
  const tags: TweetTag[] = [];
  if (isVip) tags.push('VIP');
  if (GOLD_RE.test(text)) tags.push('GOLD');
  if (OIL_GEO_RE.test(text)) tags.push('OIL');
  if (MACRO_RE.test(text)) tags.push('MACRO');
  if (FX_RE.test(text)) tags.push('FX');
  if (BTC_RE.test(text)) tags.push('BTC');
  return tags.slice(0, 3);
}

function sanitizeUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const cleaned = url.replace(/#$/, '').trim();
  if (!/^https?:\/\//i.test(cleaned)) return undefined;
  if (/^https?:\/\/discord\.com\//i.test(cleaned)) return undefined;
  return cleaned;
}

function parseTreeNewsItem(item: TreeNewsItem, isFromWs: boolean): LiveFeedPost | null {
  if (!item || !item.title || !item.time) return null;
  const time = Number(item.time);
  if (!Number.isFinite(time) || time <= 0) return null;

  const source = item.source ?? '';
  const rawTitle = item.title;
  const url = sanitizeUrl(item.url ?? item.link);
  const id = item._id ? `tn-${item._id}` : `tn-${time}-${rawTitle.slice(0, 24)}`;

  if (source === 'Twitter') {
    // Format: "Display Name (@handle): tweet text..."
    const match = rawTitle.match(/^([^\n(]{1,80}?)\s*\(@([a-zA-Z0-9_]{1,32})\):\s*([\s\S]*)$/);
    let author = 'X Post';
    let handle = '@market';
    let handleLower = '';
    let bodyRaw = rawTitle;

    if (match) {
      author = match[1].trim();
      handle = `@${match[2]}`;
      handleLower = match[2].toLowerCase();
      bodyRaw = match[3] || '';
      // Some quoted tweets repeat "Name (@handle) ..." inside the body
      const dupPrefix = `${author} (${handle})`;
      if (bodyRaw.trim().startsWith(dupPrefix)) {
        bodyRaw = bodyRaw.trim().slice(dupPrefix.length).trim();
      }
    }

    const text = cleanTweetBody(bodyRaw);
    if (!hasEnoughReadableText(text)) return null;
    if (SPAM_RE.test(text)) return null;

    const isVip = VIP_HANDLES.has(handleLower);
    const isTrustedCrypto = TRUSTED_CRYPTO_NEWS_HANDLES.has(handleLower);

    // Filter out low-signal replies unless from VIP accounts
    if (item.info?.isReply && !isVip) return null;

    const tags = classifyTags(`${author} ${text}`, isVip);
    const isGoldRelevant =
      isVip ||
      tags.includes('GOLD') ||
      tags.includes('MACRO') ||
      tags.includes('OIL') ||
      tags.includes('FX');

    // Keep VIP, trusted newsroom handles, genuine Gold/Macro/FX/Oil posts, or high-importance BTC/stock news
    const keep =
      isVip ||
      isTrustedCrypto ||
      isGoldRelevant ||
      ((tags.includes('BTC') || item.traders === 'stocks') && (item.importance ?? 0) >= 3.6);

    if (!keep) return null;

    const isBreaking =
      isFromWs ||
      isVip ||
      (item.importance ?? 0) >= 4.2 ||
      /^(BREAKING|JUST IN|ALERT|URGENT|🚨)/i.test(text);

    return {
      id,
      kind: 'tweet',
      author,
      handle,
      avatar: item.icon && /^https?:\/\//i.test(item.icon) ? item.icon : undefined,
      text,
      url,
      time,
      tags,
      isBreaking,
      isGoldRelevant,
      isNew: isFromWs,
    };
  }

  // US Gov (White House, SEC, Federal Register)
  if (source === 'usGov') {
    const text = cleanTweetBody(rawTitle.replace(/^(WHITEHOUSE|FEDERAL REGISTER|SEC):\s*/i, ''));
    if (!hasEnoughReadableText(text)) return null;
    const prefix = rawTitle.match(/^([A-Z\s]+):/)?.[1]?.trim() ?? 'US GOV';
    const tags = classifyTags(text, prefix === 'WHITEHOUSE');
    if (!tags.includes('MACRO')) tags.push('MACRO');
    return {
      id,
      kind: 'gov',
      author: prefix === 'WHITEHOUSE' ? 'White House' : prefix,
      handle: 'US GOV WIRE',
      text,
      url,
      time,
      tags: tags.slice(0, 3),
      isBreaking: isFromWs || prefix === 'WHITEHOUSE',
      isGoldRelevant: true,
      isNew: isFromWs,
    };
  }

  // Trusted major newsrooms from Tree News (Bloomberg, Reuters, WSJ, FT, CNBC, CoinDesk, TheBlock)
  if (source === 'Blogs' && TRUSTED_WIRE_PREFIX_RE.test(rawTitle)) {
    const prefix = rawTitle.match(TRUSTED_WIRE_PREFIX_RE)?.[1]?.toUpperCase() ?? 'WIRE';
    const text = cleanTweetBody(rawTitle.slice(prefix.length + 1));
    if (!hasEnoughReadableText(text) || SPAM_RE.test(text)) return null;
    const tags = classifyTags(text, false);
    const isGoldRelevant =
      tags.includes('GOLD') ||
      tags.includes('MACRO') ||
      tags.includes('OIL') ||
      tags.includes('FX');
    const isMajorMacroWire = /^(BLOOMBERG|REUTERS|WSJ|FT|CNBC|NIKKEI)$/i.test(prefix);
    if (!isGoldRelevant && !tags.includes('BTC') && !isMajorMacroWire) return null;
    // Skip lifestyle/sports articles on Nikkei/Bloomberg that don't match market keywords
    if (!isGoldRelevant && !tags.includes('BTC')) return null;

    return {
      id,
      kind: 'wire',
      author: prefix.charAt(0) + prefix.slice(1).toLowerCase(),
      handle: `${prefix} WIRE`,
      text,
      url,
      time,
      tags,
      isBreaking: isFromWs || (item.importance ?? 0) >= 4.0,
      isGoldRelevant,
      isNew: isFromWs,
    };
  }

  return null;
}

function parseRssPubDate(raw: string | undefined): number {
  if (!raw) return Date.now();
  const s = raw.trim();
  // rss2json outputs "YYYY-MM-DD HH:mm:ss" in UTC without Z
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) {
    const ms = Date.parse(`${s.replace(' ', 'T')}Z`);
    return Number.isFinite(ms) ? ms : Date.now();
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : Date.now();
}

const RSS_FEEDS: Array<{ url: string; author: string; handle: string; defaultTag: TweetTag }> = [
  {
    url: 'https://www.investing.com/rss/news_11.rss',
    author: 'Investing.com',
    handle: 'COMMODITIES',
    defaultTag: 'GOLD',
  },
  {
    url: 'https://www.investing.com/rss/news_1.rss',
    author: 'Investing.com',
    handle: 'FOREX',
    defaultTag: 'FX',
  },
  {
    url: 'https://www.investing.com/rss/news_14.rss',
    author: 'Investing.com',
    handle: 'ECONOMY',
    defaultTag: 'MACRO',
  },
  {
    url: 'https://www.fxstreet.com/rss/news',
    author: 'FXStreet',
    handle: 'FX / METALS',
    defaultTag: 'FX',
  },
];

// Explicitly requested by the desk owner; verified against X's public tweet metadata endpoint.
const REQUESTED_FINANCIALJUICE_POST: LiveFeedPost = {
  id: 'financialjuice-2133488109408886803',
  kind: 'tweet',
  author: 'FinancialJuice',
  handle: '@financialjuice',
  avatar: 'https://pbs.twimg.com/profile_images/1488180719927103488/86tGu27D_normal.png',
  text: 'NEW ZEALAND ANNUAL TRADE BAL. ACTUAL -7.52B (FORECAST -, PREVIOUS -7.52B) $MACRO',
  url: 'https://x.com/financialjuice/status/2133488109408886803?a=w1KfJa8mJcgUuHlWZ7Q&s=08',
  time: Date.parse('2026-12-17T09:02:58.000Z'),
  tags: ['MACRO', 'FX'],
  isBreaking: false,
  isGoldRelevant: true,
  isPinned: true,
  isNew: false,
};

async function fetchJson<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function mergePosts(existing: LiveFeedPost[], incoming: LiveFeedPost[], max = 65): LiveFeedPost[] {
  if (!incoming.length) return existing;
  const byId = new Map<string, LiveFeedPost>();
  const seenFingerprints = new Set<string>();

  const combined = [...incoming, ...existing];
  combined.sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || b.time - a.time);

  const out: LiveFeedPost[] = [];
  for (const p of combined) {
    if (byId.has(p.id)) continue;
    const fp = `${p.handle.toLowerCase()}|${p.text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48)}`;
    if (seenFingerprints.has(fp)) continue;
    byId.set(p.id, p);
    seenFingerprints.add(fp);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

function playSoftPing() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // ignore autoplay restriction
  }
}

export interface UseLiveTweetsResult {
  posts: LiveFeedPost[];
  wsConnected: boolean;
  isLoading: boolean;
  unreadCount: number;
  soundEnabled: boolean;
  lastUpdatedAt: number | null;
  toggleSound: () => void;
  markAllRead: () => void;
  refreshNow: () => Promise<void>;
}

export function useLiveTweets(params: {
  isLive: boolean;
  isExpanded: boolean;
  onLog: (level: DiagnosticEntry['level'], source: string, message: string) => void;
}): UseLiveTweetsResult {
  const { isLive, isExpanded, onLog } = params;

  const [posts, setPosts] = useState<LiveFeedPost[]>([REQUESTED_FINANCIALJUICE_POST]);
  const [wsConnected, setWsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  const isLiveRef = useRef(isLive);
  const isExpandedRef = useRef(isExpanded);
  const soundRef = useRef(soundEnabled);
  const onLogRef = useRef(onLog);
  const loggedWsRef = useRef(false);
  const wsOpenRef = useRef(false);
  const treeRestInFlightRef = useRef(false);

  useEffect(() => {
    isLiveRef.current = isLive;
  }, [isLive]);
  useEffect(() => {
    isExpandedRef.current = isExpanded;
    if (isExpanded) setUnreadCount(0);
  }, [isExpanded]);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    onLogRef.current = onLog;
  }, [onLog]);

  const fetchTreeRest = useCallback(async (limit = 320) => {
    // Prevent overlapping requests if a slow network misses the five-second poll window.
    if (treeRestInFlightRef.current) return 0;
    treeRestInFlightRef.current = true;
    try {
      const data = await fetchJson<TreeNewsItem[]>(
        `https://news.treeofalpha.com/api/news?limit=${limit}`,
        4500
      );
      if (!Array.isArray(data)) return 0;
      const parsed: LiveFeedPost[] = [];
      for (const item of data) {
        const p = parseTreeNewsItem(item, false);
        if (p) parsed.push(p);
      }
      if (parsed.length > 0) {
        setPosts((prev) => mergePosts(prev, parsed));
        setLastUpdatedAt(Date.now());
      }
      return parsed.length;
    } finally {
      treeRestInFlightRef.current = false;
    }
  }, []);

  const fetchRssWires = useCallback(async () => {
    const results = await Promise.all(
      RSS_FEEDS.map((feed) =>
        fetchJson<Rss2JsonResponse>(
          `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.url)}`,
          4500
        )
      )
    );
    const parsed: LiveFeedPost[] = [];
    results.forEach((res, idx) => {
      if (!res || res.status !== 'ok' || !Array.isArray(res.items)) return;
      const meta = RSS_FEEDS[idx];
      for (const item of res.items) {
        if (!item.title) continue;
        const text = decodeHtmlEntities(item.title).trim();
        if (!hasEnoughReadableText(text)) continue;
        const time = parseRssPubDate(item.pubDate);
        const tags = classifyTags(text, false);
        if (!tags.length) tags.push(meta.defaultTag);
        const isGoldRelevant =
          tags.includes('GOLD') ||
          tags.includes('MACRO') ||
          tags.includes('OIL') ||
          tags.includes('FX') ||
          meta.defaultTag === 'GOLD';
        parsed.push({
          id: `rss-${idx}-${item.guid || item.link || text.slice(0, 32)}`,
          kind: 'wire',
          author: meta.author,
          handle: meta.handle,
          text,
          url: sanitizeUrl(item.link),
          time,
          tags: tags.slice(0, 3),
          isBreaking: /breaking|surge|plunge|hike|cut|attack|strike|emergency|alert/i.test(text),
          isGoldRelevant,
          isNew: false,
        });
      }
    });
    if (parsed.length > 0) {
      setPosts((prev) => mergePosts(prev, parsed));
      setLastUpdatedAt(Date.now());
    }
    return parsed.length;
  }, []);

  const refreshNow = useCallback(async () => {
    setIsLoading(true);
    try {
      await Promise.all([fetchTreeRest(320), fetchRssWires()]);
    } finally {
      setIsLoading(false);
    }
  }, [fetchTreeRest, fetchRssWires]);

  // Initial parallel bootstrap
  useEffect(() => {
    void refreshNow();
  }, [refreshNow]);

  // Real-time Tree News WebSocket (0ms push for breaking X tweets & headlines!)
  useEffect(() => {
    if (!isLive) {
      setWsConnected(false);
      wsOpenRef.current = false;
      return;
    }
    if (typeof WebSocket === 'undefined') return;

    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempts = 0;

    const connect = () => {
      if (closed || !isLiveRef.current || attempts >= 4) return;
      attempts += 1;
      try {
        ws = new WebSocket('wss://news.treeofalpha.com/ws');
      } catch {
        return;
      }

      ws.onopen = () => {
        if (closed) return;
        attempts = 0;
        wsOpenRef.current = true;
        setWsConnected(true);
        if (!loggedWsRef.current) {
          loggedWsRef.current = true;
          onLogRef.current('ok', 'LIVE TWEETS', 'Connected to real-time X & breaking wire WebSocket.');
        }
      };

      ws.onmessage = (event) => {
        if (!isLiveRef.current) return;
        try {
          const raw = JSON.parse(String(event.data)) as TreeNewsItem | TreeNewsItem[];
          const list = Array.isArray(raw) ? raw : [raw];
          const fresh: LiveFeedPost[] = [];
          for (const item of list) {
            const p = parseTreeNewsItem(item, true);
            if (p) fresh.push(p);
          }
          if (fresh.length > 0) {
            setPosts((prev) => mergePosts(prev, fresh));
            setLastUpdatedAt(Date.now());
            if (!isExpandedRef.current) {
              setUnreadCount((c) => Math.min(99, c + fresh.length));
            }
            if (soundRef.current && fresh.some((p) => p.isGoldRelevant || p.isBreaking)) {
              playSoftPing();
            }
            // Clear `isNew` highlight cleanly after 6 seconds
            const freshIds = new Set(fresh.map((f) => f.id));
            window.setTimeout(() => {
              setPosts((prev) =>
                prev.map((p) => (freshIds.has(p.id) && p.isNew ? { ...p, isNew: false } : p))
              );
            }, 6000);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        wsOpenRef.current = false;
        setWsConnected(false);
        if (!closed && isLiveRef.current && attempts < 4) {
          reconnectTimer = window.setTimeout(connect, attempts * 1500);
        }
      };
    };

    connect();

    // REST safety refresh every 5s even when WS is open; WebSocket still pushes in 0ms.
    const treePoll = window.setInterval(() => {
      if (document.visibilityState === 'visible' && isLiveRef.current) {
        void fetchTreeRest(120);
      }
    }, 5000);

    const rssPoll = window.setInterval(() => {
      if (document.visibilityState === 'visible' && isLiveRef.current) {
        void fetchRssWires();
      }
    }, 60000);

    return () => {
      closed = true;
      wsOpenRef.current = false;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      window.clearInterval(treePoll);
      window.clearInterval(rssPoll);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [isLive, fetchTreeRest, fetchRssWires]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) playSoftPing();
      return next;
    });
  }, []);

  const markAllRead = useCallback(() => {
    setUnreadCount(0);
  }, []);

  return {
    posts,
    wsConnected,
    isLoading,
    unreadCount,
    soundEnabled,
    lastUpdatedAt,
    toggleSound,
    markAllRead,
    refreshNow,
  };
}
