import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Loader2,
  LogOut,
  Music,
  Palette,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { IceHockeyRinkAnimation } from './IceHockeyRinkAnimation';
import { TrackRow } from './TrackRow';

type SearchSourceTab = 'youtube' | 'spotify' | 'library';

const RECENT_SEARCHES_KEY = 'aykloo_recent_searches_v1';
const QUICK_TERMS = ['Star Girl', 'Arijit Singh', 'AP Dhillon', 'Post Malone', 'Lo-Fi Chill', 'Pawan Singh'];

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

function loadRecentSearches(): Track[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Track[]) : [];
  } catch {
    return [];
  }
}

interface SearchViewProps {
  searchQuery: string;
  onChangeQuery: (q: string) => void;
  onClose: () => void;
  searchResults: Track[];
  searchLoading: boolean;
  searchError: string | null;
  catalogTracks: Track[];
  onOpenAddToPlaylist: (track: Track) => void;
  onOpenAlbum?: (albumId: string, seedTrack?: Track) => void;
  onOpenCustomization: () => void;
  onOpenSpotifySync: () => void;
  onOpenYouTubeMusicSync?: () => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
  mobileInputRef: React.RefObject<HTMLInputElement | null>;
}

export function SearchView({
  searchQuery,
  onChangeQuery,
  onClose,
  searchResults,
  searchLoading,
  searchError,
  catalogTracks,
  onOpenAddToPlaylist,
  onOpenAlbum,
  onOpenCustomization,
  onOpenSpotifySync,
  onOpenYouTubeMusicSync,
  onNotify,
  onRequireAuth,
  mobileInputRef,
}: SearchViewProps) {
  const { currentTrack, offlineTracks, playTrack } = useAudioPlayer();
  const { user, logout, favorites, preferences } = useCloudLibrary();

  const [sourceTab, setSourceTab] = useState<SearchSourceTab>('spotify');
  const [recentSearches, setRecentSearches] = useState<Track[]>(loadRecentSearches);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [explicitlyCleared, setExplicitlyCleared] = useState<boolean>(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState<boolean>(false);
  const [entered, setEntered] = useState<boolean>(false);
  const [isLeaving, setIsLeaving] = useState<boolean>(false);
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [isSettling, setIsSettling] = useState<boolean>(false);
  const [keyboardOffset, setKeyboardOffset] = useState<number>(0);
  const [meltOriginX, setMeltOriginX] = useState<number>(0.5);
  const settleTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const triggerSettle = () => {
    setIsSettling(true);
    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => setIsSettling(false), 360);
  };

  // Smooth mount entrance animation & timer cleanup
  useEffect(() => {
    const rafId = requestAnimationFrame(() => setEntered(true));
    return () => {
      cancelAnimationFrame(rafId);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Track mobile software keyboard height via visualViewport for smooth lift & drop
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let rafId = 0;

    const updateOffset = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const diff = window.innerHeight - vv.height - vv.offsetTop;
        const nextOffset = diff > 60 ? Math.round(diff) : 0;
        setKeyboardOffset((prev) => {
          if (prev > 0 && nextOffset === 0) {
            triggerSettle();
          }
          return nextOffset;
        });
      });
    };

    vv.addEventListener('resize', updateOffset);
    vv.addEventListener('scroll', updateOffset);
    updateOffset();

    return () => {
      cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', updateOffset);
      vv.removeEventListener('scroll', updateOffset);
    };
  }, []);

  const handleAnimatedClose = () => {
    if (isLeaving) return;
    mobileInputRef.current?.blur();
    setIsInputFocused(false);
    setKeyboardOffset(0);
    setIsLeaving(true);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 220);
  };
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

  const persistRecent = (next: Track[]) => {
    setRecentSearches(next);
    setExplicitlyCleared(false);
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handlePlayAndRemember = (track: Track, list: Track[]) => {
    playTrack(track, list, `Search · ${sourceTab === 'library' ? 'Library' : sourceTab === 'youtube' ? 'YouTube' : 'Spotify'}`);
    const filtered = recentSearches.filter((t) => t.id !== track.id);
    persistRecent([track, ...filtered].slice(0, 15));
  };

  const handleRemoveRecent = (trackId: string) => {
    if (recentSearches.length > 0) {
      persistRecent(recentSearches.filter((t) => t.id !== trackId));
    } else {
      setDismissedIds((prev) => (prev.includes(trackId) ? prev : [...prev, trackId]));
    }
  };

  const handleClearRecent = () => {
    setRecentSearches([]);
    setDismissedIds([]);
    setExplicitlyCleared(true);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore storage errors
    }
    onNotify('Recent searches cleared');
  };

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

  const libraryMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const seen = new Set<string>();
    const combined: Track[] = [];
    for (const t of [...offlineAsTracks, ...favorites, ...catalogTracks]) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      combined.push(t);
    }
    if (!q) return combined.slice(0, 20);
    return combined.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.albumName && t.albumName.toLowerCase().includes(q))
    );
  }, [searchQuery, offlineAsTracks, favorites, catalogTracks]);

  const trimmedQuery = searchQuery.trim();
  const displayRecent = useMemo(() => {
    if (explicitlyCleared && recentSearches.length === 0) return [];
    const base = recentSearches.length > 0 ? recentSearches : catalogTracks.slice(0, 12);
    if (dismissedIds.length === 0) return base;
    return base.filter((t) => !dismissedIds.includes(t.id));
  }, [explicitlyCleared, recentSearches, catalogTracks, dismissedIds]);
  const activeResults = sourceTab === 'library' ? libraryMatches : searchResults;

  const visible = entered && !isLeaving;
  const isKeyboardActive = isInputFocused || keyboardOffset > 0;

  return (
    <>
      <div
        onTouchStart={(e) => {
          const target = e.target as HTMLElement;
          if (isInputFocused && !target.closest('[data-search-bar="true"]')) {
            mobileInputRef.current?.blur();
          }
        }}
        className="space-y-4 transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 14px, 0)',
          paddingBottom: keyboardOffset > 0 ? `${keyboardOffset + 76}px` : undefined,
        }}
      >
        {/* Top Row: Aykloo App Name (left) + Account Circle (right on mobile) */}
      <div className="flex items-center justify-between">
        <span className="font-display text-xl font-bold tracking-tight text-white leading-none">
          Aykloo
        </span>
        <div className="md:hidden relative">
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
            className={`w-10 h-10 rounded-full overflow-hidden border flex items-center justify-center shadow-sm transition-colors ${
              badgeProvider === 'youtube'
                ? 'border-[#FF0000]/45 bg-[#1B1212]'
                : badgeProvider === 'spotify'
                  ? 'border-[#1DB954]/45 bg-[#101C14]'
                  : 'border-white/20 bg-[#19191C]'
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
                      } catch {
                        // ignore
                      }
                      window.dispatchEvent(new Event('aykloo-ytmusic-change'));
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

      {/* 3-Segment Source Switcher: YouTube | Spotify | Library */}
      <div
        role="tablist"
        aria-label="Search source"
        className="w-full rounded-xl bg-slate-200/85 dark:bg-[#1C1C1F] p-1 grid grid-cols-3 gap-1"
      >
        {(
          [
            { id: 'youtube', label: 'YouTube' },
            { id: 'spotify', label: 'Spotify' },
            { id: 'library', label: 'Library' },
          ] as { id: SearchSourceTab; label: string }[]
        ).map((item) => {
          const active = sourceTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSourceTab(item.id)}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                active
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-black shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Empty Query: Recent Searches List */}
      {!trimmedQuery ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 pt-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Recent searches
            </h2>
            {(sourceTab === 'library' ? libraryMatches : displayRecent).length > 0 && (
              <button
                type="button"
                onClick={handleClearRecent}
                className="text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white px-2 py-1"
              >
                Clear
              </button>
            )}
          </div>

          {(sourceTab === 'library' ? libraryMatches : displayRecent).length === 0 ? (
            <div className="space-y-3 pt-2">
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                No recent searches yet. Tap a suggestion or start typing below.
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_TERMS.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => onChangeQuery(term)}
                    className="px-3 py-1.5 rounded-full bg-white/90 dark:bg-[#1C1C1F] border border-slate-200/80 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-zinc-200 whitespace-nowrap shrink-0 hover:border-[var(--auris-accent)]"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              {(sourceTab === 'library' ? libraryMatches : displayRecent).map((track, idx, arr) => {
                const isCurrent = currentTrack?.id === track.id;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    onClick={() => handlePlayAndRemember(track, arr)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePlayAndRemember(track, arr);
                      }
                    }}
                    className="flex items-center justify-between gap-3 py-1.5 px-1 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/[0.05] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-12 h-12 rounded-md overflow-hidden shrink-0 bg-zinc-900">
                        <ArtworkImage
                          src={track.artworkUrl}
                          alt={track.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-sm font-semibold truncate text-slate-900 dark:text-white leading-tight"
                          style={isCurrent ? { color: 'var(--auris-accent)' } : undefined}
                        >
                          {track.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5 leading-tight">
                          {track.artist}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveRecent(track.id);
                      }}
                      aria-label={`Remove ${track.title}`}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Active Query Results */
        <div className="space-y-3">
          {sourceTab !== 'library' && searchLoading && (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Searching {sourceTab === 'youtube' ? 'YouTube & streaming' : 'Spotify & streaming'} catalog...</span>
            </div>
          )}

          {sourceTab !== 'library' && searchError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-300">
              {searchError}
            </div>
          )}

          {!(sourceTab !== 'library' && searchLoading) && activeResults.length === 0 && !searchError && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
              No tracks matched &ldquo;{trimmedQuery}&rdquo; in {sourceTab === 'library' ? 'your library' : 'the catalog'}.
            </div>
          )}

          {activeResults.length > 0 && (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl bg-white/80 dark:bg-[#0D0D10] border border-slate-200/80 dark:border-white/[0.06] p-1">
              {activeResults.map((track, idx) => (
                <div
                  key={track.id}
                  onClickCapture={() => {
                    const filtered = recentSearches.filter((t) => t.id !== track.id);
                    persistRecent([track, ...filtered].slice(0, 15));
                  }}
                >
                  <TrackRow
                    track={track}
                    index={idx}
                    trackList={activeResults}
                    sourceLabel={`Search · ${trimmedQuery}`}
                    onOpenAddToPlaylist={onOpenAddToPlaylist}
                    onOpenAlbum={onOpenAlbum}
                    onNotify={onNotify}
                    onRequireAuth={onRequireAuth}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      </div>

      {/* Mobile Bottom Liquid Glass Search Input Bar with AI Studio Keyboard & Leave Animation */}
      <div
        data-search-bar="true"
        className={`md:hidden fixed bottom-[max(0.7rem,env(safe-area-inset-bottom))] left-3 right-3 z-40 flex items-center gap-2.5 will-change-transform ${
          isSettling ? 'ai-studio-bar-settle' : ''
        }`}
        style={{
          opacity: visible ? 1 : 0,
          transform: visible
            ? `translate3d(0, ${-keyboardOffset}px, 0) scale(${isKeyboardActive ? 1.01 : 1})`
            : 'translate3d(0, 28px, 0) scale(0.95)',
          transition:
            'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Left Liquid Glass Search Orb with Breathing AI Studio Ring */}
        <div className="relative shrink-0">
          <span
            aria-hidden="true"
            data-active={isKeyboardActive ? 'true' : 'false'}
            className="ai-studio-orb-ring"
          >
            <span className="ai-studio-glow-ring" style={{ opacity: isKeyboardActive ? 0.9 : 0 }} />
          </span>
          <button
            type="button"
            onClick={() => mobileInputRef.current?.focus()}
            aria-label="Focus search input"
            className="relative z-10 w-[60px] h-[60px] rounded-full flex items-center justify-center backdrop-blur-2xl backdrop-saturate-150 border border-white/25 transition-transform duration-200 active:scale-95"
            style={{
              background:
                preferences.themeMode === 'dark'
                  ? 'radial-gradient(circle at 28% 24%, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 46%, rgba(255, 59, 48, 0.24) 100%)'
                  : 'radial-gradient(circle at 28% 24%, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 46%, rgba(255, 59, 48, 0.24) 100%)',
              boxShadow: isKeyboardActive
                ? 'inset 0 1.5px 1px rgba(255, 255, 255, 0.56), 0 10px 30px rgba(66, 133, 244, 0.28), 0 8px 24px rgba(0, 0, 0, 0.55)'
                : 'inset 0 1.5px 1px rgba(255, 255, 255, 0.45), 0 8px 26px rgba(0, 0, 0, 0.5)',
            }}
          >
            <Search
              className={`w-6 h-6 transition-transform duration-300 ${
                isKeyboardActive ? 'text-white scale-110' : 'text-[#FF3B30] scale-100'
              }`}
            />
          </button>
        </div>

        {/* Right Elongated Liquid Glass Search Input Capsule with Embedded Ice Hockey Rink & AI Studio Halo */}
        <div
          data-active={isKeyboardActive ? 'true' : 'false'}
          className="ai-studio-glow-shell relative z-10 flex-1 min-w-0 p-[1.5px] transition-shadow duration-300"
          style={{
            boxShadow: isKeyboardActive
              ? '0 14px 36px rgba(0, 0, 0, 0.6), 0 0 26px rgba(168, 85, 247, 0.25)'
              : '0 16px 40px rgba(0, 0, 0, 0.55)',
          }}
        >
          {/* Rotating conic-gradient ring (active while keyboard focused, smoothly fades on leave) */}
          <span aria-hidden="true" className="ai-studio-glow-ring" />
          {/* Static hairline border fallback when idle */}
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-white/[0.18] pointer-events-none transition-opacity duration-300"
            style={{ opacity: isKeyboardActive ? 0 : 1 }}
          />

          <div
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width > 0) {
                setMeltOriginX((e.clientX - rect.left) / rect.width);
              }
            }}
            className="relative z-10 h-[57px] rounded-full bg-[#121216]/94 backdrop-blur-2xl backdrop-saturate-150 flex items-center px-2.5 gap-1.5 overflow-hidden"
            style={{
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.16)',
            }}
          >
            {/* Full-bar frozen ice background & mini hockey game that melts from your click point */}
            <IceHockeyRinkAnimation
              isScattering={isKeyboardActive || Boolean(searchQuery)}
              meltOriginX={meltOriginX}
              padLeft={50}
              padRight={50}
              className="absolute inset-0 z-0"
            />

            <button
              type="button"
              onClick={handleAnimatedClose}
              aria-label="Back from Search"
              className="relative z-20 w-10 h-10 rounded-full flex items-center justify-center text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] hover:bg-white/15 active:scale-90 transition-transform shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <input
              ref={mobileInputRef}
              type="search"
              value={searchQuery}
              onFocus={() => {
                setIsInputFocused(true);
                setIsSettling(false);
                if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
              }}
              onBlur={() => {
                setIsInputFocused(false);
                triggerSettle();
              }}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder={isKeyboardActive ? 'Search artists, songs, lyrics...' : ''}
              aria-label="Search artists, songs, lyrics and more"
              className="relative z-10 flex-1 min-w-0 h-full bg-transparent text-sm text-white placeholder:text-zinc-400 focus:outline-none px-1"
            />

            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  onChangeQuery('');
                  mobileInputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="relative z-20 w-10 h-10 rounded-full flex items-center justify-center text-zinc-200 hover:text-white active:scale-90 transition-transform shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setSourceTab((prev) =>
                    prev === 'spotify' ? 'youtube' : prev === 'youtube' ? 'library' : 'spotify'
                  )
                }
                aria-label="Cycle search source"
                title="Switch search source"
                className="relative z-20 w-10 h-10 rounded-full flex items-center justify-center text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] hover:bg-white/15 active:scale-90 transition-transform shrink-0"
              >
                <Music className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
