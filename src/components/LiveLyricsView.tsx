import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  Loader2,
  LocateFixed,
  Mic2,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  SkipBack,
  SkipForward,
  Type,
} from 'lucide-react';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

export interface ParsedLyricLine {
  timeSec: number;
  text: string;
}

interface LyricsPayload {
  instrumental: boolean;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

type LyricTextScale = 'sm' | 'md' | 'lg';

const SCALE_STORAGE_KEY = 'aykloo_lyrics_scale_v1';
const lyricsCache = new Map<string, LyricsPayload>();

function getCacheKey(title: string, artist: string): string {
  return `${title.trim().toLowerCase()}::${artist.trim().toLowerCase()}`;
}

export function parseLrc(lrc: string): { lines: ParsedLyricLine[]; offsetSec: number } {
  const rows: ParsedLyricLine[] = [];
  let offsetSec = 0;
  const rawLines = lrc.split('\n');
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const offsetRegex = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const offsetMatch = trimmed.match(offsetRegex);
    if (offsetMatch) {
      offsetSec = parseInt(offsetMatch[1], 10) / 1000;
      continue;
    }

    const matches = Array.from(trimmed.matchAll(tagRegex));
    const text = trimmed.replace(tagRegex, '').trim();
    if (!matches.length || !text) continue;

    for (const m of matches) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const fracRaw = m[3] || '0';
      const frac = parseInt(fracRaw.padEnd(3, '0').slice(0, 3), 10) / 1000;
      rows.push({ timeSec: Math.max(0, mins * 60 + secs + frac), text });
    }
  }

  rows.sort((a, b) => a.timeSec - b.timeSec);
  return { lines: rows, offsetSec };
}

function InterludeDots({ active, progress }: { active: boolean; progress: number }) {
  return (
    <div
      className="flex items-center gap-2 py-2.5 px-2 select-none"
      aria-label="Instrumental break"
    >
      {[0, 1, 2].map((dotIdx) => {
        const threshold = (dotIdx + 1) / 3;
        const lit = progress >= threshold - 0.25;
        return (
          <span
            key={dotIdx}
            className="block w-2.5 h-2.5 rounded-full transition-all duration-300"
            style={{
              backgroundColor: '#FFFFFF',
              opacity: lit ? 0.95 : 0.25,
              transform: active && lit ? 'scale(1.12)' : 'scale(0.92)',
              animation: active
                ? `auris-eq 1.4s ease-in-out ${dotIdx * 0.2}s infinite`
                : undefined,
            }}
          />
        );
      })}
    </div>
  );
}

