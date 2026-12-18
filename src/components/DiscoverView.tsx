import { Download, Loader2, Play, RefreshCw } from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { TrackRow } from './TrackRow';

const GENRES = ['All', 'International', 'Hindi', 'Punjabi', 'Pop', 'Hip-Hop/Rap', 'Electronic', 'Lo-Fi', 'Rock', 'Ambient'];

interface DiscoverViewProps {
  tracks: Track[];
  selectedGenre: string;
  onSelectGenre: (genre: string) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onOpenAlbum?: (albumId: string, seedTrack?: Track) => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function DiscoverView({
  tracks,
  selectedGenre,
  onSelectGenre,
  loading,
  error,
  onRetry,
  onOpenAddToPlaylist,
  onOpenAlbum,
  onNotify,
  onRequireAuth,
}: DiscoverViewProps) {
  const { playTrack, downloadTrack, downloadingIds } = useAudioPlayer();

  const spotlight = tracks[0] || null;
  const featuredCards = tracks.slice(0, 4);

  return (
    <div className="space-y-8">
      {/* Hero Spotlight */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 min-h-[260px] md:min-h-[300px] flex items-end">
        <img
          src="/src/assets/images/hero_auris_studio_1797579574096.jpg"
          alt="Aykloo studio listening environment"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(9,9,11,0.92) 8%, rgba(9,9,11,0.58) 55%, rgba(9,9,11,0.28) 100%)',
          }}
        />

        <div className="relative z-10 w-full p-6 md:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-xl space-y-2">
            <p
              className="text-xs font-medium tracking-wide"
              style={{ color: 'var(--auris-accent)' }}
            >
              {spotlight ? `Spotlight · ${spotlight.genre}` : 'Lossless-Inspired Streaming'}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
              {spotlight ? spotlight.title : 'Pure Listening, Adaptive Atmosphere'}
            </h1>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {spotlight
                ? `${spotlight.artist} · ${spotlight.audioSpec}`
                : 'Stream full-length independent tracks, extract live album-art color palettes, and save MP3s for offline listening.'}
            </p>
          </div>

          {spotlight && (
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => playTrack(spotlight, tracks)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold shadow-lg transition-transform active:scale-95 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--auris-accent)',
                  color: 'var(--auris-accent-contrast)',
                }}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Now</span>
              </button>
              <button
                type="button"
                disabled={downloadingIds.has(spotlight.id)}
                onClick={async () => {
                  onNotify(`Downloading "${spotlight.title}"...`);
                  const ok = await downloadTrack(spotlight, true);
                  onNotify(ok ? `Downloaded "${spotlight.title}"` : 'Download failed');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                {downloadingIds.has(spotlight.id) ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Download</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Genre Segmented Filter Bar */}
      <section aria-label="Genre filters" className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {GENRES.map((genre) => {
          const active = selectedGenre === genre;
          return (
            <button
              key={genre}
              type="button"
              onClick={() => onSelectGenre(genre)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'text-white shadow-sm'
                  : 'bg-slate-200/70 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 hover:bg-slate-300/70 dark:hover:bg-white/[0.11]'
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
              {genre}
            </button>
          );
        })}
      </section>

      {/* Error State */}
      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-rose-700 dark:text-rose-300">
              Could not reach the online catalog
            </h3>
            <p className="text-xs text-rose-600/90 dark:text-rose-300/80 mt-0.5">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium hover:bg-rose-500 transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
            {[0, 1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-white/[0.03] p-3 space-y-3 animate-pulse"
              >
                <div className="aspect-square rounded-xl bg-slate-200 dark:bg-white/10" />
                <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-white/10" />
                <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-white/10" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Featured Cards Grid */}
      {!loading && featuredCards.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Featured Rotation
            </h2>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              {selectedGenre === 'All' ? 'Trending Worldwide' : selectedGenre}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
            {featuredCards.map((track) => (
              <div
                key={track.id}
                onClick={() => playTrack(track, tracks)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    playTrack(track, tracks);
                  }
                }}
                className="group rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] p-3 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auris-accent)]"
              >
                <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-3">
                  <ArtworkImage
                    src={track.artworkLargeUrl || track.artworkUrl}
                    alt={track.title}
                    className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-2.5">
                    <span
                      className="w-10 h-10 rounded-full flex items-center justify-center shadow-lg"
                      style={{
                        backgroundColor: 'var(--auris-accent)',
                        color: 'var(--auris-accent-contrast)',
                      }}
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                </div>
                <h3 className="text-sm font-semibold truncate text-slate-900 dark:text-zinc-100">
                  {track.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                  {track.artist} · {formatDuration(track.duration)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Full Trending Track List */}
      {!loading && tracks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Online Listening Chart
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-zinc-400">
              {tracks.length} tracks
            </span>
          </div>
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] p-1.5">
            {tracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                trackList={tracks}
                sourceLabel={selectedGenre === 'All' ? 'Discover · Trending' : `Discover · ${selectedGenre}`}
                onOpenAddToPlaylist={onOpenAddToPlaylist}
                onOpenAlbum={onOpenAlbum}
                onNotify={onNotify}
                onRequireAuth={onRequireAuth}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
