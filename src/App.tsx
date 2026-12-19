import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Disc,
  Home,
  Library,
  LogOut,
  Palette,
  Radio,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AlbumDetailView } from './components/AlbumDetailView';
import { AurisPlayerDeck } from './components/AurisPlayerDeck';
import { ClassipodOverlay } from './components/ClassipodOverlay';
import { CustomizationModal } from './components/CustomizationModal';
import { DiscoverView } from './components/DiscoverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingOverlay } from './components/NowPlayingOverlay';
import { PlaylistModal } from './components/PlaylistModal';
import { RadioFlowView } from './components/RadioFlowView';
import { SearchView } from './components/SearchView';
import { IceHockeyRinkAnimation } from './components/IceHockeyRinkAnimation';
import { SpotifySyncModal } from './components/SpotifySyncModal';
import { YouTubeMusicSyncModal } from './components/YouTubeMusicSyncModal';
import { AudioPlayerProvider, useAudioPlayer } from './context/AudioPlayerContext';
import { CloudLibraryProvider, useCloudLibrary, type SyncedPlaylistInput } from './context/CloudLibraryContext';
import { WeatherThemeProvider } from './context/WeatherThemeContext';
import { WeatherAmbientLayer } from './components/WeatherAmbientLayer';
import type { NavTab, Track } from './types/music';

