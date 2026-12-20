import { memo, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Landmark,
  Loader2,
  Newspaper,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { LiveFeedPost, TweetTag } from '../types/desk';

export type TweetsDockMode = 'minimized' | 'compact' | 'expanded';
type FeedFilter = 'ALL' | 'TWEETS' | 'GOLD';

interface LiveTweetsWidgetProps {
  posts: LiveFeedPost[];
  mode: TweetsDockMode;
  onChangeMode: (mode: TweetsDockMode) => void;
  wsConnected: boolean;
  isLive: boolean;
  isLoading: boolean;
  unreadCount: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRefresh: () => Promise<void>;
}

function XLogo({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function formatAge(tsMs: number, nowMs: number): string {
  const sec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (sec < 5) return 'now';
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}

function tagClass(tag: TweetTag): string {
  switch (tag) {
    case 'GOLD':
      return 'border-gold-500/45 bg-gold-500/15 text-gold-400';
    case 'VIP':
      return 'border-rose-500/45 bg-rose-500/15 text-rose-300';
    case 'OIL':
      return 'border-amber-500/40 bg-amber-500/12 text-amber-300';
    case 'MACRO':
      return 'border-sky-500/35 bg-sky-500/12 text-sky-300';
    case 'FX':
      return 'border-violet-500/35 bg-violet-500/12 text-violet-300';
    case 'BTC':
      return 'border-orange-500/35 bg-orange-500/12 text-orange-300';
  }
}

function PostAvatar({ post }: { post: LiveFeedPost }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (post.kind === 'tweet' && post.avatar && !imgFailed) {
    return (
      <img
        src={post.avatar}
        alt={post.author}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-7 w-7 shrink-0 rounded-full border border-obsidian-600 object-cover bg-obsidian-800"
      />
    );
  }

  if (post.kind === 'gov') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-sky-500/40 bg-sky-500/12 text-sky-300">
        <Landmark className="h-3.5 w-3.5" />
      </span>
    );
  }

  if (post.kind === 'wire') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold-500/35 bg-gold-500/10 text-gold-400">
        <Newspaper className="h-3.5 w-3.5" />
      </span>
    );
  }

  const initials = post.author
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'X';

  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-obsidian-600 bg-obsidian-800 font-mono text-[10px] font-bold text-[#CBD5E1]">
      {initials}
    </span>
  );
}

