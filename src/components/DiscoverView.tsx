import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Compass,
  Download,
  Flame,
  Flower2,
  Headphones,
  Leaf,
  Loader2,
  Moon,
  Music2,
  Play,
  Plus,
  RefreshCw,
  Shuffle,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import {
  useWeatherTheme,
  type Season,
  type WeatherCondition,
} from '../context/WeatherThemeContext';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { TrackRow } from './TrackRow';

const GENRES = [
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

interface MoodPreset {
  id: string;
  label: string;
  subtitle: string;
  query: string;
  gradient: string;
  icon: typeof Sun;
}

const MOOD_PRESETS: MoodPreset[] = [
  {
    id: 'late-night',
    label: 'Late Night Drive',
    subtitle: 'Moody synth & slow bass',
    query: 'late night drive synth chill',
    gradient: 'linear-gradient(135deg, rgba(79,70,229,0.55) 0%, rgba(15,23,42,0.92) 100%)',
    icon: Moon,
  },
  {
    id: 'rainy-acoustic',
    label: 'Rainy Acoustic',
    subtitle: 'Soft guitars & calm vocals',
    query: 'rainy acoustic chill english hindi',
    gradient: 'linear-gradient(135deg, rgba(14,116,144,0.56) 0%, rgba(9,9,11,0.92) 100%)',
    icon: CloudRain,
  },
  {
    id: 'workout',
    label: 'High Energy',
    subtitle: 'Bass-heavy tempo lift',
    query: 'workout hype hip hop edm',
    gradient: 'linear-gradient(135deg, rgba(225,29,72,0.52) 0%, rgba(24,24,27,0.94) 100%)',
    icon: Flame,
  },
  {
    id: 'lofi-focus',
    label: 'Lo-Fi Focus',
    subtitle: 'Warm beats for deep work',
    query: 'lofi study chill beats',
    gradient: 'linear-gradient(135deg, rgba(180,83,9,0.5) 0%, rgba(15,15,19,0.94) 100%)',
    icon: Headphones,
  },
  {
    id: 'punjabi',
    label: 'Punjabi Pulse',
    subtitle: 'Fresh bangers & hooks',
    query: 'latest punjabi hits',
    gradient: 'linear-gradient(135deg, rgba(16,185,129,0.48) 0%, rgba(12,12,15,0.94) 100%)',
    icon: Music2,
  },
  {
    id: 'bollywood',
    label: 'Bollywood Gold',
    subtitle: 'Timeless romantic melodies',
    query: 'arijit singh romantic hits',
    gradient: 'linear-gradient(135deg, rgba(217,70,239,0.46) 0%, rgba(15,15,20,0.94) 100%)',
    icon: Sparkles,
  },
  {
    id: 'summer-vibes',
    label: 'Coastal Pop',
    subtitle: 'Bright sunny anthems',
    query: 'tropical summer pop hits',
    gradient: 'linear-gradient(135deg, rgba(234,179,8,0.48) 0%, rgba(24,24,27,0.94) 100%)',
    icon: Sun,
  },
  {
    id: 'ambient',
    label: 'Deep Ambient',
    subtitle: 'Spacey instrumental calm',
    query: 'ambient piano atmospheric',
    gradient: 'linear-gradient(135deg, rgba(100,116,139,0.52) 0%, rgba(9,9,11,0.94) 100%)',
    icon: Compass,
  },
];

interface AtmospherePlaylistSpec {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  query: string;
  gradient: string;
  icon: typeof Sun;
}

function getWeatherPlaylistSpec(condition: WeatherCondition, isDay: boolean): AtmospherePlaylistSpec {
  if (condition === 'rain') {
    return {
      id: 'weather',
      tag: 'Weather Match',
      title: 'Rainy Day Soundtrack',
      subtitle: 'Acoustic calm and mellow grooves matched to the rain',
      query: 'rainy day chill acoustic lofi',
      gradient: 'linear-gradient(145deg, rgba(14,116,144,0.68) 0%, rgba(12,20,30,0.95) 100%)',
      icon: CloudRain,
    };
  }
  if (condition === 'storm') {
    return {
      id: 'weather',
      tag: 'Weather Match',
      title: 'Stormy Atmosphere',
      subtitle: 'Moody electronic and deep nocturnal vocals',
      query: 'dark moody electronic synth',
      gradient: 'linear-gradient(145deg, rgba(76,29,149,0.68) 0%, rgba(15,15,24,0.96) 100%)',
      icon: CloudLightning,
    };
  }
  if (condition === 'snow') {
    return {
      id: 'weather',
      tag: 'Weather Match',
      title: 'Snowfall Sessions',
      subtitle: 'Soft piano, indie warmth, and quiet winter acoustics',
      query: 'soft winter piano indie chill',
      gradient: 'linear-gradient(145deg, rgba(56,189,248,0.45) 0%, rgba(17,24,39,0.96) 100%)',
      icon: Snowflake,
    };
  }
  if (condition === 'fog') {
    return {
      id: 'weather',
      tag: 'Weather Match',
      title: 'Misty Morning Drift',
      subtitle: 'Dreamy ambient layers for hazy skies',
      query: 'dreamy ambient indie mist',
      gradient: 'linear-gradient(145deg, rgba(100,116,139,0.58) 0%, rgba(17,20,26,0.96) 100%)',
      icon: CloudFog,
    };
  }
  if (condition === 'cloudy') {
    return {
      id: 'weather',
      tag: 'Weather Match',
      title: 'Overcast Chill',
      subtitle: 'Easygoing alternative and smooth R&B for cloudy hours',
      query: 'indie chill rnb smooth',
      gradient: 'linear-gradient(145deg, rgba(71,85,105,0.62) 0%, rgba(16,18,22,0.96) 100%)',
      icon: Cloud,
    };
  }
  return {
    id: 'weather',
    tag: 'Weather Match',
    title: isDay ? 'Clear Sky Rotation' : 'Starlit Night Drive',
    subtitle: isDay
      ? 'Bright feel-good cuts tuned to clear skies'
      : 'Velvet R&B and smooth synth for open night air',
    query: isDay ? 'sunny feel good pop indie' : 'starlit night rnb chill',
    gradient: isDay
      ? 'linear-gradient(145deg, rgba(245,158,11,0.56) 0%, rgba(28,19,12,0.95) 100%)'
      : 'linear-gradient(145deg, rgba(67,56,202,0.58) 0%, rgba(12,13,26,0.96) 100%)',
    icon: isDay ? Sun : Moon,
  };
}

function getSeasonPlaylistSpec(season: Season, isDay: boolean): AtmospherePlaylistSpec {
  if (season === 'spring') {
    return {
      id: 'season',
      tag: 'Spring Season',
      title: 'Spring Bloom Rotation',
      subtitle: 'Fresh feel-good pop and airy indie hooks',
      query: 'feel good spring indie pop',
      gradient: 'linear-gradient(145deg, rgba(16,185,129,0.52) 0%, rgba(15,23,20,0.95) 100%)',
      icon: Flower2,
    };
  }
  if (season === 'summer') {
    return {
      id: 'season',
      tag: 'Summer Season',
      title: isDay ? 'Sunlit Summer Waves' : 'Warm Summer Nights',
      subtitle: 'Breezy rhythms and vibrant upbeat tracks',
      query: 'summer breeze upbeat pop',
      gradient: 'linear-gradient(145deg, rgba(249,115,22,0.54) 0%, rgba(28,16,12,0.96) 100%)',
      icon: Sun,
    };
  }
  if (season === 'autumn') {
    return {
      id: 'season',
      tag: 'Autumn Season',
      title: 'Autumn Acoustic Glow',
      subtitle: 'Golden-hour indie folk and mellow warmth',
      query: 'autumn acoustic folk chill',
      gradient: 'linear-gradient(145deg, rgba(180,83,9,0.58) 0%, rgba(24,15,10,0.96) 100%)',
      icon: Leaf,
    };
  }
  return {
    id: 'season',
    tag: 'Winter Season',
    title: isDay ? 'Crisp Winter Mix' : 'Winter Night Vibes',
    subtitle: 'Cozy acoustics and warm melodies for the season',
    query: isDay ? 'cozy winter indie acoustic' : 'winter night chill rnb',
    gradient: 'linear-gradient(145deg, rgba(59,130,246,0.5) 0%, rgba(13,18,30,0.96) 100%)',
    icon: Snowflake,
  };
}

function getTimeOfDayPlaylistSpec(hour: number): AtmospherePlaylistSpec {
  if (hour >= 5 && hour < 12) {
    return {
      id: 'moment',
      tag: 'Morning Pulse',
      title: 'Easy Morning Rise',
      subtitle: 'Gentle acoustic energy to kick off the day',
      query: 'morning coffee acoustic chill pop',
      gradient: 'linear-gradient(145deg, rgba(251,146,60,0.5) 0%, rgba(28,18,14,0.95) 100%)',
      icon: Sunrise,
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      id: 'moment',
      tag: 'Afternoon Flow',
      title: 'Daylight Momentum',
      subtitle: 'Clean groove and upbeat focus for midday hours',
      query: 'upbeat afternoon indie pop groove',
      gradient: 'linear-gradient(145deg, rgba(20,184,166,0.52) 0%, rgba(10,22,22,0.95) 100%)',
      icon: Sun,
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      id: 'moment',
      tag: 'Golden Hour',
      title: 'Sunset Frequencies',
      subtitle: 'Warm soul, dreamy pop, and slow twilight chords',
      query: 'golden hour sunset indie soul',
      gradient: 'linear-gradient(145deg, rgba(244,63,94,0.52) 0%, rgba(26,12,18,0.96) 100%)',
      icon: Sunset,
    };
  }
  return {
    id: 'moment',
    tag: 'After Hours',
    title: 'Late Night Calm',
    subtitle: 'Lo-fi textures and velvet vocals past midnight',
    query: 'late night chill lofi vocals',
    gradient: 'linear-gradient(145deg, rgba(99,102,241,0.52) 0%, rgba(11,12,24,0.96) 100%)',
    icon: Moon,
  };
}

function getWeatherIcon(condition: WeatherCondition) {
  switch (condition) {
    case 'rain':
      return CloudRain;
    case 'storm':
      return CloudLightning;
    case 'snow':
      return Snowflake;
    case 'fog':
      return CloudFog;
    case 'cloudy':
      return Cloud;
    default:
      return Sun;
  }
}

function getSeasonIcon(season: Season) {
  switch (season) {
    case 'spring':
      return Flower2;
    case 'summer':
      return Sun;
    case 'autumn':
      return Leaf;
    default:
      return Snowflake;
  }
}

function shuffleList<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface DiscoverViewProps {
  tracks: Track[];
  selectedGenre: string;
  onSelectGenre: (genre: string) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onOpenAlbum?: (albumId: string, seedTrack?: Track) => void;
  onNotify: (msg: string) => void;
  onRequireAuth: () => void;
}

export function DiscoverView({
  tracks,
  selectedGenre,
  onSelectGenre,
  loading,
  error,
  onRetry,
  onOpenAddToPlaylist,
  onOpenAlbum,
  onNotify,
  onRequireAuth,
}: DiscoverViewProps) {
  const {
    currentTrack,
    playHistory,
    offlineTracks,
    playTrack,
    downloadTrack,
    downloadingIds,
  } = useAudioPlayer();
  const { favorites } = useCloudLibrary();
  const { weather, activeCondition, activeSeason, isDay } = useWeatherTheme();

  // Auto-shuffle seed generated fresh on every page reload + manual reshuffle trigger
  const [shuffleSeed, setShuffleSeed] = useState<number>(() => Math.random());

  // Keep current hour synced gently every minute for the time-of-day playlist card
  const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Live "Harleys In Hawaii" song card
  const [harleyTrack, setHarleyTrack] = useState<Track | null>(null);
  const [harleyLoading, setHarleyLoading] = useState<boolean>(true);

  // Live weather, season & time-of-day playlists
  const [playlistTracks, setPlaylistTracks] = useState<Record<string, Track[]>>({});
  const [playlistsLoading, setPlaylistsLoading] = useState<boolean>(true);
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(null);

  // In-place Mood filter state (replaces catalog shelves in place when active)
  const [activeMood, setActiveMood] = useState<MoodPreset | null>(null);
  const [moodTracks, setMoodTracks] = useState<Track[]>([]);
  const [moodLoading, setMoodLoading] = useState<boolean>(false);

  const atmospherePlaylists = useMemo<AtmospherePlaylistSpec[]>(
    () => [
      getWeatherPlaylistSpec(activeCondition, isDay),
      getSeasonPlaylistSpec(activeSeason, isDay),
      getTimeOfDayPlaylistSpec(currentHour),
    ],
    [activeCondition, activeSeason, isDay, currentHour]
  );

  const reshuffleExplore = useCallback(() => {
    setShuffleSeed(Math.random());
    setPlaylistTracks((prev) => {
      const next: Record<string, Track[]> = {};
      for (const [key, list] of Object.entries(prev)) {
        next[key] = shuffleList(list);
      }
      return next;
    });
    setMoodTracks((prev) => shuffleList(prev));
    onNotify('Shuffled Explore tracks');
  }, [onNotify]);

  // Fetch the real playable "Harleys In Hawaii" track
  useEffect(() => {
    let cancelled = false;
    setHarleyLoading(true);

    fetch('/api/tracks/search?q=Harleys%20In%20Hawaii')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tracks?: Track[] } | null) => {
        if (cancelled) return;
        const list = Array.isArray(data?.tracks) ? data.tracks : [];
        const exactMatch =
          list.find((t) => {
            const title = t.title.toLowerCase();
            return title.includes('harley') && title.includes('hawaii');
          }) ||
          list.find((t) => t.title.toLowerCase().includes('harley')) ||
          list[0] ||
          null;
        setHarleyTrack(exactMatch);
      })
      .catch(() => {
        // fail gracefully if offline
      })
      .finally(() => {
        if (!cancelled) setHarleyLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch all 3 live Weather / Season / Time-of-Day playlists in parallel
  useEffect(() => {
    let cancelled = false;
    setPlaylistsLoading(true);

    Promise.all(
      atmospherePlaylists.map(async (spec) => {
        try {
          const res = await fetch(`/api/tracks/search?q=${encodeURIComponent(spec.query)}`);
          if (!res.ok) return [spec.id, [] as Track[]] as const;
          const data = (await res.json()) as { tracks?: Track[] };
          const list = Array.isArray(data?.tracks) ? data.tracks : [];
          return [spec.id, shuffleList(list).slice(0, 14)] as const;
        } catch {
          return [spec.id, [] as Track[]] as const;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, Track[]> = {};
      for (const [id, list] of entries) {
        next[id] = list;
      }
      setPlaylistTracks(next);
      setPlaylistsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [atmospherePlaylists]);

  // Fetch real playable tracks when a Mood filter is tapped — replaces shelves in place
  useEffect(() => {
    if (!activeMood) {
      setMoodTracks([]);
      setMoodLoading(false);
      return;
    }
    let cancelled = false;
    setMoodLoading(true);

    fetch(`/api/tracks/search?q=${encodeURIComponent(activeMood.query)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tracks?: Track[] } | null) => {
        if (cancelled) return;
        const list = Array.isArray(data?.tracks) ? data.tracks : [];
        setMoodTracks(shuffleList(list));
      })
      .catch(() => {
        if (!cancelled) setMoodTracks([]);
      })
      .finally(() => {
        if (!cancelled) setMoodLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeMood]);

  // When a Mood is active, filter Explore shelves in place using moodTracks
  const sourceTracks = activeMood ? moodTracks : tracks;
  const shelvesLoading = activeMood ? moodLoading : loading;

  const shuffledTracks = useMemo(() => {
    if (sourceTracks.length <= 1) return sourceTracks;
    void shuffleSeed;
    return shuffleList(sourceTracks);
  }, [sourceTracks, shuffleSeed]);

  const activeFilterLabel = activeMood
    ? activeMood.label
    : selectedGenre === 'All'
      ? 'Shuffled Worldwide'
      : selectedGenre;

  const quickPicks = shuffledTracks.slice(0, 6);
  const featuredShelf = shuffledTracks.slice(0, 12);

  // Combine user's real listening history, favorites, and offline downloads (deduplicated)
  const personalPicks = useMemo(() => {
    const seen = new Set<string>();
    const combined: Track[] = [];
    for (const t of playHistory) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        combined.push(t);
      }
    }
    for (const t of favorites) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        combined.push(t);
      }
    }
    for (const rec of offlineTracks) {
      if (seen.has(rec.id)) continue;
      seen.add(rec.id);
      const isLocal = rec.id.startsWith('local_');
      combined.push({
        id: rec.id,
        title: rec.title,
        artist: rec.artist,
        genre: rec.genre,
        duration: rec.duration,
        artworkUrl: rec.artworkUrl,
        artworkLargeUrl: rec.artworkUrl,
        streamUrl: isLocal ? '' : `/api/tracks/${encodeURIComponent(rec.id)}/stream`,
        downloadUrl: isLocal ? '' : `/api/tracks/${encodeURIComponent(rec.id)}/download`,
        audioSpec: rec.audioSpec || 'Offline',
        isLocalUpload: isLocal,
      });
    }
    return combined.slice(0, 10);
  }, [playHistory, favorites, offlineTracks]);

  // Dynamic genre shelves grouped from shuffled catalog (when browsing all genres/no mood)
  const genreSections = useMemo(() => {
    if (activeMood || selectedGenre !== 'All') return [];
    const map = new Map<string, Track[]>();
    for (const track of shuffledTracks) {
      const label = (track.genre || 'Trending').trim();
      const existing = map.get(label);
      if (existing) existing.push(track);
      else map.set(label, [track]);
    }
    return Array.from(map.entries())
      .filter(([, list]) => list.length >= 2)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 3);
  }, [shuffledTracks, activeMood, selectedGenre]);

  const handleGenreClick = (genre: string) => {
    if (activeMood) setActiveMood(null);
    onSelectGenre(genre);
  };

  const handleMoodClick = (mood: MoodPreset) => {
    setActiveMood((prev) => (prev?.id === mood.id ? null : mood));
  };

  const expandedPlaylistSpec = expandedPlaylistId
    ? atmospherePlaylists.find((p) => p.id === expandedPlaylistId) || null
    : null;
  const expandedPlaylistTracks = expandedPlaylistId
    ? playlistTracks[expandedPlaylistId] || []
    : [];

  const isHarleyPlaying = Boolean(harleyTrack && currentTrack?.id === harleyTrack.id);
  const WeatherIcon = getWeatherIcon(activeCondition);
  const SeasonIcon = getSeasonIcon(activeSeason);
  const seasonLabel = activeSeason.charAt(0).toUpperCase() + activeSeason.slice(1);
  const conditionLabel = activeCondition.charAt(0).toUpperCase() + activeCondition.slice(1);

  return (
    <div className="space-y-8">
      {/* Compact Weather & Season-Aware Explore Header */}
      <section className="auris-section-in relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#101014] px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 10% 0%, rgba(var(--weather-tint-rgb), 0.28) 0%, transparent 58%), radial-gradient(ellipse at 92% 100%, rgba(var(--auris-accent-rgb), 0.22) 0%, transparent 55%)',
          }}
        />

        <div className="relative z-10 space-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5 text-xs text-zinc-200 font-medium flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <SeasonIcon className="w-3.5 h-3.5" style={{ color: 'var(--auris-accent)' }} />
              <span>{seasonLabel}</span>
            </span>
            <span className="text-zinc-600">·</span>
            <span className="inline-flex items-center gap-1.5">
              <WeatherIcon className="w-3.5 h-3.5 text-zinc-200" />
              <span>
                {conditionLabel}
                {weather?.temperatureC !== null && weather?.temperatureC !== undefined
                  ? ` ${weather.temperatureC}°C`
                  : ''}
              </span>
            </span>
            {weather?.city && (
              <>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-400">{weather.city}</span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Explore
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Weather and season-matched playlists, large discovery cards, and auto-shuffled picks.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={reshuffleExplore}
            aria-label="Shuffle Explore tracks"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/[0.12] text-xs font-semibold text-white transition-all active:scale-95 whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" style={{ color: 'var(--auris-accent)' }} />
            <span>Shuffle</span>
          </button>
          {shuffledTracks.length > 0 && (
            <button
              type="button"
              onClick={() =>
                playTrack(
                  shuffledTracks[0],
                  shuffledTracks,
                  `Explore · ${activeFilterLabel}`
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg transition-transform active:scale-95 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: 'var(--auris-accent)',
                color: 'var(--auris-accent-contrast)',
              }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Mix</span>
            </button>
          )}
        </div>
      </section>

      {/* Standout Large Visual Cards: Weather, Season & Time-of-Day Matched Playlists */}
      <section className="auris-section-in space-y-3.5" style={{ animationDelay: '30ms' }}>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Matched to Right Now
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Live playlists synced to your weather, real-time season, and hour of day.
            </p>
          </div>
          <button
            type="button"
            onClick={reshuffleExplore}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" style={{ color: 'var(--auris-accent)' }} />
            <span>Mix again</span>
          </button>
        </div>

        {playlistsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="h-[250px] sm:h-[272px] rounded-3xl bg-[#16161A] border border-white/[0.06] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {atmospherePlaylists.map((spec) => {
              const Icon = spec.icon;
              const list = playlistTracks[spec.id] || [];
              const mosaic = list.slice(0, 4);
              const isExpanded = expandedPlaylistId === spec.id;

              return (
                <article
                  key={spec.id}
                  onClick={() =>
                    setExpandedPlaylistId((prev) => (prev === spec.id ? null : spec.id))
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedPlaylistId((prev) => (prev === spec.id ? null : spec.id));
                    }
                  }}
                  className={`group relative overflow-hidden rounded-3xl border min-h-[248px] sm:min-h-[276px] p-5 flex flex-col justify-between cursor-pointer transition-all duration-300 active:scale-[0.99] ${
                    isExpanded
                      ? 'border-white/40 ring-1 ring-white/25'
                      : 'border-white/[0.1] hover:border-white/25'
                  }`}
                  style={{ background: spec.gradient }}
                >
                  {/* Crisp 2x2 artwork mosaic behind clean bottom scrim */}
                  {mosaic.length > 0 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 grid grid-cols-2 grid-rows-2 opacity-85 transition-transform duration-500 group-hover:scale-105"
                    >
                      {[0, 1, 2, 3].map((slot) => {
                        const art = mosaic[slot] || mosaic[0];
                        return (
                          <div key={slot} className="w-full h-full overflow-hidden">
                            <ArtworkImage
                              src={art.artworkLargeUrl || art.artworkUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(10,10,14,0.36) 0%, rgba(10,10,14,0.12) 34%, rgba(10,10,14,0.62) 66%, rgba(8,8,12,0.95) 100%)',
                    }}
                  />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/90">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{spec.tag}</span>
                    </span>
                    <span className="text-[11px] font-mono-tabular text-white/75">
                      {list.length} tracks
                    </span>
                  </div>

                  <div className="relative z-10 flex items-end justify-between gap-3 pt-10">
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                        {spec.title}
                      </h3>
                      <p className="text-xs text-white/75 line-clamp-2 leading-relaxed">
                        {spec.subtitle}
                      </p>
                      <div className="text-[11px] font-medium text-white/60 pt-1">
                        {isExpanded ? 'Hide tracklist' : 'Tap card to preview tracks'}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={list.length === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (list.length > 0) {
                          playTrack(list[0], list, spec.title);
                        }
                      }}
                      aria-label={`Play ${spec.title}`}
                      className="w-12 h-12 rounded-full shrink-0 flex items-center justify-center shadow-xl transition-transform hover:scale-105 active:scale-95 disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--auris-accent)',
                        color: 'var(--auris-accent-contrast)',
                      }}
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Inline Expanded Tracklist for the selected Weather/Season/Time-of-Day Playlist */}
        {expandedPlaylistSpec && (
          <div className="rounded-2xl border border-white/[0.1] bg-[#121216] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="min-w-0">
                <div className="font-display text-base font-bold text-white truncate">
                  {expandedPlaylistSpec.title}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {expandedPlaylistTracks.length} live tracks matched right now
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {expandedPlaylistTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      playTrack(
                        expandedPlaylistTracks[0],
                        expandedPlaylistTracks,
                        expandedPlaylistSpec.title
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--auris-accent)',
                      color: 'var(--auris-accent-contrast)',
                    }}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play all</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExpandedPlaylistId(null)}
                  aria-label="Close playlist preview"
                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {expandedPlaylistTracks.length === 0 ? (
              <div className="py-5 text-center text-xs text-zinc-400">
                No tracks available for this playlist right now.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {expandedPlaylistTracks.slice(0, 8).map((track, idx) => (
                  <TrackRow
                    key={`atmo-${expandedPlaylistSpec.id}-${track.id}`}
                    track={track}
                    index={idx}
                    trackList={expandedPlaylistTracks}
                    sourceLabel={expandedPlaylistSpec.title}
                    onOpenAddToPlaylist={onOpenAddToPlaylist}
                    onOpenAlbum={onOpenAlbum}
                    onNotify={onNotify}
                    onRequireAuth={onRequireAuth}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Large Visual Harleys In Hawaii Song Card */}
      {(harleyLoading || harleyTrack) && (
        <section
          aria-label="Harleys In Hawaii song card"
          className="auris-section-in space-y-2.5"
          style={{ animationDelay: '55ms' }}
        >
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Harleys In Hawaii
          </h2>

          {harleyLoading && !harleyTrack ? (
            <div className="h-[132px] rounded-3xl bg-[#17171A] border border-white/[0.06] animate-pulse" />
          ) : harleyTrack ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() =>
                playTrack(
                  harleyTrack,
                  [harleyTrack, ...shuffledTracks.filter((t) => t.id !== harleyTrack.id)],
                  'Explore · Harleys In Hawaii'
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  playTrack(
                    harleyTrack,
                    [harleyTrack, ...shuffledTracks.filter((t) => t.id !== harleyTrack.id)],
                    'Explore · Harleys In Hawaii'
                  );
                }
              }}
              className="group relative overflow-hidden rounded-3xl border border-white/[0.1] bg-[#141418] hover:bg-[#1B1B22] p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer transition-all active:scale-[0.99]"
            >
              <div className="relative z-10 flex items-center gap-4 sm:gap-5 min-w-0 flex-1">
                <div className="relative w-[88px] h-[88px] sm:w-[104px] sm:h-[104px] rounded-2xl overflow-hidden shrink-0 bg-zinc-900 shadow-xl ring-1 ring-white/10">
                  <ArtworkImage
                    src={harleyTrack.artworkLargeUrl || harleyTrack.artworkUrl}
                    alt={harleyTrack.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute inset-0 bg-black/20 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                    <span
                      className="w-10 h-10 rounded-full flex items-center justify-center shadow-lg"
                      style={{
                        backgroundColor: isHarleyPlaying
                          ? 'var(--auris-accent)'
                          : 'rgba(255,255,255,0.92)',
                        color: isHarleyPlaying ? 'var(--auris-accent-contrast)' : '#09090B',
                      }}
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div
                    className="font-display text-lg sm:text-2xl font-bold truncate leading-tight"
                    style={isHarleyPlaying ? { color: 'var(--auris-accent)' } : undefined}
                  >
                    {harleyTrack.title}
                  </div>
                  <div className="text-sm text-zinc-300 truncate">
                    {harleyTrack.artist}
                  </div>
                  <div className="text-xs text-zinc-500 font-mono-tabular truncate pt-0.5">
                    {harleyTrack.duration > 0 ? formatDuration(harleyTrack.duration) : 'Single'}
                    {harleyTrack.albumName ? ` · ${harleyTrack.albumName}` : ''}
                  </div>
                </div>
              </div>

              <div
                className="relative z-10 flex items-center gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onOpenAddToPlaylist(harleyTrack)}
                  aria-label={`Add ${harleyTrack.title} to playlist`}
                  title="Add to playlist"
                  className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={downloadingIds.has(harleyTrack.id)}
                  onClick={async () => {
                    onNotify(`Downloading "${harleyTrack.title}"...`);
                    const ok = await downloadTrack(harleyTrack, true);
                    onNotify(ok ? `Downloaded "${harleyTrack.title}"` : 'Download failed');
                  }}
                  aria-label={`Download ${harleyTrack.title}`}
                  title="Download"
                  className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {downloadingIds.has(harleyTrack.id) ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          ) : null}
        </section>
      )}

      {/* In-Place Genre & Mood Filters */}
      <section className="auris-section-in space-y-4" style={{ animationDelay: '75ms' }}>
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Filter by Genre &amp; Mood
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Tap any genre or mood to filter every Explore shelf below in place.
            </p>
          </div>
          {(activeMood || selectedGenre !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setActiveMood(null);
                if (selectedGenre !== 'All') onSelectGenre('All');
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-300 hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Genre Pills */}
        <div
          aria-label="Genre filters"
          className="flex items-center gap-2 overflow-x-auto pb-0.5"
        >
          {GENRES.map((genre) => {
            const active = !activeMood && selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                onClick={() => handleGenreClick(genre)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer ${
                  active
                    ? 'bg-white text-black shadow-xs'
                    : 'bg-[#1A1A1D] border border-white/[0.05] text-zinc-200 hover:bg-[#252529]'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>

        {/* Large Visual Mood Filter Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {MOOD_PRESETS.map((mood) => {
            const Icon = mood.icon;
            const selected = activeMood?.id === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                onClick={() => handleMoodClick(mood)}
                className={`group relative overflow-hidden rounded-2xl p-4 sm:p-5 text-left border transition-all active:scale-[0.98] cursor-pointer min-h-[104px] flex flex-col justify-between ${
                  selected
                    ? 'border-white/55 ring-1 ring-white/35'
                    : 'border-white/[0.08] hover:border-white/25'
                }`}
                style={{ background: mood.gradient }}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon className="w-5 h-5 text-white/95" />
                  {selected && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white">
                      Active
                    </span>
                  )}
                </div>
                <div className="pt-3">
                  <div className="font-display text-sm sm:text-base font-bold text-white leading-tight truncate">
                    {mood.label}
                  </div>
                  <div className="text-[11px] text-white/70 truncate mt-0.5">
                    {mood.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Error State (only for base catalog when no mood filter overrides) */}
      {!activeMood && error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-rose-300">
              Could not reach the online catalog
            </h3>
            <p className="text-xs text-rose-300/80 mt-0.5">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium hover:bg-rose-500 transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Active Filter Status & Loading Skeleton */}
      {shelvesLoading && (
        <div className="space-y-5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>
              Filtering Explore for <strong className="text-white">{activeFilterLabel}</strong>...
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-[68px] rounded-xl bg-[#1C1C1F] animate-pulse" />
            ))}
          </div>
          <div className="flex gap-4 overflow-hidden">
            {[0, 1, 2, 3].map((n) => (
              <div key={n} className="w-[210px] sm:w-[238px] shrink-0 space-y-2.5 animate-pulse">
                <div className="aspect-square rounded-2xl bg-[#1C1C1F]" />
                <div className="h-3.5 w-3/4 rounded bg-[#1C1C1F]" />
                <div className="h-2.5 w-1/2 rounded bg-[#1C1C1F]" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State when an active mood returns no tracks */}
      {!shelvesLoading && activeMood && shuffledTracks.length === 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#131316] p-8 text-center space-y-3">
          <div className="text-sm font-semibold text-white">
            No tracks loaded for {activeMood.label} right now.
          </div>
          <button
            type="button"
            onClick={() => setActiveMood(null)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear mood filter</span>
          </button>
        </div>
      )}

      {/* Quick Picks Grid (filtered in place) */}
      {!shelvesLoading && quickPicks.length > 0 && (
        <section
          aria-label="Quick picks"
          className="auris-section-in space-y-3"
          style={{ animationDelay: '95ms' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Quick Picks
            </h2>
            <span className="text-xs text-zinc-400">{activeFilterLabel}</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
            {quickPicks.map((track) => (
              <button
                key={`qp-${track.id}`}
                type="button"
                onClick={() =>
                  playTrack(track, shuffledTracks, `Explore · ${activeFilterLabel}`)
                }
                className="group flex items-center h-[64px] sm:h-[72px] rounded-xl overflow-hidden bg-[#17171B] hover:bg-[#222228] border border-white/[0.05] text-left transition-all active:scale-[0.98] cursor-pointer"
              >
                <div className="w-[64px] sm:w-[72px] h-full shrink-0 bg-zinc-900 overflow-hidden">
                  <ArtworkImage
                    src={track.artworkUrl}
                    alt={track.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="min-w-0 px-3">
                  <div className="text-xs sm:text-sm font-semibold text-white truncate">
                    {track.title}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                    {track.artist}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Large Visual Discovery Cards: Featured Rotation (filtered in place) */}
      {!shelvesLoading && featuredShelf.length > 0 && (
        <section className="auris-section-in space-y-3.5" style={{ animationDelay: '120ms' }}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
                {activeMood ? `${activeMood.label} Rotation` : 'Featured Rotation'}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {activeFilterLabel} · Auto-shuffled
              </p>
            </div>
            <button
              type="button"
              onClick={reshuffleExplore}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" style={{ color: 'var(--auris-accent)' }} />
              <span>Shuffle</span>
            </button>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2 -mx-3 px-3 sm:mx-0 sm:px-0">
            {featuredShelf.map((track) => (
              <button
                key={`feat-${track.id}`}
                type="button"
                onClick={() => playTrack(track, shuffledTracks, `Explore · ${activeFilterLabel}`)}
                className="group relative w-[204px] sm:w-[232px] md:w-[252px] shrink-0 text-left rounded-2xl overflow-hidden border border-white/[0.08] bg-[#141418] active:scale-[0.98] transition-all hover:border-white/20 cursor-pointer"
              >
                <div className="relative aspect-square w-full overflow-hidden bg-zinc-900">
                  <ArtworkImage
                    src={track.artworkLargeUrl || track.artworkUrl}
                    alt={track.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(0,0,0,0.05) 35%, rgba(10,10,14,0.92) 100%)',
                    }}
                  />
                  <span
                    className="absolute bottom-3 right-3 w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-transform group-hover:scale-105"
                    style={{
                      backgroundColor: 'var(--auris-accent)',
                      color: 'var(--auris-accent-contrast)',
                    }}
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </span>
                  <div className="absolute bottom-3 left-3.5 right-14 min-w-0">
                    <div className="font-display text-sm sm:text-base font-bold text-white truncate leading-snug">
                      {track.title}
                    </div>
                    <div className="text-[11px] text-zinc-300 truncate mt-0.5 tabular-nums">
                      {track.artist}
                      {track.duration > 0 ? ` · ${formatDuration(track.duration)}` : ''}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Personalized Listening Shelf: Recently Played, Favorites & Offline Saves */}
      {personalPicks.length > 0 && (
        <section className="auris-section-in space-y-3.5" style={{ animationDelay: '145ms' }}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Jump Back In
            </h2>
            <span className="text-xs text-zinc-400">History &amp; saved</span>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2 -mx-3 px-3 sm:mx-0 sm:px-0">
            {personalPicks.map((track) => (
              <button
                key={`personal-${track.id}`}
                type="button"
                onClick={() => playTrack(track, personalPicks, 'Explore · Jump Back In')}
                className="group w-[184px] sm:w-[210px] shrink-0 text-left active:scale-[0.98] transition-transform cursor-pointer"
              >
                <div className="relative aspect-square rounded-2xl overflow-hidden bg-zinc-900 mb-2.5 shadow-md ring-1 ring-white/[0.06]">
                  <ArtworkImage
                    src={track.artworkLargeUrl || track.artworkUrl}
                    alt={track.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/65 backdrop-blur-md flex items-center justify-center">
                    <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                  </span>
                </div>
                <div className="text-sm font-semibold truncate text-white leading-snug">
                  {track.title}
                </div>
                <div className="text-xs text-zinc-400 truncate mt-0.5">
                  {track.artist}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Dynamic Large Visual Genre Shelves */}
      {!shelvesLoading &&
        genreSections.map(([genreLabel, list], idx) => (
          <section
            key={genreLabel}
            className="auris-section-in space-y-3.5"
            style={{ animationDelay: `${165 + idx * 35}ms` }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
                {genreLabel} Picks
              </h2>
              <span className="text-xs font-mono-tabular text-zinc-400">
                {list.length} tracks
              </span>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-2 -mx-3 px-3 sm:mx-0 sm:px-0">
              {list.slice(0, 10).map((track) => (
                <button
                  key={`${genreLabel}-${track.id}`}
                  type="button"
                  onClick={() => playTrack(track, list, `Explore · ${genreLabel}`)}
                  className="group w-[184px] sm:w-[210px] shrink-0 text-left active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <div className="relative aspect-square rounded-2xl overflow-hidden bg-zinc-900 mb-2.5 shadow-md ring-1 ring-white/[0.06]">
                    <ArtworkImage
                      src={track.artworkLargeUrl || track.artworkUrl}
                      alt={track.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/65 backdrop-blur-md flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="text-sm font-semibold truncate text-white leading-snug">
                    {track.title}
                  </div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5">
                    {track.artist}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}

      {/* Full Shuffled Track Chart (filtered in place) */}
      {!shelvesLoading && shuffledTracks.length > 0 && (
        <section className="auris-section-in space-y-3" style={{ animationDelay: '210ms' }}>
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              {activeMood ? `${activeMood.label} Tracks` : 'Online Listening Chart'}
            </h2>
            <span className="text-xs font-mono-tabular text-zinc-400">
              {shuffledTracks.length} tracks
            </span>
          </div>
          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#131316] p-1.5">
            {shuffledTracks.map((track, idx) => (
              <TrackRow
                key={`${activeMood?.id || selectedGenre}-${track.id}`}
                track={track}
                index={idx}
                trackList={shuffledTracks}
                sourceLabel={`Explore · ${activeFilterLabel}`}
                onOpenAddToPlaylist={onOpenAddToPlaylist}
                onOpenAlbum={onOpenAlbum}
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
