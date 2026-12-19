import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ListMusic,
  Loader2,
  Mic2,
  Palette,
  Pause,
  Play,
  Quote,
  RectangleHorizontal,
  RectangleVertical,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import { type EqPreset, useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { AurisPlayerDeck, type PlayerPanelMode } from './AurisPlayerDeck';
import { LiveLyricsView } from './LiveLyricsView';

const EQ_PRESETS: EqPreset[] = ['Flat', 'Warm Bass', 'Studio Clarity', 'Vocal Boost', 'Late Night'];

function useIsHorizontalViewport(): boolean {
  const [isHorizontal, setIsHorizontal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight && window.innerWidth >= 560;
  });

  useEffect(() => {
    const update = () => {
      setIsHorizontal(window.innerWidth > window.innerHeight && window.innerWidth >= 560);
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return isHorizontal;
}

interface NowPlayingOverlayProps {
  onOpenCustomization: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onOpenAlbum?: (albumId: string, seedTrack?: Track) => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function NowPlayingOverlay({
  onOpenCustomization,
  onOpenAddToPlaylist,
  onOpenAlbum,
  onNotify,
  onRequireAuth,
}: NowPlayingOverlayProps) {
  const {
    currentTrack,
    queue,
    currentIndex,
    playingFrom,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    shuffle,
    repeat,
    eqPreset,
    setEqPreset,
    singMode,
    toggleSingMode,
    automixEnabled,
    toggleAutomix,
    isNowPlayingOpen,
    setIsNowPlayingOpen,
    playerCardLayout,
    setPlayerCardLayout,
    playTrack,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    toggleShuffle,
    cycleRepeat,
  } = useAudioPlayer();

  const { user, favoriteIds, toggleFavorite } = useCloudLibrary();
  const isViewportHorizontal = useIsHorizontalViewport();
  const showHorizontal =
    playerCardLayout === 'horizontal'
      ? true
      : playerCardLayout === 'vertical'
        ? false
        : isViewportHorizontal;
  const [rightPanel, setRightPanel] = useState<PlayerPanelMode>('controls');
  const [isCardZoomed, setIsCardZoomed] = useState(false);

  // Swipe gestures: left/right to skip track, down to dismiss Now Playing
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingCard, setIsDraggingCard] = useState(false);
  const suppressZoomClickRef = useRef(false);
  const swipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    mode: 'pending' | 'horizontal' | 'down' | 'ignored';
    lastDx: number;
    lastDy: number;
  } | null>(null);

  useEffect(() => {
    setIsCardZoomed(false);
    setDragOffset({ x: 0, y: 0 });
    setIsDraggingCard(false);
  }, [currentTrack?.id, isNowPlayingOpen]);

  // Escape key returns from secondary panel to player, or dismisses Now Playing
  useEffect(() => {
    if (!isNowPlayingOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (rightPanel !== 'controls') {
        setRightPanel('controls');
      } else {
        setIsNowPlayingOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNowPlayingOpen, rightPanel, setIsNowPlayingOpen]);

  const handleSwipeStart = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, a, [role="slider"], [role="switch"], [role="menu"]')) {
      return;
    }
    suppressZoomClickRef.current = false;
    swipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      mode: 'pending',
      lastDx: 0,
      lastDy: 0,
    };
  };

  const handleSwipeMove = (e: React.PointerEvent<HTMLElement>) => {
    const s = swipeRef.current;
    if (!s || s.pointerId !== e.pointerId || s.mode === 'ignored') return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    s.lastDx = dx;
    s.lastDy = dy;

    if (s.mode === 'pending') {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        s.mode = 'horizontal';
        suppressZoomClickRef.current = true;
        setIsDraggingCard(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else if (dy > 12 && dy > Math.abs(dx) * 1.2) {
        s.mode = 'down';
        suppressZoomClickRef.current = true;
        setIsDraggingCard(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else if (dy < -14) {
        s.mode = 'ignored';
        return;
      } else {
        return;
      }
    }

    if (s.mode === 'horizontal') {
      setDragOffset({ x: Math.max(-130, Math.min(130, dx * 0.55)), y: 0 });
    } else if (s.mode === 'down') {
      setDragOffset({ x: 0, y: Math.max(0, Math.min(260, dy * 0.85)) });
    }
  };

  const handleSwipeEnd = (e: React.PointerEvent<HTMLElement>) => {
    const s = swipeRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    swipeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const elapsed = Math.max(16, performance.now() - s.startTime);
    const vx = s.lastDx / elapsed;
    const vy = s.lastDy / elapsed;

    if (s.mode === 'horizontal') {
      if (s.lastDx < -75 || vx < -0.42) {
        playNext();
      } else if (s.lastDx > 75 || vx > 0.42) {
        playPrev();
      }
      window.setTimeout(() => {
        suppressZoomClickRef.current = false;
      }, 60);
    } else if (s.mode === 'down') {
      if (s.lastDy > 110 || vy > 0.46) {
        setIsNowPlayingOpen(false);
      }
      window.setTimeout(() => {
        suppressZoomClickRef.current = false;
      }, 60);
    }

    setIsDraggingCard(false);
    setDragOffset({ x: 0, y: 0 });
  };

  if (!isNowPlayingOpen || !currentTrack) return null;

  const isFav = favoriteIds.has(currentTrack.id);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const upNextTrack =
    queue.length > 1 ? queue[(currentIndex + 1) % queue.length] : null;
  const backdropDismissFade =
    dragOffset.y > 0 ? Math.max(0.2, 1 - dragOffset.y / 320) : 1;

  // FULL-SCREEN LYRICS (unified across vertical, horizontal, mobile, and desktop)
  if (rightPanel === 'lyrics') {
    return (
      <div
        className="auris-overlay-in fixed inset-0 h-[100dvh] z-50 flex flex-col bg-[#08070A] text-white overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Full Screen Lyrics"
      >
        {/* Full-bleed Color-Matched Atmospheric Backdrop */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <img
            src={currentTrack.artworkLargeUrl || currentTrack.artworkUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover scale-150 blur-3xl saturate-150 opacity-70 transition-opacity duration-700"
          />
          <div
            className="absolute inset-0 transition-[background] duration-700"
            style={{
              background:
                'radial-gradient(circle at 50% 24%, rgba(var(--auris-accent-rgb), 0.38), transparent 62%), radial-gradient(circle at 76% 62%, rgba(var(--auris-secondary-rgb), 0.24), transparent 60%), linear-gradient(180deg, rgba(10,9,8,0.44) 0%, rgba(10,9,8,0.62) 52%, rgba(8,7,6,0.92) 100%)',
            }}
          />
        </div>

        <div className="relative z-10 flex-1 min-h-0 w-full h-full flex flex-col overflow-hidden">
          <LiveLyricsView
            track={currentTrack}
            currentTime={currentTime}
            duration={duration}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            singMode={singMode}
            variant="fullscreen"
            onSeek={seekTo}
            onTogglePlayPause={togglePlayPause}
            onPrev={playPrev}
            onNext={playNext}
            onToggleSingMode={toggleSingMode}
            onClose={() => setRightPanel('controls')}
            onNotify={onNotify}
          />
        </div>
      </div>
    );
  }

  // HORIZONTAL / LANDSCAPE SPLIT PLAYER (matches horizontal card layout or manual toggle)
  if (showHorizontal) {
    return (
      <div
        className="fixed inset-0 h-[100dvh] z-50 flex items-center justify-center p-2.5 sm:p-6 bg-[#0B0C0E] text-white overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Now Playing"
      >
        {/* Subtle ambient tint around the horizontal player */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <img
            src={currentTrack.artworkLargeUrl || currentTrack.artworkUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover scale-125 blur-3xl opacity-30"
          />
          <div
            className="absolute inset-0 transition-[background] duration-700"
            style={{
              background:
                'radial-gradient(circle at 28% 50%, rgba(var(--auris-accent-rgb), 0.34), transparent 58%), radial-gradient(circle at 72% 40%, rgba(var(--auris-secondary-rgb), 0.24), transparent 62%), rgba(10, 11, 13, 0.78)',
            }}
          />
        </div>

        {/* Full-Bleed Horizontal Card with Swipe Skip/Dismiss, Click-to-Zoom & Controls Overlaid */}
        <div
          onPointerDown={rightPanel === 'controls' ? handleSwipeStart : undefined}
          onPointerMove={rightPanel === 'controls' ? handleSwipeMove : undefined}
          onPointerUp={rightPanel === 'controls' ? handleSwipeEnd : undefined}
          onPointerCancel={rightPanel === 'controls' ? handleSwipeEnd : undefined}
          className={`relative z-10 w-full max-w-[920px] h-[min(88dvh,500px)] min-h-[260px] rounded-[28px] overflow-hidden border border-white/15 bg-[#0A0B0E] shadow-[0_32px_90px_rgba(0,0,0,0.82)] will-change-transform ${
            rightPanel === 'controls' ? 'touch-none' : ''
          } ${isCardZoomed ? 'scale-[1.03]' : 'scale-100'}`}
          style={{
            transform:
              dragOffset.x !== 0 || dragOffset.y !== 0
                ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.015}deg) scale(${isCardZoomed ? 1.03 : 1})`
                : undefined,
            opacity: backdropDismissFade,
            transition: isDraggingCard
              ? 'none'
              : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
          }}
        >
          {/* Static full-card artwork background (click to zoom in / click again to zoom out) */}
          <div
            role="button"
            tabIndex={0}
            aria-label={isCardZoomed ? 'Zoom out album card' : 'Zoom in album card'}
            aria-pressed={isCardZoomed}
            onClick={() => {
              if (suppressZoomClickRef.current) return;
              setIsCardZoomed((z) => !z);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsCardZoomed((z) => !z);
              } else if (e.key === 'Escape' && isCardZoomed) {
                setIsCardZoomed(false);
              }
            }}
            className={`absolute inset-0 z-0 overflow-hidden select-none ${
              isCardZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
            }`}
          >
            <div className="absolute inset-0 w-full h-full">
              <ArtworkImage
                src={currentTrack.artworkLargeUrl || currentTrack.artworkUrl}
                alt={currentTrack.title}
                className={`w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                  isCardZoomed ? 'scale-[1.18]' : 'scale-100'
                }`}
              />
            </div>

            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none transition-[background] duration-1000"
              style={{
                background:
                  'radial-gradient(ellipse at 50% -4%, rgba(var(--weather-tint-rgb), 0.2) 0%, transparent 52%)',
              }}
            />

            {/* Measured gradient scrim keeping left artwork vivid and right overlaid controls crisp */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none transition-opacity duration-500"
              style={{
                opacity: isCardZoomed ? 0.72 : 1,
                background:
                  'linear-gradient(90deg, rgba(8,9,12,0.18) 0%, rgba(8,9,12,0.46) 44%, rgba(8,9,12,0.82) 74%, rgba(8,9,12,0.92) 100%), linear-gradient(180deg, rgba(0,0,0,0.34) 0%, transparent 25%, rgba(0,0,0,0.45) 100%)',
              }}
            />
          </div>

          {/* Floating Control Panel Overlaid Directly ON TOP of the Full-Bleed Card */}
          <div className="pointer-events-none relative z-10 h-full w-full flex flex-col justify-between px-4 sm:px-7 md:px-9 py-3 sm:py-5 overflow-hidden">
            {/* Top Row: < Back, "Now Playing", Vertical/Horizontal Switch + Quick Icons */}
            <header className="pointer-events-auto flex items-center justify-between gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsNowPlayingOpen(false)}
                aria-label="Minimize Now Playing"
                className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <span className="text-xs font-medium text-zinc-400 truncate">
                {rightPanel === 'controls'
                  ? 'Now Playing'
                  : rightPanel === 'queue'
                    ? `Up Next · ${queue.length}`
                    : 'Audio DSP & EQ'}
              </span>

              <div className="flex items-center gap-1 shrink-0">
                <div
                  role="group"
                  aria-label="Music card orientation"
                  className="inline-flex items-center rounded-full bg-white/[0.07] border border-white/10 p-0.5 mr-0.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerCardLayout('vertical');
                      onNotify('Vertical music card');
                    }}
                    title="Switch to Vertical card"
                    aria-label="Switch to Vertical music card"
                    aria-pressed={false}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
                  >
                    <RectangleVertical className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayerCardLayout('horizontal')}
                    title="Horizontal card active"
                    aria-label="Horizontal music card active"
                    aria-pressed={true}
                    className="w-6 h-6 rounded-full flex items-center justify-center bg-white text-zinc-950 shadow-xs"
                  >
                    <RectangleHorizontal className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setRightPanel('lyrics')}
                  aria-label="Full screen lyrics"
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  <Quote className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanel((p) => (p === 'queue' ? 'controls' : 'queue'))}
                  aria-label="Queue"
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors ${
                    rightPanel === 'queue'
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanel((p) => (p === 'audio' ? 'controls' : 'audio'))}
                  aria-label="Audio EQ"
                  className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors ${
                    rightPanel === 'audio'
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onOpenCustomization}
                  aria-label="Theme & Ink Settings"
                  className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Palette className="w-3.5 h-3.5" />
                </button>
              </div>
            </header>

            {rightPanel === 'controls' ? (
              <>
                {/* Middle Section: Artist / Title + Favorite Heart, Progress Scrubber, Transport */}
                <div className="pointer-events-auto space-y-2.5 sm:space-y-5 my-auto">
                  <div className="flex items-center justify-between gap-2 sm:gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] sm:text-xs text-zinc-400 truncate">{currentTrack.artist}</p>
                      <h2 className="font-display text-sm sm:text-2xl font-bold text-white truncate mt-0.5">
                        {currentTrack.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!user) {
                          onRequireAuth();
                          return;
                        }
                        const ok = await toggleFavorite(currentTrack);
                        if (ok) onNotify(isFav ? 'Removed from Favorites' : 'Saved to Favorites');
                      }}
                      aria-label="Toggle Favorite"
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors shrink-0"
                    >
                      <Star
                        className={`w-4 h-4 sm:w-5 sm:h-5 ${
                          isFav ? 'fill-white text-white' : 'text-zinc-400 hover:text-white'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Accent Progress Scrubber */}
                  <div className="space-y-1">
                    <div className="relative flex items-center h-3.5 sm:h-4 group">
                      <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-100"
                          style={{
                            width: `${progressPct}%`,
                            backgroundColor: 'var(--auris-accent)',
                          }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={duration || 1}
                        step={0.5}
                        value={Math.min(currentTime, duration || 1)}
                        onChange={(e) => seekTo(Number(e.target.value))}
                        aria-label="Seek audio position"
                        className="auris-slider absolute inset-0 w-full h-full opacity-0 group-hover:opacity-100 focus:opacity-100"
                        style={{ color: 'var(--auris-accent)' }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-mono-tabular text-zinc-400">
                      <span>{formatDuration(currentTime)}</span>
                      <span>-{formatDuration(Math.max(0, duration - currentTime))}</span>
                    </div>
                  </div>

                  {/* Transport Row with Large White Circular Play/Pause Button */}
                  <div className="flex items-center justify-center gap-3 sm:gap-7">
                    <button
                      type="button"
                      onClick={toggleShuffle}
                      aria-label="Shuffle"
                      className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors ${
                        shuffle ? 'bg-white/10' : 'text-zinc-400 hover:text-white'
                      }`}
                      style={shuffle ? { color: 'var(--auris-accent)' } : undefined}
                    >
                      <Shuffle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={playPrev}
                      aria-label="Previous"
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-transform active:scale-90"
                    >
                      <SkipBack className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                    </button>

                    <button
                      type="button"
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="w-10 h-10 sm:w-14 sm:h-14 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-xl hover:scale-105 transition-transform active:scale-95 shrink-0"
                    >
                      {isBuffering ? (
                        <Loader2 className="w-5 h-5 sm:w-6 sm:h-6 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
                      ) : (
                        <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={playNext}
                      aria-label="Next"
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-transform active:scale-90"
                    >
                      <SkipForward className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                    </button>

                    <button
                      type="button"
                      onClick={cycleRepeat}
                      aria-label={`Repeat: ${repeat}`}
                      className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors ${
                        repeat !== 'off' ? 'bg-white/10' : 'text-zinc-400 hover:text-white'
                      }`}
                      style={repeat !== 'off' ? { color: 'var(--auris-accent)' } : undefined}
                    >
                      {repeat === 'one' ? (
                        <Repeat1 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      ) : (
                        <Repeat className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Bottom Up-Next Capsule Card */}
                {upNextTrack ? (
                  <div
                    onClick={() => playTrack(upNextTrack, queue, playingFrom)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        playTrack(upNextTrack, queue, playingFrom);
                      }
                    }}
                    className="pointer-events-auto hidden md:flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] cursor-pointer transition-colors shrink-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-md overflow-hidden shrink-0 bg-zinc-800">
                        <ArtworkImage
                          src={upNextTrack.artworkUrl}
                          alt={upNextTrack.title}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] text-zinc-400 truncate">
                          Up Next · {upNextTrack.artist}
                        </div>
                        <div className="text-xs font-semibold text-white truncate">
                          {upNextTrack.title}
                        </div>
                      </div>
                    </div>
                    <span className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-300 shrink-0">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                  </div>
                ) : (
                  <div className="text-center text-[11px] text-zinc-500">
                    Playing from {playingFrom}
                  </div>
                )}
              </>
            ) : (
              <div className="pointer-events-auto flex-1 overflow-y-auto py-2 pr-1">

                {rightPanel === 'queue' && (
                  <div className="space-y-1">
                    {queue.map((item, idx) => {
                      const active = idx === currentIndex;
                      return (
                        <button
                          key={`${item.id}-${idx}`}
                          type="button"
                          onClick={() => playTrack(item, queue, playingFrom)}
                          className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-colors ${
                            active ? 'bg-white/15' : 'hover:bg-white/8'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-md overflow-hidden shrink-0 bg-zinc-800">
                            <ArtworkImage src={item.artworkUrl} alt={item.title} className="w-full h-full" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-xs font-semibold truncate"
                              style={active ? { color: 'var(--auris-accent)' } : undefined}
                            >
                              {item.title}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">{item.artist}</div>
                          </div>
                          <span className="text-[11px] font-mono-tabular text-zinc-400 shrink-0">
                            {formatDuration(item.duration)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {rightPanel === 'audio' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      {EQ_PRESETS.map((preset) => {
                        const active = eqPreset === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setEqPreset(preset);
                              onNotify(`Equalizer: ${preset}`);
                            }}
                            className={`px-2.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                              active ? 'shadow-sm' : 'bg-white/10 text-zinc-200 hover:bg-white/15'
                            }`}
                            style={
                              active
                                ? {
                                    backgroundColor: 'var(--auris-accent)',
                                    color: 'var(--auris-accent-contrast)',
                                  }
                                : undefined
                            }
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-3 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <Mic2 className="w-4 h-4" style={{ color: 'var(--auris-accent)' }} />
                          <span className="text-xs font-semibold">Sing Mode (Vocal Notch)</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={singMode}
                          onClick={() => {
                            toggleSingMode();
                            onNotify(singMode ? 'Sing Mode off' : 'Sing Mode enabled');
                          }}
                          className={`w-10 h-5 rounded-full p-0.5 transition-colors ${
                            singMode ? 'bg-emerald-500' : 'bg-zinc-700'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                              singMode ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <Sparkles className="w-4 h-4" style={{ color: 'var(--auris-accent)' }} />
                          <span className="text-xs font-semibold">Automix Transitions</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={automixEnabled}
                          onClick={() => {
                            toggleAutomix();
                            onNotify(automixEnabled ? 'Automix disabled' : 'Automix enabled');
                          }}
                          className={`w-10 h-5 rounded-full p-0.5 transition-colors ${
                            automixEnabled ? 'bg-emerald-500' : 'bg-zinc-700'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                              automixEnabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // VERTICAL / PORTRAIT FULL-BLEED PLAYER
  return (
    <div
      className="auris-overlay-in fixed inset-0 h-[100dvh] z-50 flex flex-col bg-[#08070A] text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
      style={{
        opacity: backdropDismissFade,
        transition: isDraggingCard ? 'none' : 'opacity 220ms ease',
      }}
    >
      {/* Full-bleed Color-Matched Atmospheric Backdrop */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <img
          src={currentTrack.artworkLargeUrl || currentTrack.artworkUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-150 blur-3xl saturate-150 opacity-75 transition-opacity duration-700"
        />
        <div
          className="absolute inset-0 transition-[background] duration-700"
          style={{
            background:
              'radial-gradient(circle at 50% 24%, rgba(var(--auris-accent-rgb), 0.42), transparent 62%), radial-gradient(circle at 76% 62%, rgba(var(--auris-secondary-rgb), 0.26), transparent 60%), linear-gradient(180deg, rgba(10,9,8,0.4) 0%, rgba(10,9,8,0.58) 52%, rgba(8,7,6,0.92) 100%)',
          }}
        />
      </div>

      {/* Subtle edge skip cues revealed during horizontal swipe */}
      {Math.abs(dragOffset.x) > 18 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-y-0 left-0 right-0 z-30 flex items-center justify-between px-4"
        >
          <div
            className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center transition-opacity"
            style={{ opacity: dragOffset.x > 18 ? Math.min(1, dragOffset.x / 65) : 0 }}
          >
            <SkipBack className="w-5 h-5 fill-current text-white" />
          </div>
          <div
            className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center transition-opacity"
            style={{ opacity: dragOffset.x < -18 ? Math.min(1, -dragOffset.x / 65) : 0 }}
          >
            <SkipForward className="w-5 h-5 fill-current text-white" />
          </div>
        </div>
      )}

      {/* Main Responsive Stage (true full-screen card on mobile, framed card on desktop) */}
      <div
        onPointerDown={rightPanel === 'controls' ? handleSwipeStart : undefined}
        onPointerMove={rightPanel === 'controls' ? handleSwipeMove : undefined}
        onPointerUp={rightPanel === 'controls' ? handleSwipeEnd : undefined}
        onPointerCancel={rightPanel === 'controls' ? handleSwipeEnd : undefined}
        className={`relative z-10 flex-1 min-h-0 w-full mx-auto flex flex-col lg:justify-center will-change-transform ${
          rightPanel === 'controls'
            ? 'max-w-full lg:max-w-[500px] overflow-hidden touch-none'
            : 'max-w-5xl lg:px-8 overflow-y-auto'
        }`}
        style={{
          transform:
            rightPanel === 'controls' && (dragOffset.x !== 0 || dragOffset.y !== 0)
              ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.012}deg)`
              : undefined,
          transition: isDraggingCard
            ? 'none'
            : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div
          className={`flex-1 min-h-0 lg:flex-none grid gap-0 lg:gap-8 items-stretch ${
            rightPanel === 'controls'
              ? 'grid-cols-1 h-full lg:h-auto'
              : 'grid-cols-1 lg:grid-cols-12 lg:py-6'
          }`}
        >
          <div
            className={
              rightPanel === 'controls' ? 'w-full h-full' : 'lg:col-span-5 hidden lg:block'
            }
          >
            <AurisPlayerDeck
              variant="fullscreen"
              activePanel={rightPanel}
              onChangePanel={setRightPanel}
              onOpenCustomization={onOpenCustomization}
              onOpenAddToPlaylist={onOpenAddToPlaylist}
              onOpenAlbum={onOpenAlbum}
              onNotify={onNotify}
              onRequireAuth={onRequireAuth}
            />
          </div>

          {/* Secondary Panel (Queue or Audio DSP & EQ) */}
          {rightPanel !== 'controls' && (
            <div className="lg:col-span-7 flex flex-col justify-center min-h-0 h-full lg:h-[min(88dvh,780px)] p-4 sm:p-6 lg:p-0">

              {rightPanel === 'queue' && (
                <div
                  className="rounded-3xl border border-white/15 backdrop-blur-2xl p-6 h-full max-h-[82vh] lg:max-h-[700px] flex flex-col shadow-2xl"
                  style={{ backgroundColor: 'rgba(14, 12, 18, 0.84)' }}
                >
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
                    <h3 className="font-display text-lg font-bold text-white">
                      Up Next · {queue.length} {queue.length === 1 ? 'Track' : 'Tracks'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setRightPanel('controls')}
                      className="text-xs font-semibold text-white hover:bg-white/20 px-3.5 py-2 rounded-xl bg-white/10 shrink-0"
                    >
                      Back to Player
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                    {queue.map((item, idx) => {
                      const active = idx === currentIndex;
                      return (
                        <button
                          key={`${item.id}-${idx}`}
                          type="button"
                          onClick={() => playTrack(item, queue, playingFrom)}
                          className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors ${
                            active ? 'bg-white/15' : 'hover:bg-white/8'
                          }`}
                        >
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-zinc-800">
                            <ArtworkImage src={item.artworkUrl} alt={item.title} className="w-full h-full" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-sm font-medium truncate"
                              style={active ? { color: 'var(--auris-accent)' } : undefined}
                            >
                              {item.title}
                            </div>
                            <div className="text-xs text-zinc-400 truncate">{item.artist}</div>
                          </div>
                          <span className="text-xs font-mono-tabular text-zinc-400 shrink-0">
                            {formatDuration(item.duration)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {rightPanel === 'audio' && (
                <div
                  className="rounded-3xl border border-white/15 backdrop-blur-2xl p-6 space-y-5 shadow-2xl"
                  style={{ backgroundColor: 'rgba(14, 12, 18, 0.84)' }}
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">
                        Audio Fidelity &amp; DSP
                      </h3>
                      <p className="text-xs font-mono-tabular text-zinc-400 mt-0.5">
                        {currentTrack.audioSpec}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRightPanel('controls')}
                      className="text-xs font-semibold text-white hover:bg-white/20 px-3.5 py-2 rounded-xl bg-white/10"
                    >
                      Back to Player
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-zinc-300">
                      5-Band Equalizer Profile
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {EQ_PRESETS.map((preset) => {
                        const active = eqPreset === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setEqPreset(preset);
                              onNotify(`Equalizer: ${preset}`);
                            }}
                            className={`px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                              active ? 'shadow-sm' : 'bg-white/10 text-zinc-200 hover:bg-white/15'
                            }`}
                            style={
                              active
                                ? {
                                    backgroundColor: 'var(--auris-accent)',
                                    color: 'var(--auris-accent-contrast)',
                                  }
                                : undefined
                            }
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 pt-3 border-t border-white/10">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'rgba(var(--auris-accent-rgb), 0.2)',
                            color: 'var(--auris-accent)',
                          }}
                        >
                          <Mic2 className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-sm font-medium text-white">Sing Mode</div>
                          <div className="text-xs text-zinc-400">
                            Attenuates lead vocal frequencies for sing-along listening
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={singMode}
                        onClick={() => {
                          toggleSingMode();
                          onNotify(singMode ? 'Sing Mode off' : 'Sing Mode enabled');
                        }}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                          singMode ? 'bg-emerald-500' : 'bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            singMode ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'rgba(var(--auris-accent-rgb), 0.2)',
                            color: 'var(--auris-accent)',
                          }}
                        >
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-sm font-medium text-white">Automix Transitions</div>
                          <div className="text-xs text-zinc-400">
                            Smoothly fades volume across track entrances
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={automixEnabled}
                        onClick={() => {
                          toggleAutomix();
                          onNotify(automixEnabled ? 'Automix disabled' : 'Automix enabled');
                        }}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                          automixEnabled ? 'bg-emerald-500' : 'bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            automixEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
