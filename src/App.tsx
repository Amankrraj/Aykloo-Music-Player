import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Disc,
  Home,
  Library,
  LogIn,
  LogOut,
  Palette,
  Radio,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AlbumDetailView } from './components/AlbumDetailView';
import { AurisLogoMark } from './components/AurisLogoMark';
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
import { SpotifySyncModal } from './components/SpotifySyncModal';
import { TrackRow } from './components/TrackRow';
import { AudioPlayerProvider, useAudioPlayer } from './context/AudioPlayerContext';
import { CloudLibraryProvider, useCloudLibrary } from './context/CloudLibraryContext';
import type { NavTab, Track } from './types/music';

const SEARCH_SUGGESTIONS = ['Arijit Singh', 'The Weeknd', 'AP Dhillon', 'Taylor Swift', 'Lo-Fi Chill', 'Linkin Park'];

function AurisWorkspace() {
  const {
    user,
    authBusy,
    authError,
    clearAuthError,
    signInWithGoogle,
    logout,
    favorites,
    playlists,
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
  const [playlistModalOpen, setPlaylistModalOpen] = useState<boolean>(false);
  const [trackForPlaylist, setTrackForPlaylist] = useState<Track | null>(null);
  const [authPromptOpen, setAuthPromptOpen] = useState<boolean>(false);
  const [selectedAlbum, setSelectedAlbum] = useState<{ albumId: string; seedTrack?: Track | null } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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
      const loaded = data.tracks || [];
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
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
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
    { id: 'radio', label: 'Radio', icon: Radio },
    { id: 'explore', label: 'Explore', icon: Compass },
    {
      id: 'library',
      label: 'Library',
      icon: Library,
      count: favorites.length + playlists.length + offlineTracks.length,
    },
  ];

  const showGlobalHeader = searchOpen || Boolean(selectedAlbum) || activeTab !== 'home';

  return (
    <div className="min-h-screen flex bg-[#EEF0F4] dark:bg-[#09090B] text-slate-900 dark:text-zinc-100 relative overflow-x-hidden">
      {/* Subtle dynamic album-art ambient glow across viewport */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none transition-all duration-700"
        style={{
          background: `radial-gradient(circle at 80% 10%, var(--auris-glow-primary), transparent 45%), radial-gradient(circle at 20% 85%, var(--auris-glow-secondary), transparent 45%)`,
        }}
      />

      {/* Desktop & Tablet Sidebar Rail */}
      <aside className="hidden md:flex md:w-[200px] lg:w-[216px] xl:w-[240px] md:fixed md:inset-y-0 md:left-0 z-30 flex-col border-r border-slate-200 dark:border-white/[0.07] bg-white/80 dark:bg-[#0E0E11]/85 backdrop-blur-xl px-3 xl:px-4 py-5">
        <div className="flex items-center justify-between px-2 mb-6">
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSelectedAlbum(null);
              setActiveTab('home');
            }}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <AurisLogoMark className="w-12 h-8" />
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
              disabled={authBusy}
              onClick={signInWithGoogle}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--auris-accent)',
                color: 'var(--auris-accent-contrast)',
              }}
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? 'Signing in...' : 'Sign in for Cloud Sync'}</span>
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
          }`}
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
              className="md:hidden flex items-center gap-2 shrink-0"
            >
              <AurisLogoMark className="w-11 h-7" />
              {!scrolled && (
                <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Aykloo
                </span>
              )}
            </button>

            {/* Docked Search Pill */}
            <div className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search songs, artists, or moods ( / )"
                aria-label="Search songs"
                className="w-full pl-10 pr-9 py-1.5 rounded-full border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.06] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--auris-accent)]"
              />
              {(searchQuery || searchOpen) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  aria-label="Close search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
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
                  onClick={signInWithGoogle}
                  className="md:hidden px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--auris-accent)',
                    color: 'var(--auris-accent-contrast)',
                  }}
                >
                  Sign In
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
              ? 'pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:pb-28 lg:pb-10'
              : 'pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12'
          }`}
        >
          {searchOpen ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    Search Online Catalog
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Stream full tracks or download MP3s directly to your device
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Done
                </button>
              </div>

              {!searchQuery.trim() && (
                <div className="space-y-3">
                  <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                    Quick Searches
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SEARCH_SUGGESTIONS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setSearchQuery(term)}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131316] hover:border-[var(--auris-accent)] text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchLoading && (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
                  Searching catalog...
                </div>
              )}

              {searchError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-300">
                  {searchError}
                </div>
              )}

              {!searchLoading && searchQuery.trim() && searchResults.length === 0 && !searchError && (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center text-sm text-slate-500 dark:text-zinc-400">
                  No songs matched &ldquo;{searchQuery}&rdquo;. Try another artist, mood, or genre keyword.
                </div>
              )}

              {!searchLoading && searchResults.length > 0 && (
                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] p-1.5">
                  {searchResults.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      trackList={searchResults}
                      sourceLabel={`Search · ${searchQuery.trim()}`}
                      onOpenAddToPlaylist={handleOpenAddToPlaylist}
                      onOpenAlbum={handleOpenAlbum}
                      onNotify={notify}
                      onRequireAuth={() => setAuthPromptOpen(true)}
                    />
                  ))}
                </div>
              )}
            </div>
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
                  onCreatePlaylist={() => {
                    setTrackForPlaylist(null);
                    setPlaylistModalOpen(true);
                  }}
                  onOpenAddToPlaylist={handleOpenAddToPlaylist}
                  onNotify={notify}
                  onRequireAuth={() => setAuthPromptOpen(true)}
                />
              )}
            </>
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

      {/* Mobile Folding Glass Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[calc(3.5rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] border-t border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0E0E11]/90 backdrop-blur-xl grid grid-cols-4 items-center px-2"
      >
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
              className={`flex flex-col items-center justify-center h-full text-[10px] font-medium transition-colors ${
                active
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              <span
                className={`px-3.5 py-1 rounded-full flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-slate-200/85 dark:bg-white/15'
                    : 'bg-transparent'
                }`}
                style={active ? { color: 'var(--auris-accent)' } : undefined}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="mt-0.5 leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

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
              Sign in to Save &amp; Sync
            </h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
              Sign in with Google to save Favorites, build Cloud Playlists, and sync your theme preferences across devices.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  const ok = await signInWithGoogle();
                  if (ok) setAuthPromptOpen(false);
                }}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
                style={{
                  backgroundColor: 'var(--auris-accent)',
                  color: 'var(--auris-accent-contrast)',
                }}
              >
                <LogIn className="w-4 h-4" />
                <span>Continue with Google</span>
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
      <CloudLibraryProvider>
        <AudioPlayerProvider>
          <AurisWorkspace />
        </AudioPlayerProvider>
      </CloudLibraryProvider>
    </ErrorBoundary>
  );
}
