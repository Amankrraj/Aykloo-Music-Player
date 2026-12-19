import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GripVertical,
  ListMusic,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { ArtworkImage } from './ArtworkImage';

interface MiniPlayerProps {
  onNotify?: (msg: string) => void;
  onRequireAuth?: () => void;
}

function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs <= 0) return '0:00';
  const total = Math.floor(secs);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const DRAWER_MAX_HEIGHT = 420;
const OPEN_SNAP_THRESHOLD = 90;
const CLOSE_SNAP_THRESHOLD = 85;
const ROW_HEIGHT_ESTIMATE = 58;

export function MiniPlayer({ onNotify }: MiniPlayerProps) {
  const {
    currentTrack,
    queue,
    currentIndex,
    playingFrom,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    playTrackAtIndex,
    reorderQueue,
    removeFromQueue,
    clearUpcomingQueue,
    setIsNowPlayingOpen,
  } = useAudioPlayer();

  // Queue drawer state & live vertical drag tracking
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerDragOffset, setDrawerDragOffset] = useState<number>(0); // px offset relative to target open/closed state
  const [isDraggingDrawer, setIsDraggingDrawer] = useState(false);

  // Scrubber state (horizontal drag = seek, vertical drag upward = open queue drawer)
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPreviewPct, setScrubPreviewPct] = useState<number | null>(null);
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    mode: 'pending' | 'scrub' | 'drawer';
    lastDy: number;
    source: 'scrubber' | 'handle' | 'drawerHeader';
  } | null>(null);

  // Pointer-based drag-to-reorder state for upcoming queue rows
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragTargetIdx, setDragTargetIdx] = useState<number | null>(null);
  const [rowDragDeltaY, setRowDragDeltaY] = useState<number>(0);
  const rowDragRef = useRef<{
    pointerId: number;
    startY: number;
    startQueueIdx: number;
    currentTargetQueueIdx: number;
  } | null>(null);

  // Capsule horizontal swipe-to-skip state
  const [swipeX, setSwipeX] = useState(0);
  const [isSwipingCard, setIsSwipingCard] = useState(false);
  const suppressClickRef = useRef(false);
  const cardSwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    locked: 'pending' | 'horizontal' | 'ignored';
    lastDx: number;
  } | null>(null);

  const upcomingItems = useMemo(() => {
    if (currentIndex < 0) return [];
    return queue.slice(currentIndex + 1).map((track, offset) => ({
      track,
      queueIndex: currentIndex + 1 + offset,
    }));
  }, [queue, currentIndex]);

  const progressPct = useMemo(() => {
    if (isScrubbing && scrubPreviewPct !== null) return scrubPreviewPct;
    return duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  }, [isScrubbing, scrubPreviewPct, duration, currentTime]);

  const previewSeconds = useMemo(() => {
    if (scrubPreviewPct === null || duration <= 0) return currentTime;
    return (scrubPreviewPct / 100) * duration;
  }, [scrubPreviewPct, duration, currentTime]);

  // Close drawer cleanly with Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setDrawerDragOffset(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const calcPctFromClientX = useCallback((clientX: number) => {
    const el = scrubberRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
  }, []);

  // Scrubber & top-handle gesture handlers (axis-locked horizontal scrub vs. vertical drawer pull)
  const beginGesture = (
    e: React.PointerEvent<HTMLElement>,
    source: 'scrubber' | 'handle' | 'drawerHeader'
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      mode: source === 'scrubber' ? 'pending' : 'drawer',
      lastDy: 0,
      source,
    };

    if (source === 'scrubber') {
      const pct = calcPctFromClientX(e.clientX);
      setScrubPreviewPct(pct);
    } else {
      setIsDraggingDrawer(true);
      setDrawerDragOffset(0);
    }
  };

  const moveGesture = (e: React.PointerEvent<HTMLElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    g.lastDy = dy;

    if (g.mode === 'pending') {
      if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        // Vertical pull detected -> switch smoothly to dragging the queue drawer
        g.mode = 'drawer';
        setIsScrubbing(false);
        setScrubPreviewPct(null);
        setIsDraggingDrawer(true);
      } else if (Math.abs(dx) > 6) {
        // Horizontal drag detected -> seek playback time
        g.mode = 'scrub';
        setIsScrubbing(true);
      } else {
        return;
      }
    }

    if (g.mode === 'scrub') {
      const pct = calcPctFromClientX(e.clientX);
      setScrubPreviewPct(pct);
      return;
    }

    if (g.mode === 'drawer') {
      if (!drawerOpen) {
        // Pulling UP from closed (negative dy lifts drawer; positive dy applies rubber band)
        const clamped = dy < 0 ? Math.max(-DRAWER_MAX_HEIGHT - 24, dy) : dy * 0.16;
        setDrawerDragOffset(clamped);
      } else {
        // Pulling DOWN from open (positive dy lowers drawer; negative dy applies rubber band)
        const clamped = dy > 0 ? Math.min(DRAWER_MAX_HEIGHT + 24, dy) : dy * 0.18;
        setDrawerDragOffset(clamped);
      }
    }
  };

  const endGesture = (e: React.PointerEvent<HTMLElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestureRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    const elapsed = Math.max(16, performance.now() - g.startTime);
    const velocityY = g.lastDy / elapsed; // px/ms

    if (g.mode === 'scrub' || g.mode === 'pending') {
      // Treat horizontal scrub OR simple tap on scrubber as a seek
      if (g.source === 'scrubber' && duration > 0) {
        const pct = calcPctFromClientX(e.clientX);
        seekTo((pct / 100) * duration);
      } else if (g.source === 'handle' || g.source === 'drawerHeader') {
        setDrawerOpen((prev) => !prev);
      }
      setIsScrubbing(false);
      setScrubPreviewPct(null);
      setIsDraggingDrawer(false);
      setDrawerDragOffset(0);
      return;
    }

    // Snap drawer open or closed based on distance & flick velocity
    if (!drawerOpen) {
      if (g.lastDy < -OPEN_SNAP_THRESHOLD || velocityY < -0.38) {
        setDrawerOpen(true);
      } else if (Math.abs(g.lastDy) < 8 && g.source === 'handle') {
        setDrawerOpen(true);
      }
    } else {
      if (g.lastDy > CLOSE_SNAP_THRESHOLD || velocityY > 0.38) {
        setDrawerOpen(false);
      } else if (Math.abs(g.lastDy) < 8 && g.source === 'drawerHeader') {
        setDrawerOpen(false);
      }
    }

    setIsDraggingDrawer(false);
    setDrawerDragOffset(0);
  };

  // Row drag-to-reorder handlers
  const handleRowGripDown = (e: React.PointerEvent<HTMLButtonElement>, queueIndex: number) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    rowDragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startQueueIdx: queueIndex,
      currentTargetQueueIdx: queueIndex,
    };
    setDraggingIdx(queueIndex);
    setDragTargetIdx(queueIndex);
    setRowDragDeltaY(0);
  };

  const handleRowGripMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = rowDragRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dy = e.clientY - r.startY;
    setRowDragDeltaY(dy);

    const minQueueIdx = currentIndex + 1;
    const maxQueueIdx = queue.length - 1;
    const deltaSlots = Math.round(dy / ROW_HEIGHT_ESTIMATE);
    const nextTarget = Math.max(minQueueIdx, Math.min(maxQueueIdx, r.startQueueIdx + deltaSlots));
    if (nextTarget !== r.currentTargetQueueIdx) {
      r.currentTargetQueueIdx = nextTarget;
      setDragTargetIdx(nextTarget);
    }
  };

  const handleRowGripUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = rowDragRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (r.startQueueIdx !== r.currentTargetQueueIdx) {
      reorderQueue(r.startQueueIdx, r.currentTargetQueueIdx);
    }

    rowDragRef.current = null;
    setDraggingIdx(null);
    setDragTargetIdx(null);
    setRowDragDeltaY(0);
  };

  // MiniPlayer capsule swipe left/right to skip track
  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, [role="slider"]')) return;
    suppressClickRef.current = false;
    cardSwipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: 'pending',
      lastDx: 0,
    };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = cardSwipeRef.current;
    if (!s || s.pointerId !== e.pointerId || s.locked === 'ignored') return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    s.lastDx = dx;

    if (s.locked === 'pending') {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        s.locked = 'horizontal';
        suppressClickRef.current = true;
        setIsSwipingCard(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else if (Math.abs(dy) > 10) {
        s.locked = 'ignored';
        return;
      } else {
        return;
      }
    }

    const clamped = Math.max(-96, Math.min(96, dx * 0.65));
    setSwipeX(clamped);
  };

  const handleCardPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = cardSwipeRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    cardSwipeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (s.locked === 'horizontal') {
      const elapsed = Math.max(16, performance.now() - s.startTime);
      const velocityX = s.lastDx / elapsed;
      if (s.lastDx < -62 || velocityX < -0.38) {
        playNext();
      } else if (s.lastDx > 62 || velocityX > 0.38) {
        playPrev();
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }

    setIsSwipingCard(false);
    setSwipeX(0);
  };

  if (!currentTrack) return null;

  // Compute live drawer reveal transform & scrim opacity
  const revealPx = drawerOpen
    ? Math.max(0, DRAWER_MAX_HEIGHT - Math.max(0, drawerDragOffset))
    : Math.max(0, -drawerDragOffset);
  const showDrawerSurface = drawerOpen || (isDraggingDrawer && drawerDragOffset < -4);
  const scrimOpacity = Math.min(1, revealPx / DRAWER_MAX_HEIGHT) * 0.56;
  const drawerTranslateY = drawerOpen
    ? Math.max(-20, drawerDragOffset)
    : Math.max(0, DRAWER_MAX_HEIGHT + drawerDragOffset);

  return (
    <>
      {/* Subtle dimmer backdrop behind the open/dragged queue drawer */}
      {showDrawerSurface && (
        <div
          aria-hidden="true"
          onClick={() => {
            setDrawerOpen(false);
            setDrawerDragOffset(0);
          }}
          className="lg:hidden fixed inset-0 z-[39] bg-black transition-opacity duration-250"
          style={{
            opacity: scrimOpacity,
            transitionDuration: isDraggingDrawer ? '0ms' : '260ms',
          }}
        />
      )}

      <div className="lg:hidden fixed bottom-[calc(5.15rem+env(safe-area-inset-bottom))] md:bottom-4 left-3 right-3 md:left-[216px] md:right-5 z-40">
        {/* Draggable Upcoming Play Queue Drawer anchored seamlessly above the MiniPlayer */}
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Upcoming play queue"
          aria-hidden={!showDrawerSurface}
          className={`absolute left-0 right-0 bottom-[calc(100%+10px)] md:max-w-[440px] md:ml-auto rounded-3xl border border-white/[0.14] bg-[#101014]/75 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col will-change-transform ${
            showDrawerSurface ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          style={{
            maxHeight: `min(${DRAWER_MAX_HEIGHT}px, calc(100dvh - 13.5rem))`,
            opacity: showDrawerSurface ? Math.min(1, revealPx / 120 + 0.18) : 0,
            transform: `translate3d(0, ${showDrawerSurface ? drawerTranslateY : DRAWER_MAX_HEIGHT + 24}px, 0) scale(${
              showDrawerSurface ? 1 : 0.97
            })`,
            transition: isDraggingDrawer
              ? 'none'
              : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
          }}
        >
          {/* Drag-down header & handle */}
          <div
            onPointerDown={(e) => beginGesture(e, 'drawerHeader')}
            onPointerMove={moveGesture}
            onPointerUp={endGesture}
            onPointerCancel={endGesture}
            className="touch-none select-none shrink-0 px-4 pt-2.5 pb-2.5 border-b border-white/[0.08] cursor-grab active:cursor-grabbing"
          >
            <div className="w-9 h-1 rounded-full bg-white/25 mx-auto mb-2.5" />
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-white tracking-tight">
                    Up Next
                  </span>
                  <span className="text-[11px] font-medium text-zinc-400">
                    {upcomingItems.length} {upcomingItems.length === 1 ? 'track' : 'tracks'}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                  Playing from {playingFrom}
                </div>
              </div>

              <div
                className="flex items-center gap-1 shrink-0"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {upcomingItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearUpcomingQueue();
                      onNotify?.('Cleared upcoming queue');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setDrawerDragOffset(0);
                  }}
                  aria-label="Close queue drawer"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Currently Playing Highlight */}
          <div className="shrink-0 px-3 py-2 bg-white/[0.04] border-b border-white/[0.06] flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-zinc-900 ring-1 ring-white/15">
              <ArtworkImage
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="text-xs font-semibold truncate leading-tight"
                style={{ color: 'var(--auris-accent)' }}
              >
                {currentTrack.title}
              </div>
              <div className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">
                {currentTrack.artist}
              </div>
            </div>
            <span className="text-[11px] font-mono-tabular text-zinc-400 shrink-0">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Scrollable, drag-to-reorder upcoming track list */}
          <div className="overflow-y-auto overscroll-contain flex-1 px-2 py-2 space-y-0.5">
            {upcomingItems.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-zinc-400">
                Nothing else queued yet. Pick a song to keep the music flowing.
              </div>
            ) : (
              upcomingItems.map(({ track, queueIndex }) => {
                const isBeingDragged = draggingIdx === queueIndex;
                let shiftY = 0;
                if (draggingIdx !== null && dragTargetIdx !== null && !isBeingDragged) {
                  if (draggingIdx < dragTargetIdx && queueIndex > draggingIdx && queueIndex <= dragTargetIdx) {
                    shiftY = -ROW_HEIGHT_ESTIMATE;
                  } else if (draggingIdx > dragTargetIdx && queueIndex < draggingIdx && queueIndex >= dragTargetIdx) {
                    shiftY = ROW_HEIGHT_ESTIMATE;
                  }
                }

                return (
                  <div
                    key={`${track.id}-${queueIndex}`}
                    onClick={() => playTrackAtIndex(queueIndex)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        playTrackAtIndex(queueIndex);
                      }
                    }}
                    className={`flex items-center gap-2 px-1.5 py-1.5 rounded-xl cursor-pointer select-none ${
                      isBeingDragged
                        ? 'relative z-20 bg-white/[0.12] ring-1 ring-white/25 shadow-xl'
                        : 'hover:bg-white/[0.06]'
                    }`}
                    style={{
                      transform: isBeingDragged
                        ? `translate3d(0, ${rowDragDeltaY}px, 0) scale(1.015)`
                        : `translate3d(0, ${shiftY}px, 0)`,
                      transition: isBeingDragged ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <button
                      type="button"
                      aria-label={`Drag to reorder ${track.title}`}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => handleRowGripDown(e, queueIndex)}
                      onPointerMove={handleRowGripMove}
                      onPointerUp={handleRowGripUp}
                      onPointerCancel={handleRowGripUp}
                      className="touch-none w-7 h-9 flex items-center justify-center text-zinc-500 hover:text-zinc-200 cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="w-4 h-4" />
                    </button>

                    <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-zinc-900 ring-1 ring-white/10">
                      <ArtworkImage
                        src={track.artworkUrl}
                        alt={track.title}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-white truncate leading-tight">
                        {track.title}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">
                        {track.artist}
                      </div>
                    </div>

                    <span className="text-[11px] font-mono-tabular text-zinc-500 shrink-0 mr-0.5">
                      {track.duration > 0 ? formatTime(track.duration) : ''}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromQueue(queueIndex);
                      }}
                      aria-label={`Remove ${track.title} from queue`}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-500 hover:text-rose-400 hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Floating scrub timestamp tooltip while dragging the MiniPlayer scrubber */}
        {isScrubbing && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-9 px-2.5 py-1 rounded-full bg-[#16161C]/95 border border-white/15 shadow-xl text-[11px] font-mono-tabular font-semibold text-white whitespace-nowrap -translate-x-1/2 z-30"
            style={{
              left: `clamp(38px, ${progressPct}%, calc(100% - 38px))`,
            }}
          >
            {formatTime(previewSeconds)} / {formatTime(duration)}
          </div>
        )}

        {/* MiniPlayer Capsule — clean transparent glass with swipe left/right to skip */}
        <div className="relative rounded-2xl overflow-hidden">
          {/* Subtle peek skip cues revealed while swiping horizontally */}
          {Math.abs(swipeX) > 6 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-between px-4 rounded-2xl bg-black/35"
            >
              <SkipBack
                className="w-4 h-4 text-white transition-opacity"
                style={{ opacity: swipeX > 10 ? Math.min(1, swipeX / 48) : 0 }}
              />
              <SkipForward
                className="w-4 h-4 text-white transition-opacity"
                style={{ opacity: swipeX < -10 ? Math.min(1, -swipeX / 48) : 0 }}
              />
            </div>
          )}
          <div
            onClick={() => {
              if (suppressClickRef.current) return;
              setIsNowPlayingOpen(true);
            }}
            onPointerDown={handleCardPointerDown}
            onPointerMove={handleCardPointerMove}
            onPointerUp={handleCardPointerEnd}
            onPointerCancel={handleCardPointerEnd}
            role="button"
            tabIndex={0}
            aria-label={`Open Now Playing for ${currentTrack.title}. Swipe left or right to skip tracks.`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsNowPlayingOpen(true);
              }
            }}
            className="relative overflow-hidden rounded-2xl border border-white/[0.14] bg-white/[0.08] dark:bg-black/30 backdrop-blur-xl backdrop-saturate-150 shadow-[0_8px_28px_rgba(0,0,0,0.3)] cursor-pointer transition-colors hover:bg-black/40 touch-pan-y select-none"
            style={{
              transform: swipeX !== 0 ? `translate3d(${swipeX}px, 0, 0)` : undefined,
              opacity: isSwipingCard ? Math.max(0.76, 1 - Math.abs(swipeX) / 260) : 1,
              transition: isSwipingCard
                ? 'none'
                : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease, background-color 150ms ease',
            }}
          >
          <div className="flex items-center justify-between gap-2 pl-2.5 pr-2 py-2">
            {/* Left: Clean Artwork + Title & Artist (tap anywhere to open full card) */}
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-zinc-900 ring-1 ring-white/15">
                <ArtworkImage
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold truncate text-white leading-tight">
                  {currentTrack.title}
                </div>
                <div className="text-[11px] text-zinc-300/80 truncate mt-0.5 leading-tight">
                  {currentTrack.artist}
                </div>
              </div>
            </div>

            {/* Right: Normal playback controls */}
            <div
              className="flex items-center gap-0.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={playPrev}
                aria-label="Previous track"
                className="w-8 h-8 flex items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/10 transition-colors active:scale-90 cursor-pointer"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-9 h-9 flex items-center justify-center rounded-full text-white hover:bg-white/10 transition-colors active:scale-90 cursor-pointer"
              >
                {isBuffering ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={playNext}
                aria-label="Next track"
                className="w-8 h-8 flex items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/10 transition-colors active:scale-90 cursor-pointer"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen((prev) => !prev);
                  setDrawerDragOffset(0);
                }}
                aria-label={drawerOpen ? 'Hide upcoming queue' : 'Show upcoming queue'}
                aria-expanded={drawerOpen}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors active:scale-90 cursor-pointer ${
                  drawerOpen
                    ? 'bg-white/15 text-white'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <ListMusic
                  className="w-4 h-4"
                  style={drawerOpen ? { color: 'var(--auris-accent)' } : undefined}
                />
              </button>
            </div>
          </div>

          {/* Slim bottom progress scrubber: drag left/right to seek, drag UP to open queue drawer */}
          <div
            ref={scrubberRef}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => beginGesture(e, 'scrubber')}
            onPointerMove={moveGesture}
            onPointerUp={endGesture}
            onPointerCancel={endGesture}
            role="slider"
            tabIndex={0}
            aria-label="Playback scrubber. Drag left or right to seek, or drag up for upcoming queue."
            aria-valuemin={0}
            aria-valuemax={Math.round(duration || 0)}
            aria-valuenow={Math.round(currentTime || 0)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                seekTo(currentTime + 5);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                seekTo(Math.max(0, currentTime - 5));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setDrawerOpen(true);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setDrawerOpen(false);
              }
            }}
            className="group touch-none absolute bottom-0 left-0 right-0 h-2 flex items-end cursor-pointer z-20"
          >
            <div className="relative w-full h-[2px] group-hover:h-[3px] transition-all bg-white/15">
              <div
                className="h-full"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: 'var(--auris-accent)',
                  transition: isScrubbing ? 'none' : 'width 150ms linear',
                }}
              />
            </div>
          </div>
          </div>
        </div>
      </div>
    </>
  );
}
