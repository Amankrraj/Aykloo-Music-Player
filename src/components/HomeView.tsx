import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Disc3,
  Download,
  FolderOpen,
  Heart,
  LayoutGrid,
  List,
  ListFilter,
  Loader2,
  LogOut,
  Music,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { extractPaletteFromImage } from '../lib/colorExtractor';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { TrackRow } from './TrackRow';

type HomeSubTab = 'all' | 'music' | 'tracks' | 'albums' | 'artists' | 'playlists' | 'folders';
type AudioSourceFilter = 'all' | 'online' | 'offline';
type SortField = 'title' | 'artist' | 'duration';

const QUICK_GENRES = [
  'All',
  'International',
  'Hindi',
  'Punjabi',
  'Pop',
  'Hip-Hop/Rap',
  'Electronic',
  'Lo-Fi',
  'Rock',
  'Ambient',
];

const MIX_ACCENTS = [
  '#22D3EE',
  '#FACC15',
  '#FB7185',
  '#A78BFA',
  '#34D399',
  '#FB923C',
];

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 21) return 'Good evening';
  return 'Good night';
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

interface HomeViewProps {
  tracks: Track[];
  selectedGenre: string;
  onSelectGenre: (genre: string) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenExplore: () => void;
  onOpenRadio: () => void;
  onOpenAlbum?: (albumId: string, seedTrack?: Track) => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onCreatePlaylist: () => void;
  onOpenCustomization: () => void;
  onOpenSpotifySync: () => void;
  onOpenYouTubeMusicSync?: () => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function HomeView({
  tracks,
  selectedGenre,
  onSelectGenre,
  loading,
  error,
  onRetry,
  onOpenAlbum,
  onOpenAddToPlaylist,
  onCreatePlaylist,
  onOpenCustomization,
  onOpenSpotifySync,
  onOpenYouTubeMusicSync,
  onNotify,
  onRequireAuth,
}: HomeViewProps) {
  const {
    currentTrack,
    playTrack,
    togglePlayPause,
    downloadTrack,
    downloadingIds,
    offlineTracks,
    offlineTrackIds,
    importLocalFiles,
  } = useAudioPlayer();
  const {
    user,
    logout,
    favorites,
    favoriteIds,
    toggleFavorite,
    playlists,
    loadPlaylistTracks,
  } = useCloudLibrary();

  const [subTab, setSubTab] = useState<HomeSubTab>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sourceFilter, setSourceFilter] = useState<AudioSourceFilter>('all');
  const [sortField, setSortField] = useState<SortField>('title');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState<boolean>(false);
  const [inlineSearchOpen, setInlineSearchOpen] = useState<boolean>(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState<boolean>(false);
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

  const [queryText, setQueryText] = useState<string>('');
  const [greeting, setGreeting] = useState<string>(() => getTimeGreeting());
  const [remoteSearchTracks, setRemoteSearchTracks] = useState<Track[]>([]);
  const [searchingRemote, setSearchingRemote] = useState<boolean>(false);
  const [selectedArtistFilter, setSelectedArtistFilter] = useState<string | null>(null);
  const [listHeroRgb, setListHeroRgb] = useState<string>('115, 38, 128');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inlineSearchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const syncGreeting = () => {
      const next = getTimeGreeting();
      setGreeting((prev) => (prev === next ? prev : next));
    };
    syncGreeting();
    const interval = window.setInterval(syncGreeting, 15000);
    window.addEventListener('focus', syncGreeting);
    document.addEventListener('visibilitychange', syncGreeting);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncGreeting);
      document.removeEventListener('visibilitychange', syncGreeting);
    };
  }, []);

  const offlineAsTracks: Track[] = useMemo(
    () =>
      offlineTracks.map((rec) => {
        const isLocal = rec.id.startsWith('local_');
        return {
          id: rec.id,
          title: rec.title,
          artist: rec.artist,
          genre: rec.genre,
          duration: rec.duration,
          artworkUrl: rec.artworkUrl,
          artworkLargeUrl: rec.artworkUrl,
          streamUrl: isLocal ? '' : `/api/tracks/${encodeURIComponent(rec.id)}/stream`,
          downloadUrl: isLocal ? '' : `/api/tracks/${encodeURIComponent(rec.id)}/download`,
          audioSpec: rec.audioSpec || '44.1 kHz · Offline',
          isLocalUpload: isLocal,
        };
      }),
    [offlineTracks]
  );

  useEffect(() => {
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setRemoteSearchTracks([]);
      setSearchingRemote(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearchingRemote(true);
      try {
        const resp = await fetch(`/api/tracks/search?q=${encodeURIComponent(trimmed)}`);
        const data = (await resp.json()) as { tracks?: Track[] };
        setRemoteSearchTracks(data.tracks || []);
      } catch {
        setRemoteSearchTracks([]);
      } finally {
        setSearchingRemote(false);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [queryText]);

  const activePool = useMemo(() => {
    const trimmed = queryText.trim().toLowerCase();
    let base: Track[] = [];

    if (trimmed.length >= 2 && remoteSearchTracks.length > 0 && sourceFilter !== 'offline') {
      base = remoteSearchTracks;
    } else if (sourceFilter === 'offline') {
      base = offlineAsTracks;
    } else if (sourceFilter === 'online') {
      base = tracks;
    } else {
      const seen = new Set<string>();
      for (const t of [...offlineAsTracks, ...tracks]) {
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        base.push(t);
      }
    }

    if (trimmed) {
      base = base.filter(
        (t) =>
          t.title.toLowerCase().includes(trimmed) ||
          t.artist.toLowerCase().includes(trimmed) ||
          (t.albumName && t.albumName.toLowerCase().includes(trimmed))
      );
    }

    if (selectedArtistFilter) {
      base = base.filter(
        (t) => t.artist.toLowerCase() === selectedArtistFilter.toLowerCase()
      );
    }

    const sorted = [...base].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortField === 'artist') cmp = a.artist.localeCompare(b.artist);
      else cmp = (a.duration || 0) - (b.duration || 0);
      return sortAsc ? cmp : -cmp;
    });

    return sorted;
  }, [
    queryText,
    remoteSearchTracks,
    sourceFilter,
    offlineAsTracks,
    tracks,
    selectedArtistFilter,
    sortField,
    sortAsc,
  ]);

  const albumCards = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        albumId?: string;
        title: string;
        artist: string;
        artworkUrl: string;
        year?: string;
        tracks: Track[];
      }
    >();

    for (const t of activePool) {
      const albumTitle = t.albumName || t.title;
      const key = t.albumId || `${albumTitle.toLowerCase()}::${t.artist.toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(t);
      } else {
        map.set(key, {
          key,
          albumId: t.albumId,
          title: albumTitle,
          artist: t.artist,
          artworkUrl: t.artworkLargeUrl || t.artworkUrl,
          year: t.year,
          tracks: [t],
        });
      }
    }

    return Array.from(map.values());
  }, [activePool]);

  const sortedAlbumCards = useMemo(() => {
    const list = [...albumCards];
    list.sort((a, b) => {
      const cmp =
        sortField === 'artist'
          ? a.artist.localeCompare(b.artist)
          : a.title.localeCompare(b.title);
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [albumCards, sortField, sortAsc]);

  const artistCards = useMemo(() => {
    const map = new Map<
      string,
      { name: string; artworkUrl: string; tracks: Track[] }
    >();
    for (const t of activePool) {
      const name = t.artist.split(',')[0].trim() || t.artist;
      const key = name.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(t);
      } else {
        map.set(key, {
          name,
          artworkUrl: t.artworkLargeUrl || t.artworkUrl,
          tracks: [t],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      sortAsc ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
    );
  }, [activePool, sortAsc]);

  // Quick-Access 2-column horizontal tiles (matching top 2-column grid in reference screenshot)
  const quickAccessTiles = useMemo(() => {
    const items: {
      id: string;
      title: string;
      artworkUrl: string;
      onClick: () => void;
    }[] = [];

    if (favorites.length > 0) {
      items.push({
        id: 'fav-quick',
        title: 'Liked Songs',
        artworkUrl: favorites[0]?.artworkLargeUrl || favorites[0]?.artworkUrl || '',
        onClick: () => playTrack(favorites[0], favorites, 'Liked Songs'),
      });
    }

    if (offlineAsTracks.length > 0) {
      items.push({
        id: 'offline-quick',
        title: 'Offline & Local',
        artworkUrl: offlineAsTracks[0]?.artworkLargeUrl || offlineAsTracks[0]?.artworkUrl || '',
        onClick: () => {
          setSourceFilter('offline');
          setSubTab('tracks');
          setViewMode('list');
        },
      });
    }

    for (const pl of playlists.slice(0, 3)) {
      items.push({
        id: `pl-${pl.id}`,
        title: pl.name,
        artworkUrl: pl.coverUrl || tracks[0]?.artworkUrl || '',
        onClick: async () => {
          const plItems = await loadPlaylistTracks(pl.id);
          if (plItems.length > 0) {
            const converted: Track[] = plItems.map((item) => ({
              id: item.trackId,
              title: item.title,
              artist: item.artist,
              genre: item.genre || 'Playlist',
              duration: item.duration,
              artworkUrl: item.artworkUrl,
              artworkLargeUrl: item.artworkUrl,
              streamUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/stream`,
              downloadUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/download`,
              audioSpec: '44.1 kHz · AAC',
            }));
            playTrack(converted[0], converted, pl.name);
          } else {
            setSubTab('playlists');
          }
        },
      });
    }

    for (const album of albumCards) {
      if (items.length >= 8) break;
      if (items.some((x) => x.title.toLowerCase() === album.title.toLowerCase())) continue;
      items.push({
        id: `alb-${album.key}`,
        title: album.title,
        artworkUrl: album.artworkUrl,
        onClick: () => {
          if (album.albumId && onOpenAlbum) {
            onOpenAlbum(album.albumId, album.tracks[0]);
          } else {
            playTrack(album.tracks[0], album.tracks, album.title);
          }
        },
      });
    }

    return items.slice(0, 8);
  }, [favorites, offlineAsTracks, playlists, tracks, albumCards, onOpenAlbum, playTrack, loadPlaylistTracks]);

  // Curated Daily Mixes backed by real live tracks
  const dailyMixes = useMemo(() => {
    const source = tracks.length > 0 ? tracks : activePool;
    if (source.length === 0) return [];
    const mixes: {
      id: string;
      title: string;
      code: string;
      subtitle: string;
      accent: string;
      artworkUrl: string;
      queue: Track[];
    }[] = [];

    const chunkSize = Math.max(4, Math.ceil(source.length / 4));
    for (let i = 0; i < 4; i++) {
      const slice = source.slice(i * chunkSize, (i + 1) * chunkSize);
      const list = slice.length > 0 ? slice : source.slice(0, 6);
      const lead = list[0];
      const names = Array.from(new Set(list.slice(0, 3).map((t) => t.artist.split(',')[0].trim()))).join(', ');
      mixes.push({
        id: `mix-${i + 1}`,
        title: `Daily Mix ${i + 1}`,
        code: `0${i + 1}`,
        subtitle: names || 'Aykloo Mix',
        accent: MIX_ACCENTS[i % MIX_ACCENTS.length],
        artworkUrl: lead?.artworkLargeUrl || lead?.artworkUrl || '',
        queue: list,
      });
    }
    return mixes;
  }, [tracks, activePool]);

  const handleCycleSource = () => {
    setSourceFilter((prev) =>
      prev === 'all' ? 'online' : prev === 'online' ? 'offline' : 'all'
    );
  };

  const handleCycleSort = () => {
    setSortField((prev) =>
      prev === 'title' ? 'artist' : prev === 'artist' ? 'duration' : 'title'
    );
  };

  const handleScanLibrary = () => {
    onRetry();
    onNotify('Scanning online charts & offline audio...');
  };

  const listHeroCover = activePool[0]?.artworkLargeUrl || activePool[0]?.artworkUrl || '';

  useEffect(() => {
    if (!listHeroCover) return;
    let cancelled = false;
    extractPaletteFromImage(listHeroCover, 'dark').then((pal) => {
      if (!cancelled && pal) setListHeroRgb(pal.accentRgb);
    });
    return () => {
      cancelled = true;
    };
  }, [listHeroCover]);

  const handleFileImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onNotify('Importing local audio...');
    const count = await importLocalFiles(files);
    if (count > 0) {
      setSourceFilter('offline');
      setSubTab('tracks');
      setViewMode('list');
      onNotify(`Imported ${count} local ${count === 1 ? 'file' : 'files'} to Aykloo`);
    } else {
      onNotify('Select audio files (.mp3, .flac, .wav, .m4a, .aac, .ogg)');
    }
  };

  const isEditorialFeed = (subTab === 'all' || subTab === 'music') && !queryText.trim();
  const displayName = user?.displayName?.split(' ')[0] || 'Aykloo Listener';

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.webm,.alac,.aiff,.wma"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFileImport(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Editorial Top Header: Greeting + Profile/Action Circles */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {greeting}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setInlineSearchOpen((v) => !v);
              window.setTimeout(() => inlineSearchRef.current?.focus(), 40);
            }}
            aria-label="Search library"
            title="Search tracks, albums, artists"
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
              inlineSearchOpen || queryText
                ? 'bg-slate-900 text-white dark:bg-white dark:text-zinc-950 border-transparent'
                : 'bg-white/90 dark:bg-[#19191C] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-[#242428]'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSpotifySync}
            title="Sync Spotify Liked Songs & Playlists"
            aria-label="Spotify Sync"
            className="w-9 h-9 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/30 flex items-center justify-center text-emerald-700 dark:text-[#1ed760] transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.623.623 0 01-.857.208c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 11-.277-1.215c3.809-.87 7.077-.496 9.713 1.115.293.18.385.563.206.856zm1.224-2.724a.78.78 0 01-1.072.257c-2.687-1.652-6.785-2.13-9.965-1.166a.78.78 0 01-.452-1.493c3.632-1.102 8.147-.568 11.233 1.328a.78.78 0 01.256 1.074zm.105-2.835c-3.223-1.914-8.54-2.09-11.618-1.156a.935.935 0 11-.542-1.79c3.532-1.072 9.404-.865 13.115 1.338a.935.935 0 01-.955 1.608z" />
            </svg>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((o) => !o)}
              title={
                badgeProvider === 'youtube'
                  ? 'YouTube Music Connected'
                  : badgeProvider === 'spotify'
                    ? 'Spotify Connected'
                    : 'Account & Settings'
              }
              aria-label="Account and Music Sync"
              className={`w-10 h-10 rounded-full overflow-hidden border flex items-center justify-center shadow-sm transition-colors ${
                badgeProvider === 'youtube'
                  ? 'border-[#FF0000]/45 bg-[#1B1212]'
                  : badgeProvider === 'spotify'
                    ? 'border-[#1DB954]/45 bg-[#101C14]'
                    : 'border-white/20 bg-[#161618] hover:border-[var(--auris-accent)]'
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
                <UserIcon className="w-4 h-4 text-zinc-300" />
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

                  {user && (
                    <button
                      type="button"
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        setYtMusicLinked(false);
                        try {
                          localStorage.removeItem('aykloo_ytmusic_connected');
                          window.dispatchEvent(new Event('aykloo-ytmusic-change'));
                        } catch {
                          // ignore
                        }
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
      </div>

      {/* Expandable Search + Genre Filter Row (visible when toggled or searching) */}
      {(inlineSearchOpen || queryText.trim().length > 0 || filterDrawerOpen) && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inlineSearchRef}
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search tracks, albums, artists..."
                aria-label="Search tracks, albums, artists"
                className="w-full pl-10 pr-9 py-2.5 rounded-full bg-white/95 dark:bg-[#19191C] border border-slate-200/90 dark:border-white/10 shadow-xs text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--auris-accent)]"
              />
              {queryText && (
                <button
                  type="button"
                  onClick={() => setQueryText('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFilterDrawerOpen((v) => !v)}
              aria-label="Filter by genre"
              className={`w-10 h-10 rounded-full border shadow-xs flex items-center justify-center transition-colors shrink-0 ${
                filterDrawerOpen || selectedGenre !== 'All'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-zinc-950 border-transparent'
                  : 'bg-white/95 dark:bg-[#19191C] border-slate-200/90 dark:border-white/10 text-slate-700 dark:text-zinc-200'
              }`}
            >
              <ListFilter className="w-4 h-4" />
            </button>
          </div>

          {filterDrawerOpen && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {QUICK_GENRES.map((g) => {
                const active = selectedGenre === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onSelectGenre(g)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-white shadow-xs'
                        : 'bg-white/90 dark:bg-[#1F1F23] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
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
                    {g}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Clean Filter Pill Bar matching Screenshot: All | Music | Tracks | Albums | Artists | Playlists | Folders */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'music', label: 'Music' },
            { id: 'tracks', label: 'Tracks' },
            { id: 'albums', label: 'Albums' },
            { id: 'artists', label: 'Artists' },
            { id: 'playlists', label: 'Playlists' },
            { id: 'folders', label: 'Folders' },
          ] as { id: HomeSubTab; label: string }[]
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                if (tab.id !== 'tracks') setSelectedArtistFilter(null);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                active
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-black shadow-xs'
                  : 'bg-white/90 dark:bg-[#1A1A1D] border border-slate-200/80 dark:border-white/[0.04] text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-[#252529]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filter / Sort / Grid-List Toolbar for Detailed Browsing Sub-Tabs */}
      {!isEditorialFeed && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCycleSource}
              className="px-3 py-1.5 rounded-full bg-white/90 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold tracking-wide uppercase text-slate-700 dark:text-zinc-200"
            >
              {sourceFilter === 'all'
                ? 'ALL AUDIO'
                : sourceFilter === 'online'
                  ? 'ONLINE'
                  : 'OFFLINE'}
            </button>

            <button
              type="button"
              onClick={handleCycleSort}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/90 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-zinc-200"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span className="capitalize">{sortField}</span>
            </button>

            <button
              type="button"
              onClick={() => setSortAsc((v) => !v)}
              aria-label={sortAsc ? 'Sort Ascending' : 'Sort Descending'}
              className="w-7 h-7 rounded-full bg-white/90 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center text-slate-700 dark:text-zinc-200"
            >
              {sortAsc ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={handleScanLibrary}
              title="Refresh & Scan"
              aria-label="Scan library"
              className="w-7 h-7 rounded-full bg-white/90 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center text-slate-700 dark:text-zinc-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {selectedArtistFilter && (
              <button
                type="button"
                onClick={() => setSelectedArtistFilter(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-900 text-white dark:bg-white dark:text-zinc-950"
              >
                <span>{selectedArtistFilter}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold uppercase tracking-wide text-slate-700 dark:text-zinc-200"
          >
            {viewMode === 'grid' ? (
              <>
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>GRID</span>
              </>
            ) : (
              <>
                <List className="w-3.5 h-3.5" />
                <span>LIST</span>
              </>
            )}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center justify-between gap-4">
          <p className="text-xs text-rose-600 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {(loading || searchingRemote) && activePool.length === 0 ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-[54px] rounded-md bg-white dark:bg-[#1C1C1F] animate-pulse"
              />
            ))}
          </div>
          <div className="flex gap-3 overflow-hidden">
            {[0, 1, 2].map((n) => (
              <div key={n} className="w-[144px] shrink-0 space-y-2 animate-pulse">
                <div className="aspect-square rounded-lg bg-slate-200 dark:bg-[#1C1C1F]" />
                <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-[#1C1C1F]" />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* EDITORIAL HOME FEED (DEFAULT 'All' / 'Music' VIEW MATCHING REFERENCE SCREENSHOT) */}
      {isEditorialFeed && activePool.length > 0 && (
        <div className="space-y-7">
          {/* 1. 2-Column Compact Recent & Quick-Play Grid */}
          {subTab === 'all' && quickAccessTiles.length > 0 && (
            <section aria-label="Quick picks" className="grid grid-cols-2 gap-2">
              {quickAccessTiles.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  className="group flex items-center h-[52px] sm:h-[58px] rounded-[6px] sm:rounded-lg overflow-hidden bg-white dark:bg-[#171719] hover:bg-slate-100 dark:hover:bg-[#222226] border border-slate-200/70 dark:border-white/[0.03] text-left shadow-xs transition-colors"
                >
                  <div className="w-[52px] sm:w-[58px] h-full shrink-0 bg-zinc-900 overflow-hidden">
                    <ArtworkImage
                      src={tile.artworkUrl}
                      alt={tile.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <span className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white truncate px-2.5">
                    {tile.title}
                  </span>
                </button>
              ))}
            </section>
          )}

          {/* 2. "It's New Music Friday!" Horizontal Cover Shelf */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-white">
                It&apos;s New Music Friday!
              </h2>
              <button
                type="button"
                onClick={() => setSubTab('albums')}
                className="text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
              >
                Show all
              </button>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
              {albumCards.slice(0, 12).map((album) => {
                const firstTrack = album.tracks[0];
                return (
                  <button
                    key={album.key}
                    type="button"
                    onClick={() => {
                      if (album.albumId && onOpenAlbum) {
                        onOpenAlbum(album.albumId, firstTrack);
                      } else {
                        playTrack(firstTrack, album.tracks, album.title);
                      }
                    }}
                    className="group w-[138px] sm:w-[158px] md:w-[170px] shrink-0 text-left"
                  >
                    <div className="relative aspect-square rounded-lg overflow-hidden bg-zinc-900 mb-2 shadow-sm">
                      <ArtworkImage
                        src={album.artworkUrl}
                        alt={album.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center">
                        <Play className="w-2.5 h-2.5 text-white fill-current ml-0.5" />
                      </span>
                    </div>
                    <div className="text-[13px] font-semibold truncate text-slate-900 dark:text-white leading-snug">
                      {album.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {album.artist}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. "Made For You" Personalized Daily Mixes Shelf */}
          {dailyMixes.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-white">
                  Made For {displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => setSubTab('playlists')}
                  className="text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                >
                  Mixes
                </button>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
                {dailyMixes.map((mix) => (
                  <button
                    key={mix.id}
                    type="button"
                    onClick={() => playTrack(mix.queue[0], mix.queue, mix.title)}
                    className="group w-[138px] sm:w-[158px] md:w-[170px] shrink-0 text-left"
                  >
                    <div className="relative aspect-square rounded-lg overflow-hidden bg-zinc-900 mb-2 shadow-sm">
                      <ArtworkImage
                        src={mix.artworkUrl}
                        alt={mix.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <span
                        className="absolute top-2 left-2 w-5 h-5 rounded-full flex items-center justify-center shadow"
                        style={{ backgroundColor: mix.accent }}
                      >
                        <Play className="w-2.5 h-2.5 text-black fill-current ml-0.5" />
                      </span>
                      <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-1">
                        <span
                          className="px-1.5 py-0.5 rounded-xs text-[10px] font-extrabold text-black leading-none"
                          style={{ backgroundColor: mix.accent }}
                        >
                          Daily Mix
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded-xs text-sm font-black text-black leading-none font-mono-tabular"
                          style={{ backgroundColor: mix.accent }}
                        >
                          {mix.code}
                        </span>
                      </div>
                    </div>
                    <div className="text-[13px] font-semibold truncate text-slate-900 dark:text-white leading-snug">
                      {mix.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {mix.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 4. "Trending & Top Picks" Shelf + Quick Actions */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-white">
                Top Picks Right Now
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSubTab('tracks');
                  setViewMode('list');
                }}
                className="text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
              >
                View tracks
              </button>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
              {activePool.slice(0, 12).map((track) => {
                const isCurrent = currentTrack?.id === track.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() =>
                      isCurrent
                        ? togglePlayPause()
                        : playTrack(track, activePool, 'Top Picks')
                    }
                    className="group w-[138px] sm:w-[158px] md:w-[170px] shrink-0 text-left"
                  >
                    <div className="relative aspect-square rounded-lg overflow-hidden bg-zinc-900 mb-2 shadow-sm">
                      <ArtworkImage
                        src={track.artworkLargeUrl || track.artworkUrl}
                        alt={track.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div
                      className="text-[13px] font-semibold truncate leading-snug text-slate-900 dark:text-white"
                      style={isCurrent ? { color: 'var(--auris-accent)' } : undefined}
                    >
                      {track.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {track.artist}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SEARCH RESULTS INSIDE HOME WHEN TYPING IN INLINE SEARCH ON 'All' / 'Music' */}
      {(subTab === 'all' || subTab === 'music') && queryText.trim().length > 0 && (
        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#141417] p-1.5">
          {activePool.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
              No tracks matched &ldquo;{queryText.trim()}&rdquo;.
            </div>
          ) : (
            activePool.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                trackList={activePool}
                sourceLabel={`Search · ${queryText.trim()}`}
                onOpenAddToPlaylist={onOpenAddToPlaylist}
                onOpenAlbum={onOpenAlbum}
                onNotify={onNotify}
                onRequireAuth={onRequireAuth}
              />
            ))
          )}
        </div>
      )}

      {/* SUB-TAB: ALBUMS */}
      {subTab === 'albums' && sortedAlbumCards.length > 0 && (
        viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-3.5">
            {sortedAlbumCards.map((album) => {
              const firstTrack = album.tracks[0];
              return (
                <button
                  key={album.key}
                  type="button"
                  onClick={() => {
                    if (album.albumId && onOpenAlbum) {
                      onOpenAlbum(album.albumId, firstTrack);
                    } else {
                      playTrack(firstTrack, album.tracks, album.title);
                    }
                  }}
                  className="group rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] p-2.5 text-left shadow-xs hover:shadow-md dark:hover:border-white/15 transition-all"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-2.5">
                    <ArtworkImage
                      src={album.artworkUrl}
                      alt={album.title}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                    />
                    <span
                      className="absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{
                        backgroundColor: 'var(--auris-accent)',
                        color: 'var(--auris-accent-contrast)',
                      }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="px-0.5">
                    <div className="text-sm font-semibold truncate text-slate-900 dark:text-zinc-100">
                      {album.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {album.artist}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-1">
                      {album.tracks.length > 1
                        ? `${album.tracks.length} tracks`
                        : album.year || firstTrack.genre}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#141418] p-1.5">
            {sortedAlbumCards.map((album) => (
              <button
                key={album.key}
                type="button"
                onClick={() => {
                  if (album.albumId && onOpenAlbum) {
                    onOpenAlbum(album.albumId, album.tracks[0]);
                  } else {
                    playTrack(album.tracks[0], album.tracks, album.title);
                  }
                }}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.05] text-left transition-colors"
              >
                <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
                  <ArtworkImage src={album.artworkUrl} alt={album.title} className="w-full h-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold truncate text-slate-900 dark:text-white">
                    {album.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    {album.artist} {album.year ? `· ${album.year}` : ''}
                  </div>
                </div>
                <Disc3 className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
              </button>
            ))}
          </div>
        )
      )}

      {/* SUB-TAB: TRACKS */}
      {subTab === 'tracks' && (
        activePool.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center space-y-3 text-sm text-slate-500 dark:text-zinc-400">
            <p>
              {sourceFilter === 'offline'
                ? 'No local or offline audio files yet.'
                : 'No tracks matched your current filter. Try another search or switch to ALL AUDIO.'}
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold"
              style={{
                backgroundColor: 'var(--auris-accent)',
                color: 'var(--auris-accent-contrast)',
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Local Audio</span>
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-3.5">
            {activePool.map((track) => {
              const isCurrent = currentTrack?.id === track.id;
              const isFav = favoriteIds.has(track.id);
              const isDownloading = downloadingIds.has(track.id);
              const isOffline = offlineTrackIds.has(track.id);
              return (
                <div
                  key={track.id}
                  onClick={() =>
                    isCurrent ? togglePlayPause() : playTrack(track, activePool, 'Home · Tracks')
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (isCurrent) togglePlayPause();
                      else playTrack(track, activePool, 'Home · Tracks');
                    }
                  }}
                  className={`group rounded-2xl bg-white dark:bg-[#141418] border p-2.5 cursor-pointer shadow-xs transition-all ${
                    isCurrent
                      ? 'border-[var(--auris-accent)]'
                      : 'border-slate-200/90 dark:border-white/[0.07] hover:shadow-md'
                  }`}
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-2.5">
                    <ArtworkImage
                      src={track.artworkLargeUrl || track.artworkUrl}
                      alt={track.title}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent flex items-end justify-between p-2">
                      <span className="text-[10px] font-mono-tabular text-white/90">
                        {formatDuration(track.duration)}
                      </span>
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center shadow-md"
                        style={{
                          backgroundColor: 'var(--auris-accent)',
                          color: 'var(--auris-accent-contrast)',
                        }}
                      >
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>
                    </div>
                  </div>
                  <div
                    className="text-sm font-semibold truncate text-slate-900 dark:text-zinc-100"
                    style={isCurrent ? { color: 'var(--auris-accent)' } : undefined}
                  >
                    {track.title}
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <span className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                      {track.artist}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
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
                        className="p-1 rounded-md text-slate-400 hover:text-rose-500"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current text-rose-500' : ''}`} />
                      </button>
                      {!track.isLocalUpload && (
                        <button
                          type="button"
                          onClick={async () => {
                            onNotify(`Downloading "${track.title}"...`);
                            const ok = await downloadTrack(track, true);
                            onNotify(ok ? `Downloaded "${track.title}"` : 'Download failed');
                          }}
                          disabled={isDownloading}
                          aria-label="Download"
                          className={`p-1 rounded-md ${
                            isOffline ? 'text-emerald-500' : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
                          }`}
                        >
                          {isDownloading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className="relative overflow-hidden rounded-3xl border border-white/10 text-white shadow-xl"
            style={{
              background: `linear-gradient(180deg, rgba(${listHeroRgb}, 0.55) 0%, rgba(${listHeroRgb}, 0.34) 45%, #110E14 100%)`,
            }}
          >
            <div className="relative">
              <div className="relative h-[220px] sm:h-[260px] w-full overflow-hidden">
                <ArtworkImage
                  src={listHeroCover}
                  alt={selectedArtistFilter || selectedGenre || 'Aykloo Tracks'}
                  className="w-full h-full object-cover scale-105"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(180deg, rgba(12,10,16,0.35) 0%, rgba(${listHeroRgb}, 0.22) 40%, rgba(${listHeroRgb}, 0.88) 88%, rgba(${listHeroRgb}, 0.96) 100%)`,
                  }}
                />
              </div>

              <div className="relative z-10 -mt-16 px-6 pb-5 text-center space-y-3.5">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white drop-shadow-md truncate">
                    {selectedArtistFilter ||
                      (sourceFilter === 'offline'
                        ? 'Local & Offline'
                        : selectedGenre === 'All'
                          ? 'Aykloo Collection'
                          : selectedGenre)}
                  </h2>
                  <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-white/75 mt-1">
                    TRACKS · {activePool.length} {activePool.length === 1 ? 'SONG' : 'SONGS'}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const shuffled = [...activePool].sort(() => Math.random() - 0.5);
                      playTrack(shuffled[0], shuffled, 'Home · Shuffle');
                      onNotify('Shuffling tracklist');
                    }}
                    aria-label="Shuffle Tracks"
                    className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 border border-white/10 backdrop-blur-xl flex items-center justify-center text-white"
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => playTrack(activePool[0], activePool, 'Home · Tracks')}
                    className="inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded-full bg-black/35 hover:bg-black/50 border border-white/15 backdrop-blur-xl text-white font-semibold text-sm shadow-lg"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Play</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Import local audio files"
                    aria-label="Import local audio files"
                    className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 border border-white/10 backdrop-blur-xl flex items-center justify-center text-white"
                  >
                    <Upload className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="px-3 sm:px-5 pb-6 divide-y divide-white/[0.08]">
              {activePool.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  trackList={activePool}
                  sourceLabel="Home · Tracks"
                  variant="numbered"
                  atmospheric
                  onOpenAddToPlaylist={onOpenAddToPlaylist}
                  onOpenAlbum={onOpenAlbum}
                  onNotify={onNotify}
                  onRequireAuth={onRequireAuth}
                />
              ))}
            </div>
          </div>
        )
      )}

      {/* SUB-TAB: ARTISTS */}
      {subTab === 'artists' && (
        <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-3.5' : 'space-y-2'}>
          {artistCards.map((artist) => (
            <button
              key={artist.name}
              type="button"
              onClick={() => {
                setSelectedArtistFilter(artist.name);
                setSubTab('tracks');
              }}
              className={
                viewMode === 'grid'
                  ? 'group rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] p-3 text-center shadow-xs hover:shadow-md transition-all'
                  : 'w-full flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] text-left hover:bg-slate-50 dark:hover:bg-white/[0.04]'
              }
            >
              <div
                className={
                  viewMode === 'grid'
                    ? 'w-24 h-24 mx-auto rounded-full overflow-hidden bg-zinc-900 ring-1 ring-black/10 dark:ring-white/10 mb-2.5'
                    : 'w-12 h-12 rounded-full overflow-hidden shrink-0 bg-zinc-900'
                }
              >
                <ArtworkImage src={artist.artworkUrl} alt={artist.name} className="w-full h-full" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold truncate text-slate-900 dark:text-white">
                  {artist.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  {artist.tracks.length} {artist.tracks.length === 1 ? 'track' : 'tracks'}
                </div>
              </div>
              {viewMode === 'list' && (
                <UserIcon className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
          ))}
        </div>
      )}

      {/* SUB-TAB: PLAYLISTS */}
      {subTab === 'playlists' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Your Cloud, Spotify &amp; Curated Playlists
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenSpotifySync}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/30 text-xs font-semibold text-emerald-700 dark:text-[#1ed760]"
              >
                <span>Spotify Sync</span>
              </button>
              <button
                type="button"
                onClick={onCreatePlaylist}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-xs"
                style={{
                  backgroundColor: 'var(--auris-accent)',
                  color: 'var(--auris-accent-contrast)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Playlist</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-3.5">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                onClick={async () => {
                  const plItems = await loadPlaylistTracks(pl.id);
                  if (plItems.length > 0) {
                    const converted: Track[] = plItems.map((item) => ({
                      id: item.trackId,
                      title: item.title,
                      artist: item.artist,
                      genre: item.genre || 'Playlist',
                      duration: item.duration,
                      artworkUrl: item.artworkUrl,
                      artworkLargeUrl: item.artworkUrl,
                      streamUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/stream`,
                      downloadUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/download`,
                      audioSpec: '44.1 kHz · AAC',
                    }));
                    playTrack(converted[0], converted, pl.name);
                  } else {
                    onNotify(`"${pl.name}" has no tracks yet`);
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    const plItems = await loadPlaylistTracks(pl.id);
                    if (plItems.length > 0) {
                      const converted: Track[] = plItems.map((item) => ({
                        id: item.trackId,
                        title: item.title,
                        artist: item.artist,
                        genre: item.genre || 'Playlist',
                        duration: item.duration,
                        artworkUrl: item.artworkUrl,
                        artworkLargeUrl: item.artworkUrl,
                        streamUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/stream`,
                        downloadUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/download`,
                        audioSpec: '44.1 kHz · AAC',
                      }));
                      playTrack(converted[0], converted, pl.name);
                    }
                  }
                }}
                className="rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] p-2.5 shadow-xs cursor-pointer"
              >
                <div className="aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-2">
                  <ArtworkImage src={pl.coverUrl} alt={pl.name} className="w-full h-full" />
                </div>
                <div className="text-sm font-semibold truncate text-slate-900 dark:text-white">
                  {pl.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400">
                  {pl.trackCount} tracks · Cloud
                </div>
              </div>
            ))}

            {[
              { label: 'International Superhits', genre: 'International', count: '50 tracks' },
              { label: 'Hindi Top 50', genre: 'Hindi', count: '50 tracks' },
              { label: 'Punjabi Top Pulse', genre: 'Punjabi', count: '50 tracks' },
              { label: 'EDM Hot 40', genre: 'Electronic', count: '40 tracks' },
            ].map((mix, i) => (
              <button
                key={mix.label}
                type="button"
                onClick={() => {
                  onSelectGenre(mix.genre);
                  setSubTab('tracks');
                  setViewMode('list');
                }}
                className="group rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] p-2.5 text-left shadow-xs hover:shadow-md transition-all"
              >
                <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-2">
                  <ArtworkImage
                    src={tracks[i]?.artworkLargeUrl || tracks[0]?.artworkUrl || ''}
                    alt={mix.label}
                    className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="text-sm font-semibold truncate text-slate-900 dark:text-white">
                  {mix.label}
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400">
                  {mix.count} · Curated
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB: FOLDERS */}
      {subTab === 'folders' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Device &amp; Offline Folders
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Import MP3, FLAC, WAV, or M4A files directly or browse cached offline songs
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold shrink-0"
              style={{
                backgroundColor: 'var(--auris-accent)',
                color: 'var(--auris-accent-contrast)',
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Audio Files</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setSourceFilter('offline');
                setSubTab('tracks');
              }}
              className="flex items-center gap-3.5 p-4 rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] text-left hover:border-[var(--auris-accent)] transition-colors"
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'rgba(var(--auris-accent-rgb), 0.16)',
                  color: 'var(--auris-accent)',
                }}
              >
                <FolderOpen className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  /Aykloo/Offline &amp; Downloads
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400">
                  {offlineTracks.length} cached {offlineTracks.length === 1 ? 'track' : 'tracks'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSourceFilter('online');
                setSubTab('tracks');
              }}
              className="flex items-center gap-3.5 p-4 rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] text-left hover:border-[var(--auris-accent)] transition-colors"
            >
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-zinc-200 shrink-0">
                <Music className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  /Aykloo/Online Catalog
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400">
                  {tracks.length} streamable tracks
                </div>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
