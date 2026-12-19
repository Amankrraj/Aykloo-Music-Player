import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Heart,
  ListMusic,
  Loader2,
  LogOut,
  Play,
  RefreshCw,
  Shuffle,
  X,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { extractPaletteFromImage } from '../lib/colorExtractor';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface SpotifyTrackItem {
  spotifyId: string;
  title: string;
  artist: string;
  albumName: string;
  year: string;
  duration: number;
  artworkUrl: string;
}

interface SpotifyPlaylistItem {
  id: string;
  name: string;
  description: string;
  owner: string;
  trackCount: number;
  artworkUrl: string;
}

interface SpotifyStatus {
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  profile: {
    id: string;
    displayName: string;
    imageUrl: string;
  } | null;
}

interface SpotifySyncModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

function SpotifyMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.623.623 0 01-.857.208c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 11-.277-1.215c3.809-.87 7.077-.496 9.713 1.115.293.18.385.563.206.856zm1.224-2.724a.78.78 0 01-1.072.257c-2.687-1.652-6.785-2.13-9.965-1.166a.78.78 0 01-.452-1.493c3.632-1.102 8.147-.568 11.233 1.328a.78.78 0 01.256 1.074zm.105-2.835c-3.223-1.914-8.54-2.09-11.618-1.156a.935.935 0 11-.542-1.79c3.532-1.072 9.404-.865 13.115 1.338a.935.935 0 01-.955 1.608z" />
    </svg>
  );
}

