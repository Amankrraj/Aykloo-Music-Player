import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Disc3,
  Download,
  Edit3,
  FolderPlus,
  History,
  Link2,
  Loader2,
  LogOut,
  Palette,
  Play,
  Plus,
  Search,
  Shuffle,
  ThumbsUp,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary, type SyncedPlaylistInput } from '../context/CloudLibraryContext';
import { extractPaletteFromImage } from '../lib/colorExtractor';
import type { Playlist, PlaylistTrackItem, Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { DownloadsView } from './DownloadsView';
import { TrackRow } from './TrackRow';

type LibraryPill = 'playlists' | 'on_device' | 'artists' | 'albums';

interface LibraryViewProps {
  showReplay?: boolean;
  catalogTracks?: Track[];
  onCreatePlaylist: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onOpenCustomization?: () => void;
  onOpenSpotifySync?: () => void;
  onOpenYouTubeMusicSync?: () => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

function YouTubeLogoIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#FF0000"
        d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"
      />
      <path fill="#FFFFFF" d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

function SpotifyLogoIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="#1DB954" className={className} aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.623.623 0 01-.857.208c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 11-.277-1.215c3.809-.87 7.077-.496 9.713 1.115.293.18.385.563.206.856zm1.224-2.724a.78.78 0 01-1.072.257c-2.687-1.652-6.785-2.13-9.965-1.166a.78.78 0 01-.452-1.493c3.632-1.102 8.147-.568 11.233 1.328a.78.78 0 01.256 1.074zm.105-2.835c-3.223-1.914-8.54-2.09-11.618-1.156a.935.935 0 11-.542-1.79c3.532-1.072 9.404-.865 13.115 1.338a.935.935 0 01-.955 1.608z" />
    </svg>
  );
}

