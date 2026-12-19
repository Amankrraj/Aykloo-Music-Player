import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Edit3,
  FolderPlus,
  ListMusic,
  Loader2,
  Play,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { extractPaletteFromImage } from '../lib/colorExtractor';
import type { Playlist, PlaylistTrackItem, Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { TrackRow } from './TrackRow';

interface PlaylistsViewProps {
  onCreatePlaylist: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onOpenSpotifySync?: () => void;
  onOpenYouTubeMusicSync?: () => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function PlaylistsView({
  onCreatePlaylist,
  onOpenAddToPlaylist,
  onOpenSpotifySync,
  onOpenYouTubeMusicSync,
  onNotify,
  onRequireAuth,
}: PlaylistsViewProps) {
  const {
    user,
    playlists,
    loadPlaylistTracks,
    renamePlaylist,
    deletePlaylist,
    removeTrackFromPlaylist,
  } = useCloudLibrary();
  const { playTrack, downloadTrack } = useAudioPlayer();

  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [heroRgb, setHeroRgb] = useState('115, 38, 128');
  const [downloadingAll, setDownloadingAll] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const coverUrl = tracks[0]?.artworkLargeUrl || tracks[0]?.artworkUrl || selectedPlaylist?.coverUrl || '';

  useEffect(() => {
    if (!coverUrl) return;
    let cancelled = false;
    extractPaletteFromImage(coverUrl, 'dark').then((pal) => {
      if (!cancelled && pal) setHeroRgb(pal.accentRgb);
    });
    return () => {
      cancelled = true;
    };
  }, [coverUrl]);

  // Keep selectedPlaylist synced with live playlists snapshot
  useEffect(() => {
    if (!selectedPlaylist) return;
    const fresh = playlists.find((p) => p.id === selectedPlaylist.id) || null;
    if (!fresh) {
      setSelectedPlaylist(null);
      setTracks([]);
    } else {
      setSelectedPlaylist(fresh);
    }
  }, [playlists, selectedPlaylist]);

  const openPlaylistDetail = async (pl: Playlist) => {
    setSelectedPlaylist(pl);
    setEditName(pl.name);
    setEditDesc(pl.description);
    setEditing(false);
    setLoadingTracks(true);
    try {
      const items: PlaylistTrackItem[] = await loadPlaylistTracks(pl.id);
      const mapped: Track[] = items.map((item) => ({
        id: item.trackId,
        title: item.title,
        artist: item.artist,
        artworkUrl: item.artworkUrl,
        artworkLargeUrl: item.artworkUrl,
        duration: item.duration,
        genre: item.genre,
        streamUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/stream`,
        downloadUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/download?title=${encodeURIComponent(item.title)}&artist=${encodeURIComponent(item.artist)}`,
        audioSpec: '320 kbps MP3 · 44.1 kHz',
      }));
      setTracks(mapped);
    } finally {
      setLoadingTracks(false);
    }
  };

  if (!user && playlists.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131316] p-8 md:p-12 text-center max-w-lg mx-auto my-8 space-y-4">
        <div
          className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
          style={{
            backgroundColor: 'var(--auris-glow-primary)',
            color: 'var(--auris-accent)',
          }}
        >
          <ListMusic className="w-6 h-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Sync Your Playlists
        </h2>
        <p className="text-sm text-slate-600 dark:text-zinc-400">
          Add your YouTube Music ID or Spotify link to automatically import playlists and favorite songs.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              if (onOpenYouTubeMusicSync) onOpenYouTubeMusicSync();
              else onRequireAuth();
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#FF0000]/12 hover:bg-[#FF0000]/20 border border-[#FF0000]/30 text-white transition-transform active:scale-95"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path
                fill="#FF0000"
                d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"
              />
              <path fill="#FFFFFF" d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
            </svg>
            <span>YouTube Music</span>
          </button>

          {onOpenSpotifySync && (
            <button
              type="button"
              onClick={onOpenSpotifySync}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/30 text-[#1ed760] transition-transform active:scale-95"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.623.623 0 01-.857.208c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 11-.277-1.215c3.809-.87 7.077-.496 9.713 1.115.293.18.385.563.206.856zm1.224-2.724a.78.78 0 01-1.072.257c-2.687-1.652-6.785-2.13-9.965-1.166a.78.78 0 01-.452-1.493c3.632-1.102 8.147-.568 11.233 1.328a.78.78 0 01.256 1.074zm.105-2.835c-3.223-1.914-8.54-2.09-11.618-1.156a.935.935 0 11-.542-1.79c3.532-1.072 9.404-.865 13.115 1.338a.935.935 0 01-.955 1.608z" />
              </svg>
              <span>Spotify Sync</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (selectedPlaylist) {
    const handleShufflePlay = () => {
      if (tracks.length === 0) return;
      const shuffled = [...tracks].sort(() => Math.random() - 0.5);
      playTrack(shuffled[0], shuffled, `Playlist · ${selectedPlaylist.name}`);
      onNotify(`Shuffling "${selectedPlaylist.name}"`);
    };

    const handleDownloadAll = async () => {
      if (tracks.length === 0 || downloadingAll) return;
      setDownloadingAll(true);
      onNotify(`Caching ${tracks.length} songs offline...`);
      let okCount = 0;
      for (const t of tracks.slice(0, 15)) {
        if (await downloadTrack(t, false)) okCount++;
      }
      setDownloadingAll(false);
      onNotify(`Saved ${okCount} songs from "${selectedPlaylist.name}"`);
    };

    return (
      <div
        className="relative overflow-hidden rounded-3xl border border-white/10 text-white shadow-2xl min-h-[70vh]"
        style={{
          background: `linear-gradient(180deg, rgba(${heroRgb}, 0.55) 0%, rgba(${heroRgb}, 0.34) 45%, #110E14 100%)`,
        }}
      >
        {/* Blurred Full-Bleed Hero Cover */}
        <div className="relative">
          <div className="relative h-[280px] sm:h-[340px] w-full overflow-hidden">
            <ArtworkImage
              src={coverUrl}
              alt={selectedPlaylist.name}
              className="w-full h-full object-cover scale-105"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(180deg, rgba(12,10,16,0.45) 0%, rgba(${heroRgb}, 0.2) 38%, rgba(${heroRgb}, 0.85) 85%, rgba(${heroRgb}, 0.96) 100%)`,
              }}
            />
          </div>

          {/* Top Bar */}
          <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 sm:px-6 pt-4">
            <button
              type="button"
              onClick={() => setSelectedPlaylist(null)}
              aria-label="Back to Playlists"
              className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md flex items-center justify-center text-white transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing((e) => !e)}
                aria-label="Edit playlist"
                className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md flex items-center justify-center text-white transition-colors"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  const plName = selectedPlaylist.name;
                  await deletePlaylist(selectedPlaylist.id);
                  setSelectedPlaylist(null);
                  onNotify(`Deleted "${plName}"`);
                }}
                aria-label="Delete playlist"
                className="w-10 h-10 rounded-full bg-black/35 hover:bg-rose-500/75 backdrop-blur-md flex items-center justify-center text-white transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Centered Title + Meta + Action Pill Row */}
          <div className="relative z-10 -mt-20 px-6 pb-6 text-center space-y-4">
            {editing ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await renamePlaylist(selectedPlaylist.id, editName, editDesc);
                  setEditing(false);
                  onNotify('Playlist updated');
                }}
                className="space-y-2.5 max-w-md mx-auto bg-black/45 backdrop-blur-xl p-4 rounded-2xl border border-white/15"
              >
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={100}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-white/15 bg-white/10 text-sm font-semibold text-white placeholder:text-white/50"
                />
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  maxLength={300}
                  placeholder="Playlist description"
                  className="w-full px-3 py-2 rounded-xl border border-white/15 bg-white/10 text-xs text-white/85 placeholder:text-white/50"
                />
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-full text-xs font-semibold bg-white text-zinc-950"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-4 py-1.5 rounded-full text-xs font-medium bg-white/15 text-white"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-1.5 max-w-xl mx-auto">
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white drop-shadow-md break-words">
                  {selectedPlaylist.name}
                </h1>
                <p className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-white/75">
                  PLAYLIST · {tracks.length} {tracks.length === 1 ? 'SONG' : 'SONGS'}
                </p>
                {selectedPlaylist.description && (
                  <p className="text-xs sm:text-sm text-white/75">{selectedPlaylist.description}</p>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleShufflePlay}
                disabled={tracks.length === 0}
                aria-label="Shuffle Playlist"
                className="w-12 h-12 rounded-full bg-black/30 hover:bg-black/45 border border-white/10 backdrop-blur-xl flex items-center justify-center text-white transition-transform active:scale-95 disabled:opacity-40"
              >
                <Shuffle className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => tracks.length > 0 && playTrack(tracks[0], tracks, `Playlist · ${selectedPlaylist.name}`)}
                disabled={tracks.length === 0}
                className="inline-flex items-center justify-center gap-2.5 px-8 py-3 rounded-full bg-black/35 hover:bg-black/50 border border-white/15 backdrop-blur-xl text-white font-semibold text-sm shadow-xl transition-transform active:scale-95 disabled:opacity-40"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadAll}
                disabled={tracks.length === 0 || downloadingAll}
                aria-label="Download Playlist Offline"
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

        {/* Numbered Clean Tracklist */}
        <div className="px-3 sm:px-6 pb-8 pt-2">
          {loadingTracks ? (
            <div className="p-8 text-center text-sm text-white/75 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading playlist tracks...</span>
            </div>
          ) : tracks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/20 p-8 text-center text-sm text-white/70">
              This playlist has no tracks yet. Click the + button on any song to add it here.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {tracks.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  trackList={tracks}
                  sourceLabel={`Playlist · ${selectedPlaylist.name}`}
                  variant="numbered"
                  atmospheric
                  onOpenAddToPlaylist={onOpenAddToPlaylist}
                  onNotify={onNotify}
                  onRequireAuth={onRequireAuth}
                  onRemoveFromPlaylist={async () => {
                    await removeTrackFromPlaylist(selectedPlaylist.id, track.id);
                    setTracks((prev) => prev.filter((t) => t.id !== track.id));
                    onNotify(`Removed "${track.title}"`);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Your Playlists
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Synced automatically to your account
          </p>
        </div>
        <button
          type="button"
          onClick={onCreatePlaylist}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-transform active:scale-95"
          style={{
            backgroundColor: 'var(--auris-accent)',
            color: 'var(--auris-accent-contrast)',
          }}
        >
          <FolderPlus className="w-4 h-4" />
          <span>New Playlist</span>
        </button>
      </div>

      {playlists.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center space-y-3">
          <ListMusic className="w-8 h-8 mx-auto text-slate-400 dark:text-zinc-500" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No playlists yet
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
            Create your first cloud playlist to organize favorite discoveries and listening moods.
          </p>
          <button
            type="button"
            onClick={onCreatePlaylist}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold"
            style={{
              backgroundColor: 'var(--auris-accent)',
              color: 'var(--auris-accent-contrast)',
            }}
          >
            Create First Playlist
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
          {playlists.map((pl) => {
            const confirming = confirmDeleteId === pl.id;
            return (
              <div
                key={pl.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (!confirming) openPlaylistDetail(pl);
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !confirming) {
                    e.preventDefault();
                    openPlaylistDetail(pl);
                  }
                }}
                className="group relative text-left rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] p-3 transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-3">
                  <ArtworkImage
                    src={pl.coverUrl}
                    alt={pl.name}
                    className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                  />
                  {confirming ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2 p-3 text-center"
                    >
                      <span className="text-xs font-semibold text-white">
                        Delete playlist?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const name = pl.name;
                            setConfirmDeleteId(null);
                            await deletePlaylist(pl.id);
                            onNotify(`Deleted "${name}"`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-medium text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(pl.id);
                      }}
                      title="Delete playlist"
                      aria-label={`Delete playlist ${pl.name}`}
                      className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 hover:bg-rose-600 text-white/90 hover:text-white flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="text-sm font-semibold truncate text-slate-900 dark:text-white">
                  {pl.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