function AurisWorkspace() {
  const {
    user,
    authError,
    clearAuthError,
    logout,
    preferences,
    favorites,
    playlists,
    importSyncedLibrary,
  } = useCloudLibrary();
  const {
    currentTrack,
    offlineTracks,
    isClassipodOpen,
    setIsClassipodOpen,
    seedQueueIfEmpty,
  } = useAudioPlayer();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [trendingLoading, setTrendingLoading] = useState<boolean>(true);
  const [trendingError, setTrendingError] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [desktopMeltOriginX, setDesktopMeltOriginX] = useState<number>(0.5);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [scrolled, setScrolled] = useState<boolean>(false);
  const [showReplayInLibrary, setShowReplayInLibrary] = useState<boolean>(() => {
    try {
      return localStorage.getItem('auris_show_replay_v1') !== 'false';
    } catch {
      return true;
    }
  });

  const [customOpen, setCustomOpen] = useState<boolean>(false);
  const [spotifyOpen, setSpotifyOpen] = useState<boolean>(false);
  const [ytMusicOpen, setYtMusicOpen] = useState<boolean>(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState<boolean>(false);
  const [trackForPlaylist, setTrackForPlaylist] = useState<Track | null>(null);
  const [authPromptOpen, setAuthPromptOpen] = useState<boolean>(false);
  const [selectedAlbum, setSelectedAlbum] = useState<{ albumId: string; seedTrack?: Track | null } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const didStartupSyncRef = useRef<boolean>(false);

  const handleOpenAlbum = useCallback((albumId: string, seedTrack?: Track) => {
    setSearchOpen(false);
    setSelectedAlbum({ albumId, seedTrack: seedTrack || null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    if (authError) {
      notify(authError);
      clearAuthError();
    }
  }, [authError, clearAuthError, notify]);

  // Automatic background sync if user already saved a YouTube Music ID or Spotify Playlist ID
  useEffect(() => {
    if (didStartupSyncRef.current) return;
    didStartupSyncRef.current = true;

    let ytId = '';
    let spId = '';
    try {
      if (sessionStorage.getItem('aykloo_autosync_done') === '1') return;
      sessionStorage.setItem('aykloo_autosync_done', '1');
      ytId = localStorage.getItem('aykloo_ytmusic_id_v1') || '';
      spId = localStorage.getItem('aykloo_spotify_id_v1') || '';
    } catch {
      // ignore
    }

    let cancelled = false;
    (async () => {
      let syncedTotal = 0;

      // 1. Check active Spotify OAuth login session first
      try {
        const authResp = await fetch('/api/auth/status', { credentials: 'include' });
        if (authResp.ok && !cancelled) {
          const authData = (await authResp.json()) as { connected?: boolean };
          if (authData.connected) {
            try {
              localStorage.setItem('aykloo_spotify_connected', '1');
              if (!localStorage.getItem('aykloo_active_provider')) {
                localStorage.setItem('aykloo_active_provider', 'spotify');
              }
              window.dispatchEvent(new Event('aykloo-spotify-change'));
            } catch {
              // ignore
            }
            const libResp = await fetch('/api/spotify/library', { credentials: 'include' });
            if (libResp.ok && !cancelled) {
              const libData = (await libResp.json()) as {
                likedTracks?: Array<{ title: string; artist: string }>;
                playlists?: Array<{ id: string; name: string; artworkUrl: string }>;
              };
              let matchedFavs: Track[] = [];
              const liked = libData.likedTracks || [];
              if (liked.length > 0) {
                const mResp = await fetch('/api/spotify/match-batch', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    items: liked.slice(0, 50).map((x) => ({ title: x.title, artist: x.artist })),
                  }),
                });
                if (mResp.ok) {
                  const mJson = (await mResp.json()) as { tracks?: Track[] };
                  matchedFavs = mJson.tracks || [];
                }
              }

              const plImports: SyncedPlaylistInput[] = [];
              for (const pl of (libData.playlists || []).slice(0, 6)) {
                try {
                  const trResp = await fetch(
                    `/api/spotify/playlists/${encodeURIComponent(pl.id)}/tracks`,
                    { credentials: 'include' }
                  );
                  if (!trResp.ok) continue;
                  const trJson = (await trResp.json()) as {
                    tracks?: Array<{ title: string; artist: string }>;
                  };
                  const items = trJson.tracks || [];
                  if (items.length === 0) continue;
                  const pmResp = await fetch('/api/spotify/match-batch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      items: items.slice(0, 40).map((x) => ({ title: x.title, artist: x.artist })),
                    }),
                  });
                  if (!pmResp.ok) continue;
                  const pmJson = (await pmResp.json()) as { tracks?: Track[] };
                  if (pmJson.tracks && pmJson.tracks.length > 0) {
                    plImports.push({
                      name: pl.name,
                      description: `Synced from Spotify (${pmJson.tracks.length} songs)`,
                      artworkUrl: pl.artworkUrl,
                      tracks: pmJson.tracks,
                    });
                  }
                } catch {
                  // skip failed playlist
                }
              }

              if ((matchedFavs.length > 0 || plImports.length > 0) && !cancelled) {
                const summary = await importSyncedLibrary({
                  favorites: matchedFavs,
                  playlists: plImports,
                });
                syncedTotal += summary.addedFavorites + summary.totalTracks;
              }
            }
          }
        }
      } catch {
        // ignore background Spotify OAuth check failure
      }

      if (ytId && !cancelled) {
        try {
          localStorage.setItem('aykloo_ytmusic_connected', '1');
          window.dispatchEvent(new Event('aykloo-ytmusic-change'));
        } catch {
          // ignore
        }
        try {
          const resp = await fetch('/api/sync/youtube-music', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ input: ytId }),
          });
          if (resp.ok && !cancelled) {
            const data = (await resp.json()) as {
              favorites?: Track[];
              playlists?: {
                name: string;
                description?: string;
                artworkUrl?: string;
                tracks: Track[];
              }[];
            };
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
            syncedTotal += summary.addedFavorites + summary.totalTracks;
          }
        } catch {
          // ignore background sync failure
        }
      }

      if (spId && !cancelled) {
        try {
          const resp = await fetch('/api/sync/spotify-input', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ input: spId }),
          });
          if (resp.ok && !cancelled) {
            const data = (await resp.json()) as {
              favorites?: Track[];
              playlists?: {
                name: string;
                description?: string;
                artworkUrl?: string;
                tracks: Track[];
              }[];
            };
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
            syncedTotal += summary.addedFavorites + summary.totalTracks;
          }
        } catch {
          // ignore background sync failure
        }
      }

      if (!cancelled && syncedTotal > 0) {
        notify(`Auto-synced ${syncedTotal} songs into Favorites & Playlists`);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [importSyncedLibrary, notify]);

  const toggleReplaySetting = useCallback(() => {
    setShowReplayInLibrary((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('auris_show_replay_v1', String(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  // Folding glass scroll detection
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Load trending catalog when genre changes
  const fetchTrending = useCallback(async (genre: string) => {
    setTrendingLoading(true);
    setTrendingError(null);
    try {
      const resp = await fetch(
        `/api/tracks/trending?genre=${encodeURIComponent(genre)}&time=week`
      );
      const data = (await resp.json()) as { tracks?: Track[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Failed to load catalog');
      const rawLoaded = data.tracks || [];
      const loaded = [...rawLoaded];
      for (let i = loaded.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [loaded[i], loaded[j]] = [loaded[j], loaded[i]];
      }
      setTrendingTracks(loaded);
      if (loaded.length > 0) {
        seedQueueIfEmpty(loaded, genre === 'All' ? 'Trending Mix' : genre);
      }
    } catch (err) {
      setTrendingError(err instanceof Error ? err.message : 'Unable to fetch songs');
    } finally {
      setTrendingLoading(false);
    }
  }, [seedQueueIfEmpty]);

  useEffect(() => {
    fetchTrending(selectedGenre);
  }, [selectedGenre, fetchTrending]);

  // Debounced search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const resp = await fetch(`/api/tracks/search?q=${encodeURIComponent(trimmed)}`);
        const data = (await resp.json()) as { tracks?: Track[]; error?: string };
        if (!resp.ok) throw new Error(data.error || 'Search failed');
        setSearchResults(data.tracks || []);
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : 'Search unavailable');
      } finally {
        setSearchLoading(false);
      }
    }, 320);

    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Keyboard shortcut '/' to focus search & Esc to close search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setSearchOpen(true);
        window.setTimeout(() => {
          if (window.innerWidth < 768) mobileSearchInputRef.current?.focus();
          else searchInputRef.current?.focus();
        }, 20);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen]);

  const handleOpenAddToPlaylist = (track: Track) => {
    setTrackForPlaylist(track);
    setPlaylistModalOpen(true);
  };

  const navItems: { id: NavTab; label: string; icon: typeof Home; count?: number }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: AudioLines },
    { id: 'radio', label: 'Radio', icon: Radio },
    {
      id: 'library',
      label: 'Library',
      icon: Library,
      count: favorites.length + playlists.length + offlineTracks.length,
    },
  ];

  const activeDockIdx = searchOpen
    ? 4
    : Math.max(0, navItems.findIndex((item) => item.id === activeTab));

  const showGlobalHeader =
    searchOpen || Boolean(selectedAlbum) || (activeTab !== 'home' && activeTab !== 'library');

  return (
    <div className="min-h-screen flex bg-[#000000] text-zinc-100 relative overflow-x-hidden">
      {/* Live weather-reactive atmospheric tint & subtle particles */}
      <WeatherAmbientLayer />

      {/* Desktop & Tablet Sidebar Rail */}
      <aside className="hidden md:flex md:w-[200px] lg:w-[216px] xl:w-[240px] md:fixed md:inset-y-0 md:left-0 z-30 flex-col border-r border-slate-200 dark:border-white/[0.07] bg-white/80 dark:bg-[#000000]/95 backdrop-blur-xl px-3 xl:px-4 py-5">
        <div className="flex items-center justify-between px-2 mb-6">
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSelectedAlbum(null);
              setActiveTab('home');
            }}
            className="flex items-center text-left whitespace-nowrap shrink-0"
          >
            <div className="min-w-0">
              <span className="block font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                Aykloo
              </span>
              <span className="block text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                All the music, none of the bloat
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setCustomOpen(true)}
            title="Customization Hub"
            aria-label="Open Customization Hub"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
          >
            <Palette className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = !searchOpen && !selectedAlbum && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSelectedAlbum(null);
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-200/80 dark:bg-white/[0.1] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={active ? { color: 'var(--auris-accent)' } : undefined}
                  />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="text-xs font-mono-tabular text-slate-400 dark:text-zinc-500">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-white/[0.06] space-y-1">
            <button
              type="button"
              onClick={() => setSpotifyOpen(true)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-emerald-700 dark:text-[#1ed760] hover:bg-[#1DB954]/10 transition-colors whitespace-nowrap"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.623.623 0 01-.857.208c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 11-.277-1.215c3.809-.87 7.077-.496 9.713 1.115.293.18.385.563.206.856zm1.224-2.724a.78.78 0 01-1.072.257c-2.687-1.652-6.785-2.13-9.965-1.166a.78.78 0 01-.452-1.493c3.632-1.102 8.147-.568 11.233 1.328a.78.78 0 01.256 1.074zm.105-2.835c-3.223-1.914-8.54-2.09-11.618-1.156a.935.935 0 11-.542-1.79c3.532-1.072 9.404-.865 13.115 1.338a.935.935 0 01-.955 1.608z" />
              </svg>
              <span>Spotify Sync</span>
            </button>
            <button
              type="button"
              onClick={() => setIsClassipodOpen(true)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap"
            >
              <Disc className="w-4 h-4 shrink-0" />
              <span>Classipod Mode</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomOpen(true)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap"
            >
              <Palette className="w-4 h-4 shrink-0" />
              <span>Customization</span>
            </button>
          </div>
        </nav>

        {/* Account Footer */}
        <div className="pt-4 border-t border-slate-200 dark:border-white/[0.07]">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User avatar'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-zinc-700 flex items-center justify-center text-xs font-semibold text-white shrink-0">
                    {(user.displayName || 'A')[0]}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                    {user.displayName || 'Listener'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    Cloud Synced
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setYtMusicOpen(true)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#FF0000]/15 hover:bg-[#FF0000]/25 border border-[#FF0000]/30 text-white transition-transform active:scale-[0.99]"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path
                  fill="#FF0000"
                  d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"
                />
                <path fill="#FFFFFF" d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
              <span>YouTube Music Sync</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Stage */}
      <div className="flex-1 md:pl-[200px] lg:pl-[216px] xl:pl-[240px] flex flex-col min-w-0 relative z-10">
        {/* Folding Liquid Glass Header + Docked Search Pill (hidden on Home where custom Auris Sound header sits) */}
        {showGlobalHeader && (
        <header
          className={`sticky top-0 z-30 transition-all duration-200 px-4 md:px-8 ${
            scrolled ? 'py-2' : 'py-3'
          } ${searchOpen ? 'hidden md:block' : ''}`}
        >
          <div
            className={`max-w-6xl mx-auto flex items-center justify-between gap-3 rounded-2xl border backdrop-blur-xl transition-all duration-200 px-3.5 py-2 ${
              scrolled
                ? 'border-slate-300/70 dark:border-white/15 bg-white/85 dark:bg-[#131316]/88 shadow-lg'
                : 'border-slate-200/70 dark:border-white/[0.07] bg-white/60 dark:bg-[#0E0E11]/65'
            }`}
          >
            {/* Mobile Brand */}
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSelectedAlbum(null);
                setActiveTab('home');
              }}
              className="md:hidden flex items-center shrink-0"
            >
              <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                Aykloo
              </span>
            </button>

            {/* Docked Search Pill with Full-Bar Frozen Ice Hockey & Melt Animation */}
            <div
              data-active={searchFocused ? 'true' : 'false'}
              className="ai-studio-glow-shell relative flex-1 max-w-xl p-[1.5px] transition-shadow duration-300"
              style={{
                boxShadow: searchFocused ? '0 0 22px rgba(168, 85, 247, 0.28)' : undefined,
              }}
            >
              <span aria-hidden="true" className="ai-studio-glow-ring" />
              <div
                onPointerDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width > 0) {
                    setDesktopMeltOriginX((e.clientX - rect.left) / rect.width);
                  }
                }}
                className="relative z-10 rounded-full bg-[#121216] border border-white/10 overflow-hidden"
              >
                <IceHockeyRinkAnimation
                  isScattering={searchFocused || Boolean(searchQuery)}
                  meltOriginX={desktopMeltOriginX}
                  padLeft={38}
                  padRight={34}
                  compact
                  className="absolute inset-0 z-0"
                />

                <Search className="w-4 h-4 text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />

                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onFocus={() => {
                    setSearchFocused(true);
                    setSearchOpen(true);
                  }}
                  onBlur={() => setSearchFocused(false)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder={searchFocused ? 'Search songs, artists, or moods...' : ''}
                  aria-label="Search songs"
                  className="relative z-10 w-full pl-10 pr-9 py-2 rounded-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
                {(searchQuery || searchOpen) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                      setSearchFocused(false);
                    }}
                    aria-label="Close search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-zinc-200 hover:text-white z-20"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsClassipodOpen(true)}
                title="Classipod Mode"
                aria-label="Classipod Mode"
                className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-zinc-200"
              >
                <Disc className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setCustomOpen(true)}
                aria-label="Theme and ink settings"
                className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-zinc-200"
              >
                <Palette className="w-4 h-4" />
              </button>

              {!user ? (
                <button
                  type="button"
                  onClick={() => setAuthPromptOpen(true)}
                  className="md:hidden px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--auris-accent)',
                    color: 'var(--auris-accent-contrast)',
                  }}
                >
                  Sync
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setActiveTab('library');
                  }}
                  className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--auris-accent)' }} />
                  <span>{user.displayName?.split(' ')[0] || 'Synced'}</span>
                </button>
              )}
            </div>
          </div>
        </header>
        )}

        {/* Scrollable View Body */}
        <main
          className={`flex-1 px-3 sm:px-5 md:px-6 py-3.5 md:py-5 max-w-5xl w-full mx-auto ${
            currentTrack
              ? 'pb-[calc(10.75rem+env(safe-area-inset-bottom))] md:pb-24 lg:pb-10'
              : 'pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12'
          }`}
        >
          {searchOpen ? (
            <SearchView
              searchQuery={searchQuery}
              onChangeQuery={setSearchQuery}
              onClose={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
              searchResults={searchResults}
              searchLoading={searchLoading}
              searchError={searchError}
              catalogTracks={trendingTracks}
              onOpenAddToPlaylist={handleOpenAddToPlaylist}
              onOpenAlbum={handleOpenAlbum}
              onOpenCustomization={() => setCustomOpen(true)}
              onOpenSpotifySync={() => setSpotifyOpen(true)}
              onOpenYouTubeMusicSync={() => setYtMusicOpen(true)}
              onNotify={notify}
              onRequireAuth={() => setAuthPromptOpen(true)}
              mobileInputRef={mobileSearchInputRef}
            />
          ) : selectedAlbum ? (
            <AlbumDetailView
              albumId={selectedAlbum.albumId}
              seedTrack={selectedAlbum.seedTrack}
              onBack={() => setSelectedAlbum(null)}
              onOpenAddToPlaylist={handleOpenAddToPlaylist}
              onNotify={notify}
              onRequireAuth={() => setAuthPromptOpen(true)}
            />
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeView
                  tracks={trendingTracks}
                  selectedGenre={selectedGenre}
                  onSelectGenre={setSelectedGenre}
                  loading={trendingLoading}
                  error={trendingError}
                  onRetry={() => fetchTrending(selectedGenre)}
                  onOpenExplore={() => setActiveTab('explore')}
                  onOpenRadio={() => setActiveTab('radio')}
                  onOpenAlbum={handleOpenAlbum}
                  onOpenAddToPlaylist={handleOpenAddToPlaylist}
                  onCreatePlaylist={() => {
                    setTrackForPlaylist(null);
                    setPlaylistModalOpen(true);
                  }}
                  onOpenCustomization={() => setCustomOpen(true)}
                  onOpenSpotifySync={() => setSpotifyOpen(true)}
                  onOpenYouTubeMusicSync={() => setYtMusicOpen(true)}
                  onNotify={notify}
                  onRequireAuth={() => setAuthPromptOpen(true)}
                />
              )}

              {activeTab === 'radio' && (
                <RadioFlowView
                  catalogTracks={trendingTracks}
                  onOpenAddToPlaylist={handleOpenAddToPlaylist}
                  onNotify={notify}
                  onRequireAuth={() => setAuthPromptOpen(true)}
                />
              )}

              {activeTab === 'explore' && (
                <DiscoverView
                  tracks={trendingTracks}
                  selectedGenre={selectedGenre}
                  onSelectGenre={setSelectedGenre}
                  loading={trendingLoading}
                  error={trendingError}
                  onRetry={() => fetchTrending(selectedGenre)}
                  onOpenAddToPlaylist={handleOpenAddToPlaylist}
                  onOpenAlbum={handleOpenAlbum}
                  onNotify={notify}
                  onRequireAuth={() => setAuthPromptOpen(true)}
                />
              )}

              {activeTab === 'library' && (
                <LibraryView
                  showReplay={showReplayInLibrary}
                  catalogTracks={trendingTracks}
                  onCreatePlaylist={() => {
                    setTrackForPlaylist(null);
                    setPlaylistModalOpen(true);
                  }}
                  onOpenAddToPlaylist={handleOpenAddToPlaylist}
                  onOpenCustomization={() => setCustomOpen(true)}
                  onOpenSpotifySync={() => setSpotifyOpen(true)}
                  onOpenYouTubeMusicSync={() => setYtMusicOpen(true)}
                  onNotify={notify}
                  onRequireAuth={() => setAuthPromptOpen(true)}
                />
              )}
            </>
          )}

          {!searchOpen && (
            <footer
              aria-label="Site footer"
              className="hidden md:flex items-center justify-between gap-6 border-t border-white/[0.06] mt-10 pt-5 pb-6 text-xs text-zinc-500"
            >
              <span className="whitespace-nowrap">
                &copy; {new Date().getFullYear()} Aykloo &middot; All the music, none of the bloat
              </span>
              <nav aria-label="Footer navigation" className="flex items-center gap-5">
                {(['home', 'radio', 'explore', 'library'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSelectedAlbum(null);
                      setActiveTab(tab);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`capitalize transition-colors hover:text-zinc-200 cursor-pointer ${
                      activeTab === tab && !selectedAlbum ? 'text-zinc-300 font-medium' : ''
                    }`}
                  >
                    {tab}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCustomOpen(true)}
                  className="transition-colors hover:text-zinc-200 cursor-pointer"
                >
                  Customize
                </button>
              </nav>
            </footer>
          )}
        </main>
      </div>

      {/* Laptop, Desktop & Landscape Tablet Docked Full-Bleed Auris Music Player */}
      <aside
        aria-label="Live Auris Player"
        className="hidden lg:block lg:w-[320px] xl:w-[368px] 2xl:w-[400px] shrink-0 py-4 pr-4 xl:pr-5 relative z-20"
      >
        <div className="sticky top-4 h-[calc(100dvh-2rem)] max-h-[780px]">
          <AurisPlayerDeck
            variant="docked"
            onOpenCustomization={() => setCustomOpen(true)}
            onOpenAddToPlaylist={handleOpenAddToPlaylist}
            onOpenAlbum={handleOpenAlbum}
            onNotify={notify}
            onRequireAuth={() => setAuthPromptOpen(true)}
          />
        </div>
      </aside>

      {/* Liquid Glass Floating Dock with Sliding Glass Notch Bubble (hidden when SearchView bottom bar is active) */}
      {!searchOpen && (
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-[max(0.7rem,env(safe-area-inset-bottom))] left-3 right-3 z-40 h-[62px] rounded-full border border-white/60 dark:border-white/[0.14] bg-white/55 dark:bg-[#0A0A0D]/38 backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_16px_42px_rgba(0,0,0,0.55)] grid grid-cols-5 items-center px-1"
      >
        {/* Sliding Liquid Glass Notch / Lens Bubble */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 inset-x-1 pointer-events-none"
        >
          <div
            className="w-1/5 h-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateX(${activeDockIdx * 100}%)` }}
          >
            <div
              className="w-[calc(100%+8px)] -ml-[4px] -my-[4px] h-[calc(100%+8px)] rounded-full backdrop-blur-2xl backdrop-saturate-150 border border-white/75 dark:border-white/30"
              style={{
                background:
                  preferences.themeMode === 'dark'
                    ? 'radial-gradient(circle at 28% 24%, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 46%, rgba(255, 59, 48, 0.22) 100%)'
                    : 'radial-gradient(circle at 28% 24%, rgba(255, 255, 255, 0.94) 0%, rgba(255, 255, 255, 0.62) 55%, rgba(255, 59, 48, 0.14) 100%)',
                boxShadow:
                  preferences.themeMode === 'dark'
                    ? 'inset 0 1.5px 1px rgba(255, 255, 255, 0.52), inset 0 -1.5px 2px rgba(255, 255, 255, 0.14), 0 8px 26px rgba(0, 0, 0, 0.48)'
                    : 'inset 0 1.5px 1px rgba(255, 255, 255, 0.95), 0 8px 22px rgba(15, 23, 42, 0.16)',
              }}
            />
          </div>
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const active = !searchOpen && !selectedAlbum && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSelectedAlbum(null);
                setActiveTab(item.id);
              }}
              className={`relative z-10 flex flex-col items-center justify-center h-full rounded-full text-[10px] font-semibold transition-colors ${
                active
                  ? 'text-[#FF3B30]'
                  : 'text-slate-800 dark:text-white/90'
              }`}
            >
              <Icon
                className={`w-[20px] h-[20px] transition-transform duration-200 ${
                  active && item.id === 'home' ? 'fill-current scale-105' : active ? 'scale-105' : ''
                }`}
              />
              <span className="mt-0.5 leading-none">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setSelectedAlbum(null);
            setSearchOpen(true);
            window.setTimeout(() => mobileSearchInputRef.current?.focus(), 40);
          }}
          className={`relative z-10 flex flex-col items-center justify-center h-full rounded-full text-[10px] font-semibold transition-colors ${
            searchOpen
              ? 'text-[#FF3B30]'
              : 'text-slate-800 dark:text-white/90'
          }`}
        >
          <Search
            className={`w-[20px] h-[20px] transition-transform duration-200 ${
              searchOpen ? 'scale-105' : ''
            }`}
          />
          <span className="mt-0.5 leading-none">Search</span>
        </button>
      </nav>
      )}

      {/* Persistent Mini Player & Full-Bleed Now Playing */}
      <MiniPlayer onNotify={notify} onRequireAuth={() => setAuthPromptOpen(true)} />
      <NowPlayingOverlay
        onOpenCustomization={() => setCustomOpen(true)}
        onOpenAddToPlaylist={handleOpenAddToPlaylist}
        onOpenAlbum={handleOpenAlbum}
        onNotify={notify}
        onRequireAuth={() => setAuthPromptOpen(true)}
      />
      <ClassipodOverlay
        open={isClassipodOpen}
        onClose={() => setIsClassipodOpen(false)}
        catalogTracks={trendingTracks}
      />

      {/* Modals */}
      <CustomizationModal
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        onOpenClassipod={() => setIsClassipodOpen(true)}
        showReplay={showReplayInLibrary}
        onToggleReplay={toggleReplaySetting}
      />
      <PlaylistModal
        open={playlistModalOpen}
        trackToAdd={trackForPlaylist}
        onClose={() => setPlaylistModalOpen(false)}
        onNotify={notify}
      />
      <SpotifySyncModal
        open={spotifyOpen}
        onClose={() => setSpotifyOpen(false)}
        onNotify={notify}
        onRequireAuth={() => setAuthPromptOpen(true)}
      />
      <YouTubeMusicSyncModal
        open={ytMusicOpen}
        onClose={() => setYtMusicOpen(false)}
        onNotify={notify}
      />

      {/* Sign-in Prompt Modal for Guest Cloud Actions */}
      {authPromptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setAuthPromptOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131316] p-6 shadow-2xl space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Connect &amp; Sync Music
            </h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
              Enter your YouTube Music ID or connect Spotify to automatically sync playlists and favorite songs.
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setAuthPromptOpen(false);
                  setYtMusicOpen(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2.5 bg-[#FF0000]/12 hover:bg-[#FF0000]/20 border border-[#FF0000]/30 text-slate-900 dark:text-white"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                  <path
                    fill="#FF0000"
                    d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"
                  />
                  <path fill="#FFFFFF" d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
                <span>Sync with YouTube Music</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAuthPromptOpen(false);
                  setSpotifyOpen(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2.5 bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/35 text-emerald-700 dark:text-[#1ed760]"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.623.623 0 01-.857.208c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 11-.277-1.215c3.809-.87 7.077-.496 9.713 1.115.293.18.385.563.206.856zm1.224-2.724a.78.78 0 01-1.072.257c-2.687-1.652-6.785-2.13-9.965-1.166a.78.78 0 01-.452-1.493c3.632-1.102 8.147-.568 11.233 1.328a.78.78 0 01.256 1.074zm.105-2.835c-3.223-1.914-8.54-2.09-11.618-1.156a.935.935 0 11-.542-1.79c3.532-1.072 9.404-.865 13.115 1.338a.935.935 0 01-.955 1.608z" />
                </svg>
                <span>Sync with Spotify</span>
              </button>

              <button
                type="button"
                onClick={() => setAuthPromptOpen(false)}
                className="w-full py-2 px-4 rounded-xl text-xs font-medium text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/5"
              >
                Keep Browsing as Guest
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-intrusive Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 right-4 z-50 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#18181B]/95 backdrop-blur-md shadow-xl text-xs font-medium text-slate-900 dark:text-zinc-100"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WeatherThemeProvider>
        <CloudLibraryProvider>
          <AudioPlayerProvider>
            <AurisWorkspace />
          </AudioPlayerProvider>
        </CloudLibraryProvider>
      </WeatherThemeProvider>
    </ErrorBoundary>
  );
}