export function LibraryView({
  catalogTracks = [],
  onCreatePlaylist,
  onOpenAddToPlaylist,
  onOpenCustomization,
  onOpenSpotifySync,
  onOpenYouTubeMusicSync,
  onNotify,
  onRequireAuth,
}: LibraryViewProps) {
  const {
    user,
    logout,
    favorites,
    playlists,
    allPlaylistTracks,
    loadPlaylistTracks,
    renamePlaylist,
    deletePlaylist,
    removeFavorite,
    removeTrackFromPlaylist,
    removeTrackFromLibrary,
    importSyncedLibrary,
  } = useCloudLibrary();
  const { playTrack, downloadTrack, deleteOfflineTrack, offlineTracks, offlineTrackIds, playHistory } =
    useAudioPlayer();

  const [activePill, setActivePill] = useState<LibraryPill>('playlists');
  const [filterText, setFilterText] = useState<string>('');
  const [showAllPlaylists, setShowAllPlaylists] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState<boolean>(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState<boolean>(false);

  // Quick add URL (YouTube playlist / liked video / handle OR Spotify playlist)
  const [quickLinkInput, setQuickLinkInput] = useState<string>('');
  const [quickSyncing, setQuickSyncing] = useState<boolean>(false);

  // Playlist / Liked Music Detail View state
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [likedMusicOpen, setLikedMusicOpen] = useState<boolean>(false);
  const [selectedArtistName, setSelectedArtistName] = useState<string | null>(null);
  const [selectedAlbumName, setSelectedAlbumName] = useState<string | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [loadingPlTracks, setLoadingPlTracks] = useState<boolean>(false);
  const [heroRgb, setHeroRgb] = useState<string>('140, 62, 224');
  const [downloadingAll, setDownloadingAll] = useState<boolean>(false);
  const [editing, setEditing] = useState<boolean>(false);
  const [editName, setEditName] = useState<string>('');
  const [editDesc, setEditDesc] = useState<string>('');
  const [confirmDeletePlId, setConfirmDeletePlId] = useState<string | null>(null);

  const [ytMusicLinked, setYtMusicLinked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aykloo_ytmusic_connected') === '1';
    } catch {
      return false;
    }
  });
  const [spotifyLinked, setSpotifyLinked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aykloo_spotify_connected') === '1';
    } catch {
      return false;
    }
  });
  const [activeProvider, setActiveProvider] = useState<string>(() => {
    try {
      return localStorage.getItem('aykloo_active_provider') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    const syncProviders = () => {
      try {
        setYtMusicLinked(localStorage.getItem('aykloo_ytmusic_connected') === '1');
        setSpotifyLinked(localStorage.getItem('aykloo_spotify_connected') === '1');
        setActiveProvider(localStorage.getItem('aykloo_active_provider') || '');
      } catch {
        setYtMusicLinked(false);
        setSpotifyLinked(false);
        setActiveProvider('');
      }
    };
    window.addEventListener('aykloo-ytmusic-change', syncProviders);
    window.addEventListener('aykloo-spotify-change', syncProviders);
    return () => {
      window.removeEventListener('aykloo-ytmusic-change', syncProviders);
      window.removeEventListener('aykloo-spotify-change', syncProviders);
    };
  }, []);

  const badgeProvider =
    activeProvider === 'spotify' && spotifyLinked
      ? 'spotify'
      : activeProvider === 'youtube' && ytMusicLinked
        ? 'youtube'
        : ytMusicLinked
          ? 'youtube'
          : spotifyLinked
            ? 'spotify'
            : null;

  const offlineAsTracks = useMemo<Track[]>(
    () =>
      offlineTracks.map((rec) => {
        const isLocal = rec.id.startsWith('local_');
        return {
          id: rec.id,
          title: rec.title,
          artist: rec.artist,
          genre: rec.genre || 'Offline',
          duration: rec.duration,
          artworkUrl: rec.artworkUrl,
          artworkLargeUrl: rec.artworkUrl,
          streamUrl: isLocal ? '' : `/api/tracks/${encodeURIComponent(rec.id)}/stream`,
          downloadUrl: isLocal
            ? ''
            : `/api/tracks/${encodeURIComponent(rec.id)}/download?title=${encodeURIComponent(
                rec.title
              )}&artist=${encodeURIComponent(rec.artist)}`,
          audioSpec: rec.audioSpec || 'Offline Cached Audio',
          isLocalUpload: isLocal,
        };
      }),
    [offlineTracks]
  );

  // Unified Library songs: favorites + playlist tracks + offline + history + catalog
  const allLibrarySongs = useMemo<Track[]>(() => {
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const merged: Track[] = [];
    const pushUnique = (list: Track[]) => {
      for (const t of list) {
        if (!t?.id) continue;
        const key = `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
        if (seenIds.has(t.id) || seenKeys.has(key)) continue;
        seenIds.add(t.id);
        seenKeys.add(key);
        merged.push(t);
      }
    };
    pushUnique(favorites);
    pushUnique(allPlaylistTracks);
    pushUnique(offlineAsTracks);
    pushUnique(playHistory);
    pushUnique(catalogTracks);
    return merged;
  }, [favorites, allPlaylistTracks, offlineAsTracks, playHistory, catalogTracks]);

  const likedAndVideoSongs = useMemo<Track[]>(() => {
    if (favorites.length > 0) return favorites;
    return allPlaylistTracks;
  }, [favorites, allPlaylistTracks]);

  const userSavedIds = useMemo(() => {
    const set = new Set<string>();
    favorites.forEach((t) => set.add(t.id));
    allPlaylistTracks.forEach((t) => set.add(t.id));
    offlineTracks.forEach((t) => set.add(t.id));
    return set;
  }, [favorites, allPlaylistTracks, offlineTracks]);

  const artistGroups = useMemo(() => {
    const map = new Map<string, { name: string; artworkUrl: string; tracks: Track[] }>();
    for (const track of allLibrarySongs) {
      const name = (track.artist || 'Unknown Artist').trim();
      const key = name.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(track);
      } else {
        map.set(key, { name, artworkUrl: track.artworkUrl, tracks: [track] });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.tracks.length - a.tracks.length);
  }, [allLibrarySongs]);

  const albumGroups = useMemo(() => {
    const map = new Map<
      string,
      { name: string; artist: string; artworkUrl: string; tracks: Track[] }
    >();
    for (const track of allLibrarySongs) {
      const name = (track.albumName || track.genre || 'Singles').trim();
      const key = name.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(track);
      } else {
        map.set(key, {
          name,
          artist: track.artist || 'Various Artists',
          artworkUrl: track.artworkUrl,
          tracks: [track],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.tracks.length - a.tracks.length);
  }, [allLibrarySongs]);

  const queryLower = filterText.trim().toLowerCase();

  const filteredPlaylists = useMemo(() => {
    if (!queryLower) return playlists;
    return playlists.filter(
      (pl) =>
        pl.name.toLowerCase().includes(queryLower) ||
        (pl.description && pl.description.toLowerCase().includes(queryLower))
    );
  }, [playlists, queryLower]);

  const filteredSongs = useMemo(() => {
    if (!queryLower) return allLibrarySongs;
    return allLibrarySongs.filter(
      (t) =>
        t.title.toLowerCase().includes(queryLower) ||
        t.artist.toLowerCase().includes(queryLower) ||
        (t.albumName && t.albumName.toLowerCase().includes(queryLower))
    );
  }, [allLibrarySongs, queryLower]);

  const filteredArtists = useMemo(() => {
    if (!queryLower) return artistGroups;
    return artistGroups.filter((a) => a.name.toLowerCase().includes(queryLower));
  }, [artistGroups, queryLower]);

  const filteredAlbums = useMemo(() => {
    if (!queryLower) return albumGroups;
    return albumGroups.filter(
      (al) =>
        al.name.toLowerCase().includes(queryLower) ||
        al.artist.toLowerCase().includes(queryLower)
    );
  }, [albumGroups, queryLower]);

  const activeCover = likedMusicOpen
    ? likedAndVideoSongs[0]?.artworkLargeUrl || likedAndVideoSongs[0]?.artworkUrl || ''
    : playlistTracks[0]?.artworkLargeUrl ||
      playlistTracks[0]?.artworkUrl ||
      selectedPlaylist?.coverUrl ||
      '';

  useEffect(() => {
    if (!activeCover) return;
    let cancelled = false;
    extractPaletteFromImage(activeCover, 'dark').then((pal) => {
      if (!cancelled && pal) setHeroRgb(pal.accentRgb);
    });
    return () => {
      cancelled = true;
    };
  }, [activeCover]);

  useEffect(() => {
    if (!selectedPlaylist) return;
    const fresh = playlists.find((p) => p.id === selectedPlaylist.id) || null;
    if (!fresh) {
      setSelectedPlaylist(null);
      setPlaylistTracks([]);
    } else {
      setSelectedPlaylist(fresh);
    }
  }, [playlists, selectedPlaylist]);

  const openPlaylistDetail = async (pl: Playlist) => {
    setLikedMusicOpen(false);
    setSelectedArtistName(null);
    setSelectedAlbumName(null);
    setSelectedPlaylist(pl);
    setEditName(pl.name);
    setEditDesc(pl.description);
    setEditing(false);
    setLoadingPlTracks(true);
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
        downloadUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/download?title=${encodeURIComponent(
          item.title
        )}&artist=${encodeURIComponent(item.artist)}`,
        audioSpec: '320 kbps MP3 · 44.1 kHz',
      }));
      setPlaylistTracks(mapped);
    } finally {
      setLoadingPlTracks(false);
    }
  };

  const handleQuickAddUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickLinkInput.trim();
    if (!clean || quickSyncing) return;

    const isSpotify =
      /spotify\.com|spotify:playlist:/i.test(clean) || /^[a-zA-Z0-9]{22}$/.test(clean);
    setQuickSyncing(true);
    try {
      const endpoint = isSpotify ? '/api/sync/spotify-input' : '/api/sync/youtube-music';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: clean }),
      });
      const data = (await resp.json()) as {
        profile?: { displayName?: string };
        favorites?: Track[];
        playlists?: Array<{
          name: string;
          description?: string;
          artworkUrl?: string;
          tracks: Track[];
        }>;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not sync from that link or ID.');
      }

      try {
        if (isSpotify) {
          localStorage.setItem('aykloo_spotify_id_v1', clean);
          localStorage.setItem('aykloo_spotify_connected', '1');
          localStorage.setItem('aykloo_active_provider', 'spotify');
          window.dispatchEvent(new Event('aykloo-spotify-change'));
        } else {
          localStorage.setItem('aykloo_ytmusic_id_v1', clean);
          localStorage.setItem('aykloo_ytmusic_connected', '1');
          localStorage.setItem('aykloo_active_provider', 'youtube');
          window.dispatchEvent(new Event('aykloo-ytmusic-change'));
        }
      } catch {
        // ignore storage error
      }

      const summary = await importSyncedLibrary({
        favorites: data.favorites || [],
        playlists: (data.playlists || []).map(
          (pl): SyncedPlaylistInput => ({
            name: pl.name,
            description: pl.description,
            artworkUrl: pl.artworkUrl,
            tracks: pl.tracks,
          })
        ),
      });

      setQuickLinkInput('');
      onNotify(
        `Added ${summary.syncedPlaylists} playlist${summary.syncedPlaylists === 1 ? '' : 's'} & ${
          data.favorites?.length || summary.addedFavorites
        } liked songs to Library`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add link right now');
    } finally {
      setQuickSyncing(false);
    }
  };

  // Detail View for Liked Music (Liked Videos + Favorites) OR Selected Playlist
  if (likedMusicOpen || selectedPlaylist) {
    const detailTitle = likedMusicOpen ? 'Liked Music' : selectedPlaylist?.name || 'Playlist';
    const detailSubtitle = likedMusicOpen
      ? 'Auto playlist · YouTube Liked Videos, Favorites & Spotify'
      : selectedPlaylist?.description || '';
    const detailTracks = likedMusicOpen ? likedAndVideoSongs : playlistTracks;

    const handleShufflePlay = () => {
      if (detailTracks.length === 0) return;
      const shuffled = [...detailTracks].sort(() => Math.random() - 0.5);
      playTrack(shuffled[0], shuffled, `Library · ${detailTitle}`);
      onNotify(`Shuffling "${detailTitle}"`);
    };

    const handleDownloadAll = async () => {
      if (detailTracks.length === 0 || downloadingAll) return;
      setDownloadingAll(true);
      onNotify(`Caching ${detailTracks.length} songs offline...`);
      let okCount = 0;
      for (const t of detailTracks.slice(0, 20)) {
        if (await downloadTrack(t, false)) okCount++;
      }
      setDownloadingAll(false);
      onNotify(`Saved ${okCount} songs from "${detailTitle}"`);
    };

    return (
      <div
        className="relative overflow-hidden rounded-3xl border border-white/10 text-white shadow-2xl min-h-[70vh]"
        style={{
          background: likedMusicOpen
            ? 'linear-gradient(180deg, rgba(168, 85, 247, 0.55) 0%, rgba(236, 72, 153, 0.28) 42%, #000000 100%)'
            : `linear-gradient(180deg, rgba(${heroRgb}, 0.55) 0%, rgba(${heroRgb}, 0.34) 45%, #000000 100%)`,
        }}
      >
        {/* Hero Cover */}
        <div className="relative">
          <div className="relative h-[260px] sm:h-[320px] w-full overflow-hidden">
            {likedMusicOpen ? (
              <div className="w-full h-full bg-gradient-to-br from-[#8B5CF6] via-[#D946EF] to-[#F472B6] flex items-center justify-center">
                <ThumbsUp className="w-24 h-24 fill-white text-white drop-shadow-2xl" />
              </div>
            ) : (
              <ArtworkImage
                src={activeCover}
                alt={detailTitle}
                className="w-full h-full object-cover scale-105"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background: likedMusicOpen
                  ? 'linear-gradient(180deg, rgba(0,0,0,0.3) 0%, rgba(168,85,247,0.35) 60%, rgba(0,0,0,0.92) 100%)'
                  : `linear-gradient(180deg, rgba(12,10,16,0.45) 0%, rgba(${heroRgb}, 0.2) 38%, rgba(${heroRgb}, 0.85) 85%, #000000 100%)`,
              }}
            />
          </div>

          <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 sm:px-6 pt-4">
            <button
              type="button"
              onClick={() => {
                setLikedMusicOpen(false);
                setSelectedPlaylist(null);
              }}
              aria-label="Back to Library"
              className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md flex items-center justify-center text-white transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {selectedPlaylist && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing((e) => !e)}
                  aria-label="Edit playlist"
                  className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md flex items-center justify-center text-white transition-colors"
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
                  className="w-10 h-10 rounded-full bg-black/45 hover:bg-rose-500/75 backdrop-blur-md flex items-center justify-center text-white transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="relative z-10 -mt-16 px-6 pb-6 text-center space-y-4">
            {editing && selectedPlaylist ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await renamePlaylist(selectedPlaylist.id, editName.trim(), editDesc.trim());
                  setEditing(false);
                  onNotify('Playlist updated');
                }}
                className="space-y-2.5 max-w-md mx-auto bg-black/55 backdrop-blur-xl p-4 rounded-2xl border border-white/15"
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
                  {detailTitle}
                </h1>
                <p className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-white/75">
                  {likedMusicOpen ? 'AUTO PLAYLIST' : 'PLAYLIST'} · {detailTracks.length}{' '}
                  {detailTracks.length === 1 ? 'SONG' : 'SONGS'}
                </p>
                {detailSubtitle && (
                  <p className="text-xs sm:text-sm text-white/75">{detailSubtitle}</p>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleShufflePlay}
                disabled={detailTracks.length === 0}
                aria-label="Shuffle"
                className="w-12 h-12 rounded-full bg-black/40 hover:bg-black/55 border border-white/15 backdrop-blur-xl flex items-center justify-center text-white transition-transform active:scale-95 disabled:opacity-40"
              >
                <Shuffle className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  detailTracks.length > 0 &&
                  playTrack(detailTracks[0], detailTracks, `Library · ${detailTitle}`)
                }
                disabled={detailTracks.length === 0}
                className="inline-flex items-center justify-center gap-2.5 px-8 py-3 rounded-full bg-white text-black font-semibold text-sm shadow-xl transition-transform active:scale-95 disabled:opacity-40"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadAll}
                disabled={detailTracks.length === 0 || downloadingAll}
                aria-label="Download Offline"
                className="w-12 h-12 rounded-full bg-black/40 hover:bg-black/55 border border-white/15 backdrop-blur-xl flex items-center justify-center text-white transition-transform active:scale-95 disabled:opacity-40"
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

        {/* Tracklist */}
        <div className="px-3 sm:px-6 pb-8 pt-2 space-y-4">
          {likedMusicOpen && (
            <form
              onSubmit={handleQuickAddUrl}
              className="flex items-center gap-2 rounded-2xl border border-white/15 bg-black/40 p-2"
            >
              <Link2 className="w-4 h-4 text-white/60 ml-2 shrink-0" />
              <input
                type="text"
                value={quickLinkInput}
                onChange={(e) => setQuickLinkInput(e.target.value)}
                placeholder="Paste a YouTube liked video, playlist, or Spotify link..."
                className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-white/45 focus:outline-none py-1.5"
              />
              <button
                type="submit"
                disabled={!quickLinkInput.trim() || quickSyncing}
                className="px-3.5 py-1.5 rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-45 shrink-0"
              >
                {quickSyncing ? 'Adding...' : 'Add'}
              </button>
            </form>
          )}

          {loadingPlTracks ? (
            <div className="p-8 text-center text-sm text-white/75 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading songs...</span>
            </div>
          ) : detailTracks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/20 p-8 text-center text-sm text-white/70 space-y-3">
              <p>
                {likedMusicOpen
                  ? 'No liked music or videos synced yet. Connect YouTube Music or Spotify, or tap the heart icon on any song.'
                  : 'This playlist has no tracks yet.'}
              </p>
              {likedMusicOpen && (
                <div className="flex flex-wrap justify-center gap-2">
                  {onOpenYouTubeMusicSync && (
                    <button
                      type="button"
                      onClick={onOpenYouTubeMusicSync}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF0000]/15 border border-[#FF0000]/35 text-xs font-semibold text-white"
                    >
                      <YouTubeLogoIcon className="w-4 h-4" />
                      <span>Login with YouTube Music</span>
                    </button>
                  )}
                  {onOpenSpotifySync && (
                    <button
                      type="button"
                      onClick={onOpenSpotifySync}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-xs font-semibold text-[#1ed760]"
                    >
                      <SpotifyLogoIcon className="w-4 h-4" />
                      <span>Login with Spotify</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {detailTracks.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  trackList={detailTracks}
                  sourceLabel={`Library · ${detailTitle}`}
                  variant="numbered"
                  atmospheric
                  onOpenAddToPlaylist={onOpenAddToPlaylist}
                  onNotify={onNotify}
                  onRequireAuth={onRequireAuth}
                  removeLabel={likedMusicOpen ? 'Remove from Liked Music' : 'Remove from playlist'}
                  onRemoveFromPlaylist={
                    selectedPlaylist
                      ? async () => {
                          await removeTrackFromPlaylist(selectedPlaylist.id, track.id);
                          setPlaylistTracks((prev) => prev.filter((t) => t.id !== track.id));
                          onNotify(`Removed "${track.title}"`);
                        }
                      : likedMusicOpen
                        ? async () => {
                            if (favorites.length > 0) {
                              await removeFavorite(track.id);
                            } else {
                              await removeTrackFromLibrary(track.id);
                            }
                            onNotify(`Removed "${track.title}" from Liked Music`);
                          }
                        : undefined
                  }
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Detail View for Selected Artist or Album
  if (selectedArtistName || selectedAlbumName) {
    const group = selectedArtistName
      ? artistGroups.find((a) => a.name === selectedArtistName)
      : albumGroups.find((al) => al.name === selectedAlbumName);
    const groupTracks = group?.tracks || [];
    const title = selectedArtistName || selectedAlbumName || 'Collection';

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSelectedArtistName(null);
                setSelectedAlbumName(null);
              }}
              aria-label="Back to Library"
              className="w-10 h-10 rounded-full bg-[#18181B] border border-white/10 flex items-center justify-center text-white shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                {title}
              </h2>
              <p className="text-xs text-zinc-400 tabular-nums">
                {groupTracks.length} {groupTracks.length === 1 ? 'song' : 'songs'}
              </p>
            </div>
          </div>

          {groupTracks.length > 0 && (
            <button
              type="button"
              onClick={() => playTrack(groupTracks[0], groupTracks, `Library · ${title}`)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-black text-xs font-semibold shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play All</span>
            </button>
          )}
        </div>

        <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#101012] p-1.5">
          {groupTracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              trackList={groupTracks}
              sourceLabel={`Library · ${title}`}
              onOpenAddToPlaylist={onOpenAddToPlaylist}
              onNotify={onNotify}
              onRequireAuth={onRequireAuth}
            />
          ))}
        </div>
      </div>
    );
  }

  const pills: { id: LibraryPill; label: string }[] = [
    { id: 'playlists', label: 'Playlists' },
    { id: 'on_device', label: 'On Device' },
    { id: 'artists', label: 'Artists' },
    { id: 'albums', label: 'Albums' },
  ];

  const newPlaylistSubtitle =
    badgeProvider === 'spotify'
      ? 'Saved to Spotify'
      : ytMusicLinked
        ? 'Saved to YouTube Music'
        : 'Create playlist';

  return (
    <div className="space-y-5">
      {/* Top Row: Aykloo App Name (left) + History & Account Pill Capsule (right) */}
      <div className="flex items-center justify-between">
        <span className="font-display text-xl font-bold tracking-tight text-white leading-none">
          Aykloo
        </span>
        <div className="relative inline-flex items-center gap-1 p-1 rounded-full bg-[#121215] border border-white/[0.1]">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            title="Listening History"
            aria-label="Listening History"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              historyOpen ? 'bg-white text-black' : 'text-zinc-200 hover:bg-white/10'
            }`}
          >
            <History className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => setAccountMenuOpen((o) => !o)}
            title={
              badgeProvider === 'youtube'
                ? 'YouTube Music Connected'
                : badgeProvider === 'spotify'
                  ? 'Spotify Connected'
                  : 'Account & Music Sync'
            }
            aria-label="Account and Music Sync"
            className={`w-9 h-9 rounded-full overflow-hidden flex items-center justify-center transition-colors ${
              badgeProvider === 'youtube'
                ? 'bg-[#1B1212] border border-[#FF0000]/45'
                : badgeProvider === 'spotify'
                  ? 'bg-[#101C14] border border-[#1DB954]/45'
                  : 'bg-[#1C1C20] border border-white/15'
            }`}
          >
            {badgeProvider === 'youtube' ? (
              <YouTubeLogoIcon className="w-5 h-5" />
            ) : badgeProvider === 'spotify' ? (
              <SpotifyLogoIcon className="w-5 h-5" />
            ) : user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserIcon className="w-4 h-4 text-zinc-200" />
            )}
          </button>

          {accountMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setAccountMenuOpen(false)}
              />
              <div className="absolute right-0 top-12 z-40 w-64 rounded-2xl border border-white/15 bg-[#16161B]/95 backdrop-blur-2xl p-2 shadow-2xl text-xs space-y-1">
                {user && (
                  <div className="px-3 py-2 border-b border-white/10">
                    <div className="font-semibold text-white truncate">
                      {user.displayName || 'Listener'}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {user.email}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    if (onOpenYouTubeMusicSync) onOpenYouTubeMusicSync();
                    else onRequireAuth();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#FF0000]/10 hover:bg-[#FF0000]/20 text-left font-semibold text-white"
                >
                  <span className="flex items-center gap-2.5">
                    <YouTubeLogoIcon className="w-4 h-4 shrink-0" />
                    <span>{ytMusicLinked ? 'YouTube Music (Connected)' : 'Login with YouTube Music'}</span>
                  </span>
                  {ytMusicLinked && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                </button>

                {onOpenSpotifySync && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenSpotifySync();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#1DB954]/10 hover:bg-[#1DB954]/20 text-left font-semibold text-[#1ed760]"
                  >
                    <span className="flex items-center gap-2.5">
                      <SpotifyLogoIcon className="w-4 h-4 shrink-0" />
                      <span>{spotifyLinked ? 'Spotify (Connected)' : 'Login with Spotify'}</span>
                    </span>
                    {spotifyLinked && <Check className="w-3.5 h-3.5 text-[#1ed760]" />}
                  </button>
                )}

                {onOpenCustomization && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenCustomization();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left text-zinc-200"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Customization &amp; Theme</span>
                  </button>
                )}

                {user && (
                  <button
                    type="button"
                    onClick={async () => {
                      setAccountMenuOpen(false);
                      await logout();
                      onNotify('Signed out');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-500/10 text-left text-rose-400"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Library Heading */}
      <h1 className="font-display text-[32px] sm:text-4xl font-bold tracking-tight text-white leading-none">
        Library
      </h1>

      {/* Category Pills Row: Playlists | On Device | Artists | Albums | + */}
      <div className="relative">
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {pills.map((pill) => {
            const active = activePill === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActivePill(pill.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#262629] text-white'
                    : 'bg-[#121214] text-zinc-300 hover:bg-[#1C1C20] hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setPlusMenuOpen((v) => !v)}
            aria-label="Add playlist or sync YouTube / Spotify"
            className="w-9 h-9 rounded-full bg-[#1C1C20] hover:bg-[#28282E] border border-white/[0.08] flex items-center justify-center text-white shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {plusMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setPlusMenuOpen(false)}
            />
            <div className="absolute left-0 sm:left-auto sm:right-0 top-12 z-40 w-64 rounded-2xl border border-white/15 bg-[#16161B]/95 backdrop-blur-2xl p-2 shadow-2xl text-xs space-y-1">
              <button
                type="button"
                onClick={() => {
                  setPlusMenuOpen(false);
                  onCreatePlaylist();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left font-semibold text-white"
              >
                <FolderPlus className="w-4 h-4 text-zinc-300" />
                <span>New Playlist</span>
              </button>

              {onOpenYouTubeMusicSync && (
                <button
                  type="button"
                  onClick={() => {
                    setPlusMenuOpen(false);
                    onOpenYouTubeMusicSync();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#FF0000]/15 text-left font-semibold text-white"
                >
                  <YouTubeLogoIcon className="w-4 h-4 shrink-0" />
                  <span>Add YouTube Playlist / Liked Video</span>
                </button>
              )}

              {onOpenSpotifySync && (
                <button
                  type="button"
                  onClick={() => {
                    setPlusMenuOpen(false);
                    onOpenSpotifySync();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#1DB954]/15 text-left font-semibold text-[#1ed760]"
                >
                  <SpotifyLogoIcon className="w-4 h-4 shrink-0" />
                  <span>Login / Sync with Spotify</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Search this Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Search this"
          aria-label="Search library"
          className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#161618] border border-white/[0.06] text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-white/25"
        />
        {filterText && (
          <button
            type="button"
            onClick={() => setFilterText('')}
            aria-label="Clear filter"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Recently Played History Drawer when Clock Icon Tapped */}
      {historyOpen && (
        <section className="rounded-2xl border border-white/10 bg-[#121215] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-zinc-300" />
              <h2 className="font-display text-sm font-semibold text-white">
                Listening History ({playHistory.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-xs text-zinc-400 hover:text-white"
            >
              Close
            </button>
          </div>
          {playHistory.length === 0 ? (
            <p className="text-xs text-zinc-400 py-3">
              No recently played tracks yet. Play any song and it appears here automatically.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {playHistory.slice(0, 10).map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  trackList={playHistory}
                  sourceLabel="Library · History"
                  onOpenAddToPlaylist={onOpenAddToPlaylist}
                  onNotify={onNotify}
                  onRequireAuth={onRequireAuth}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* PILL 1: PLAYLISTS (matches screenshot layout + YouTube playlist & liked video sync) */}
      {activePill === 'playlists' && (
        <div className="space-y-6">
          {/* Playlists Header + Show all */}
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Playlists
            </h2>
            <button
              type="button"
              onClick={() => setShowAllPlaylists((v) => !v)}
              className="text-xs sm:text-sm font-medium text-zinc-300 hover:text-white transition-colors"
            >
              {showAllPlaylists ? 'Collapse' : 'Show all'}
            </button>
          </div>

          {/* Horizontal Scroll Carousel (or Grid on Show all) */}
          <div
            className={
              showAllPlaylists
                ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-3.5'
                : 'flex items-start gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory'
            }
          >
            {/* Card 1: New playlist */}
            <button
              type="button"
              onClick={onCreatePlaylist}
              className={`group text-left shrink-0 snap-start ${
                showAllPlaylists ? 'w-full' : 'w-[146px] sm:w-[164px]'
              }`}
            >
              <div className="aspect-square w-full rounded-xl bg-[#242427] group-hover:bg-[#2C2C30] flex items-center justify-center transition-colors">
                <Plus className="w-10 h-10 text-white stroke-[2]" />
              </div>
              <div className="mt-2 text-sm font-semibold text-white truncate">
                New playlist
              </div>
              <div className="text-xs text-zinc-400 truncate mt-0.5">
                {newPlaylistSubtitle}
              </div>
            </button>

            {/* Card 2: Liked Music (Purple-Pink Gradient + ThumbsUp) */}
            <button
              type="button"
              onClick={() => setLikedMusicOpen(true)}
              className={`group text-left shrink-0 snap-start ${
                showAllPlaylists ? 'w-full' : 'w-[146px] sm:w-[164px]'
              }`}
            >
              <div className="aspect-square w-full rounded-xl bg-gradient-to-br from-[#8B5CF6] via-[#D946EF] to-[#F472B6] flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:scale-[1.02]">
                <ThumbsUp className="w-12 h-12 sm:w-14 sm:h-14 fill-white text-white drop-shadow-md" />
              </div>
              <div className="mt-2 text-sm font-semibold text-white truncate">
                Liked Music
              </div>
              <div className="text-xs text-zinc-400 truncate mt-0.5">
                Auto playlist{likedAndVideoSongs.length > 0 ? ` · ${likedAndVideoSongs.length}` : ''}
              </div>
            </button>

            {/* Card 3+: Synced YouTube Playlists, Spotify Playlists & User Playlists */}
            {filteredPlaylists.map((pl) => {
              const confirming = confirmDeletePlId === pl.id;
              return (
                <div
                  key={pl.id}
                  onClick={() => {
                    if (!confirming) openPlaylistDetail(pl);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !confirming) {
                      e.preventDefault();
                      openPlaylistDetail(pl);
                    }
                  }}
                  className={`group relative text-left shrink-0 snap-start cursor-pointer ${
                    showAllPlaylists ? 'w-full' : 'w-[146px] sm:w-[164px]'
                  }`}
                >
                  <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[#1A1A1E] border border-white/[0.06]">
                    <ArtworkImage
                      src={pl.coverUrl}
                      alt={pl.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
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
                              setConfirmDeletePlId(null);
                              await deletePlaylist(pl.id);
                              onNotify(`Deleted "${name}"`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePlId(null)}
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
                          setConfirmDeletePlId(pl.id);
                        }}
                        title="Remove playlist"
                        aria-label={`Remove playlist ${pl.name}`}
                        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 hover:bg-rose-600 text-white/90 hover:text-white flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-2 text-sm font-semibold text-white truncate">
                    {pl.name}
                  </div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5">
                    {pl.description ? `${pl.description} · ` : ''}
                    {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Add YouTube Playlist / Liked Video & Spotify Login Strip */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#111114] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-zinc-200">
                Add YouTube Playlist, Liked Video, or Spotify
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {onOpenYouTubeMusicSync && (
                  <button
                    type="button"
                    onClick={onOpenYouTubeMusicSync}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FF0000]/12 hover:bg-[#FF0000]/20 border border-[#FF0000]/30 text-[11px] font-semibold text-white"
                  >
                    <YouTubeLogoIcon className="w-3.5 h-3.5" />
                    <span>YouTube Music</span>
                  </button>
                )}
                {onOpenSpotifySync && (
                  <button
                    type="button"
                    onClick={onOpenSpotifySync}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1DB954]/12 hover:bg-[#1DB954]/20 border border-[#1DB954]/30 text-[11px] font-semibold text-[#1ed760]"
                  >
                    <SpotifyLogoIcon className="w-3.5 h-3.5" />
                    <span>Login Spotify</span>
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={handleQuickAddUrl} className="flex items-center gap-2">
              <input
                type="text"
                value={quickLinkInput}
                onChange={(e) => setQuickLinkInput(e.target.value)}
                placeholder="Paste YouTube playlist, liked video link, @handle, or Spotify URL"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#18181C] border border-white/10 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/25"
              />
              <button
                type="submit"
                disabled={!quickLinkInput.trim() || quickSyncing}
                className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold shrink-0 disabled:opacity-45"
              >
                {quickSyncing ? 'Syncing...' : 'Add'}
              </button>
            </form>
          </div>

          {/* Automatic All Library Songs + Liked Videos List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  All Library Songs
                </h3>
                <p className="text-xs text-zinc-400">
                  Liked Music, YouTube playlists, Spotify &amp; saved songs ({filteredSongs.length})
                </p>
              </div>
              {filteredSongs.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => playTrack(filteredSongs[0], filteredSongs, 'Library · All Songs')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const shuffled = [...filteredSongs].sort(() => Math.random() - 0.5);
                      playTrack(shuffled[0], shuffled, 'Library · Shuffled');
                      onNotify(`Shuffling ${shuffled.length} songs`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1C1C20] hover:bg-[#27272C] text-xs font-semibold text-white"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Shuffle</span>
                  </button>
                </div>
              )}
            </div>

            {filteredSongs.length > 0 && (
              <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#0D0D0F] p-1.5">
                {filteredSongs.slice(0, 40).map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    trackList={filteredSongs}
                    sourceLabel="Library · All Songs"
                    onOpenAddToPlaylist={onOpenAddToPlaylist}
                    onNotify={onNotify}
                    onRequireAuth={onRequireAuth}
                    removeLabel="Remove added song"
                    onRemoveFromPlaylist={
                      userSavedIds.has(track.id)
                        ? async () => {
                            await removeTrackFromLibrary(track.id);
                            if (offlineTrackIds.has(track.id)) {
                              await deleteOfflineTrack(track.id);
                            }
                            onNotify(`Removed "${track.title}" from library`);
                          }
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* PILL 2: ON DEVICE */}
      {activePill === 'on_device' && (
        <section>
          <DownloadsView onNotify={onNotify} />
        </section>
      )}

      {/* PILL 3: ARTISTS */}
      {activePill === 'artists' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white">
              Artists ({filteredArtists.length})
            </h2>
          </div>

          {filteredArtists.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-zinc-400">
              No matching artists in Library yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {filteredArtists.map((artist) => (
                <button
                  key={artist.name}
                  type="button"
                  onClick={() => setSelectedArtistName(artist.name)}
                  className="group text-left rounded-2xl bg-[#111114] border border-white/[0.06] p-3 hover:border-white/20 transition-colors"
                >
                  <div className="aspect-square rounded-full overflow-hidden bg-zinc-900 mb-3">
                    <ArtworkImage
                      src={artist.artworkUrl}
                      alt={artist.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="text-sm font-semibold text-white truncate text-center">
                    {artist.name}
                  </div>
                  <div className="text-xs text-zinc-400 text-center mt-0.5 tabular-nums">
                    {artist.tracks.length} {artist.tracks.length === 1 ? 'song' : 'songs'}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* PILL 4: ALBUMS */}
      {activePill === 'albums' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white">
              Albums ({filteredAlbums.length})
            </h2>
          </div>

          {filteredAlbums.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-zinc-400">
              No matching albums in Library yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {filteredAlbums.map((album) => (
                <button
                  key={album.name}
                  type="button"
                  onClick={() => setSelectedAlbumName(album.name)}
                  className="group text-left rounded-2xl bg-[#111114] border border-white/[0.06] p-3 hover:border-white/20 transition-colors"
                >
                  <div className="aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-3 relative">
                    <ArtworkImage
                      src={album.artworkUrl}
                      alt={album.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/70 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity">
                      <Disc3 className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-white truncate">
                    {album.name}
                  </div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5">
                    {album.artist} · {album.tracks.length}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
