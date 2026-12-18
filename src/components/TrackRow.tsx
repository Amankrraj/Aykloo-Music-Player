import {
  Check,
  Download,
  Heart,
  ListPlus,
  Loader2,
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
}: TrackRowProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    downloadTrack,
    downloadingIds,
    offlineTrackIds,
  } = useAudioPlayer();
  const { user, favoriteIds, toggleFavorite } = useCloudLibrary();

  const isCurrent = currentTrack?.id === track.id;
  const isActivePlaying = isCurrent && isPlaying;
  const isFavorite = favoriteIds.has(track.id);
  const isDownloading = downloadingIds.has(track.id);
  const isOfflineSaved = offlineTrackIds.has(track.id);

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

  const handleDownloadClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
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
      className={`group flex items-center gap-3 md:gap-4 px-3 py-2.5 rounded-xl cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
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
        className={`w-7 shrink-0 flex items-center justify-center text-sm font-mono-tabular ${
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
        <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-slate-200 dark:bg-zinc-800">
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
              <span aria-hidden="true">·</span>
              <span className="shrink-0">{track.genre}</span>
            </>
          )}
          {!isNumbered && typeof track.playCount === 'number' && track.playCount > 0 && (
            <>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline shrink-0 tabular-nums">
                {formatCount(track.playCount)} plays
              </span>
            </>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={handleFavoriteClick}
          title={isFavorite ? 'Remove from Favorites' : 'Save to Favorites'}
          aria-label={isFavorite ? 'Remove from Favorites' : 'Save to Favorites'}
          className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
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
          className={`min-w-[36px] min-h-[36px] hidden sm:flex items-center justify-center rounded-lg opacity-70 md:opacity-0 md:group-hover:opacity-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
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
          className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)] ${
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
            title="Remove from playlist"
            aria-label="Remove from playlist"
            className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors ${
              atmospheric
                ? 'text-white/70 hover:text-rose-400 hover:bg-white/10'
                : 'text-slate-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}

        <span
          className={`w-11 text-right text-xs font-mono-tabular ${
            atmospheric ? 'text-white/55' : 'text-slate-500 dark:text-zinc-400 hidden sm:inline-block'
          }`}
        >
          {formatDuration(track.duration)}
        </span>
      </div>
    </div>
  );
}
