import { useState } from 'react';
import { Ban, Loader2, Play, Radio, RefreshCw, Sparkles } from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import type { Track } from '../types/music';
import { TrackRow } from './TrackRow';

const RADIO_STATIONS = [
  {
    id: 'global-pop-wave',
    name: 'Global Pop & Charts',
    subtitle: 'Chartbusters, top international hits, and pop anthems',
    genre: 'International',
    cover: '/src/assets/images/cover_midnight_ambient_1797579574246.jpg',
  },
  {
    id: 'hindi-superhits',
    name: 'Hindi Superhits Flow',
    subtitle: 'Bollywood chart-toppers, romantic staples, and new releases',
    genre: 'Hindi',
    cover: '/src/assets/images/cover_velvet_lofi_1797579575003.jpg',
  },
  {
    id: 'punjabi-pulse',
    name: 'Punjabi Top Pulse',
    subtitle: 'High-rotation Punjabi hits, basslines, and urban grooves',
    genre: 'Punjabi',
    cover: '/src/assets/images/cover_analog_pulse_1797579573595.jpg',
  },
  {
    id: 'electronic-pulse',
    name: 'EDM & Late Electronic',
    subtitle: 'Deep synth, festival EDM, and nocturnal club cuts',
    genre: 'Electronic',
    cover: '/src/assets/images/cover_analog_pulse_1797579573595.jpg',
  },
  {
    id: 'lofi-focus',
    name: 'Velvet Lo-Fi Studio',
    subtitle: 'Warm slowed & lo-fi beats for late-night sessions',
    genre: 'Lo-Fi',
    cover: '/src/assets/images/cover_velvet_lofi_1797579575003.jpg',
  },
  {
    id: 'rock-signal',
    name: 'Rock & Alternative Signal',
    subtitle: 'Guitars, live drums, and stadium rock favorites',
    genre: 'Rock',
    cover: '/src/assets/images/cover_midnight_ambient_1797579574246.jpg',
  },
];

interface RadioFlowViewProps {
  catalogTracks: Track[];
  onOpenAddToPlaylist: (track: Track) => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function RadioFlowView({
  catalogTracks,
  onOpenAddToPlaylist,
  onNotify,
  onRequireAuth,
}: RadioFlowViewProps) {
  const { favorites } = useCloudLibrary();
  const { playTrack, bannedTrackIds, banTrack, playHistory, currentTrack } = useAudioPlayer();

  const [stationTracks, setStationTracks] = useState<Track[]>([]);
  const [activeStationName, setActiveStationName] = useState<string | null>(null);
  const [loadingStationId, setLoadingStationId] = useState<string | null>(null);
  const [flowSeedOffset, setFlowSeedOffset] = useState(0);

  // Build Flow personal mix from favorites + playHistory + trending catalog minus banned tracks
  const buildFlowMix = (): Track[] => {
    const preferredGenres = new Set<string>();
    favorites.forEach((f) => preferredGenres.add(f.genre.toLowerCase()));
    playHistory.forEach((h) => preferredGenres.add(h.genre.toLowerCase()));

    const pool = [...favorites, ...catalogTracks, ...playHistory];
    const seen = new Set<string>();
    const deduped: Track[] = [];
    for (const item of pool) {
      if (seen.has(item.id) || bannedTrackIds.has(item.id)) continue;
      seen.add(item.id);
      deduped.push(item);
    }

    deduped.sort((a, b) => {
      const aMatch = preferredGenres.has(a.genre.toLowerCase()) ? 1 : 0;
      const bMatch = preferredGenres.has(b.genre.toLowerCase()) ? 1 : 0;
      return bMatch - aMatch;
    });

    if (deduped.length <= 1) return deduped;
    const shift = flowSeedOffset % deduped.length;
    return [...deduped.slice(shift), ...deduped.slice(0, shift)];
  };

  const flowQueue = buildFlowMix();

  const handleStartStation = async (station: (typeof RADIO_STATIONS)[number]) => {
    setLoadingStationId(station.id);
    try {
      const resp = await fetch(
        `/api/tracks/trending?genre=${encodeURIComponent(station.genre)}&time=allTime`
      );
      const data = (await resp.json()) as { tracks?: Track[] };
      const filtered = (data.tracks || []).filter((t) => !bannedTrackIds.has(t.id));
      if (filtered.length > 0) {
        setStationTracks(filtered);
        setActiveStationName(station.name);
        await playTrack(filtered[0], filtered, `Radio · ${station.name}`);
        onNotify(`Tuned into ${station.name}`);
      } else {
        onNotify(`No tracks available for ${station.name} right now`);
      }
    } catch {
      onNotify('Unable to tune into station');
    } finally {
      setLoadingStationId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Flow Personal Mix Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131316] p-6 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--auris-accent)' }}>
            <Sparkles className="w-4 h-4" />
            <span>Personal Radio Mix</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Aykloo Flow
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
            A continuous personal station shaped by your favorites and listening history. Starts only when you press play, and automatically excludes tracks you ban.
          </p>
          <div className="flex items-center gap-3 text-xs font-mono-tabular text-slate-500 dark:text-zinc-400 pt-1">
            <span>{favorites.length} Favorites seeded</span>
            <span aria-hidden="true">·</span>
            <span>{bannedTrackIds.size} Banned</span>
            <span aria-hidden="true">·</span>
            <span>{flowQueue.length} Ready in mix</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={flowQueue.length === 0}
            onClick={() => playTrack(flowQueue[0], flowQueue, 'Aykloo Flow')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition-transform active:scale-95 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--auris-accent)',
              color: 'var(--auris-accent-contrast)',
            }}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Flow</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFlowSeedOffset((n) => n + 3);
              onNotify('Refreshed Flow mix order');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Mix</span>
          </button>

          {currentTrack && (
            <button
              type="button"
              onClick={() => {
                banTrack(currentTrack.id);
                onNotify(`Excluded "${currentTrack.title}" from Flow`);
              }}
              title="Ban current track from Flow"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/20"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Ban Current</span>
            </button>
          )}
        </div>
      </section>

      {/* Curated Genre Radio Stations */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Curated Radio Stations
          </h2>
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Genre-seeded streams
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
          {RADIO_STATIONS.map((station) => {
            const busy = loadingStationId === station.id;
            const active = activeStationName === station.name;
            return (
              <button
                key={station.id}
                type="button"
                disabled={busy}
                onClick={() => handleStartStation(station)}
                className={`group flex items-center gap-4 p-3.5 rounded-2xl border text-left transition-all duration-150 ${
                  active
                    ? 'border-[var(--auris-accent)] bg-white dark:bg-[#17171C]'
                    : 'border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] hover:-translate-y-0.5'
                }`}
              >
                <div className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
                  <img
                    src={station.cover}
                    alt={station.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                    {busy ? (
                      <Loader2 className="w-5 h-5 text-white animate-spin" />
                    ) : (
                      <Radio className="w-5 h-5 text-white opacity-90" />
                    )}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium mb-0.5" style={{ color: 'var(--auris-accent)' }}>
                    {station.genre}
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {station.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2 mt-0.5">
                    {station.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Station Queue */}
      {stationTracks.length > 0 && activeStationName && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {activeStationName} · Station Lineup
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-zinc-400">
              {stationTracks.length} tracks
            </span>
          </div>
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] p-1.5">
            {stationTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                trackList={stationTracks}
                sourceLabel={`Radio · ${activeStationName}`}
                onOpenAddToPlaylist={onOpenAddToPlaylist}
                onNotify={onNotify}
                onRequireAuth={onRequireAuth}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
