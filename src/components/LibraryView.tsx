import { useState } from 'react';
import {
  Download,
  Heart,
  ListMusic,
  LogIn,
  Play,
  Sparkles,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import type { Track } from '../types/music';
import { DownloadsView } from './DownloadsView';
import { PlaylistsView } from './PlaylistsView';
import { TrackRow } from './TrackRow';

type LibrarySection = 'all' | 'favorites' | 'playlists' | 'downloads';

interface LibraryViewProps {
  showReplay: boolean;
  onCreatePlaylist: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function LibraryView({
  showReplay,
  onCreatePlaylist,
  onOpenAddToPlaylist,
  onNotify,
  onRequireAuth,
}: LibraryViewProps) {
  const { user, favorites, playlists, signInWithGoogle } = useCloudLibrary();
  const { playTrack, offlineTracks, playHistory } = useAudioPlayer();
  const [section, setSection] = useState<LibrarySection>('all');

  const topGenre = (() => {
    const counts = new Map<string, number>();
    [...favorites, ...playHistory].forEach((t) => {
      if (t.genre) counts.set(t.genre, (counts.get(t.genre) || 0) + 1);
    });
    let best = 'Electronic';
    let bestCount = 0;
    counts.forEach((c, g) => {
      if (c > bestCount) {
        best = g;
        bestCount = c;
      }
    });
    return best;
  })();

  const tabs: { id: LibrarySection; label: string }[] = [
    { id: 'all', label: 'Overview' },
    { id: 'favorites', label: `Favorites (${favorites.length})` },
    { id: 'playlists', label: `Playlists (${playlists.length})` },
    { id: 'downloads', label: `Downloads (${offlineTracks.length})` },
  ];

  return (
    <div className="space-y-8">
      {/* Header + Segmented Section Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            {user ? `Cloud Synced · ${user.displayName || user.email}` : 'Local & Offline Storage'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Library
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] overflow-x-auto">
          {tabs.map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggleable Replay Card in Library (per Auris Customization -> Library) */}
      {showReplay && section === 'all' && (
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131316] p-5 md:p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--auris-accent)' }} />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Aykloo Replay
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              Toggleable in Customization
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3.5">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Session Plays</div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {playHistory.length}
              </div>
            </div>
            <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3.5">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Cloud Favorites</div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {favorites.length}
              </div>
            </div>
            <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3.5">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Offline Tracks</div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {offlineTracks.length}
              </div>
            </div>
            <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3.5">
              <div className="text-xs text-slate-500 dark:text-zinc-400">Top Genre</div>
              <div className="font-display text-base font-bold text-slate-900 dark:text-white mt-1.5 truncate">
                {topGenre}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Overview Quick Tiles */}
      {section === 'all' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-3.5 sm:gap-4">
          <button
            type="button"
            onClick={() => setSection('favorites')}
            className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] hover:border-[var(--auris-accent)] text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--auris-glow-primary)',
                  color: 'var(--auris-accent)',
                }}
              >
                <Heart className="w-5 h-5" />
              </span>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">Favorites</div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                  {favorites.length} saved
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSection('playlists')}
            className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] hover:border-[var(--auris-accent)] text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--auris-glow-primary)',
                  color: 'var(--auris-accent)',
                }}
              >
                <ListMusic className="w-5 h-5" />
              </span>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">Playlists</div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                  {playlists.length} cloud lists
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSection('downloads')}
            className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] hover:border-[var(--auris-accent)] text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--auris-glow-primary)',
                  color: 'var(--auris-accent)',
                }}
              >
                <Download className="w-5 h-5" />
              </span>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">Downloads</div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                  {offlineTracks.length} offline
                </div>
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Favorites Section */}
      {(section === 'all' || section === 'favorites') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Favorites
            </h2>
            {user && favorites.length > 0 && (
              <button
                type="button"
                onClick={() => playTrack(favorites[0], favorites, 'Library · Favorites')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--auris-accent)',
                  color: 'var(--auris-accent-contrast)',
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play All</span>
              </button>
            )}
          </div>

          {!user ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131316] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Sign in to sync Favorites &amp; Playlists
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Connect your Google account to back up liked songs and playlists across devices.
                </p>
              </div>
              <button
                type="button"
                onClick={signInWithGoogle}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
                style={{
                  backgroundColor: 'var(--auris-accent)',
                  color: 'var(--auris-accent-contrast)',
                }}
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            </div>
          ) : favorites.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
              No favorites saved yet. Tap the heart icon on any track to add it here.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] p-1.5">
              {favorites.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  trackList={favorites}
                  sourceLabel="Library · Favorites"
                  onOpenAddToPlaylist={onOpenAddToPlaylist}
                  onNotify={onNotify}
                  onRequireAuth={onRequireAuth}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Playlists Section */}
      {(section === 'all' || section === 'playlists') && (
        <section>
          <PlaylistsView
            onCreatePlaylist={onCreatePlaylist}
            onOpenAddToPlaylist={onOpenAddToPlaylist}
            onNotify={onNotify}
            onRequireAuth={onRequireAuth}
          />
        </section>
      )}

      {/* Downloads Section */}
      {(section === 'all' || section === 'downloads') && (
        <section>
          <DownloadsView onNotify={onNotify} />
        </section>
      )}
    </div>
  );
}