interface LiveLyricsViewProps {
  track: Track;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isBuffering: boolean;
  singMode: boolean;
  variant: 'fullscreen' | 'compact';
  onSeek: (seconds: number) => void;
  onTogglePlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleSingMode: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function LiveLyricsView({
  track,
  currentTime,
  duration,
  isPlaying,
  isBuffering,
  singMode,
  variant,
  onSeek,
  onTogglePlayPause,
  onPrev,
  onNext,
  onToggleSingMode,
  onClose,
  onNotify,
}: LiveLyricsViewProps) {
  const isCompact = variant === 'compact';

  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [payload, setPayload] = useState<LyricsPayload | null>(() => {
    return lyricsCache.get(getCacheKey(track.title, track.artist)) || null;
  });

  const [textScale, setTextScale] = useState<LyricTextScale>(() => {
    try {
      const saved = localStorage.getItem(SCALE_STORAGE_KEY);
      if (saved === 'sm' || saved === 'md' || saved === 'lg') return saved;
    } catch {
      // ignore storage error
    }
    return 'md';
  });

  const [timingOpen, setTimingOpen] = useState(false);
  const [userOffsetSec, setUserOffsetSec] = useState(0);
  const [copied, setCopied] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [highlightedPlainIdx, setHighlightedPlainIdx] = useState<number | null>(null);
  const [displayTime, setDisplayTime] = useState(currentTime);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const isProgrammaticScrollRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const syncAnchorRef = useRef<{ mediaTime: number; perfMs: number }>({
    mediaTime: currentTime,
    perfMs: typeof performance !== 'undefined' ? performance.now() : 0,
  });

  // Reset per-track interactive state when track changes
  useEffect(() => {
    setUserOffsetSec(0);
    setAutoScroll(true);
    setHighlightedPlainIdx(null);
    setTimingOpen(false);
    setCopied(false);
    lineRefs.current = [];
  }, [track.id]);

  // Load lyrics with client-side cache + manual retry support
  const fetchLyrics = useCallback(
    async (forceRefresh = false) => {
      const key = getCacheKey(track.title, track.artist);
      if (!forceRefresh && lyricsCache.has(key)) {
        setPayload(lyricsCache.get(key) || null);
        setFetchError(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      setFetchError(false);
      if (forceRefresh) {
        lyricsCache.delete(key);
      }

      try {
        const resp = await fetch(
          `/api/lyrics?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`
        );
        if (!resp.ok) throw new Error('Lyrics request failed');
        const data = (await resp.json()) as Partial<LyricsPayload>;
        const normalized: LyricsPayload = {
          instrumental: Boolean(data.instrumental),
          syncedLyrics: data.syncedLyrics || null,
          plainLyrics: data.plainLyrics || null,
        };
        lyricsCache.set(key, normalized);
        setPayload(normalized);
      } catch {
        setFetchError(true);
        setPayload(null);
      } finally {
        setLoading(false);
      }
    },
    [track.title, track.artist]
  );

  useEffect(() => {
    fetchLyrics(false);
  }, [fetchLyrics]);

  // Keep smooth sub-second visual clock anchored to real HTMLAudioElement time
  useEffect(() => {
    syncAnchorRef.current = {
      mediaTime: currentTime,
      perfMs: performance.now(),
    };
    setDisplayTime(currentTime);
  }, [currentTime]);

  useEffect(() => {
    if (!isPlaying || isBuffering) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.classList.contains('reduced-motion'));
    if (prefersReduced) return;

    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = (now - syncAnchorRef.current.perfMs) / 1000;
      const estimated = syncAnchorRef.current.mediaTime + Math.min(elapsed, 0.45);
      setDisplayTime(duration > 0 ? Math.min(duration, estimated) : estimated);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isBuffering, duration]);

  const parsed = useMemo(
    () => (payload?.syncedLyrics ? parseLrc(payload.syncedLyrics) : { lines: [], offsetSec: 0 }),
    [payload?.syncedLyrics]
  );

  const plainLines = useMemo(() => {
    if (!payload?.plainLyrics) return [];
    return payload.plainLyrics.split('\n');
  }, [payload?.plainLyrics]);

  const effectiveTime = Math.max(0, displayTime + parsed.offsetSec + userOffsetSec);

  const activeLyricIdx = useMemo(() => {
    const lines = parsed.lines;
    if (lines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].timeSec <= effectiveTime + 0.18) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [parsed.lines, effectiveTime]);

  const activeLineProgress = useMemo(() => {
    const lines = parsed.lines;
    if (activeLyricIdx < 0 || activeLyricIdx >= lines.length) return 0;
    const lineStart = lines[activeLyricIdx].timeSec;
    const nextStart =
      activeLyricIdx + 1 < lines.length
        ? lines[activeLyricIdx + 1].timeSec
        : Math.max(duration || lineStart + 4, lineStart + 2.5);
    const span = Math.max(0.6, Math.min(12, nextStart - lineStart));
    return Math.max(0, Math.min(1, (effectiveTime - lineStart) / span));
  }, [parsed.lines, activeLyricIdx, effectiveTime, duration]);

  // Determine intro or mid-song instrumental break indicator
  const introBreak = useMemo(() => {
    if (parsed.lines.length === 0) return null;
    const firstTime = parsed.lines[0].timeSec;
    if (firstTime >= 4.5 && effectiveTime < firstTime) {
      return {
        progress: Math.max(0, Math.min(1, effectiveTime / firstTime)),
      };
    }
    return null;
  }, [parsed.lines, effectiveTime]);

  const midBreakAfterIdx = useMemo(() => {
    const lines = parsed.lines;
    if (activeLyricIdx < 0 || activeLyricIdx >= lines.length - 1) return null;
    const cur = lines[activeLyricIdx];
    const next = lines[activeLyricIdx + 1];
    const gap = next.timeSec - cur.timeSec;
    if (gap >= 6.5 && effectiveTime >= cur.timeSec + 3.2 && effectiveTime < next.timeSec) {
      return {
        index: activeLyricIdx,
        progress: Math.max(
          0,
          Math.min(1, (effectiveTime - (cur.timeSec + 3.2)) / (gap - 3.2))
        ),
      };
    }
    return null;
  }, [parsed.lines, activeLyricIdx, effectiveTime]);

  // Center the active lyric inside its own scroll container (never scrolling ancestors)
  const scrollToActiveLine = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      const container = scrollRef.current;
      if (!container) return;

      const targetEl = activeLyricIdx >= 0 ? lineRefs.current[activeLyricIdx] : null;
      if (!targetEl) {
        if (activeLyricIdx === -1) {
          isProgrammaticScrollRef.current = true;
          container.scrollTo({ top: 0, behavior });
          window.setTimeout(() => {
            isProgrammaticScrollRef.current = false;
          }, 420);
        }
        return;
      }

      const containerHeight = container.clientHeight;
      const anchorRatio = isCompact ? 0.36 : 0.34;
      const nextTop = Math.max(
        0,
        targetEl.offsetTop - containerHeight * anchorRatio + targetEl.clientHeight / 2
      );

      isProgrammaticScrollRef.current = true;
      container.scrollTo({ top: nextTop, behavior });
      window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 480);
    },
    [activeLyricIdx, isCompact]
  );

  useEffect(() => {
    if (!autoScroll || parsed.lines.length === 0) return;
    scrollToActiveLine('smooth');
  }, [activeLyricIdx, autoScroll, parsed.lines.length, scrollToActiveLine]);

  // Clean up resume timer
  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const handleUserScrollIntent = useCallback(() => {
    if (isProgrammaticScrollRef.current || parsed.lines.length === 0) return;
    setAutoScroll(false);
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      setAutoScroll(true);
    }, 6000);
  }, [parsed.lines.length]);

  const handleResync = useCallback(() => {
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    setAutoScroll(true);
    scrollToActiveLine('smooth');
  }, [scrollToActiveLine]);

  const handleLineSeek = useCallback(
    (lineTimeSec: number) => {
      const targetSec = Math.max(0, lineTimeSec - parsed.offsetSec - userOffsetSec);
      onSeek(targetSec);
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
      setAutoScroll(true);
    },
    [onSeek, parsed.offsetSec, userOffsetSec]
  );

  const cycleTextScale = useCallback(() => {
    setTextScale((prev) => {
      const next: LyricTextScale = prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm';
      try {
        localStorage.setItem(SCALE_STORAGE_KEY, next);
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  const handleCopyLyrics = useCallback(async () => {
    const text =
      parsed.lines.length > 0
        ? parsed.lines.map((l) => l.text).join('\n')
        : payload?.plainLyrics || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify('Lyrics copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Could not copy lyrics');
    }
  }, [parsed.lines, payload?.plainLyrics, onNotify]);

  const adjustOffset = useCallback((delta: number) => {
    setUserOffsetSec((prev) => Math.max(-10, Math.min(10, Math.round((prev + delta) * 10) / 10)));
  }, []);

  // Typography scale map
  const activeSizeClass = isCompact
    ? textScale === 'sm'
      ? 'text-[17px] leading-[1.35]'
      : textScale === 'lg'
        ? 'text-[23px] leading-[1.28]'
        : 'text-[20px] leading-[1.3]'
    : textScale === 'sm'
      ? 'text-[22px] sm:text-[26px] leading-[1.34]'
      : textScale === 'lg'
        ? 'text-[30px] sm:text-[38px] leading-[1.22]'
        : 'text-[26px] sm:text-[32px] leading-[1.26]';

  const inactiveSizeClass = isCompact
    ? textScale === 'sm'
      ? 'text-[15px] leading-[1.38]'
      : textScale === 'lg'
        ? 'text-[20px] leading-[1.32]'
        : 'text-[17px] leading-[1.34]'
    : textScale === 'sm'
      ? 'text-[20px] sm:text-[23px] leading-[1.36]'
      : textScale === 'lg'
        ? 'text-[27px] sm:text-[33px] leading-[1.26]'
        : 'text-[23px] sm:text-[28px] leading-[1.3]';

  const progressPct = duration > 0 ? Math.min(100, (displayTime / duration) * 100) : 0;
  const hasAnyLyrics = parsed.lines.length > 0 || plainLines.some((l) => l.trim().length > 0);
  const effectiveOffsetLabel =
    userOffsetSec === 0 ? '0.0s' : `${userOffsetSec > 0 ? '+' : ''}${userOffsetSec.toFixed(1)}s`;

  const maskGradient = isCompact
    ? 'linear-gradient(to bottom, transparent 0%, #000 12%, #000 84%, transparent 100%)'
    : 'linear-gradient(to bottom, transparent 0%, #000 14%, #000 82%, transparent 100%)';

  return (
    <div
      className={`relative flex flex-col w-full h-full overflow-hidden text-white ${
        isCompact ? 'min-h-0' : ''
      }`}
    >
      {/* Top Track & Utility Bar */}
      <div
        className={`flex items-center justify-between gap-2 shrink-0 ${
          isCompact
            ? 'px-0.5 pb-2 pt-0.5'
            : 'w-full max-w-3xl mx-auto px-5 sm:px-8 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-6 pb-2.5'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {!isCompact && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to player"
              className="w-10 h-10 rounded-xl overflow-hidden shrink-0 ring-1 ring-white/15 hover:opacity-90 transition-opacity"
            >
              <ArtworkImage
                src={track.artworkUrl}
                alt={track.title}
                className="w-full h-full object-cover"
              />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div
              className={`font-display font-bold text-white truncate ${
                isCompact ? 'text-xs' : 'text-[15px] sm:text-base'
              }`}
            >
              {track.title}
            </div>
            <div
              className={`flex items-center gap-1.5 text-white/60 truncate ${
                isCompact ? 'text-[11px]' : 'text-xs'
              }`}
            >
              <span className="truncate">{track.artist}</span>
              {parsed.lines.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0 tabular-nums">
                    {userOffsetSec !== 0 ? `Synced (${effectiveOffsetLabel})` : 'Live Lyrics'}
                  </span>
                </>
              )}
              {parsed.lines.length === 0 && plainLines.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0">Plain Lyrics</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {parsed.lines.length > 0 && (
            <button
              type="button"
              onClick={() => setTimingOpen((v) => !v)}
              aria-label="Adjust lyric sync timing"
              title="Adjust lyric timing"
              className={`rounded-full flex items-center justify-center transition-colors ${
                isCompact ? 'w-7 h-7' : 'w-9 h-9'
              } ${
                timingOpen || userOffsetSec !== 0
                  ? 'bg-white/20 text-white'
                  : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
            >
              <Clock className={isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            </button>
          )}

          {hasAnyLyrics && (
            <>
              <button
                type="button"
                onClick={cycleTextScale}
                aria-label={`Change lyric text size (current: ${textScale})`}
                title={`Text size: ${textScale.toUpperCase()}`}
                className={`rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors ${
                  isCompact ? 'w-7 h-7' : 'w-9 h-9'
                }`}
              >
                <Type className={isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              </button>

              <button
                type="button"
                onClick={handleCopyLyrics}
                aria-label="Copy lyrics"
                title="Copy lyrics"
                className={`rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors ${
                  isCompact ? 'w-7 h-7' : 'w-9 h-9'
                }`}
              >
                {copied ? (
                  <Check className={isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                ) : (
                  <Copy className={isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                )}
              </button>
            </>
          )}

          {!isCompact && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close lyrics"
              title="Back to player"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors ml-0.5"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Timing Nudge Row */}
      {timingOpen && parsed.lines.length > 0 && (
        <div
          className={`flex items-center justify-between gap-2 shrink-0 ${
            isCompact
              ? 'px-1 py-1.5 text-[11px] border-b border-white/10'
              : 'w-[calc(100%-2.5rem)] sm:w-[calc(100%-4rem)] max-w-3xl mx-auto px-3.5 py-2 mb-1 rounded-xl bg-white/[0.08] border border-white/10 text-xs'
          }`}
        >
          <span className="text-white/75 whitespace-nowrap">Lyric offset</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => adjustOffset(-0.5)}
              aria-label="Delay lyrics by 0.5 seconds"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setUserOffsetSec(0)}
              title="Reset offset"
              className="min-w-[46px] px-2 py-1 rounded-lg hover:bg-white/10 font-mono-tabular font-semibold text-white text-center whitespace-nowrap"
            >
              {effectiveOffsetLabel}
            </button>
            <button
              type="button"
              onClick={() => adjustOffset(0.5)}
              aria-label="Advance lyrics by 0.5 seconds"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Masked Live Scrolling Lyrics Viewport */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollRef}
          onWheel={handleUserScrollIntent}
          onTouchMove={handleUserScrollIntent}
          onPointerDown={() => {
            if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
          }}
          className={`h-full overflow-y-auto overscroll-contain ${
            isCompact ? 'px-1 py-[92px]' : 'px-5 sm:px-8 py-[24vh] sm:py-[22vh]'
          }`}
          style={{
            maskImage: maskGradient,
            WebkitMaskImage: maskGradient,
            scrollbarWidth: 'none',
          }}
        >
          <div className={isCompact ? 'w-full' : 'w-full max-w-3xl mx-auto'}>
          {loading ? (
            <div className="h-full min-h-[160px] flex flex-col items-center justify-center gap-3 text-white/65">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm font-medium">Loading live lyrics...</span>
            </div>
          ) : fetchError ? (
            <div className="h-full min-h-[160px] flex flex-col items-center justify-center gap-3 text-center px-6">
              <Music2 className="w-8 h-8 text-white/35" />
              <p className="text-sm text-white/70">Could not load lyrics right now.</p>
              <button
                type="button"
                onClick={() => fetchLyrics(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Try again
              </button>
            </div>
          ) : payload?.instrumental ? (
            <div className="h-full min-h-[160px] flex flex-col items-center justify-center gap-3 text-center px-6">
              <InterludeDots active={isPlaying} progress={0.65} />
              <p className="font-display text-lg font-semibold text-white/85">Instrumental Track</p>
              <p className="text-xs text-white/55">Enjoy the music without vocals.</p>
            </div>
          ) : parsed.lines.length > 0 ? (
            <div className={isCompact ? 'space-y-3' : 'space-y-5 sm:space-y-6'}>
              {introBreak && (
                <div className="pb-1">
                  <InterludeDots active={isPlaying} progress={introBreak.progress} />
                </div>
              )}

              {parsed.lines.map((line, i) => {
                const isActive = i === activeLyricIdx;
                const dist = activeLyricIdx === -1 ? i : Math.abs(i - activeLyricIdx);
                const isPast = activeLyricIdx >= 0 && i < activeLyricIdx;

                let baseOpacity = 1;
                if (!isActive) {
                  if (!autoScroll) {
                    baseOpacity = isPast ? 0.56 : 0.72;
                  } else if (dist === 1) {
                    baseOpacity = isPast ? 0.4 : 0.62;
                  } else if (dist === 2) {
                    baseOpacity = isPast ? 0.28 : 0.44;
                  } else {
                    baseOpacity = 0.24;
                  }
                }

                const blurPx =
                  !isActive && autoScroll && dist >= 3 ? (isCompact ? 0.4 : 0.9) : 0;

                const sweepPct = Math.round(activeLineProgress * 1000) / 10;

                return (
                  <div key={`${line.timeSec}-${i}`}>
                    <button
                      ref={(el) => {
                        lineRefs.current[i] = el;
                      }}
                      type="button"
                      data-playing={isPlaying ? 'true' : 'false'}
                      onClick={() => handleLineSeek(line.timeSec)}
                      className={`group relative w-full text-left font-display font-bold tracking-[-0.015em] rounded-xl pl-0.5 transition-[opacity,filter,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 origin-left ${
                        isCompact ? 'py-0.5 pr-11' : 'py-1 pr-14'
                      } ${isActive ? `${activeSizeClass} auris-lyric-active-pulse` : `${inactiveSizeClass} hover:!opacity-90`}`}
                      style={{
                        opacity: baseOpacity,
                        filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
                      }}
                    >
                      {isActive ? (
                        <span
                          data-playing={isPlaying ? 'true' : 'false'}
                          className="block pb-0.5 auris-lyric-active-glow"
                          style={{
                            backgroundImage: `linear-gradient(90deg, #FFFFFF 0%, #FFFFFF ${sweepPct}%, rgba(255,255,255,0.52) ${Math.min(100, sweepPct + 16)}%)`,
                            WebkitBackgroundClip: 'text',
                            backgroundClip: 'text',
                            WebkitTextFillColor: 'transparent',
                          }}
                        >
                          {line.text}
                        </span>
                      ) : (
                        <span className="block text-white group-hover:text-white transition-colors">
                          {line.text}
                        </span>
                      )}

                      <span
                        className={`pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 font-mono-tabular font-medium text-white/55 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity ${
                          isCompact ? 'text-[10px]' : 'text-xs'
                        }`}
                      >
                        {formatDuration(line.timeSec)}
                      </span>
                    </button>

                    {midBreakAfterIdx && midBreakAfterIdx.index === i && (
                      <div className={isCompact ? 'pt-2' : 'pt-4'}>
                        <InterludeDots active={isPlaying} progress={midBreakAfterIdx.progress} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : plainLines.some((l) => l.trim().length > 0) ? (
            <div className={isCompact ? 'space-y-2.5' : 'space-y-4'}>
              {plainLines.map((raw, i) => {
                const text = raw.trim();
                if (!text) {
                  return <div key={`gap-${i}`} className={isCompact ? 'h-2' : 'h-3'} aria-hidden="true" />;
                }
                const selected = highlightedPlainIdx === i;
                return (
                  <button
                    key={`plain-${i}`}
                    type="button"
                    onClick={() => setHighlightedPlainIdx(selected ? null : i)}
                    className={`block w-full text-left font-display font-bold tracking-[-0.01em] transition-all duration-200 ${
                      selected
                        ? `${activeSizeClass} text-white opacity-100`
                        : `${inactiveSizeClass} text-white/80 hover:text-white hover:opacity-100`
                    }`}
                  >
                    {text}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="h-full min-h-[160px] flex flex-col items-center justify-center gap-3 text-center px-6">
              <Music2 className="w-8 h-8 text-white/35" />
              <p className="font-display text-base font-semibold text-white/80">
                No lyrics found
              </p>
              <p className="text-xs text-white/55 max-w-[260px]">
                Synced lyrics aren&apos;t available for this track yet.
              </p>
              <button
                type="button"
                onClick={() => fetchLyrics(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry lookup
              </button>
            </div>
          )}
          </div>
        </div>

        {/* Floating Re-Sync Button when user scrolls manually */}
        {!autoScroll && parsed.lines.length > 0 && (
          <div className="absolute bottom-3 right-4 sm:right-8 z-10">
            <button
              type="button"
              onClick={handleResync}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-zinc-950 text-xs font-semibold shadow-[0_10px_28px_rgba(0,0,0,0.45)] hover:scale-105 active:scale-95 transition-transform whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Sync
            </button>
          </div>
        )}
      </div>

      {/* Bottom Interactive Playback Controls (Fullscreen / Vertical Overlay) */}
      {!isCompact && (
        <div className="shrink-0 w-full bg-gradient-to-t from-black/55 via-black/25 to-transparent">
          <div className="w-full max-w-3xl mx-auto px-5 sm:px-8 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-2.5">
          {/* Sleek Seek Scrubber */}
          <div className="space-y-1">
            <div className="relative flex items-center h-4 group">
              <div className="w-full h-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-all duration-100"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.25}
                value={Math.min(displayTime, duration || 1)}
                onChange={(e) => {
                  onSeek(Number(e.target.value));
                  setAutoScroll(true);
                }}
                aria-label="Seek audio position"
                className="auris-slider absolute inset-0 w-full h-full opacity-0 group-hover:opacity-100 focus:opacity-100"
                style={{ color: '#FFFFFF' }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-white/60">
              <span>{formatDuration(displayTime)}</span>
              <span>-{formatDuration(Math.max(0, duration - displayTime))}</span>
            </div>
          </div>

          {/* Transport + Sing Mode Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onToggleSingMode();
                onNotify(singMode ? 'Sing Mode off' : 'Sing Mode enabled (vocals lowered)');
              }}
              aria-label="Toggle Sing Mode"
              aria-pressed={singMode}
              title="Sing Mode (lower lead vocals)"
              className={`h-11 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                singMode
                  ? 'bg-white text-zinc-950'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Mic2 className="w-4 h-4" />
              <span className="hidden sm:inline">Sing</span>
            </button>

            <div className="flex items-center justify-center gap-5 sm:gap-7">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="w-11 h-11 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 active:scale-90 transition-transform"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-14 h-14 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-xl hover:scale-105 active:scale-95 transition-transform"
              >
                {isBuffering ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="w-11 h-11 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 active:scale-90 transition-transform"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Back to player controls"
              className="h-11 px-3 rounded-full text-xs font-semibold text-white/75 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              Player
            </button>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