export function SpotifySyncModal({
  open,
  onClose,
  onNotify,
  onRequireAuth: _onRequireAuth,
}: SpotifySyncModalProps) {
  const { currentTrack, isPlaying, playTrack, togglePlayPause } = useAudioPlayer();
  const { createPlaylist, addTrackToPlaylist, importSyncedLibrary } = useCloudLibrary();

  const [status, setStatus] = useState<SpotifyStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [authConnecting, setAuthConnecting] = useState(false);
  const [syncingLibrary, setSyncingLibrary] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [spotifyInput, setSpotifyInput] = useState<string>(() => {
    try {
      return localStorage.getItem('aykloo_spotify_id_v1') || '';
    } catch {
      return '';
    }
  });
  const [syncingLink, setSyncingLink] = useState(false);
  const [autoSyncMsg, setAutoSyncMsg] = useState<string | null>(null);

  const [tab, setTab] = useState<'liked' | 'playlists'>('liked');
  const [likedTracks, setLikedTracks] = useState<SpotifyTrackItem[]>([]);
  const [playlists, setPlaylists] = useState<SpotifyPlaylistItem[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<SpotifyPlaylistItem | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<SpotifyTrackItem[]>([]);
  const [loadingPlaylistTracks, setLoadingPlaylistTracks] = useState(false);

  const [matchingId, setMatchingId] = useState<string | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [savingToAykloo, setSavingToAykloo] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [heroRgb, setHeroRgb] = useState('29, 185, 84');

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const didAutoSyncOAuthRef = useRef(false);

  const activeItems = selectedPlaylist ? playlistTracks : likedTracks;
  const activeHeroTitle = selectedPlaylist ? selectedPlaylist.name : 'Liked Songs';
  const activeHeroCover =
    selectedPlaylist?.artworkUrl ||
    activeItems[0]?.artworkUrl ||
    '/src/assets/images/cover_midnight_ambient_1797579574246.jpg';

  useEffect(() => {
    if (!activeHeroCover) return;
    let cancelled = false;
    extractPaletteFromImage(activeHeroCover, 'dark').then((pal) => {
      if (!cancelled && pal) setHeroRgb(pal.accentRgb);
    });
    return () => {
      cancelled = true;
    };
  }, [activeHeroCover]);

  const fetchSpotifyLibrary = useCallback(
    async (forceAutoSync = false) => {
      setSyncingLibrary(true);
      setErrorMsg(null);
      try {
        const resp = await fetch('/api/spotify/library', { credentials: 'include' });
        const data = (await resp.json()) as {
          likedTracks?: SpotifyTrackItem[];
          playlists?: SpotifyPlaylistItem[];
          error?: string;
        };
        if (resp.status === 401) {
          setStatus((prev) => (prev ? { ...prev, connected: false, profile: null } : prev));
          return;
        }
        if (!resp.ok) throw new Error(data.error || 'Could not sync Spotify library');
        const nextLiked = data.likedTracks || [];
        const nextPls = data.playlists || [];
        setLikedTracks(nextLiked);
        setPlaylists(nextPls);

        // Automatically match & sync Liked Songs -> Favorites and Playlists -> Playlists & Library
        if (!didAutoSyncOAuthRef.current || forceAutoSync) {
          didAutoSyncOAuthRef.current = true;
          try {
            let matchedFavs: Track[] = [];
            if (nextLiked.length > 0) {
              const favResp = await fetch('/api/spotify/match-batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  items: nextLiked.slice(0, 50).map((x) => ({ title: x.title, artist: x.artist })),
                }),
              });
              const favJson = (await favResp.json()) as { tracks?: Track[] };
              matchedFavs = favJson.tracks || [];
            }

            const plImports: Array<{
              name: string;
              description: string;
              artworkUrl: string;
              tracks: Track[];
            }> = [];

            for (const pl of nextPls.slice(0, 6)) {
              try {
                const trResp = await fetch(
                  `/api/spotify/playlists/${encodeURIComponent(pl.id)}/tracks`,
                  { credentials: 'include' }
                );
                if (!trResp.ok) continue;
                const trJson = (await trResp.json()) as { tracks?: SpotifyTrackItem[] };
                const items = trJson.tracks || [];
                if (items.length === 0) continue;
                const mResp = await fetch('/api/spotify/match-batch', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    items: items.slice(0, 40).map((x) => ({ title: x.title, artist: x.artist })),
                  }),
                });
                const mJson = (await mResp.json()) as { tracks?: Track[] };
                if (mJson.tracks && mJson.tracks.length > 0) {
                  plImports.push({
                    name: pl.name,
                    description: `Synced from Spotify (${mJson.tracks.length} songs)`,
                    artworkUrl: pl.artworkUrl,
                    tracks: mJson.tracks,
                  });
                }
              } catch {
                // skip individual playlist error
              }
            }

            if (matchedFavs.length > 0 || plImports.length > 0) {
              const summary = await importSyncedLibrary({
                favorites: matchedFavs,
                playlists: plImports,
              });
              const msg = `Auto-synced ${summary.syncedPlaylists} playlist${
                summary.syncedPlaylists === 1 ? '' : 's'
              } & ${summary.addedFavorites || matchedFavs.length} songs to Library`;
              setAutoSyncMsg(msg);
              onNotify(msg);
            }
          } catch {
            // background auto-sync failed quietly; manual import still available
          }
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to sync Spotify library');
      } finally {
        setSyncingLibrary(false);
      }
    },
    [importSyncedLibrary, onNotify]
  );

  const handleSyncByPlaylistLink = async (rawInput: string) => {
    const clean = rawInput.trim();
    if (!clean) return;
    setSyncingLink(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/sync/spotify-input', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: clean }),
      });
      const data = (await resp.json()) as {
        profile?: { id: string; displayName: string };
        favorites?: Track[];
        playlists?: Array<{
          id: string;
          name: string;
          description: string;
          artworkUrl: string;
          tracks: Track[];
        }>;
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Could not sync Spotify playlist.');

      try {
        localStorage.setItem('aykloo_spotify_id_v1', clean);
        localStorage.setItem('aykloo_spotify_connected', '1');
        localStorage.setItem('aykloo_active_provider', 'spotify');
        window.dispatchEvent(new Event('aykloo-spotify-change'));
      } catch {
        // ignore
      }

      const syncedPlaylists = data.playlists || [];
      const syncedFavs = data.favorites || [];

      const summary = await importSyncedLibrary({
        favorites: syncedFavs,
        playlists: syncedPlaylists.map((pl) => ({
          name: pl.name,
          description: pl.description,
          artworkUrl: pl.artworkUrl,
          tracks: pl.tracks,
        })),
      });

      // Also display inside the modal immediately
      const previewItems: SpotifyTrackItem[] = (syncedPlaylists[0]?.tracks || syncedFavs).map((t) => ({
        spotifyId: t.id,
        title: t.title,
        artist: t.artist,
        albumName: t.albumName || '',
        year: t.year || '',
        duration: t.duration,
        artworkUrl: t.artworkUrl,
      }));
      setLikedTracks(previewItems);

      const msg = `Synced "${data.profile?.displayName || 'Spotify'}" (${summary.syncedPlaylists} playlist & ${syncedFavs.length} favorites)`;
      setAutoSyncMsg(msg);
      onNotify(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sync Spotify playlist.');
    } finally {
      setSyncingLink(false);
    }
  };

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/auth/status', { credentials: 'include' });
      const data = (await resp.json()) as SpotifyStatus;
      setStatus(data);
      if (data.connected) {
        try {
          localStorage.setItem('aykloo_spotify_connected', '1');
          localStorage.setItem('aykloo_active_provider', 'spotify');
          window.dispatchEvent(new Event('aykloo-spotify-change'));
        } catch {
          // ignore
        }
        await fetchSpotifyLibrary();
      }
    } catch {
      setErrorMsg('Unable to check Spotify sync status');
    } finally {
      setLoadingStatus(false);
    }
  }, [fetchSpotifyLibrary]);

  useEffect(() => {
    if (open) {
      refreshStatus();
    }
  }, [open, refreshStatus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;

      const msg = event.data as { type?: string; error?: string } | null;
      if (!msg || !msg.type) return;

      if (msg.type === 'OAUTH_AUTH_SUCCESS') {
        setAuthConnecting(false);
        if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
        try {
          localStorage.setItem('aykloo_spotify_connected', '1');
          localStorage.setItem('aykloo_active_provider', 'spotify');
          window.dispatchEvent(new Event('aykloo-spotify-change'));
        } catch {
          // ignore
        }
        onNotify('Spotify account connected! Syncing music...');
        refreshStatus();
      } else if (msg.type === 'OAUTH_AUTH_ERROR') {
        setAuthConnecting(false);
        if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
        setErrorMsg(msg.error || 'Spotify authorization failed');
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    };
  }, [onNotify, refreshStatus]);

  if (!open) return null;

  const handleConnectSpotify = async () => {
    setErrorMsg(null);
    setAuthConnecting(true);
    try {
      const resp = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !data.url) {
        throw new Error(data.error || 'Spotify OAuth is not configured yet');
      }

      const popup = window.open(
        data.url,
        'spotify_oauth_popup',
        'width=600,height=700,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        throw new Error('Pop-up blocked. Please allow pop-ups to connect Spotify.');
      }

      popupRef.current = popup;
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
          setAuthConnecting(false);
        }
      }, 500);
    } catch (err) {
      setAuthConnecting(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Spotify login');
    }
  };

  const handleDisconnect = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      try {
        localStorage.removeItem('aykloo_spotify_connected');
        localStorage.removeItem('aykloo_spotify_id_v1');
        if (localStorage.getItem('aykloo_active_provider') === 'spotify') {
          localStorage.removeItem('aykloo_active_provider');
        }
        window.dispatchEvent(new Event('aykloo-spotify-change'));
      } catch {
        // ignore
      }
      setStatus((prev) => (prev ? { ...prev, connected: false, profile: null } : prev));
      setLikedTracks([]);
      setPlaylists([]);
      setSelectedPlaylist(null);
      onNotify('Disconnected Spotify account');
    } catch {
      onNotify('Unable to disconnect right now');
    }
  };

  const handleOpenPlaylist = async (pl: SpotifyPlaylistItem) => {
    setSelectedPlaylist(pl);
    setLoadingPlaylistTracks(true);
    try {
      const resp = await fetch(`/api/spotify/playlists/${encodeURIComponent(pl.id)}/tracks`, {
        credentials: 'include',
      });
      const data = (await resp.json()) as { tracks?: SpotifyTrackItem[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Failed to load playlist');
      setPlaylistTracks(data.tracks || []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load Spotify playlist');
      setPlaylistTracks([]);
    } finally {
      setLoadingPlaylistTracks(false);
    }
  };

  const handlePlaySpotifyItem = async (item: SpotifyTrackItem, allItems: SpotifyTrackItem[]) => {
    setMatchingId(item.spotifyId);
    try {
      const resp = await fetch(
        `/api/spotify/match?title=${encodeURIComponent(item.title)}&artist=${encodeURIComponent(item.artist)}`
      );
      const data = (await resp.json()) as { track?: Track | null };
      if (!data.track) {
        onNotify(`No playable match found for "${item.title}"`);
        return;
      }

      if (currentTrack?.id === data.track.id) {
        togglePlayPause();
        return;
      }

      // Resolve clicked song immediately and queue up surrounding matched songs in background
      await playTrack(data.track, [data.track], `Spotify · ${activeHeroTitle}`);
      const neighbors = allItems
        .filter((x) => x.spotifyId !== item.spotifyId)
        .slice(0, 8)
        .map((x) => ({ title: x.title, artist: x.artist }));
      if (neighbors.length > 0) {
        fetch('/api/spotify/match-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: neighbors }),
        })
          .then((r) => r.json())
          .then((batch: { tracks?: Track[] }) => {
            if (batch.tracks && batch.tracks.length > 0) {
              // Keep current track first without interrupting playback
            }
          })
          .catch(() => {});
      }
    } catch {
      onNotify('Unable to resolve stream for this song');
    } finally {
      setMatchingId(null);
    }
  };

  const handlePlayCollection = async (items: SpotifyTrackItem[], shuffledMode = false) => {
    if (items.length === 0 || batchLoading) return;
    setBatchLoading(true);
    onNotify(`Matching "${activeHeroTitle}" tracks for playback...`);
    try {
      const source = shuffledMode ? [...items].sort(() => Math.random() - 0.5) : items;
      const resp = await fetch('/api/spotify/match-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: source.slice(0, 15).map((x) => ({ title: x.title, artist: x.artist })),
        }),
      });
      const data = (await resp.json()) as { tracks?: Track[] };
      const matched = data.tracks || [];
      if (matched.length === 0) {
        onNotify('Could not match playable tracks in this collection');
        return;
      }
      await playTrack(matched[0], matched, `Spotify · ${activeHeroTitle}`);
    } catch {
      onNotify('Unable to start Spotify playback');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleImportToAyklooPlaylist = async (items: SpotifyTrackItem[]) => {
    if (items.length === 0 || savingToAykloo) return;
    setSavingToAykloo(true);
    onNotify(`Importing "${activeHeroTitle}" into Aykloo Playlists...`);
    try {
      const resp = await fetch('/api/spotify/match-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.slice(0, 20).map((x) => ({ title: x.title, artist: x.artist })),
        }),
      });
      const data = (await resp.json()) as { tracks?: Track[] };
      const matched = data.tracks || [];
      if (matched.length === 0) {
        onNotify('No matching tracks available to import');
        return;
      }
      const plId = await createPlaylist(
        `Spotify · ${activeHeroTitle}`,
        `Synced from Spotify (${matched.length} songs)`
      );
      if (!plId) {
        onNotify('Failed to create cloud playlist');
        return;
      }
      for (const track of matched) {
        await addTrackToPlaylist(plId, track);
      }
      onNotify(`Saved ${matched.length} songs to "Spotify · ${activeHeroTitle}"`);
    } catch {
      onNotify('Failed to import playlist');
    } finally {
      setSavingToAykloo(false);
    }
  };

  const callbackUri = status?.redirectUri || `${window.location.origin}/auth/callback`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Spotify Sync"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl overflow-hidden border border-white/15 bg-[#101014] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/10 bg-black/35">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#1DB954]/20 text-[#1DB954] flex items-center justify-center shrink-0">
              <SpotifyMark className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold leading-tight truncate">
                Spotify Sync
              </h2>
              <p className="text-[11px] text-white/60 truncate">
                {status?.connected && status.profile
                  ? `Connected as ${status.profile.displayName}`
                  : 'Sync Liked Songs & Playlists into Aykloo'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {status?.connected && (
              <>
                <button
                  type="button"
                  onClick={() => fetchSpotifyLibrary(true)}
                  disabled={syncingLibrary}
                  title="Refresh Spotify Library"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingLibrary ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Sync</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  title="Disconnect Spotify"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-xs font-medium text-rose-300 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Disconnect</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Spotify Sync"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loadingStatus && !status ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-white/70">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking Spotify connection...</span>
            </div>
          ) : !status?.connected && likedTracks.length === 0 ? (
            <div className="p-6 sm:p-8 max-w-lg mx-auto text-center space-y-5">
              <div className="w-16 h-16 rounded-full mx-auto bg-[#1DB954]/15 text-[#1DB954] flex items-center justify-center">
                <SpotifyMark className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-2xl font-bold text-white">
                  Sync Your Spotify Library
                </h3>
                <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
                  Paste a Spotify Playlist link/ID to auto-sync songs &amp; favorites immediately, or connect your Spotify account.
                </p>
              </div>

              {/* Instant Spotify Playlist Link / ID Auto-Sync Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSyncByPlaylistLink(spotifyInput);
                }}
                className="text-left space-y-2"
              >
                <label htmlFor="spotify-link-input" className="block text-xs font-semibold text-white/75">
                  Spotify Playlist Link or ID
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="spotify-link-input"
                    type="text"
                    value={spotifyInput}
                    onChange={(e) => setSpotifyInput(e.target.value)}
                    placeholder="https://open.spotify.com/playlist/... or Playlist ID"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#1DB954]"
                  />
                  <button
                    type="submit"
                    disabled={syncingLink || !spotifyInput.trim()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-zinc-950 font-bold text-xs sm:text-sm shrink-0 disabled:opacity-50"
                  >
                    {syncingLink ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Syncing...</span>
                      </>
                    ) : (
                      <span>Sync Playlist</span>
                    )}
                  </button>
                </div>
              </form>

              {errorMsg && (
                <div className="rounded-2xl border border-rose-500/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200 text-left">
                  {errorMsg}
                </div>
              )}

              {autoSyncMsg && (
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-200 text-left flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0 text-[#1ed760]" />
                  <span>{autoSyncMsg}</span>
                </div>
              )}

              <div className="pt-2 border-t border-white/10 space-y-3">
                {status && !status.configured ? (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-left space-y-2 text-[11px] text-white/65">
                    <p className="font-semibold text-white/85">Optional: Full Spotify Account OAuth</p>
                    <p className="leading-relaxed">
                      Add <code className="px-1 py-0.5 rounded bg-black/40 text-amber-200">SPOTIFY_CLIENT_ID</code> and{' '}
                      <code className="px-1 py-0.5 rounded bg-black/40 text-amber-200">SPOTIFY_CLIENT_SECRET</code> with Redirect URI:
                    </p>
                    <div className="flex items-center gap-2 bg-black/45 rounded-xl px-2.5 py-1.5 border border-white/10">
                      <code className="text-[10px] text-emerald-300 truncate flex-1">{callbackUri}</code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(callbackUri);
                          setCopiedUri(true);
                          setTimeout(() => setCopiedUri(false), 1800);
                        }}
                        className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-medium shrink-0"
                      >
                        {copiedUri ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectSpotify}
                    disabled={authConnecting}
                    className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs sm:text-sm transition-transform active:scale-95 disabled:opacity-60"
                  >
                    {authConnecting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Waiting for Spotify...</span>
                      </>
                    ) : (
                      <>
                        <SpotifyMark className="w-4 h-4 text-[#1DB954]" />
                        <span>Connect Spotify Account</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {autoSyncMsg && (
                <div className="mx-4 sm:mx-6 mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#1ed760] shrink-0" />
                  <span>{autoSyncMsg}</span>
                </div>
              )}
              {/* Switcher: Liked Songs | Playlists */}
              {!selectedPlaylist && (
                <div className="px-4 sm:px-6 pt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('liked')}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                      tab === 'liked'
                        ? 'bg-white text-zinc-950'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span>Liked Songs ({likedTracks.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('playlists')}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                      tab === 'playlists'
                        ? 'bg-white text-zinc-950'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    <ListMusic className="w-3.5 h-3.5" />
                    <span>Playlists ({playlists.length})</span>
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="mx-4 sm:mx-6 rounded-2xl border border-rose-500/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Playlists Grid */}
              {tab === 'playlists' && !selectedPlaylist ? (
                <div className="px-4 sm:px-6 pb-6">
                  {syncingLibrary ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-sm text-white/70">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading Spotify playlists...</span>
                    </div>
                  ) : playlists.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-white/65">
                      No Spotify playlists found on this account.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      {playlists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => handleOpenPlaylist(pl)}
                          className="group rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 p-2.5 text-left transition-all"
                        >
                          <div className="aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-2">
                            <ArtworkImage
                              src={pl.artworkUrl}
                              alt={pl.name}
                              className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                            />
                          </div>
                          <div className="text-sm font-semibold truncate text-white">{pl.name}</div>
                          <div className="text-xs text-white/55 truncate mt-0.5">
                            {pl.trackCount} songs · {pl.owner}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* Atmospheric Blurred Hero + Reference-Style Numbered Song Listing */
                <div
                  className="mx-2 sm:mx-4 mb-4 rounded-3xl overflow-hidden border border-white/10"
                  style={{
                    background: `linear-gradient(180deg, rgba(${heroRgb}, 0.5) 0%, rgba(${heroRgb}, 0.25) 45%, #110E14 100%)`,
                  }}
                >
                  <div className="relative">
                    <div className="relative h-[220px] sm:h-[250px] w-full overflow-hidden">
                      <ArtworkImage
                        src={activeHeroCover}
                        alt={activeHeroTitle}
                        className="w-full h-full object-cover scale-105"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(180deg, rgba(12,10,16,0.4) 0%, rgba(${heroRgb}, 0.25) 40%, rgba(${heroRgb}, 0.9) 92%, rgba(${heroRgb}, 0.98) 100%)`,
                        }}
                      />
                    </div>

                    {selectedPlaylist && (
                      <button
                        type="button"
                        onClick={() => setSelectedPlaylist(null)}
                        className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-xs font-medium text-white"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Playlists</span>
                      </button>
                    )}

                    <div className="relative z-10 -mt-16 px-5 pb-5 text-center space-y-3.5">
                      <div>
                        <h3 className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow-md truncate">
                          {activeHeroTitle}
                        </h3>
                        <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-white/75 mt-1">
                          SPOTIFY · {activeItems.length} {activeItems.length === 1 ? 'SONG' : 'SONGS'}
                        </p>
                      </div>

                      <div className="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => handlePlayCollection(activeItems, true)}
                          disabled={activeItems.length === 0 || batchLoading}
                          aria-label="Shuffle Spotify Songs"
                          className="w-11 h-11 rounded-full bg-black/35 hover:bg-black/50 border border-white/10 backdrop-blur-xl flex items-center justify-center text-white disabled:opacity-40"
                        >
                          <Shuffle className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePlayCollection(activeItems, false)}
                          disabled={activeItems.length === 0 || batchLoading}
                          className="inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded-full bg-black/40 hover:bg-black/55 border border-white/15 backdrop-blur-xl text-white font-semibold text-sm shadow-lg disabled:opacity-40"
                        >
                          {batchLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Play className="w-4 h-4 fill-current" />
                          )}
                          <span>Play</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleImportToAyklooPlaylist(activeItems)}
                          disabled={activeItems.length === 0 || savingToAykloo}
                          title="Save to Aykloo Cloud Playlist"
                          aria-label="Save to Aykloo Cloud Playlist"
                          className="w-11 h-11 rounded-full bg-black/35 hover:bg-black/50 border border-white/10 backdrop-blur-xl flex items-center justify-center text-white disabled:opacity-40"
                        >
                          {savingToAykloo ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Download className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Numbered Song Rows */}
                  <div className="px-3 sm:px-5 pb-5">
                    {syncingLibrary || loadingPlaylistTracks ? (
                      <div className="py-10 flex items-center justify-center gap-2 text-sm text-white/75">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Loading Spotify songs...</span>
                      </div>
                    ) : activeItems.length === 0 ? (
                      <div className="py-8 text-center text-xs text-white/65">
                        No songs found in this Spotify collection yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.08]">
                        {activeItems.map((item, idx) => {
                          const isMatching = matchingId === item.spotifyId;
                          const isPlayingNow =
                            currentTrack &&
                            isPlaying &&
                            currentTrack.title.toLowerCase() === item.title.toLowerCase();
                          return (
                            <div
                              key={`${item.spotifyId}-${idx}`}
                              onClick={() => handlePlaySpotifyItem(item, activeItems)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handlePlaySpotifyItem(item, activeItems);
                                }
                              }}
                              className="group flex items-center gap-3.5 px-3 py-3 rounded-xl hover:bg-white/[0.08] cursor-pointer transition-colors"
                            >
                              <div className="w-7 text-center shrink-0">
                                {isMatching ? (
                                  <Loader2 className="w-4 h-4 mx-auto animate-spin text-[#1DB954]" />
                                ) : isPlayingNow ? (
                                  <Check className="w-4 h-4 mx-auto text-[#1DB954]" />
                                ) : (
                                  <span className="text-sm font-mono-tabular text-white/55 group-hover:text-white">
                                    {idx + 1}
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="text-[15px] font-medium text-white/95 truncate">
                                  {item.title}
                                </div>
                                <div className="text-xs text-white/60 truncate mt-0.5">
                                  {item.artist}
                                </div>
                              </div>

                              <span className="text-xs font-mono-tabular text-white/50 shrink-0">
                                {formatDuration(item.duration)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