const TweetRow = memo(function TweetRow({
  post,
  nowMs,
  compact = false,
}: {
  post: LiveFeedPost;
  nowMs: number;
  compact?: boolean;
}) {
  const age = formatAge(post.time, nowMs);
  const content = (
    <div
      className={`group flex items-start gap-2.5 px-3 py-2.5 transition ${
        post.isNew
          ? 'bg-gold-500/[0.08] ring-1 ring-inset ring-gold-500/30'
          : 'hover:bg-obsidian-800/55'
      }`}
    >
      <PostAvatar post={post} />

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            {post.kind === 'tweet' && <XLogo className="h-2.5 w-2.5 shrink-0 text-[#EDF1F7]/85" />}
            <span className="truncate text-[11.5px] font-bold text-[#EDF1F7]">{post.author}</span>
            <span className="truncate font-mono text-[9.5px] text-[#6D7B91]">{post.handle}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1 font-mono tabular-nums text-[9.5px] text-[#6D7B91]">
            {post.isNew && (
              <span className="rounded bg-gold-500 px-1 py-px text-[8px] font-extrabold text-[#07090D]">
                NEW
              </span>
            )}
            {post.isPinned && (
              <span className="rounded border border-gold-500/35 bg-gold-500/10 px-1 py-px text-[8px] font-bold text-gold-300">
                PINNED
              </span>
            )}
            <span className={age === 'now' || age.endsWith('s') ? 'font-bold text-bull-400' : ''}>
              {age}
            </span>
            {post.url && !compact && (
              <ExternalLink className="h-2.5 w-2.5 text-[#5F6D82] opacity-0 transition group-hover:opacity-100" />
            )}
          </div>
        </div>

        <p
          className={`mt-1 whitespace-pre-line text-[11.5px] leading-[1.42] text-[#C6D1E0] ${
            compact ? 'line-clamp-2' : 'line-clamp-5'
          }`}
        >
          {post.text}
        </p>

        {!compact && post.tags.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {post.tags.map((t) => (
              <span
                key={t}
                className={`rounded border px-1.5 py-px font-mono text-[8.5px] font-bold tracking-wider ${tagClass(
                  t
                )}`}
              >
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (post.url && !compact) {
    return (
      <a
        href={post.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-gold-500/60"
      >
        {content}
      </a>
    );
  }
  return content;
});

export const LiveTweetsWidget = memo(function LiveTweetsWidget({
  posts,
  mode,
  onChangeMode,
  wsConnected,
  isLive,
  isLoading,
  unreadCount,
  soundEnabled,
  onToggleSound,
  onRefresh,
}: LiveTweetsWidgetProps) {
  const [filter, setFilter] = useState<FeedFilter>('ALL');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  // Refresh relative timestamps ("12s", "3m") smoothly every 5s when visible
  useEffect(() => {
    if (mode === 'minimized') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [mode, posts.length]);

  const tweetCount = useMemo(() => posts.filter((p) => p.kind === 'tweet').length, [posts]);
  const goldCount = useMemo(() => posts.filter((p) => p.isGoldRelevant).length, [posts]);
  const filtered = useMemo(() => {
    if (filter === 'TWEETS') return posts.filter((p) => p.kind === 'tweet');
    if (filter === 'GOLD') return posts.filter((p) => p.isGoldRelevant);
    return posts;
  }, [posts, filter]);

  // Latest tweet/post for compact ticker preview (prefers latest post across feed)
  const latestPost = posts[0] ?? null;

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  // --- MODE 1: MINIMIZED PILL (bottom-right corner) ---
  if (mode === 'minimized') {
    return (
      <div className="fixed right-3 bottom-3 z-40 sm:right-4 sm:bottom-4">
        <button
          type="button"
          onClick={() => onChangeMode('expanded')}
          className="animate-toast-in group inline-flex items-center gap-2 rounded-full border border-obsidian-600/95 bg-[#0A0E16]/95 px-3.5 py-2 text-xs font-bold text-[#EDF1F7] shadow-2xl shadow-black/70 backdrop-blur-xl transition hover:border-gold-500/55 hover:bg-[#101622]"
          title="Open Live Tweets & Market Wire"
        >
          <span className="relative flex h-2 w-2 items-center justify-center">
            {isLive && (
              <span className="animate-live-ping absolute inline-flex h-full w-full rounded-full bg-bull-400 opacity-80" />
            )}
            <span
              className={`relative h-2 w-2 rounded-full ${
                !isLive ? 'bg-amber-400' : wsConnected ? 'bg-bull-400' : 'bg-sky-400'
              }`}
            />
          </span>
          <XLogo className="h-3.5 w-3.5 text-[#EDF1F7]" />
          <span className="font-mono text-[11px] tracking-[0.06em]">LIVE TWEETS</span>
          {unreadCount > 0 ? (
            <span className="rounded-full bg-gold-500 px-1.5 py-px font-mono tabular-nums text-[9.5px] font-extrabold text-[#07090D]">
              +{unreadCount}
            </span>
          ) : (
            <span className="rounded-full bg-obsidian-800 px-1.5 py-px font-mono tabular-nums text-[9.5px] font-semibold text-[#9AA8BD]">
              {posts.length}
            </span>
          )}
          <ChevronUp className="h-3.5 w-3.5 text-[#7D8BA1] transition group-hover:text-gold-400" />
        </button>
      </div>
    );
  }

  // --- MODE 2: COMPACT RIGHT-CORNER LIVE CARD (default on desktop — sleek, doesn't block chart!) ---
  if (mode === 'compact') {
    return (
      <aside
        aria-label="Latest Live Tweet"
        className="animate-toast-in fixed right-3 bottom-3 z-40 w-[348px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-obsidian-600/90 bg-[#0A0E16]/94 shadow-2xl shadow-black/75 backdrop-blur-xl sm:right-4 sm:bottom-4"
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => onChangeMode('expanded')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onChangeMode('expanded');
            }
          }}
          className="flex cursor-pointer items-center justify-between gap-2 border-b border-obsidian-700/85 bg-obsidian-850/90 px-3 py-1.5 transition hover:bg-obsidian-800"
        >
          <div className="flex items-center gap-1.5">
            <span className="relative flex h-2 w-2">
              {isLive && (
                <span className="animate-live-ping absolute inset-0 rounded-full bg-bull-400 opacity-80" />
              )}
              <span
                className={`relative h-2 w-2 rounded-full ${
                  !isLive ? 'bg-amber-400' : wsConnected ? 'bg-bull-400' : 'bg-sky-400'
                }`}
              />
            </span>
            <XLogo className="h-3 w-3 text-[#EDF1F7]" />
            <span className="font-mono text-[10px] font-extrabold tracking-[0.08em] text-[#EDF1F7]">
              LIVE TWEETS
            </span>
            <span
              className={`rounded px-1 py-px font-mono text-[8.5px] font-bold ${
                !isLive
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-bull-500/12 text-bull-400'
              }`}
            >
              {wsConnected && isLive ? 'WS' : isLive ? 'LIVE' : 'PAUSED'}
            </span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-gold-500 px-1.5 py-px font-mono tabular-nums text-[8.5px] font-extrabold text-[#07090D]">
                +{unreadCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <span className="font-mono text-[9.5px] font-semibold text-gold-400">
              All ({posts.length})
            </span>
            <span className="rounded bg-obsidian-800 px-1 py-px font-mono text-[8px] font-bold text-[#8D9BB0]">
              5S
            </span>
            <ChevronUp className="h-3.5 w-3.5 text-[#8D9BB0]" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChangeMode('minimized');
              }}
              aria-label="Minimize live tweets"
              className="ml-0.5 rounded p-0.5 text-[#6D7B91] transition hover:bg-obsidian-700 hover:text-[#EDF1F7]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div
          onClick={() => onChangeMode('expanded')}
          className="cursor-pointer"
          title="Click to expand full live X & wire feed"
        >
          {latestPost ? (
            <TweetRow post={latestPost} nowMs={nowMs} compact />
          ) : isLoading ? (
            <div className="flex items-center justify-center gap-2 px-3 py-4 font-mono text-[10.5px] text-[#6D7B91]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-gold-400" />
              Connecting live X &amp; wire…
            </div>
          ) : (
            <div className="px-3 py-3 font-mono text-[10px] text-[#6D7B91]">
              No matching posts yet.
            </div>
          )}
        </div>
      </aside>
    );
  }

  // --- MODE 3: EXPANDED LIVE TWEETS & MARKET WIRE FEED ---
  const filterTabs: Array<{ key: FeedFilter; label: string; count: number }> = [
    { key: 'ALL', label: 'ALL', count: posts.length },
    { key: 'TWEETS', label: 'X / TWEETS', count: tweetCount },
    { key: 'GOLD', label: 'GOLD / MACRO', count: goldCount },
  ];

  return (
    <aside
      aria-label="Live Tweets and Market Wire"
      className="animate-toast-in fixed right-3 bottom-3 z-40 flex h-[500px] max-h-[72vh] w-[390px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-obsidian-600/95 bg-[#090D14]/97 shadow-2xl shadow-black/80 backdrop-blur-xl sm:right-4 sm:bottom-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-obsidian-700 bg-obsidian-850 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-obsidian-600 bg-[#07090D] text-[#EDF1F7]">
            <XLogo className="h-3.5 w-3.5" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-extrabold tracking-[0.07em] text-[#EDF1F7]">
                LIVE TWEETS &amp; WIRE
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-px font-mono text-[8.5px] font-bold ${
                  !isLive
                    ? 'bg-amber-500/15 text-amber-300'
                    : wsConnected
                      ? 'bg-bull-500/15 text-bull-400'
                      : 'bg-sky-500/15 text-sky-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    !isLive ? 'bg-amber-400' : wsConnected ? 'bg-bull-400' : 'bg-sky-400'
                  }`}
                />
                {!isLive ? 'PAUSED' : wsConnected ? 'WS LIVE' : 'LIVE'}
              </span>
            </div>
            <p className="font-mono text-[9px] text-[#65748A]">
              Real-time X push · 5s backup refresh · Investing / FXStreet
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute new tweet alert sound' : 'Enable subtle alert ping on breaking tweets'}
            aria-label={soundEnabled ? 'Mute tweet alerts' : 'Enable tweet alerts'}
            className={`rounded-md p-1.5 transition ${
              soundEnabled
                ? 'bg-gold-500/15 text-gold-400 hover:bg-gold-500/25'
                : 'text-[#6D7B91] hover:bg-obsidian-700 hover:text-[#EDF1F7]'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh live feed"
            aria-label="Refresh live feed"
            className="rounded-md p-1.5 text-[#7D8BA1] transition hover:bg-obsidian-700 hover:text-[#EDF1F7] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-gold-400' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('compact')}
            title="Compact preview"
            aria-label="Compact preview"
            className="rounded-md p-1.5 text-[#7D8BA1] transition hover:bg-obsidian-700 hover:text-[#EDF1F7]"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('minimized')}
            title="Minimize to corner pill"
            aria-label="Minimize to corner pill"
            className="rounded-md p-1.5 text-[#7D8BA1] transition hover:bg-obsidian-700 hover:text-[#EDF1F7]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Feed filters */}
      <div className="flex items-center gap-1 border-b border-obsidian-700/80 bg-[#070A10] px-2.5 py-1.5">
        {filterTabs.map((t) => {
          const active = filter === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              aria-pressed={active}
              className={`flex-1 rounded-md px-2 py-1 font-mono text-[9.5px] font-bold tracking-wider transition ${
                active
                  ? t.key === 'GOLD'
                    ? 'bg-gold-500 text-[#07090D]'
                    : 'bg-obsidian-700 text-[#EDF1F7] ring-1 ring-inset ring-obsidian-600'
                  : 'text-[#7D8BA1] hover:bg-obsidian-800 hover:text-[#CBD5E1]'
              }`}
            >
              {t.label} ({t.count})
            </button>
          );
        })}
      </div>

      {/* Feed List */}
      <div className="flex-1 divide-y divide-obsidian-700/65 overflow-y-auto">
        {isLoading && posts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-[#6D7B91]">
            <Loader2 className="h-5 w-5 animate-spin text-gold-400" />
            <span className="font-mono text-[11px]">Streaming latest tweets &amp; news…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 px-6 text-center text-[#6D7B91]">
            <span className="font-mono text-xs font-semibold text-[#9AA8BD]">
              No matching posts yet
            </span>
            <span className="text-[11px]">
              Listening live on WebSocket — new matching posts will appear instantly.
            </span>
          </div>
        ) : (
          filtered.map((post) => <TweetRow key={post.id} post={post} nowMs={nowMs} />)
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-obsidian-700/80 bg-[#070A10] px-3 py-1.5 font-mono text-[9px] text-[#5B687C]">
        <span>Click any post to open original source</span>
        <span className="text-[#7D8BA1]">{filtered.length} shown</span>
      </div>
    </aside>
  );
});
