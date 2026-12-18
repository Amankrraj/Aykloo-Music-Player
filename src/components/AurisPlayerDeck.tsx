import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Disc,
  Disc3,
  Download,
  FastForward,
  Heart,
  Infinity as InfinityIcon,
  ListMusic,
  ListPlus,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  Mic2,
  MoreHorizontal,
  Music,
  Palette,
  Pause,
  Play,
  Radio,
  RectangleHorizontal,
  RectangleVertical,
  Repeat,
  Repeat1,
  Rewind,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type EqPreset, useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

export type PlayerPanelMode = 'controls' | 'queue' | 'audio' | 'lyrics';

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

interface AurisPlayerDeckProps {
  variant: 'docked' | 'fullscreen';
  activePanel?: PlayerPanelMode;
  onChangePanel?: (panel: PlayerPanelMode) => void;
  onOpenCustomization: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onOpenAlbum?: (albumId: string, seedTrack?: Track) => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function AurisPlayerDeck({
  variant,
  activePanel,
  onChangePanel,
  onOpenCustomization,
  onOpenAddToPlaylist,
  onOpenAlbum,
  onNotify,
  onRequireAuth,
}: AurisPlayerDeckProps) {
  const {
    currentTrack,
    queue,
    currentIndex,
    playingFrom,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeat,
    eqPreset,
    setEqPreset,
    singMode,
    toggleSingMode,
    automixEnabled,
    toggleAutomix,
    audioError,
    setIsNowPlayingOpen,
    playerCardLayout,
    setPlayerCardLayout,
    setIsClassipodOpen,
    playTrack,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    downloadTrack,
    downloadingIds,
    offlineTrackIds,
  } = useAudioPlayer();

  const { user, favoriteIds, toggleFavorite } = useCloudLibrary();
  const [internalPanel, setInternalPanel] = useState<PlayerPanelMode>('controls');
  const panel = activePanel ?? internalPanel;
  const setPanel = onChangePanel ?? setInternalPanel;

  const [menuOpen, setMenuOpen] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [syncedRaw, setSyncedRaw] = useState<string | null>(null);
  const [plainLyrics, setPlainLyrics] = useState<string | null>(null);
  const [isInstrumental, setIsInstrumental] = useState(false);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!currentTrack) return;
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
        // Ignore transient lyrics fetch errors
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist]);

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
    if (panel === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, panel]);

  useEffect(() => {
    setMenuOpen(false);
  }, [currentTrack?.id]);

  if (!currentTrack) {
    return (
      <div className="h-full rounded-[32px] border border-slate-200 dark:border-white/10 bg-[#110F16] text-white flex flex-col items-center justify-center p-8 text-center">
        <Disc3 className="w-10 h-10 text-zinc-500 mb-3 animate-spin" style={{ animationDuration: '6s' }} />
        <p className="text-sm font-medium text-zinc-300">Loading Aykloo Audio Deck...</p>
      </div>
    );
  }

  const isFav = favoriteIds.has(currentTrack.id);
  const isDownloading = downloadingIds.has(currentTrack.id);
  const isOffline = offlineTrackIds.has(currentTrack.id);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const liveLyricPeek =
    activeLyricIdx >= 0
      ? parsedLyrics[activeLyricIdx]?.text
      : parsedLyrics[0]?.text ||
        (plainLyrics ? plainLyrics.split('\n').find((l) => l.trim().length > 0) : null) ||
        (isInstrumental ? 'Instrumental · Hi-Res Audio' : null);

  // In docked mode, secondary views (Lyrics/Queue/Audio) render right inside the deck card
  const showInlineSheet = variant === 'docked' && panel !== 'controls';

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden text-white ${
        variant === 'docked'
          ? 'h-full rounded-[32px] border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.55)]'
          : 'h-full lg:h-[min(88dvh,780px)] lg:rounded-[34px] lg:border lg:border-white/15 lg:shadow-[0_32px_90px_rgba(0,0,0,0.75)]'
      }`}
      style={{
        backgroundColor: '#0B090F',
      }}
    >
      {showInlineSheet ? (
        <div
          className="flex-1 flex flex-col p-5 overflow-hidden"
          style={{
            background: `linear-gradient(180deg, rgba(var(--auris-accent-rgb), 0.24) 0%, #0B090F 38%)`,
          }}
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10 shrink-0">
            <div className="min-w-0 pr-2">
              <h3 className="font-display text-base font-bold text-white truncate">
                {panel === 'lyrics'
                  ? 'Synced Lyrics'
                  : panel === 'queue'
                    ? `Up Next · ${queue.length}`
                    : 'Audio Fidelity & DSP'}
              </h3>
              <p className="text-[11px] text-zinc-400 truncate">
                {currentTrack.title} · {currentTrack.artist}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPanel('controls')}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white shrink-0"
            >
              Player
            </button>
          </div>

          {panel === 'lyrics' && (
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 py-2">
              {lyricsLoading ? (
                <div className="h-full flex items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading lyrics...</span>
                </div>
              ) : isInstrumental ? (
                <div className="h-full flex items-center justify-center text-xs text-zinc-400">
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
                        active ? 'text-base font-bold' : 'text-xs text-zinc-400 hover:text-zinc-200'
                      }`}
                      style={active ? { color: 'var(--auris-accent)' } : undefined}
                    >
                      {line.text}
                    </button>
                  );
                })
              ) : plainLyrics ? (
                <div className="whitespace-pre-line text-xs text-zinc-200 leading-relaxed px-1">
                  {plainLyrics}
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-center text-xs text-zinc-400 px-4">
                  No synchronized lyrics found for this track.
                </div>
              )}
            </div>
          )}

          {panel === 'queue' && (
            <div className="flex-1 overflow-y-auto space-y-1 pr-1">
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
                    <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-zinc-800">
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

          {panel === 'audio' && (
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              <div className="grid grid-cols-2 gap-2">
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
                    <div>
                      <div className="text-xs font-semibold text-white">Sing Mode</div>
                      <div className="text-[11px] text-zinc-400">Vocal attenuation</div>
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
                    className={`w-10 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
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
                    <div>
                      <div className="text-xs font-semibold text-white">Automix</div>
                      <div className="text-[11px] text-zinc-400">Smooth track transitions</div>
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
                    className={`w-10 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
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
      ) : (
        <div className="relative flex-1 flex flex-col justify-between overflow-hidden">
          {/* Full-Bleed Smoked-Glass Ambient Backdrop Underneath */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <img
              src={currentTrack.artworkLargeUrl || currentTrack.artworkUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-150 blur-3xl opacity-55"
            />
            <div className="absolute inset-0 bg-[#121417]/75" />
          </div>

          {/* Upper Full-Bleed Artwork Canvas Melting Smoothly Downward */}
          <div className="relative flex-1 min-h-[150px] sm:min-h-[210px] flex flex-col justify-between overflow-hidden">
            <div
              className={`absolute inset-0 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                isPlaying ? 'scale-100' : 'scale-[0.98]'
              }`}
            >
              <ArtworkImage
                src={currentTrack.artworkLargeUrl || currentTrack.artworkUrl}
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
            </div>

            {/* Subtle Top Scrim + Smooth Melt Into Smoked Glass Bottom */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(180deg, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.02) 22%, rgba(0,0,0,0.02) 55%, rgba(16,18,22,0.46) 78%, rgba(16,18,22,0.82) 94%, rgba(16,18,22,0.92) 100%)',
              }}
            />

            {/* Top Edge: Subtle Pill Grabber + Centered "Playing from" + Ghost Minimize/Expand */}
            <header className="relative z-10 px-4 pt-2.5 pb-1 space-y-1">
              <div className="w-9 h-1 rounded-full bg-white/55 mx-auto" aria-hidden="true" />
              <div className="flex items-center justify-between gap-2">
                {variant === 'fullscreen' ? (
                  <button
                    type="button"
                    onClick={() => setIsNowPlayingOpen(false)}
                    aria-label="Minimize Now Playing"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-white/60 hover:text-white transition-colors shrink-0"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsNowPlayingOpen(true)}
                    aria-label="Expand Now Playing"
                    title="Expand Full-Screen Player"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-white/60 hover:text-white transition-colors shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                )}

                <p className="text-[11px] font-medium tracking-wide text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] truncate px-2 text-center">
                  Playing from {playingFrom}
                </p>

                {/* Vertical / Horizontal Card Layout Switcher */}
                <div
                  role="group"
                  aria-label="Music card orientation"
                  className="inline-flex items-center rounded-full bg-black/40 backdrop-blur-md border border-white/15 p-0.5 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerCardLayout('vertical');
                      onNotify('Vertical music card');
                    }}
                    title="Vertical card"
                    aria-label="Vertical music card"
                    aria-pressed={playerCardLayout !== 'horizontal'}
                    className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                      playerCardLayout !== 'horizontal'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <RectangleVertical className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerCardLayout('horizontal');
                      setIsNowPlayingOpen(true);
                      onNotify('Horizontal music card');
                    }}
                    title="Horizontal card"
                    aria-label="Horizontal music card"
                    aria-pressed={playerCardLayout === 'horizontal'}
                    className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                      playerCardLayout === 'horizontal'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <RectangleHorizontal className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </header>

            {/* Bottom of Artwork: Crisp White Title + Soft Artist + Frosted "..." Button */}
            <div className="relative z-10 px-4 sm:px-5 pb-2.5 sm:pb-3 pt-8 sm:pt-14 flex items-end justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg sm:text-[22px] font-bold leading-tight truncate text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                  {currentTrack.title}
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                  <p className="text-sm sm:text-[15px] font-normal truncate text-white/75">
                    {currentTrack.artist}
                  </p>
                  {currentTrack.albumId && onOpenAlbum && (
                    <button
                      type="button"
                      onClick={() => {
                        if (variant === 'fullscreen') setIsNowPlayingOpen(false);
                        onOpenAlbum(currentTrack.albumId!, currentTrack);
                      }}
                      className="text-[11px] text-white/55 hover:text-white truncate hover:underline shrink-0"
                    >
                      · {currentTrack.albumName || 'Album'}
                    </button>
                  )}
                </div>
              </div>

              {/* Frosted Circular "..." Overflow Menu */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Track options"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-xl flex items-center justify-center text-white transition-colors"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {menuOpen && (
                  <div
                    className="absolute right-0 bottom-10 z-30 w-56 rounded-2xl border border-white/15 bg-[#16171C]/95 backdrop-blur-2xl p-1.5 shadow-2xl text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        if (!user) {
                          onRequireAuth();
                          return;
                        }
                        const ok = await toggleFavorite(currentTrack);
                        if (ok) onNotify(isFav ? 'Removed from Favorites' : 'Saved to Favorites');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current text-rose-400' : ''}`} />
                      <span>{isFav ? 'Remove Favorite' : 'Like Song'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        if (!user) {
                          onRequireAuth();
                          return;
                        }
                        onOpenAddToPlaylist(currentTrack);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      <span>Add to Playlist</span>
                    </button>

                    {currentTrack.albumId && onOpenAlbum && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          if (variant === 'fullscreen') setIsNowPlayingOpen(false);
                          onOpenAlbum(currentTrack.albumId!, currentTrack);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                      >
                        <Disc3 className="w-3.5 h-3.5" />
                        <span>View Album</span>
                      </button>
                    )}

                    {!currentTrack.isLocalUpload && (
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={async () => {
                          setMenuOpen(false);
                          onNotify(`Downloading "${currentTrack.title}"...`);
                          const ok = await downloadTrack(currentTrack, true);
                          onNotify(ok ? `Downloaded "${currentTrack.title}"` : 'Download failed');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                      >
                        {isOffline ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{isOffline ? 'Saved Offline · Download' : 'Download Song'}</span>
                      </button>
                    )}

                    <div className="my-1 border-t border-white/10" />

                    <button
                      type="button"
                      onClick={() => {
                        toggleShuffle();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>Shuffle</span>
                      </span>
                      {shuffle && <span className="text-[10px] text-emerald-400 font-semibold">ON</span>}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        cycleRepeat();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        {repeat === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
                        <span>Repeat</span>
                      </span>
                      {repeat !== 'off' && (
                        <span className="text-[10px] text-emerald-400 font-semibold uppercase">
                          {repeat}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        toggleAutomix();
                        setMenuOpen(false);
                        onNotify(automixEnabled ? 'Automix disabled' : 'Automix transitions enabled');
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <InfinityIcon className="w-3.5 h-3.5" />
                        <span>Automix</span>
                      </span>
                      {automixEnabled && <span className="text-[10px] text-emerald-400 font-semibold">ON</span>}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setPanel('audio');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Audio DSP &amp; Sing Mode</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        if (variant === 'fullscreen') setIsNowPlayingOpen(false);
                        setIsClassipodOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                    >
                      <Disc className="w-3.5 h-3.5" />
                      <span>Classipod Mode</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenCustomization();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>Theme &amp; Ink Settings</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Lower Smoked-Glass Controls Section */}
          <div className="relative z-10 px-4 sm:px-5 pt-1.5 sm:pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-2.5 sm:space-y-3.5 shrink-0 bg-gradient-to-b from-[#101216]/90 via-[#121418]/72 to-[#14161A]/85 backdrop-blur-xl">
            {audioError && (
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                {audioError}
              </div>
            )}

            {/* Clean White "♫ Lyrics >" Row */}
            <div className="min-h-[20px] flex items-center">
              <button
                type="button"
                onClick={() => setPanel('lyrics')}
                className="inline-flex items-center gap-1.5 text-left text-xs sm:text-[13px] font-semibold text-white/95 hover:text-white max-w-full transition-opacity"
              >
                <Music className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {lyricsLoading ? 'Lyrics' : liveLyricPeek || 'Lyrics'}
                </span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-white/60" />
              </button>
            </div>

            {/* Sleek White Scrubber Bar + Elapsed / Remaining Timestamps */}
            <div className="space-y-1">
              <div className="relative flex items-center h-4 group">
                <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-100"
                    style={{ width: `${progressPct}%` }}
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
                  style={{ color: '#FFFFFF' }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono-tabular text-white/60">
                <span>{formatDuration(currentTime)}</span>
                <span>-{formatDuration(Math.max(0, duration - currentTime))}</span>
              </div>
            </div>

            {/* Clean White Transport Controls: Rewind, Play/Pause, FastForward */}
            <div className="flex items-center justify-center gap-8 sm:gap-10 py-0.5">
              <button
                type="button"
                onClick={playPrev}
                aria-label="Previous track"
                className="w-11 h-11 flex items-center justify-center rounded-full text-white hover:bg-white/10 transition-transform active:scale-90"
              >
                <Rewind className="w-7 h-7 fill-current" />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-14 h-14 flex items-center justify-center rounded-full text-white hover:bg-white/10 transition-transform active:scale-90"
              >
                {isBuffering ? (
                  <Loader2 className="w-8 h-8 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-9 h-9 fill-current" />
                ) : (
                  <Play className="w-9 h-9 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={playNext}
                aria-label="Next track"
                className="w-11 h-11 flex items-center justify-center rounded-full text-white hover:bg-white/10 transition-transform active:scale-90"
              >
                <FastForward className="w-7 h-7 fill-current" />
              </button>
            </div>

            {/* Sleek White Volume Bar with Left & Right Speaker Icons */}
            <div className="flex items-center gap-2.5 px-0.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="w-6 h-6 flex items-center justify-center text-white/60 hover:text-white shrink-0"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume1 className="w-3.5 h-3.5" />
                )}
              </button>
              <div className="relative flex-1 flex items-center h-4 group">
                <div className="w-full h-1 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white/85"
                    style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Volume"
                  className="auris-slider absolute inset-0 w-full h-full opacity-0 group-hover:opacity-100 focus:opacity-100"
                  style={{ color: '#FFFFFF' }}
                />
              </div>
              <button
                type="button"
                onClick={() => setVolume(Math.min(1, volume + 0.15))}
                aria-label="Increase volume"
                className="w-6 h-6 flex items-center justify-center text-white/75 hover:text-white shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Minimalist 3-Icon Bottom Utility Row: Lyrics, Audio Output/DSP, Queue */}
            <div className="flex items-center justify-around pt-1 px-4">
              <button
                type="button"
                onClick={() => setPanel(panel === 'lyrics' ? 'controls' : 'lyrics')}
                aria-label="Lyrics"
                title="Synced Lyrics"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  panel === 'lyrics'
                    ? 'bg-white/20 text-white'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <MessageSquareQuote className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => setPanel(panel === 'audio' ? 'controls' : 'audio')}
                aria-label="Audio Output & DSP"
                title="Audio Output & DSP"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  panel === 'audio'
                    ? 'bg-white/20 text-white'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                <Radio className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setPanel(panel === 'queue' ? 'controls' : 'queue')}
                aria-label="Up Next Queue"
                title="Up Next Queue"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  panel === 'queue'
                    ? 'bg-white/20 text-white'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <ListMusic className="w-[18px] h-[18px]" />
              </button>
            </div>

            {/* Bottom Device Indicator */}
            <div className="text-center pt-0.5">
              <span className="text-[11px] font-medium text-white/60 md:hidden">This phone</span>
              <span className="hidden md:inline lg:hidden text-[11px] font-medium text-white/60">This tablet</span>
              <span className="hidden lg:inline text-[11px] font-medium text-white/60">This laptop</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
