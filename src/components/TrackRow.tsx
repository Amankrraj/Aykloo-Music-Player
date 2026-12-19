import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  Heart,
  ListEnd,
  ListPlus,
  ListStart,
  Loader2,
  MoreVertical,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { formatCount, formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface TrackRowProps {
  track: Track;
  index: number;
  trackList: Track[];
  sourceLabel?: string;
  variant?: 'default' | 'numbered';
  atmospheric?: boolean;
  onOpenAddToPlaylist: (track: Track) => void;
  onOpenAlbum?: (albumId: string, seedTrack?: Track) => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
  onRemoveFromPlaylist?: () => void;
  removeLabel?: string;
}

export function TrackRow({
  track,
  index,
  trackList,
  sourceLabel,
  variant = 'default',
  atmospheric = false,
  onOpenAddToPlaylist,
  onOpenAlbum,
  onNotify,
  onRequireAuth,
  onRemoveFromPlaylist,
  removeLabel = 'Remove from playlist',
}: TrackRowProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    playNextInQueue,
    enqueueTrack,
    downloadTrack,
    downloadingIds,
    offlineTrackIds,
  } = useAudioPlayer();
  const { user, favoriteIds, toggleFavorite } = useCloudLibrary();

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isCurrent = currentTrack?.id === track.id;
  const isActivePlaying = isCurrent && isPlaying;
  const isFavorite = favoriteIds.has(track.id);
  const isDownloading = downloadingIds.has(track.id);
  const isOfflineSaved = offlineTrackIds.has(track.id);

  useEffect(() => {
    if (!menuOpen) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || menuBtnRef.current?.contains(target)) {
        return;
      }
      setMenuOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const handleScroll = () => setMenuOpen(false);

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [menuOpen]);

  const openMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = menuBtnRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 204;
      const estimatedHeight = 230;
      const openUp = window.innerHeight - rect.bottom < estimatedHeight && rect.top > estimatedHeight;
      const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.right - menuWidth));
      const top = openUp ? Math.max(12, rect.top - 8) : Math.min(window.innerHeight - 12, rect.bottom + 8);
      setMenuPos({ top, left, openUp });
    }
    setMenuOpen(true);
  };

  const handleRowPlay = () => {
    if (isCurrent) {
      togglePlayPause();
    } else {
      playTrack(track, trackList, sourceLabel);
    }
  };

  const handleFavoriteClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      onRequireAuth();
      return;
    }
    const ok = await toggleFavorite(track);
    if (ok) {
      onNotify(isFavorite ? 'Removed from Favorites' : 'Saved to Favorites');
    }
  };

  const handlePlayNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    const result = playNextInQueue(track);
    if (result === 'playing') onNotify(`Playing "${track.title}"`);
    else if (result === 'current') onNotify(`"${track.title}" is already playing`);
    else onNotify(`Playing "${track.title}" next`);
  };

  const handleAddToQueue = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    const result = enqueueTrack(track);
    if (result === 'playing') onNotify(`Playing "${track.title}"`);
    else if (result === 'current') onNotify(`"${track.title}" is already playing`);
    else if (result === 'exists') onNotify(`"${track.title}" is already in queue`);
    else onNotify(`Added "${track.title}" to queue`);
  };

  const handleDownloadClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    if (track.isLocalUpload) {
      onNotify('Already stored in your local offline library');
      return;
    }
    onNotify(`Downloading "${track.title}"...`);
    const ok = await downloadTrack(track, true);
    onNotify(ok ? `Downloaded "${track.title}"` : 'Download failed for this track');
  };

  const isNumbered = variant === 'numbered';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleRowPlay}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleRowPlay();
        }
      }}
      className={`group flex items-center gap-3 md:gap-4 px-2.5 sm:px-3 py-2.5 rounded-xl cursor-pointer transition-colors duration-150 active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
        atmospheric
          ? isCurrent
            ? 'bg-white/15'
            : 'hover:bg-white/[0.08]'
          : isCurrent
            ? 'bg-slate-200/70 dark:bg-white/[0.08]'
            : 'hover:bg-slate-100 dark:hover:bg-white/[0.045]'
      }`}
    >
      {/* Index / Equalizer / Play indicator */}
      <div
        className={`w-6 sm:w-7 shrink-0 flex items-center justify-center text-sm font-mono-tabular ${
          atmospheric ? 'text-white/60' : 'text-slate-400 dark:text-zinc-500'
        }`}
      >
        {isActivePlaying ? (
          <div className="flex items-end gap-0.5 h-3.5" aria-label="Playing">
            <span
              className="w-0.5 h-full rounded-full auris-eq-bar"
              style={{
                backgroundColor: atmospheric ? '#ffffff' : 'var(--auris-accent)',
                animationDelay: '0ms',
              }}
            />
            <span
              className="w-0.5 h-full rounded-full auris-eq-bar"
              style={{
                backgroundColor: atmospheric ? '#ffffff' : 'var(--auris-accent)',
                animationDelay: '220ms',
              }}
            />
            <span
              className="w-0.5 h-full rounded-full auris-eq-bar"
              style={{
                backgroundColor: atmospheric ? '#ffffff' : 'var(--auris-accent)',
                animationDelay: '440ms',
              }}
            />
          </div>
        ) : (
          <>
            <span className="group-hover:hidden tabular-nums">{index + 1}</span>
            <span
              className={`hidden group-hover:flex items-center justify-center ${
                atmospheric ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}
            >
              {isCurrent && isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
            </span>
          </>
        )}
      </div>

      {/* Artwork (omitted in clean numbered song listing mode) */}
      {!isNumbered && (
        <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-slate-200 dark:bg-zinc-800 ring-1 ring-black/5 dark:ring-white/[0.06]">
          <ArtworkImage src={track.artworkUrl} alt={track.title} className="w-full h-full" />
        </div>
      )}

      {/* Title & Clean Unboxed Metadata */}
      <div className="min-w-0 flex-1">
        <div
          className={`text-[15px] font-medium truncate ${
            atmospheric
              ? isCurrent
                ? 'font-semibold text-white'
                : 'text-white/95'
              : isCurrent
                ? 'font-semibold'
                : 'text-slate-900 dark:text-zinc-100'
          }`}
          style={!atmospheric && isCurrent ? { color: 'var(--auris-accent)' } : undefined}
        >
          {track.title}
        </div>
        <div
          className={`flex items-center gap-1.5 text-xs truncate mt-0.5 ${
            atmospheric ? 'text-white/60' : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          <span className="truncate">{track.artist}</span>
          {!isNumbered && track.albumId && track.albumName && onOpenAlbum && (
            <>
              <span aria-hidden="true" className="hidden md:inline">·</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenAlbum(track.albumId!, track);
                }}
                className="hidden md:inline truncate hover:underline hover:text-slate-800 dark:hover:text-zinc-200"
              >
                {track.albumName}
              </button>
            </>
          )}
          {!isNumbered && track.genre && (
            <>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline shrink-0">{track.genre}</span>
            </>
          )}
          {!isNumbered && typeof track.playCount === 'number' && track.playCount > 0 && (
            <>
              <span aria-hidden="true" className="hidden md:inline">·</span>
              <span className="hidden md:inline shrink-0 tabular-nums">
                {formatCount(track.playCount)} plays
              </span>
            </>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        <button
          type="button"
          onClick={handleFavoriteClick}
          title={isFavorite ? 'Remove from Favorites' : 'Save to Favorites'}
          aria-label={isFavorite ? 'Remove from Favorites' : 'Save to Favorites'}
          className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
            isFavorite
              ? 'opacity-100'
              : atmospheric
                ? 'opacity-70 md:opacity-0 md:group-hover:opacity-100 text-white/75 hover:bg-white/10'
                : 'opacity-70 md:opacity-0 md:group-hover:opacity-100 hover:bg-slate-200/70 dark:hover:bg-white/10'
          }`}
          style={
            isFavorite
              ? { color: atmospheric ? '#fb7185' : 'var(--auris-accent)' }
              : undefined
          }
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>

        {/* Desktop quick Play Next & Add to Queue */}
        <button
          type="button"
          onClick={handlePlayNext}
          title="Play next"
          aria-label={`Play ${track.title} next`}
          className={`min-w-[34px] min-h-[34px] hidden lg:flex items-center justify-center rounded-lg opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
            atmospheric
              ? 'text-white/75 hover:text-white hover:bg-white/10'
              : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
          }`}
        >
          <ListStart className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleAddToQueue}
          title="Add to queue"
          aria-label={`Add ${track.title} to queue`}
          className={`min-w-[34px] min-h-[34px] hidden lg:flex items-center justify-center rounded-lg opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
            atmospheric
              ? 'text-white/75 hover:text-white hover:bg-white/10'
              : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
          }`}
        >
          <ListEnd className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!user) {
              onRequireAuth();
              return;
            }
            onOpenAddToPlaylist(track);
          }}
          title="Add to playlist"
          aria-label="Add to playlist"
          className={`min-w-[34px] min-h-[34px] hidden sm:flex items-center justify-center rounded-lg opacity-70 md:opacity-0 md:group-hover:opacity-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
            atmospheric
              ? 'text-white/75 hover:bg-white/10'
              : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
          }`}
        >
          <ListPlus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleDownloadClick}
          disabled={isDownloading}
          title={isOfflineSaved ? 'Saved offline — click to download again' : 'Download & save offline'}
          aria-label="Download track"
          className={`min-w-[34px] min-h-[34px] hidden sm:flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
            isOfflineSaved
              ? 'text-emerald-400 hover:bg-white/10'
              : atmospheric
                ? 'opacity-70 md:opacity-0 md:group-hover:opacity-100 text-white/75 hover:bg-white/10'
                : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
          }`}
        >
          {isDownloading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isOfflineSaved ? (
            <Check className="w-4 h-4" />
          ) : (
            <Download className="w-4 h-4" />
          )}
        </button>

        {onRemoveFromPlaylist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveFromPlaylist();
            }}
            title={removeLabel}
            aria-label={removeLabel}
            className={`min-w-[34px] min-h-[34px] hidden sm:flex items-center justify-center rounded-lg transition-colors ${
              atmospheric
                ? 'text-white/70 hover:text-rose-400 hover:bg-white/10'
                : 'text-slate-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}

        {/* Always-accessible compact menu trigger (mobile & desktop) */}
        <button
          ref={menuBtnRef}
          type="button"
          onClick={openMenu}
          title="More options"
          aria-label={`More options for ${track.title}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
            menuOpen
              ? atmospheric
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 dark:bg-white/15 text-slate-900 dark:text-white'
              : atmospheric
                ? 'text-white/70 hover:text-white hover:bg-white/10'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10'
          }`}
        >
          <MoreVertical className="w-4 h-4" />
        </button>

        <span
          className={`w-11 text-right text-xs font-mono-tabular ${
            atmospheric ? 'text-white/55' : 'text-slate-500 dark:text-zinc-400 hidden sm:inline-block'
          }`}
        >
          {formatDuration(track.duration)}
        </span>
      </div>

      {/* Floating Portal Menu (never clipped by scroll containers) */}
      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Actions for ${track.title}`}
            onClick={(e) => e.stopPropagation()}
            className="auris-menu-in fixed z-[100] w-[204px] rounded-2xl border border-white/15 bg-[#151519]/95 backdrop-blur-2xl shadow-[0_18px_48px_rgba(0,0,0,0.65)] p-1.5 text-sm text-zinc-100"
            style={{
              left: `${menuPos.left}px`,
              top: `${menuPos.top}px`,
              transform: menuPos.openUp ? 'translateY(-100%)' : undefined,
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={handlePlayNext}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 active:bg-white/15 text-left transition-colors"
            >
              <ListStart className="w-4 h-4 text-white/80 shrink-0" />
              <span className="font-medium">Play next</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleAddToQueue}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 active:bg-white/15 text-left transition-colors"
            >
              <ListEnd className="w-4 h-4 text-white/80 shrink-0" />
              <span className="font-medium">Add to queue</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                if (!user) {
                  onRequireAuth();
                  return;
                }
                onOpenAddToPlaylist(track);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 active:bg-white/15 text-left transition-colors"
            >
              <ListPlus className="w-4 h-4 text-white/80 shrink-0" />
              <span className="font-medium">Add to playlist</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleDownloadClick}
              disabled={isDownloading}
              className="w-full sm:hidden flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 active:bg-white/15 text-left transition-colors disabled:opacity-50"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : isOfflineSaved ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Download className="w-4 h-4 text-white/80 shrink-0" />
              )}
              <span className="font-medium">
                {isOfflineSaved ? 'Saved offline' : 'Download'}
              </span>
            </button>

            {onRemoveFromPlaylist && (
              <div className="my-1 border-t border-white/10 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                    onRemoveFromPlaylist();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-rose-400 hover:bg-rose-500/15 active:bg-rose-500/20 text-left transition-colors"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span className="font-medium">{removeLabel}</span>
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

