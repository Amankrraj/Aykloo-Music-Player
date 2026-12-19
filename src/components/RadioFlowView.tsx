import { useMemo, useState } from 'react';
import {
  Ban,
  Loader2,
  Play,
  Radio,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { TrackRow } from './TrackRow';

type RadioTab = 'all' | 'stations' | 'flow' | 'moods';

const RADIO_STATIONS = [
  {
    id: 'global-pop-wave',
    name: 'Global Pop & Charts',
    subtitle: 'Chartbusters, international hits & anthems',
    genre: 'International',
    accent: '#22D3EE',
    cover: '/src/assets/images/cover_midnight_ambient_1797579574246.jpg',
  },
  {
    id: 'hindi-superhits',
    name: 'Hindi Superhits Flow',
    subtitle: 'Bollywood chart-toppers & romantic staples',
    genre: 'Hindi',
    accent: '#FB7185',
    cover: '/src/assets/images/cover_velvet_lofi_1797579575003.jpg',
  },
  {
    id: 'punjabi-pulse',
    name: 'Punjabi Top Pulse',
    subtitle: 'High-rotation Punjabi hits & urban grooves',
    genre: 'Punjabi',
    accent: '#FACC15',
    cover: '/src/assets/images/cover_analog_pulse_1797579573595.jpg',
  },
  {
    id: 'electronic-pulse',
    name: 'EDM & Late Electronic',
    subtitle: 'Deep synth, festival EDM & nocturnal cuts',
    genre: 'Electronic',
    accent: '#A78BFA',
    cover: '/src/assets/images/cover_analog_pulse_1797579573595.jpg',
  },
  {
    id: 'lofi-focus',
    name: 'Velvet Lo-Fi Studio',
    subtitle: 'Warm slowed & lo-fi beats for focus',
    genre: 'Lo-Fi',
    accent: '#34D399',
    cover: '/src/assets/images/cover_velvet_lofi_1797579575003.jpg',
  },
  {
    id: 'rock-signal',
    name: 'Rock & Alternative Signal',
    subtitle: 'Guitars, live drums & stadium favorites',
    genre: 'Rock',
    accent: '#FB923C',
    cover: '/src/assets/images/cover_midnight_ambient_1797579574246.jpg',
  },
];

const MOOD_RADIOS = [
  {
    id: 'mood-chill',
    name: 'Chill & Unwind',
    subtitle: 'Ambient · Calm station',
    genre: 'Ambient',
    gradient: 'from-[#0EA5E9] via-[#6366F1] to-[#4338CA]',
  },
  {
    id: 'mood-focus',
    name: 'Deep Focus',
    subtitle: 'Lo-Fi · Study beats',
    genre: 'Lo-Fi',
    gradient: 'from-[#10B981] via-[#059669] to-[#047857]',
  },
  {
    id: 'mood-drive',
    name: 'Night Drive',
    subtitle: 'Electronic · Synth grooves',
    genre: 'Electronic',
    gradient: 'from-[#7C3AED] via-[#A855F7] to-[#EC4899]',
  },
  {
    id: 'mood-energy',
    name: 'High Energy',
    subtitle: 'Punjabi · Bass & beats',
    genre: 'Punjabi',
    gradient: 'from-[#F97316] via-[#EA580C] to-[#DC2626]',
  },
  {
    id: 'mood-romance',
    name: 'Soft Romance',
    subtitle: 'Hindi · Melodic hits',
    genre: 'Hindi',
    gradient: 'from-[#F43F5E] via-[#E11D48] to-[#9F1239]',
  },
  {
    id: 'mood-classic',
    name: 'Stadium Anthems',
    subtitle: 'Rock · Live drums',
    genre: 'Rock',
    gradient: 'from-[#64748B] via-[#475569] to-[#1E293B]',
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

  const [activeTab, setActiveTab] = useState<RadioTab>('all');
  const [stationTracks, setStationTracks] = useState<Track[]>([]);
  const [activeStationName, setActiveStationName] = useState<string | null>(null);
  const [loadingStationId, setLoadingStationId] = useState<string | null>(null);
  const [flowSeedOffset, setFlowSeedOffset] = useState(0);

  // Build Flow personal mix from favorites + playHistory + trending catalog minus banned tracks
  const flowQueue = useMemo(() => {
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
  }, [favorites, catalogTracks, playHistory, bannedTrackIds, flowSeedOffset]);

  const handleStartStation = async (station: { id: string; name: string; genre: string }) => {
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

  const showQuickGrid = activeTab === 'all' || activeTab === 'stations';
  const showStationsShelf = activeTab === 'all' || activeTab === 'stations';
  const showMoodsShelf = activeTab === 'all' || activeTab === 'moods';
  const showFlowHero = activeTab === 'all' || activeTab === 'flow';

  const lineupTracks = activeTab === 'flow' ? flowQueue : stationTracks;
  const lineupHeading =
    activeTab === 'flow'
      ? 'Aykloo Flow Mix'
      : activeStationName
        ? `${activeStationName} · Station Lineup`
        : '';

  return (
    <div className="space-y-6">
      {/* Home-Style Rounded Pill Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 auris-section-in">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'stations', label: 'Stations' },
            { id: 'flow', label: 'My Flow' },
            { id: 'moods', label: 'Moods' },
          ] as { id: RadioTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                active
                  ? 'bg-white text-black shadow-xs'
                  : 'bg-[#1A1A1D] border border-white/[0.04] text-zinc-200 hover:bg-[#252529]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Previous Aykloo Flow Personal Mix Card (Home-style dark elevation + smooth entrance) */}
      {showFlowHero && (
        <section
          className="auris-section-in rounded-2xl border border-white/[0.08] bg-[#131316] p-5 sm:p-6 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5"
          style={{ animationDelay: '40ms' }}
        >
          <div className="space-y-2 max-w-xl">
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--auris-accent)' }}>
              <Sparkles className="w-4 h-4" />
              <span>Personal Radio Mix</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Aykloo Flow
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              A continuous personal station shaped by your favorites and listening history. Starts only when you press play, and automatically excludes tracks you ban.
            </p>
            <div className="flex items-center gap-3 text-xs font-mono-tabular text-zinc-400 pt-1">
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200 active:scale-95 transition-all"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 text-xs font-medium text-rose-400 hover:bg-rose-500/20 active:scale-95 transition-all"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Ban Current</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Home-Style 2-Column Quick-Tune Station Grid */}
      {showQuickGrid && (
        <section
          aria-label="Quick tune stations"
          className="auris-section-in grid grid-cols-2 gap-2"
          style={{ animationDelay: '80ms' }}
        >
          {RADIO_STATIONS.map((station) => {
            const busy = loadingStationId === station.id;
            const active = activeStationName === station.name;
            return (
              <button
                key={station.id}
                type="button"
                disabled={busy}
                onClick={() => handleStartStation(station)}
                className={`group flex items-center h-[52px] sm:h-[58px] rounded-[6px] sm:rounded-lg overflow-hidden text-left transition-all active:scale-[0.98] ${
                  active
                    ? 'bg-[#25252B] border border-white/25'
                    : 'bg-[#171719] hover:bg-[#222226] border border-white/[0.03]'
                }`}
              >
                <div className="relative w-[52px] sm:w-[58px] h-full shrink-0 bg-zinc-900 overflow-hidden">
                  <ArtworkImage
                    src={station.cover}
                    alt={station.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {busy && (
                    <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                      <Loader2 className="w-4 h-4 text-white animate-spin" />
                    </div>
                  )}
                </div>
                <span className="text-xs sm:text-[13px] font-semibold text-white truncate px-2.5">
                  {station.name}
                </span>
              </button>
            );
          })}
        </section>
      )}

      {/* Home-Style Section Shelf: Curated Radio Stations */}
      {showStationsShelf && (
        <section className="auris-section-in space-y-3" style={{ animationDelay: '120ms' }}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-white">
              Curated Radio Stations
            </h2>
            <span className="text-xs text-zinc-400">Genre-seeded streams</span>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
            {RADIO_STATIONS.map((station) => {
              const busy = loadingStationId === station.id;
              return (
                <button
                  key={`shelf-${station.id}`}
                  type="button"
                  disabled={busy}
                  onClick={() => handleStartStation(station)}
                  className="group w-[138px] sm:w-[158px] md:w-[170px] shrink-0 text-left active:scale-[0.98] transition-transform"
                >
                  <div className="relative aspect-square rounded-lg overflow-hidden bg-zinc-900 mb-2 shadow-sm">
                    <ArtworkImage
                      src={station.cover}
                      alt={station.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <span
                      className="absolute top-2 left-2 w-5 h-5 rounded-full flex items-center justify-center shadow"
                      style={{ backgroundColor: station.accent }}
                    >
                      {busy ? (
                        <Loader2 className="w-3 h-3 text-black animate-spin" />
                      ) : (
                        <Radio className="w-3 h-3 text-black" />
                      )}
                    </span>
                    <span className="absolute bottom-2 left-2 right-2 text-[11px] font-semibold text-white truncate">
                      {station.genre}
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold truncate text-white leading-snug">
                    {station.name}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                    {station.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Home-Style Section Shelf: Mood Radio */}
      {showMoodsShelf && (
        <section className="auris-section-in space-y-3" style={{ animationDelay: '160ms' }}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-white">
              Made For Your Mood
            </h2>
            <span className="text-xs text-zinc-400">Live mixes</span>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
            {MOOD_RADIOS.map((mood) => {
              const busy = loadingStationId === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleStartStation(mood)}
                  className="group w-[138px] sm:w-[158px] md:w-[170px] shrink-0 text-left active:scale-[0.98] transition-transform"
                >
                  <div
                    className={`relative aspect-square rounded-lg overflow-hidden bg-gradient-to-br ${mood.gradient} mb-2 shadow-sm flex items-center justify-center`}
                  >
                    {busy ? (
                      <Loader2 className="w-8 h-8 text-white animate-spin" />
                    ) : (
                      <Radio className="w-10 h-10 text-white/90 transition-transform duration-300 group-hover:scale-110" />
                    )}
                    <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center">
                      <Play className="w-2.5 h-2.5 text-white fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold truncate text-white leading-snug">
                    {mood.name}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                    {mood.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Station Lineup OR Personal Flow Track List */}
      {lineupTracks.length > 0 && lineupHeading && (
        <section className="auris-section-in space-y-3" style={{ animationDelay: '200ms' }}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-white truncate">
              {lineupHeading}
            </h2>
            <span className="text-xs font-mono-tabular text-zinc-400 shrink-0">
              {lineupTracks.length} tracks
            </span>
          </div>
          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#131316] p-1.5">
            {lineupTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                trackList={lineupTracks}
                sourceLabel={
                  activeTab === 'flow' ? 'Aykloo Flow' : `Radio · ${activeStationName}`
                }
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
