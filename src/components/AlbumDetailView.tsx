import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Heart,
  ListPlus,
  Loader2,
  MoreVertical,
  Pause,
  Play,
  Shuffle,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { extractPaletteFromImage } from '../lib/colorExtractor';
import { formatDuration } from '../lib/formatters';
import type { AlbumDetail, Track } from '../types/music';

interface AlbumDetailViewProps {
  albumId: string;
  seedTrack?: Track | null;
  onBack: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function AlbumDetailView({
  albumId,
  seedTrack,
  onBack,
  onOpenAddToPlaylist,
  onNotify,
  onRequireAuth,
}: AlbumDetailViewProps) {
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

  const [album, setAlbum] = useState<AlbumDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [heroRgb, setHeroRgb] = useState<string>('115, 38, 128');
  const [downloadingAll, setDownloadingAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/albums/${encodeURIComponent(albumId)}`)
      .then(async (r) => {
        const data = (await r.json()) as { album?: AlbumDetail; error?: string };
        if (!r.ok || !data.album) throw new Error(data.error || 'Could not load album');
        if (!cancelled) setAlbum(data.album);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load album');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [albumId]);

  const coverUrl = album?.artworkUrl || seedTrack?.artworkLargeUrl || seedTrack?.artworkUrl || '';

  useEffect(() => {
    if (!coverUrl) return;
    let cancelled = false;
    extractPaletteFromImage(coverUrl, 'dark').then((pal) => {
      if (!cancelled && pal) {
        setHeroRgb(pal.accentRgb);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [coverUrl]);

  const tracks = album?.tracks || (seedTrack ? [seedTrack] : []);
  const title = album?.title || seedTrack?.albumName || seedTrack?.title || 'Album';
  const year = album?.year || seedTrack?.year || '2025';

  const handlePlayAll = () => {
    if (tracks.length === 0) return;
    playTrack(tracks[0], tracks, `${title} · Album`);
  };

  const handleShufflePlay = () => {
    if (tracks.length === 0) return;
    const shuffled = [...tracks].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled, `${title} · Shuffle`);
    onNotify(`Shuffling ${title}`);
  };

  const handleDownloadAlbum = async () => {
    if (tracks.length === 0 || downloadingAll) return;
    setDownloadingAll(true);
    onNotify(`Caching ${tracks.length} tracks from "${title}" offline...`);
    let count = 0;
    for (const t of tracks.slice(0, 12)) {
      const ok = await downloadTrack(t, false);
      if (ok) count++;
    }
    setDownloadingAll(false);
    onNotify(`Saved ${count} songs from "${title}" to Offline Library`);
  };

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-white/10 text-white shadow-2xl min-h-[78vh]"
      style={{
        background: `linear-gradient(180deg, rgba(${heroRgb}, 0.55) 0%, rgba(${heroRgb}, 0.34) 45%, #110E14 100%)`,
      }}
    >
      {/* Blurred Full-Bleed Hero Backdrop */}
      <div className="relative">
        {coverUrl && (
          <div className="relative h-[320px] sm:h-[380px] w-full overflow-hidden">
            <img
              src={coverUrl}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center scale-105"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(180deg, rgba(12,10,16,0.45) 0%, rgba(${heroRgb}, 0.18) 38%, rgba(${heroRgb}, 0.85) 85%, rgba(${heroRgb}, 0.96) 100%)`,
              }}
            />
          </div>
        )}

        {/* Top Bar Overlay */}
        <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 sm:px-6 pt-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md flex items-center justify-center text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {tracks[0] && (
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onRequireAuth();
                  return;
                }
                onOpenAddToPlaylist(tracks[0]);
              }}
              aria-label="Add to playlist"
              className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md flex items-center justify-center text-white transition-colors"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Centered Album Header & Action Pill Bar (just like Auris Album screen) */}
        <div className="relative z-10 -mt-20 px-6 pb-6 text-center space-y-4">
          <div className="space-y-1.5 max-w-xl mx-auto">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white drop-shadow-md">
              {title}
            </h1>
            <p className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-white/75">
              ALBUM · {year} · {tracks.length} {tracks.length === 1 ? 'SONG' : 'SONGS'}
            </p>
            {album?.artist && (
              <p className="text-xs sm:text-sm text-white/80 font-medium">{album.artist}</p>
            )}
          </div>

          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleShufflePlay}
              disabled={tracks.length === 0}
              aria-label="Shuffle Album"
              className="w-12 h-12 rounded-full bg-black/30 hover:bg-black/45 border border-white/10 backdrop-blur-xl flex items-center justify-center text-white transition-transform active:scale-95 disabled:opacity-40"
            >
              <Shuffle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handlePlayAll}
              disabled={tracks.length === 0}
              className="inline-flex items-center justify-center gap-2.5 px-8 py-3 rounded-full bg-black/35 hover:bg-black/50 border border-white/15 backdrop-blur-xl text-white font-semibold text-sm shadow-xl transition-transform active:scale-95 disabled:opacity-40"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadAlbum}
              disabled={tracks.length === 0 || downloadingAll}
              aria-label="Download Album Offline"
              className="w-12 h-12 rounded-full bg-black/30 hover:bg-black/45 border border-white/10 backdrop-blur-xl flex items-center justify-center text-white transition-transform active:scale-95 disabled:opacity-40"
            >
              {downloadingAll ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Download className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Numbered Clean Tracklist (matching reference: index + Title/Artist without row boxes) */}
      <div className="px-3 sm:px-6 pb-8 pt-2">
        {loading && (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-white/75">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading album tracks...</span>
          </div>
        )}

        {error && !loading && (
          <div className="p-4 rounded-2xl bg-black/30 text-center text-xs text-rose-200">
            {error}
          </div>
        )}

        {!loading && tracks.length > 0 && (
          <div className="divide-y divide-white/[0.08]">
            {tracks.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              const isFav = favoriteIds.has(track.id);
              const isDownloading = downloadingIds.has(track.id);
              const isOffline = offlineTrackIds.has(track.id);

              return (
                <div
                  key={track.id}
                  onClick={() =>
                    isCurrent
                      ? togglePlayPause()
                      : playTrack(track, tracks, `${title} · Album`)
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (isCurrent) togglePlayPause();
                      else playTrack(track, tracks, `${title} · Album`);
                    }
                  }}
                  className={`group flex items-center gap-3.5 px-3 py-3 rounded-xl cursor-pointer transition-colors ${
                    isCurrent ? 'bg-white/12' : 'hover:bg-white/[0.07]'
                  }`}
                >
                  {/* Numbered Index / Playing Icon */}
                  <div className="w-7 text-center shrink-0">
                    {isCurrent ? (
                      isPlaying ? (
                        <Pause className="w-4 h-4 mx-auto fill-current text-white" />
                      ) : (
                        <Play className="w-4 h-4 mx-auto fill-current text-white" />
                      )
                    ) : (
                      <span className="text-sm font-mono-tabular text-white/55 group-hover:text-white">
                        {idx + 1}
                      </span>
                    )}
                  </div>

                  {/* Clean Track Title & Artist */}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[15px] font-medium truncate ${
                        isCurrent ? 'text-white font-semibold' : 'text-white/95'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="text-xs text-white/60 truncate mt-0.5">{track.artist}</div>
                  </div>

                  {/* Subtle Duration & Quick Actions */}
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        if (!user) {
                          onRequireAuth();
                          return;
                        }
                        const ok = await toggleFavorite(track);
                        if (ok) onNotify(isFav ? 'Removed from Favorites' : 'Saved to Favorites');
                      }}
                      aria-label="Favorite"
                      className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition-opacity ${
                        isFav
                          ? 'opacity-100 text-rose-400'
                          : 'opacity-0 group-hover:opacity-100 text-white/70 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        onNotify(`Downloading "${track.title}"...`);
                        const ok = await downloadTrack(track, true);
                        onNotify(ok ? `Downloaded "${track.title}"` : 'Download failed');
                      }}
                      disabled={isDownloading}
                      aria-label="Download"
                      className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition-opacity ${
                        isOffline
                          ? 'opacity-100 text-emerald-400'
                          : 'opacity-65 sm:opacity-0 sm:group-hover:opacity-100 text-white/70 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {isDownloading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isOffline ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!user) {
                          onRequireAuth();
                          return;
                        }
                        onOpenAddToPlaylist(track);
                      }}
                      aria-label="Add to playlist"
                      className="hidden sm:flex min-w-[34px] min-h-[34px] items-center justify-center rounded-lg opacity-0 group-hover:opacity-100 text-white/70 hover:text-white hover:bg-white/10 transition-opacity"
                    >
                      <ListPlus className="w-4 h-4" />
                    </button>

                    <span className="text-xs font-mono-tabular text-white/50 w-10 text-right">
                      {formatDuration(track.duration)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
