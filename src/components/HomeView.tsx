import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Disc3,
  Download,
  FolderOpen,
  Heart,
  LayoutGrid,
  List,
  ListFilter,
  ListMusic,
  Loader2,
  Moon,
  Music,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sun,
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
import { AurisLogoMark } from './AurisLogoMark';
import { TrackRow } from './TrackRow';

type HomeSubTab = 'tracks' | 'albums' | 'artists' | 'playlists' | 'folders';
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
  onNotify,
  onRequireAuth,
}: HomeViewProps) {
  const {
    currentTrack,
    playTrack,
    togglePlayPause,
    setIsNowPlayingOpen,
    downloadTrack,
    downloadingIds,
    offlineTracks,
    offlineTrackIds,
    importLocalFiles,
  } = useAudioPlayer();
  const {
    user,
    preferences,
    updatePreferences,
    favoriteIds,
    toggleFavorite,
    playlists,
  } = useCloudLibrary();

  const [subTab, setSubTab] = useState<HomeSubTab>('albums');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sourceFilter, setSourceFilter] = useState<AudioSourceFilter>('all');
  const [sortField, setSortField] = useState<SortField>('title');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState<boolean>(false);

  const [queryText, setQueryText] = useState<string>('');
  const [remoteSearchTracks, setRemoteSearchTracks] = useState<Track[]>([]);
  const [searchingRemote, setSearchingRemote] = useState<boolean>(false);
  const [selectedArtistFilter, setSelectedArtistFilter] = useState<string | null>(null);
  const [listHeroRgb, setListHeroRgb] = useState<string>('115, 38, 128');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Convert offline cached records into playable Track items so Folders / ALL AUDIO include them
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

  // Live online catalog search directly from Home search bar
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

  // Combined pool depending on sourceFilter + search query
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

  // Build Album cards cleanly (using albumId or grouping tracks by albumName)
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

    const list = Array.from(map.values());
    list.sort((a, b) => {
      const cmp =
        sortField === 'artist'
          ? a.artist.localeCompare(b.artist)
          : a.title.localeCompare(b.title);
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [activePool, sortField, sortAsc]);

  // Build Artist cards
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

  const isDark = preferences.themeMode === 'dark';

  const handleToggleDarkMood = () => {
    const next = isDark ? 'light' : 'dark';
    updatePreferences({ themeMode: next });
    onNotify(next === 'dark' ? 'Dark Mood enabled' : 'Light Mode enabled');
  };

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

      {/* Top Strip: Aykloo Brand Pill + Spotify Sync + Dark Mood Toggle + Scan + Queue */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={onOpenCustomization}
          className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/95 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 shadow-xs text-xs font-bold tracking-wide text-slate-800 dark:text-zinc-100 hover:border-[var(--auris-accent)] transition-colors whitespace-nowrap"
        >
          <AurisLogoMark className="w-10 h-6 rounded-full" />
          <span>Aykloo</span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            type="button"
            onClick={onOpenSpotifySync}
            title="Sync Spotify Liked Songs & Playlists"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/30 text-xs font-semibold text-emerald-700 dark:text-[#1ed760] transition-colors whitespace-nowrap"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.623.623 0 01-.857.208c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 11-.277-1.215c3.809-.87 7.077-.496 9.713 1.115.293.18.385.563.206.856zm1.224-2.724a.78.78 0 01-1.072.257c-2.687-1.652-6.785-2.13-9.965-1.166a.78.78 0 01-.452-1.493c3.632-1.102 8.147-.568 11.233 1.328a.78.78 0 01.256 1.074zm.105-2.835c-3.223-1.914-8.54-2.09-11.618-1.156a.935.935 0 11-.542-1.79c3.532-1.072 9.404-.865 13.115 1.338a.935.935 0 01-.955 1.608z" />
            </svg>
            <span className="hidden sm:inline">Spotify</span>
          </button>

          <button
            type="button"
            onClick={handleToggleDarkMood}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mood'}
            title={isDark ? 'Switch to Light Mode' : 'Enable Dark Mood'}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-white/90 dark:bg-white/[0.08] border border-slate-200/90 dark:border-white/10 shadow-xs text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/15 transition-colors whitespace-nowrap"
          >
            {isDark ? (
              <>
                <Moon className="w-3.5 h-3.5" style={{ color: 'var(--auris-accent)' }} />
                <span>Dark</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>Light</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleScanLibrary}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-white/90 dark:bg-white/[0.08] border border-slate-200/90 dark:border-white/10 shadow-xs text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/15 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Scan</span>
          </button>

          <button
            type="button"
            onClick={() => setIsNowPlayingOpen(true)}
            aria-label="Open Now Playing & Queue"
            className="w-8 h-8 rounded-full bg-white/90 dark:bg-white/[0.08] border border-slate-200/90 dark:border-white/10 shadow-xs flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/15 transition-colors"
          >
            <ListMusic className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Rounded Search Pill + Filter Button */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search tracks, albums, artists..."
            aria-label="Search tracks, albums, artists"
            className="w-full pl-10 pr-9 py-2.5 rounded-full bg-white/95 dark:bg-[#141418] border border-slate-200/90 dark:border-white/10 shadow-xs text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--auris-accent)]"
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
              ? 'bg-[#2A303B] text-white dark:bg-white dark:text-zinc-950 border-transparent'
              : 'bg-white/95 dark:bg-[#141418] border-slate-200/90 dark:border-white/10 text-slate-700 dark:text-zinc-200'
          }`}
        >
          <ListFilter className="w-4 h-4" />
        </button>
      </div>

      {/* Optional Expandable Genre Strip when Filter icon is toggled */}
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
                    : 'bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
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

      {/* 5-Tab Segmented Pill Bar: Tracks | Albums | Artists | Playlists | Folders */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {(
          [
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
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                active
                  ? 'bg-[#2B323D] text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                  : 'bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filter / Sort / Grid-List Control Row */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCycleSource}
            className="px-3 py-1.5 rounded-full bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold tracking-wide uppercase text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition-colors"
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
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition-colors"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span className="capitalize">{sortField}</span>
          </button>

          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            aria-label={sortAsc ? 'Sort Ascending' : 'Sort Descending'}
            className="w-7 h-7 rounded-full bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition-colors"
          >
            {sortAsc ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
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
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold uppercase tracking-wide text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition-colors"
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
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-3.5">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/80 dark:border-white/[0.07] p-2.5 space-y-2.5 animate-pulse"
            >
              <div className="aspect-square rounded-xl bg-slate-200 dark:bg-white/10" />
              <div className="h-3.5 w-3/4 rounded bg-slate-200 dark:bg-white/10" />
              <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-white/10" />
            </div>
          ))}
        </div>
      ) : null}

      {/* SUB-TAB 1: ALBUMS (2-col clean grid matching the screenshot) */}
      {subTab === 'albums' && albumCards.length > 0 && (
        viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-3.5">
            {albumCards.map((album) => {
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
            {albumCards.map((album) => (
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

      {/* SUB-TAB 2: TRACKS */}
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
          /* Atmospheric Blurred Hero + Clean Numbered Song Listing matching reference picture */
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

      {/* SUB-TAB 3: ARTISTS */}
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

      {/* SUB-TAB 4: PLAYLISTS */}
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
                className="rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/90 dark:border-white/[0.07] p-2.5 shadow-xs"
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

      {/* SUB-TAB 5: FOLDERS */}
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
