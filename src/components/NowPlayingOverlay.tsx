import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Heart,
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
} from 'lucide-react';
import { type EqPreset, useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { AurisPlayerDeck, type PlayerPanelMode } from './AurisPlayerDeck';

const EQ_PRESETS: EqPreset[] = ['Flat', 'Warm Bass', 'Studio Clarity', 'Vocal Boost', 'Late Night'];

interface LyricLine {
  timeSec: number;
  text: string;
}

function parseLrc(lrc: string): LyricLine[] {
  const rows: LyricLine[] = [];
  const lines = lrc.split('\n');
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  for (const raw of lines) {
    const matches = Array.from(raw.matchAll(tagRegex));
    const text = raw.replace(tagRegex, '').trim();
    if (!matches.length || !text) continue;
    for (const m of matches) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const fracRaw = m[3] || '0';
      const frac = parseInt(fracRaw.padEnd(3, '0').slice(0, 3), 10) / 1000;
      rows.push({ timeSec: mins * 60 + secs + frac, text });
    }
  }
  return rows.sort((a, b) => a.timeSec - b.timeSec);
}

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
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [syncedRaw, setSyncedRaw] = useState<string | null>(null);
  const [plainLyrics, setPlainLyrics] = useState<string | null>(null);
  const [isInstrumental, setIsInstrumental] = useState(false);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!currentTrack || !isNowPlayingOpen || rightPanel !== 'lyrics') return;
    let cancelled = false;
    setLyricsLoading(true);
    setSyncedRaw(null);
    setPlainLyrics(null);
    setIsInstrumental(false);

    fetch(
      `/api/lyrics?title=${encodeURIComponent(currentTrack.title)}&artist=${encodeURIComponent(currentTrack.artist)}`
    )
      .then((r) => r.json())
      .then((data: { instrumental?: boolean; syncedLyrics?: string | null; plainLyrics?: string | null }) => {
        if (cancelled) return;
        setIsInstrumental(Boolean(data.instrumental));
        setSyncedRaw(data.syncedLyrics || null);
        setPlainLyrics(data.plainLyrics || null);
      })
      .catch(() => {
        // Leave empty state cleanly
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack, isNowPlayingOpen, rightPanel]);

  const parsedLyrics = useMemo(() => (syncedRaw ? parseLrc(syncedRaw) : []), [syncedRaw]);

  const activeLyricIdx = useMemo(() => {
    if (parsedLyrics.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < parsedLyrics.length; i++) {
      if (parsedLyrics[i].timeSec <= currentTime + 0.25) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [parsedLyrics, currentTime]);

  useEffect(() => {
    if (rightPanel === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, rightPanel]);

  if (!isNowPlayingOpen || !currentTrack) return null;

  const isFav = favoriteIds.has(currentTrack.id);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const upNextTrack =
    queue.length > 1 ? queue[(currentIndex + 1) % queue.length] : null;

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
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 30% 50%, rgba(var(--auris-accent-rgb), 0.25), transparent 60%), rgba(10, 11, 13, 0.78)`,
            }}
          />
        </div>

        {/* Horizontal 50/50 Split Player Card */}
        <div className="relative z-10 w-full max-w-[880px] h-[min(86dvh,450px)] min-h-[250px] rounded-2xl overflow-hidden border border-white/10 bg-[#101214] shadow-[0_32px_90px_rgba(0,0,0,0.8)] grid grid-cols-12">
          {/* Left Full-Bleed Artwork with Smooth Right Edge Fade */}
          <div className="col-span-5 relative h-full overflow-hidden bg-black">
            <ArtworkImage
              src={currentTrack.artworkLargeUrl || currentTrack.artworkUrl}
              alt={currentTrack.title}
              className={`w-full h-full object-cover transition-transform duration-700 ${
                isPlaying ? 'scale-100' : 'scale-[0.97]'
              }`}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(90deg, rgba(16,18,20,0) 52%, rgba(16,18,20,0.72) 84%, #101214 100%)',
              }}
            />
          </div>

          {/* Right Obsidian Control Panel */}
          <div className="col-span-7 flex flex-col justify-between px-3.5 sm:px-6 md:px-8 py-2.5 sm:py-4 md:py-5 bg-[#101214] overflow-hidden">
            {/* Top Row: < Back, "Now Playing", Vertical/Horizontal Switch + Quick Icons */}
            <header className="flex items-center justify-between gap-1.5 shrink-0">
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
                  : rightPanel === 'lyrics'
                    ? 'Synced Lyrics'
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
                  onClick={() => setRightPanel((p) => (p === 'lyrics' ? 'controls' : 'lyrics'))}
                  aria-label="Synced Lyrics"
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors ${
                    rightPanel === 'lyrics'
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-400 hover:text-white hover:bg-white/10'
                  }`}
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
                <div className="space-y-2.5 sm:space-y-5 my-auto">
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
                      <Heart
                        className={`w-4 h-4 sm:w-5 sm:h-5 ${
                          isFav ? 'fill-current text-rose-500' : 'text-zinc-400 hover:text-white'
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
                    className="hidden md:flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] cursor-pointer transition-colors shrink-0"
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
              <div className="flex-1 overflow-y-auto py-2 pr-1">
                {rightPanel === 'lyrics' && (
                  <div className="space-y-2">
                    {lyricsLoading ? (
                      <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Searching synced lyrics...</span>
                      </div>
                    ) : isInstrumental ? (
                      <div className="py-12 text-center text-xs text-zinc-400">
                        Instrumental track — no vocal lyrics.
                      </div>
                    ) : parsedLyrics.length > 0 ? (
                      parsedLyrics.map((line, i) => {
                        const active = i === activeLyricIdx;
                        return (
                          <button
                            key={`${line.timeSec}-${i}`}
                            ref={active ? activeLyricRef : undefined}
                            type="button"
                            onClick={() => seekTo(line.timeSec)}
                            className={`block w-full text-left py-1 px-2 rounded-lg transition-all ${
                              active ? 'text-base font-bold' : 'text-xs text-zinc-400 hover:text-white'
                            }`}
                            style={active ? { color: 'var(--auris-accent)' } : undefined}
                          >
                            {line.text}
                          </button>
                        );
                      })
                    ) : plainLyrics ? (
                      <div className="whitespace-pre-line text-xs text-zinc-200 leading-relaxed">
                        {plainLyrics}
                      </div>
                    ) : (
                      <div className="py-12 text-center text-xs text-zinc-400">
                        No synchronized lyrics found for this track.
                      </div>
                    )}
                  </div>
                )}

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
      className="fixed inset-0 h-[100dvh] z-50 flex flex-col bg-[#08070A] text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
    >
      {/* Full-bleed Ambient Ink Atmospheric Backdrop */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <img
          src={currentTrack.artworkLargeUrl || currentTrack.artworkUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-125 blur-3xl opacity-45 transition-opacity duration-700"
        />
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 24%, rgba(var(--auris-accent-rgb), 0.34), transparent 64%), linear-gradient(180deg, rgba(10,8,12,0.55) 0%, rgba(10,8,12,0.68) 45%, rgba(8,7,10,0.96) 100%)`,
          }}
        />
      </div>

      {/* Main Responsive Stage */}
      <div
        className={`relative z-10 flex-1 w-full mx-auto flex flex-col lg:justify-center overflow-hidden ${
          rightPanel === 'controls' ? 'max-w-[460px]' : 'max-w-5xl lg:px-8 overflow-y-auto'
        }`}
      >
        <div
          className={`flex-1 lg:flex-none grid gap-0 lg:gap-8 items-stretch ${
            rightPanel === 'controls' ? 'grid-cols-1 h-full lg:h-auto' : 'grid-cols-1 lg:grid-cols-12 lg:py-6'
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

          {/* Secondary Panel (Lyrics, Queue, or Audio DSP & EQ) */}
          {rightPanel !== 'controls' && (
            <div className="lg:col-span-7 flex flex-col justify-center p-4 sm:p-6 lg:p-0 min-h-full lg:min-h-0 lg:h-[min(88dvh,780px)]">
              {rightPanel === 'lyrics' && (
                <div
                  className="rounded-3xl border border-white/15 backdrop-blur-2xl p-6 h-full max-h-[84dvh] lg:max-h-full flex flex-col shadow-2xl"
                  style={{ backgroundColor: 'rgba(14, 12, 18, 0.84)' }}
                >
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
                    <div className="min-w-0 pr-4">
                      <h3 className="font-display text-lg font-bold text-white">
                        Synced Lyrics
                      </h3>
                      <p className="text-xs text-zinc-400 truncate">
                        {currentTrack.title} · {currentTrack.artist}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRightPanel('controls')}
                      className="text-xs font-semibold text-white hover:bg-white/20 px-3.5 py-2 rounded-xl bg-white/10 shrink-0"
                    >
                      Back to Player
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2.5 pr-2 py-4">
                    {lyricsLoading ? (
                      <div className="h-full flex items-center justify-center gap-2 text-sm text-zinc-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Searching synced lyrics...</span>
                      </div>
                    ) : isInstrumental ? (
                      <div className="h-full flex items-center justify-center text-sm text-zinc-400">
                        Instrumental track — no vocal lyrics.
                      </div>
                    ) : parsedLyrics.length > 0 ? (
                      parsedLyrics.map((line, i) => {
                        const active = i === activeLyricIdx;
                        return (
                          <button
                            key={`${line.timeSec}-${i}`}
                            ref={active ? activeLyricRef : undefined}
                            type="button"
                            onClick={() => seekTo(line.timeSec)}
                            className={`block w-full text-left py-1.5 px-2.5 rounded-xl transition-all duration-200 ${
                              active
                                ? 'text-xl sm:text-2xl font-bold scale-[1.01]'
                                : 'text-sm sm:text-base text-zinc-400/80 hover:text-zinc-200'
                            }`}
                            style={active ? { color: 'var(--auris-accent)' } : undefined}
                          >
                            {line.text}
                          </button>
                        );
                      })
                    ) : plainLyrics ? (
                      <div className="whitespace-pre-line text-sm sm:text-base text-zinc-200 leading-relaxed px-2">
                        {plainLyrics}
                      </div>
                    ) : (
                      <div className="h-full flex items-center justify-center text-center text-sm text-zinc-400 px-6">
                        No synchronized lyrics found in the public catalog for this track.
                      </div>
                    )}
                  </div>
                </div>
              )}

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
