import { useCallback, useEffect, useState } from 'react';
import {
  Check,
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
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

const YTMUSIC_ID_STORAGE_KEY = 'aykloo_ytmusic_id_v1';

interface SyncedYtPlaylist {
  id: string;
  name: string;
  description: string;
  artworkUrl: string;
  tracks: Track[];
}

interface SyncedYtPayload {
  profile: {
    id: string;
    displayName: string;
    source: string;
  };
  favorites: Track[];
  playlists: SyncedYtPlaylist[];
}

interface YouTubeMusicSyncModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function YouTubeLogoMark({ className = 'w-5 h-5' }: { className?: string }) {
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

export function YouTubeMusicSyncModal({
  open,
  onClose,
  onNotify,
}: YouTubeMusicSyncModalProps) {
  const { currentTrack, isPlaying, playTrack, togglePlayPause } = useAudioPlayer();
  const { importSyncedLibrary } = useCloudLibrary();

  const [savedId, setSavedId] = useState<string>(() => {
    try {
      return localStorage.getItem(YTMUSIC_ID_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [inputValue, setInputValue] = useState<string>(savedId);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncedData, setSyncedData] = useState<SyncedYtPayload | null>(null);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);
  const [tab, setTab] = useState<'favorites' | 'playlists'>('playlists');
  const [selectedPlaylist, setSelectedPlaylist] = useState<SyncedYtPlaylist | null>(null);

  const runSync = useCallback(
    async (rawId: string, silent = false) => {
      const clean = rawId.trim();
      if (!clean) {
        setErrorMsg('Enter your YouTube Music @handle, Channel ID, or Playlist URL.');
        return;
      }

      setSyncing(true);
      setErrorMsg(null);
      try {
        const resp = await fetch('/api/sync/youtube-music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: clean }),
        });
        const data = (await resp.json()) as SyncedYtPayload & { error?: string };
        if (!resp.ok) {
          throw new Error(data.error || 'Could not sync YouTube Music.');
        }

        try {
          localStorage.setItem(YTMUSIC_ID_STORAGE_KEY, clean);
          localStorage.setItem('aykloo_ytmusic_connected', '1');
          localStorage.setItem('aykloo_active_provider', 'youtube');
          window.dispatchEvent(new Event('aykloo-ytmusic-change'));
        } catch {
          // ignore storage error
        }

        setSavedId(clean);
        setSyncedData(data);
        setSelectedPlaylist(null);

        const summary = await importSyncedLibrary({
          favorites: data.favorites || [],
          playlists: (data.playlists || []).map((pl) => ({
            name: pl.name,
            description: pl.description,
            artworkUrl: pl.artworkUrl,
            tracks: pl.tracks,
          })),
        });

        const msg = `Synced ${summary.syncedPlaylists} playlist${
          summary.syncedPlaylists === 1 ? '' : 's'
        } & ${data.favorites.length} favorite song${data.favorites.length === 1 ? '' : 's'}`;
        setSyncSummary(msg);
        if (!silent) {
          onNotify(msg);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to sync YouTube Music.');
      } finally {
        setSyncing(false);
      }
    },
    [importSyncedLibrary, onNotify]
  );

  useEffect(() => {
    if (open && savedId && !syncedData && !syncing) {
      runSync(savedId, true);
    }
  }, [open, savedId, syncedData, syncing, runSync]);

  if (!open) return null;

  const handleDisconnect = () => {
    try {
      localStorage.removeItem(YTMUSIC_ID_STORAGE_KEY);
      localStorage.removeItem('aykloo_ytmusic_connected');
      if (localStorage.getItem('aykloo_active_provider') === 'youtube') {
        localStorage.removeItem('aykloo_active_provider');
      }
      window.dispatchEvent(new Event('aykloo-ytmusic-change'));
    } catch {
      // ignore
    }
    setSavedId('');
    setInputValue('');
    setSyncedData(null);
    setSyncSummary(null);
    setSelectedPlaylist(null);
    onNotify('Disconnected YouTube Music');
  };

  const activeTracks = selectedPlaylist
    ? selectedPlaylist.tracks
    : syncedData?.favorites || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="YouTube Music Sync"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl overflow-hidden border border-white/15 bg-[#101014] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/10 bg-black/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#FF0000]/15 flex items-center justify-center shrink-0">
              <YouTubeLogoMark className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold leading-tight truncate">
                YouTube Music Sync
              </h2>
              <p className="text-[11px] text-white/60 truncate">
                {syncedData?.profile
                  ? `Connected · ${syncedData.profile.displayName}`
                  : 'Enter your YouTube Music ID, handle, or playlist link'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {savedId && (
              <>
                <button
                  type="button"
                  onClick={() => runSync(savedId)}
                  disabled={syncing}
                  title="Re-sync YouTube Music"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Sync</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  title="Disconnect YouTube Music"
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
              aria-label="Close YouTube Music Sync"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* ID / URL Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSync(inputValue);
            }}
            className="space-y-2.5"
          >
            <label
              htmlFor="ytmusic-id-input"
              className="block text-xs font-semibold text-white/75"
            >
              YouTube Music ID, @handle, or Playlist URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="ytmusic-id-input"
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="@handle, Channel ID (UC...), or music.youtube.com/playlist?list=..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
              />
              <button
                type="submit"
                disabled={syncing || !inputValue.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF0000] hover:bg-[#e60000] text-white font-semibold text-xs sm:text-sm shrink-0 disabled:opacity-50 transition-colors"
              >
                {syncing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Syncing...</span>
                  </>
                ) : (
                  <span>Sync Library</span>
                )}
              </button>
            </div>
            <p className="text-[11px] text-white/45">
              Playlists and favorite songs from this ID automatically sync into your Library &amp; Favorites.
            </p>
          </form>

          {errorMsg && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {syncSummary && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{syncSummary} — automatically saved to your Aykloo Favorites &amp; Playlists.</span>
            </div>
          )}

          {syncedData && (
            <div className="space-y-4">
              {/* Tab switcher */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('playlists');
                      setSelectedPlaylist(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                      tab === 'playlists'
                        ? 'bg-white text-black'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    <ListMusic className="w-3.5 h-3.5" />
                    <span>Playlists ({syncedData.playlists.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('favorites');
                      setSelectedPlaylist(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                      tab === 'favorites'
                        ? 'bg-white text-black'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span>Favorite Songs ({syncedData.favorites.length})</span>
                  </button>
                </div>

                {activeTracks.length > 0 && (tab === 'favorites' || selectedPlaylist) && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        playTrack(
                          activeTracks[0],
                          activeTracks,
                          selectedPlaylist ? selectedPlaylist.name : 'YouTube Music · Favorites'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const shuffled = [...activeTracks].sort(() => Math.random() - 0.5);
                        playTrack(
                          shuffled[0],
                          shuffled,
                          selectedPlaylist ? selectedPlaylist.name : 'YouTube Music · Favorites'
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Shuffle</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Playlists Grid */}
              {tab === 'playlists' && !selectedPlaylist ? (
                syncedData.playlists.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-white/60">
                    No public playlists returned for this ID. Check Favorite Songs for synced tracks.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {syncedData.playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setSelectedPlaylist(pl)}
                        className="group rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 p-2.5 text-left transition-all"
                      >
                        <div className="aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-2">
                          <ArtworkImage
                            src={pl.artworkUrl || pl.tracks[0]?.artworkUrl || ''}
                            alt={pl.name}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="text-sm font-semibold truncate text-white">{pl.name}</div>
                        <div className="text-xs text-white/55 truncate mt-0.5">
                          {pl.tracks.length} songs
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-2">
                  {selectedPlaylist && (
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylist(null)}
                      className="text-xs font-semibold text-white/70 hover:text-white mb-1"
                    >
                      &larr; Back to Playlists
                    </button>
                  )}
                  <div className="divide-y divide-white/[0.07] rounded-2xl border border-white/10 bg-white/[0.03] p-1">
                    {activeTracks.map((track, idx) => {
                      const activeNow = currentTrack?.id === track.id;
                      return (
                        <div
                          key={`${track.id}-${idx}`}
                          onClick={() => {
                            if (activeNow) togglePlayPause();
                            else
                              playTrack(
                                track,
                                activeTracks,
                                selectedPlaylist ? selectedPlaylist.name : 'YouTube Music · Favorites'
                              );
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              playTrack(track, activeTracks, 'YouTube Music');
                            }
                          }}
                          className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.07] cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-md overflow-hidden shrink-0 bg-zinc-900">
                              <ArtworkImage
                                src={track.artworkUrl}
                                alt={track.title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-sm font-semibold truncate ${
                                  activeNow && isPlaying ? 'text-[#FF3B30]' : 'text-white'
                                }`}
                              >
                                {track.title}
                              </div>
                              <div className="text-xs text-white/55 truncate mt-0.5">
                                {track.artist}
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-mono-tabular text-white/45 shrink-0">
                            {formatDuration(track.duration)}
                          </span>
                        </div>
                      );
                    })}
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
