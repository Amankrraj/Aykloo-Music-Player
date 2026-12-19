import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { buildPaletteFromHex, extractPaletteFromImage } from '../lib/colorExtractor';
import {
  getAllOfflineTracks,
  getOfflineTrack,
  removeOfflineTrack,
  saveTrackOffline,
  triggerFileDownload,
} from '../lib/offlineCache';
import { useCloudLibrary } from './CloudLibraryContext';
import type {
  CachedTrackRecord,
  DynamicPalette,
  RepeatMode,
  Track,
} from '../types/music';

export type EqPreset = 'Flat' | 'Warm Bass' | 'Studio Clarity' | 'Vocal Boost' | 'Late Night';
export type PlayerCardLayout = 'auto' | 'vertical' | 'horizontal';
export type QueueActionResult = 'added' | 'playing' | 'exists' | 'current';

const EQ_BANDS_HZ = [60, 250, 1000, 4000, 12000];
const EQ_PRESET_GAINS: Record<EqPreset, number[]> = {
  Flat: [0, 0, 0, 0, 0],
  'Warm Bass': [5.5, 2.5, -0.5, 0.5, 1.5],
  'Studio Clarity': [1.5, -1, 1.5, 3.5, 4],
  'Vocal Boost': [-2, -1, 4, 3.5, 1],
  'Late Night': [3, 1.5, 0.5, -1.5, -2.5],
};

interface AudioPlayerContextValue {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  playingFrom: string;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  eqPreset: EqPreset;
  setEqPreset: (preset: EqPreset) => void;
  singMode: boolean;
  toggleSingMode: () => void;
  automixEnabled: boolean;
  toggleAutomix: () => void;
  bannedTrackIds: Set<string>;
  banTrack: (trackId: string) => void;
  playHistory: Track[];
  audioError: string | null;
  isNowPlayingOpen: boolean;
  setIsNowPlayingOpen: (open: boolean) => void;
  playerCardLayout: PlayerCardLayout;
  setPlayerCardLayout: (layout: PlayerCardLayout) => void;
  isClassipodOpen: boolean;
  setIsClassipodOpen: (open: boolean) => void;
  palette: DynamicPalette;
  playTrack: (track: Track, list?: Track[], sourceLabel?: string) => Promise<void>;
  seedQueueIfEmpty: (tracks: Track[], sourceLabel?: string) => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrev: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  enqueueTrack: (track: Track) => QueueActionResult;
  playNextInQueue: (track: Track) => QueueActionResult;
  playTrackAtIndex: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (index: number) => void;
  clearUpcomingQueue: () => void;
  offlineTracks: CachedTrackRecord[];
  offlineTrackIds: Set<string>;
  downloadingIds: Set<string>;
  downloadTrack: (track: Track, saveToDevice?: boolean) => Promise<boolean>;
  deleteOfflineTrack: (trackId: string) => Promise<void>;
  importLocalFiles: (files: FileList) => Promise<number>;
}

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);

export function AudioPlayerProvider({ children }: { children: React.ReactNode }) {
  const { preferences } = useCloudLibrary();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const vocalNotchRef = useRef<BiquadFilterNode | null>(null);
  const playRequestIdRef = useRef<number>(0);

  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [playingFrom, setPlayingFrom] = useState<string>('Online Catalog');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(true);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [eqPreset, setEqPreset] = useState<EqPreset>('Flat');
  const [singMode, setSingMode] = useState(false);
  const [automixEnabled, setAutomixEnabled] = useState(true);
  const [bannedIdsList, setBannedIdsList] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('auris_flow_banned_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [playHistory, setPlayHistory] = useState<Track[]>([]);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [playerCardLayout, setPlayerCardLayoutState] = useState<PlayerCardLayout>(() => {
    try {
      const saved = localStorage.getItem('auris_player_layout_v1');
      if (saved === 'vertical' || saved === 'horizontal' || saved === 'auto') {
        return saved;
      }
    } catch {
      // ignore storage error
    }
    return 'auto';
  });
  const [isClassipodOpen, setIsClassipodOpen] = useState(false);

  const setPlayerCardLayout = useCallback((layout: PlayerCardLayout) => {
    setPlayerCardLayoutState(layout);
    try {
      localStorage.setItem('auris_player_layout_v1', layout);
    } catch {
      // ignore storage error
    }
  }, []);

  const [offlineTracks, setOfflineTracks] = useState<CachedTrackRecord[]>([]);
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());

  const [palette, setPalette] = useState<DynamicPalette>(() =>
    buildPaletteFromHex(preferences.pinnedAccentHex, preferences.themeMode)
  );

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const offlineTrackIds = React.useMemo(
    () => new Set(offlineTracks.map((t) => t.id)),
    [offlineTracks]
  );
  const bannedTrackIds = React.useMemo(() => new Set(bannedIdsList), [bannedIdsList]);

  const toggleAutomix = useCallback(() => setAutomixEnabled((v) => !v), []);

  const banTrack = useCallback((trackId: string) => {
    setBannedIdsList((prev) => {
      if (prev.includes(trackId)) return prev;
      const next = [...prev, trackId].slice(-200);
      try {
        localStorage.setItem('auris_flow_banned_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const refreshOfflineLibrary = useCallback(async () => {
    const records = await getAllOfflineTracks();
    setOfflineTracks(records);
  }, []);

  useEffect(() => {
    refreshOfflineLibrary();
  }, [refreshOfflineLibrary]);

  // Dynamic album-art color extraction ("Automatic Ink")
  useEffect(() => {
    let cancelled = false;

    async function updateThemePalette() {
      if (preferences.inkMode === 'pinned' || !currentTrack) {
        const next = buildPaletteFromHex(preferences.pinnedAccentHex, preferences.themeMode);
        if (!cancelled) setPalette(next);
        return;
      }

      const artUrl = currentTrack.artworkLargeUrl || currentTrack.artworkUrl;
      const extracted = await extractPaletteFromImage(artUrl, preferences.themeMode);
      if (!cancelled) setPalette(extracted);
    }

    updateThemePalette();
    return () => {
      cancelled = true;
    };
  }, [currentTrack, preferences.inkMode, preferences.pinnedAccentHex, preferences.themeMode]);

  // Sync dynamic CSS variables to :root
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--auris-accent', palette.accentHex);
    root.style.setProperty('--auris-accent-rgb', palette.accentRgb);
    root.style.setProperty('--auris-secondary-rgb', palette.secondaryRgb);
    root.style.setProperty('--auris-aura-core-rgb', palette.auraCoreRgb);
    root.style.setProperty('--auris-accent-contrast', palette.contrastText);
    root.style.setProperty('--auris-glow-primary', palette.glowPrimary);
    root.style.setProperty('--auris-glow-secondary', palette.glowSecondary);
  }, [palette]);

  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audioCtxRef.current) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(audio);
      const filters = EQ_BANDS_HZ.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === EQ_BANDS_HZ.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        filter.gain.value = EQ_PRESET_GAINS[eqPreset][idx] ?? 0;
        return filter;
      });
      const vocalNotch = ctx.createBiquadFilter();
      vocalNotch.type = 'peaking';
      vocalNotch.frequency.value = 1400;
      vocalNotch.Q.value = 0.85;
      vocalNotch.gain.value = singMode ? -14 : 0;

      let prev: AudioNode = source;
      for (const f of filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(vocalNotch);
      vocalNotch.connect(ctx.destination);

      audioCtxRef.current = ctx;
      eqFiltersRef.current = filters;
      vocalNotchRef.current = vocalNotch;
    } catch {
      // Fallback safely to native audio element output if Web Audio graph is restricted
    }
  }, [eqPreset, singMode]);

  useEffect(() => {
    const gains = EQ_PRESET_GAINS[eqPreset];
    eqFiltersRef.current.forEach((filter, idx) => {
      filter.gain.value = gains[idx] ?? 0;
    });
  }, [eqPreset]);

  useEffect(() => {
    if (vocalNotchRef.current) {
      vocalNotchRef.current.gain.value = singMode ? -14 : 0;
    }
  }, [singMode]);

  const toggleSingMode = useCallback(() => {
    ensureAudioGraph();
    setSingMode((prev) => !prev);
  }, [ensureAudioGraph]);

  const loadAndPlayAudio = useCallback(async (track: Track) => {
    const audio = audioRef.current;
    if (!audio) return;

    const requestId = ++playRequestIdRef.current;
    const isStale = () => playRequestIdRef.current !== requestId;

    ensureAudioGraph();
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }

    setAudioError(null);
    setIsBuffering(true);
    setCurrentTime(0);
    setDuration(track.duration || 0);

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    const attemptStream = async (streamUrl: string) => {
      audio.removeAttribute('crossorigin');
      audio.src = streamUrl;
      audio.load();
      audio.volume = automixEnabled ? Math.min(volume, 0.25) : volume;
      await audio.play();
    };

    try {
      const cached = await getOfflineTrack(track.id);
      if (isStale()) return;

      if (cached && cached.blob) {
        audio.removeAttribute('crossorigin');
        const blobUrl = URL.createObjectURL(cached.blob);
        objectUrlRef.current = blobUrl;
        audio.src = blobUrl;
        audio.load();
        audio.volume = automixEnabled ? Math.min(volume, 0.25) : volume;
        await audio.play();
      } else {
        if (!track.streamUrl) {
          throw new Error('Local audio data unavailable');
        }
        try {
          await attemptStream(track.streamUrl);
        } catch (firstErr) {
          if (isStale()) return;
          const errName = firstErr instanceof DOMException ? firstErr.name : '';
          if (errName === 'AbortError' || errName === 'NotAllowedError') {
            throw firstErr;
          }
          // Automatic retry once forcing fresh upstream media URL resolution
          const sep = track.streamUrl.includes('?') ? '&' : '?';
          await attemptStream(`${track.streamUrl}${sep}retry=1`);
        }
      }

      if (isStale()) return;
      setIsPlaying(true);
      setAudioError(null);
      setPlayHistory((prev) => [track, ...prev.filter((item) => item.id !== track.id)].slice(0, 40));

      if (automixEnabled && !isMuted) {
        const start = performance.now();
        const rampMs = 900;
        const step = (now: number) => {
          if (isStale()) return;
          const t = Math.min(1, (now - start) / rampMs);
          if (audioRef.current) {
            audioRef.current.volume = Math.min(volume, 0.25 + (volume - 0.25) * t);
          }
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
    } catch (err) {
      if (isStale()) return;
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'AbortError') return;
      setIsPlaying(false);
      setIsBuffering(false);
      if (errName === 'NotAllowedError') {
        setAudioError('Tap Play to start audio.');
      } else {
        setAudioError('Unable to stream this track right now. Try another song or download it.');
      }
    }
  }, [ensureAudioGraph, automixEnabled, volume, isMuted]);

  const playTrack = useCallback(
    async (track: Track, list?: Track[], sourceLabel?: string) => {
      if (sourceLabel) {
        setPlayingFrom(sourceLabel);
      } else if (track.isLocalUpload) {
        setPlayingFrom('Offline Library');
      } else {
        setPlayingFrom(track.genre || 'Online Catalog');
      }

      if (list && list.length > 0) {
        const idx = list.findIndex((item) => item.id === track.id);
        setQueue(list);
        setCurrentIndex(idx >= 0 ? idx : 0);
      } else {
        const existingIdx = queue.findIndex((item) => item.id === track.id);
        if (existingIdx >= 0) {
          setCurrentIndex(existingIdx);
        } else {
          const nextQueue = [...queue, track];
          setQueue(nextQueue);
          setCurrentIndex(nextQueue.length - 1);
        }
      }
      await loadAndPlayAudio(track);
    },
    [queue, loadAndPlayAudio]
  );

  const playNext = useCallback(() => {
    if (queue.length === 0) return;
    let nextIdx = currentIndex;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === currentIndex);
    } else if (currentIndex + 1 < queue.length) {
      nextIdx = currentIndex + 1;
    } else if (repeat === 'all') {
      nextIdx = 0;
    } else {
      setIsPlaying(false);
      return;
    }
    setCurrentIndex(nextIdx);
    loadAndPlayAudio(queue[nextIdx]);
  }, [queue, currentIndex, shuffle, repeat, loadAndPlayAudio]);

  const playPrev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queue.length === 0) return;
    const prevIdx = currentIndex > 0 ? currentIndex - 1 : queue.length - 1;
    setCurrentIndex(prevIdx);
    loadAndPlayAudio(queue[prevIdx]);
  }, [queue, currentIndex, loadAndPlayAudio]);

  const seedQueueIfEmpty = useCallback(
    (tracks: Track[], sourceLabel = 'Trending Mix') => {
      if (queue.length > 0 || tracks.length === 0) return;
      setQueue(tracks);
      setCurrentIndex(0);
      setPlayingFrom(sourceLabel);
      setDuration(tracks[0].duration || 0);
      setCurrentTime(0);
    },
    [queue.length]
  );

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (!audio.currentSrc && !audio.getAttribute('src')) {
      loadAndPlayAudio(currentTrack);
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [currentTrack, loadAndPlayAudio]);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(audio.duration || seconds, seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    setIsMuted(clamped === 0);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped === 0;
    }
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }
  }, [isMuted]);

  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);

  const cycleRepeat = useCallback(() => {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const enqueueTrack = useCallback(
    (track: Track): QueueActionResult => {
      if (queue.length === 0 || currentIndex < 0) {
        playTrack(track, [track], 'Play Queue');
        return 'playing';
      }
      if (queue[currentIndex]?.id === track.id) return 'current';
      if (queue.some((t) => t.id === track.id)) return 'exists';
      setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track]));
      return 'added';
    },
    [queue, currentIndex, playTrack]
  );

  const playNextInQueue = useCallback(
    (track: Track): QueueActionResult => {
      if (queue.length === 0 || currentIndex < 0) {
        playTrack(track, [track], 'Play Queue');
        return 'playing';
      }
      if (queue[currentIndex]?.id === track.id) return 'current';

      const existingIdx = queue.findIndex((t) => t.id === track.id);
      const nextQueue = existingIdx >= 0 ? queue.filter((_, i) => i !== existingIdx) : [...queue];
      const adjustedCurrentIdx =
        existingIdx >= 0 && existingIdx < currentIndex ? currentIndex - 1 : currentIndex;
      const insertAt = Math.min(nextQueue.length, adjustedCurrentIdx + 1);
      nextQueue.splice(insertAt, 0, track);

      setQueue(nextQueue);
      if (adjustedCurrentIdx !== currentIndex) {
        setCurrentIndex(adjustedCurrentIdx);
      }
      return 'added';
    },
    [queue, currentIndex, playTrack]
  );

  // Prefetch adjacent track artwork so swipe-to-skip feels instant
  useEffect(() => {
    if (queue.length <= 1 || currentIndex < 0) return;
    const candidates = [
      queue[(currentIndex + 1) % queue.length],
      queue[(currentIndex - 1 + queue.length) % queue.length],
    ];
    for (const item of candidates) {
      const src = item?.artworkLargeUrl || item?.artworkUrl;
      if (src) {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
      }
    }
  }, [queue, currentIndex]);

  const playTrackAtIndex = useCallback(
    (index: number) => {
      if (index < 0 || index >= queue.length) return;
      const target = queue[index];
      setCurrentIndex(index);
      loadAndPlayAudio(target);
    },
    [queue, loadAndPlayAudio]
  );

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    setCurrentIndex((prevIdx) => {
      if (fromIndex === toIndex || prevIdx < 0) return prevIdx;
      if (prevIdx === fromIndex) return toIndex;
      if (fromIndex < prevIdx && toIndex >= prevIdx) return prevIdx - 1;
      if (fromIndex > prevIdx && toIndex <= prevIdx) return prevIdx + 1;
      return prevIdx;
    });
  }, []);

  const removeFromQueue = useCallback(
    (index: number) => {
      if (index < 0 || index >= queue.length) return;
      const isRemovingCurrent = index === currentIndex;
      const nextQueue = queue.filter((_, i) => i !== index);
      setQueue(nextQueue);
      if (nextQueue.length === 0) {
        setCurrentIndex(-1);
        audioRef.current?.pause();
        setIsPlaying(false);
        return;
      }
      if (index < currentIndex) {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      } else if (isRemovingCurrent) {
        const nextIdx = Math.min(index, nextQueue.length - 1);
        setCurrentIndex(nextIdx);
        loadAndPlayAudio(nextQueue[nextIdx]);
      }
    },
    [queue, currentIndex, loadAndPlayAudio]
  );

  const clearUpcomingQueue = useCallback(() => {
    if (currentIndex < 0) return;
    setQueue((prev) => prev.slice(0, currentIndex + 1));
  }, [currentIndex]);

  // Wire single HTMLAudioElement instance
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = volume;
    audioRef.current = audio;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      setIsBuffering(false);
    };
    const onError = () => {
      setIsBuffering(false);
      setIsPlaying(false);
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('error', onError);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Separate effect for `ended` event so it reads fresh repeat/playNext
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      if (repeat === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        playNext();
      }
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [repeat, playNext]);

  // MediaSession integration
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.genre || 'Aykloo',
        artwork: [{ src: currentTrack.artworkLargeUrl || currentTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg' }],
      });
      navigator.mediaSession.setActionHandler('play', togglePlayPause);
      navigator.mediaSession.setActionHandler('pause', togglePlayPause);
      navigator.mediaSession.setActionHandler('previoustrack', playPrev);
      navigator.mediaSession.setActionHandler('nexttrack', playNext);
    } catch {
      // Ignore MediaSession unsupported handlers
    }
  }, [currentTrack, togglePlayPause, playPrev, playNext]);

  const downloadTrack = useCallback(
    async (track: Track, saveToDevice = true): Promise<boolean> => {
      if (downloadingIds.has(track.id)) return false;

      setDownloadingIds((prev) => new Set(prev).add(track.id));
      try {
        const cached = await getOfflineTrack(track.id);
        if (cached && cached.blob) {
          if (saveToDevice) {
            triggerFileDownload(cached.blob, track.artist, track.title);
          }
          return true;
        }

        const resp = await fetch(track.downloadUrl);
        if (!resp.ok) throw new Error('Download failed');
        const blob = await resp.blob();
        await saveTrackOffline(track, blob);
        await refreshOfflineLibrary();

        if (saveToDevice) {
          triggerFileDownload(blob, track.artist, track.title);
        }
        return true;
      } catch {
        return false;
      } finally {
        setDownloadingIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [downloadingIds, refreshOfflineLibrary]
  );

  const deleteOfflineTrack = useCallback(
    async (trackId: string) => {
      await removeOfflineTrack(trackId);
      await refreshOfflineLibrary();
    },
    [refreshOfflineLibrary]
  );

  const importLocalFiles = useCallback(
    async (files: FileList): Promise<number> => {
      const importedTracks: Track[] = [];
      const list = Array.from(files);

      const inferMime = (name: string, fallbackType: string): string => {
        if (fallbackType && fallbackType.startsWith('audio/')) return fallbackType;
        const lower = name.toLowerCase();
        if (lower.endsWith('.flac')) return 'audio/flac';
        if (lower.endsWith('.wav')) return 'audio/wav';
        if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
        if (lower.endsWith('.aac')) return 'audio/aac';
        if (lower.endsWith('.ogg') || lower.endsWith('.opus')) return 'audio/ogg';
        if (lower.endsWith('.webm')) return 'audio/webm';
        return 'audio/mpeg';
      };

      const inferSpec = (name: string): string => {
        const lower = name.toLowerCase();
        if (lower.endsWith('.flac')) return 'Lossless FLAC · Local';
        if (lower.endsWith('.wav') || lower.endsWith('.aiff')) return 'Uncompressed PCM · Local';
        if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'AAC Audio · Local';
        if (lower.endsWith('.ogg') || lower.endsWith('.opus')) return 'Ogg/Opus · Local';
        return 'Local Audio File';
      };

      for (const file of list) {
        const hasAudioExt = /\.(mp3|flac|wav|m4a|aac|ogg|opus|webm|alac|aiff|wma|mp4|3gp)$/i.test(
          file.name
        );
        if (!file.type.startsWith('audio/') && !hasAudioExt) {
          continue;
        }

        try {
          const baseName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Local Track';
          const dashSplit = baseName.split(/\s+-\s+/);
          const parsedArtist =
            dashSplit.length >= 2 && dashSplit[0].trim()
              ? dashSplit[0].trim()
              : 'Local Audio File';
          const parsedTitle =
            dashSplit.length >= 2 && dashSplit.slice(1).join(' - ').trim()
              ? dashSplit.slice(1).join(' - ').trim()
              : baseName;

          const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const mimeType = inferMime(file.name, file.type);
          const arrayBuf = await file.arrayBuffer();
          const persistentBlob = new Blob([arrayBuf], { type: mimeType });

          const tempUrl = URL.createObjectURL(persistentBlob);
          const measuredDuration = await new Promise<number>((resolve) => {
            let settled = false;
            const probe = new Audio();
            probe.preload = 'metadata';

            const finish = (secs: number) => {
              if (settled) return;
              settled = true;
              window.clearTimeout(timeoutId);
              URL.revokeObjectURL(tempUrl);
              resolve(secs);
            };

            const timeoutId = window.setTimeout(() => finish(0), 1800);
            probe.onloadedmetadata = () => {
              const d = Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0;
              finish(d);
            };
            probe.onerror = () => finish(0);
            probe.src = tempUrl;
          });

          const localTrack: Track = {
            id,
            title: parsedTitle,
            artist: parsedArtist,
            genre: 'Local Library',
            duration: measuredDuration,
            artworkUrl: '/src/assets/images/cover_velvet_lofi_1797579575003.jpg',
            artworkLargeUrl: '/src/assets/images/cover_velvet_lofi_1797579575003.jpg',
            streamUrl: '',
            downloadUrl: '',
            audioSpec: inferSpec(file.name),
            isLocalUpload: true,
          };

          await saveTrackOffline(localTrack, persistentBlob);
          importedTracks.push(localTrack);
        } catch {
          // Skip unreadable file without aborting the rest of the batch
        }
      }

      if (importedTracks.length > 0) {
        await refreshOfflineLibrary();
        const audio = audioRef.current;
        if (!audio || audio.paused) {
          await playTrack(importedTracks[0], importedTracks, 'Local Audio Files');
        } else {
          setQueue((prev) => [...prev, ...importedTracks]);
        }
      }
      return importedTracks.length;
    },
    [playTrack, refreshOfflineLibrary]
  );

  const handleSetEqPreset = useCallback(
    (preset: EqPreset) => {
      ensureAudioGraph();
      setEqPreset(preset);
    },
    [ensureAudioGraph]
  );

  const value = useMemo<AudioPlayerContextValue>(
    () => ({
      currentTrack,
      queue,
      currentIndex,
      playingFrom,
      isPlaying,
      isBuffering,
      currentTime,
      duration,
      volume,
      isMuted,
      shuffle,
      repeat,
      eqPreset,
      setEqPreset: handleSetEqPreset,
      singMode,
      toggleSingMode,
      automixEnabled,
      toggleAutomix,
      bannedTrackIds,
      banTrack,
      playHistory,
      audioError,
      isNowPlayingOpen,
      setIsNowPlayingOpen,
      playerCardLayout,
      setPlayerCardLayout,
      isClassipodOpen,
      setIsClassipodOpen,
      palette,
      playTrack,
      seedQueueIfEmpty,
      togglePlayPause,
      playNext,
      playPrev,
      seekTo,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      enqueueTrack,
      playNextInQueue,
      playTrackAtIndex,
      reorderQueue,
      removeFromQueue,
      clearUpcomingQueue,
      offlineTracks,
      offlineTrackIds,
      downloadingIds,
      downloadTrack,
      deleteOfflineTrack,
      importLocalFiles,
    }),
    [
      currentTrack,
      queue,
      currentIndex,
      playingFrom,
      isPlaying,
      isBuffering,
      currentTime,
      duration,
      volume,
      isMuted,
      shuffle,
      repeat,
      eqPreset,
      handleSetEqPreset,
      singMode,
      toggleSingMode,
      automixEnabled,
      toggleAutomix,
      bannedTrackIds,
      banTrack,
      playHistory,
      audioError,
      isNowPlayingOpen,
      playerCardLayout,
      isClassipodOpen,
      palette,
      playTrack,
      seedQueueIfEmpty,
      togglePlayPause,
      playNext,
      playPrev,
      seekTo,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      enqueueTrack,
      playNextInQueue,
      playTrackAtIndex,
      reorderQueue,
      removeFromQueue,
      clearUpcomingQueue,
      offlineTracks,
      offlineTrackIds,
      downloadingIds,
      downloadTrack,
      deleteOfflineTrack,
      importLocalFiles,
    ]
  );

  return <AudioPlayerContext.Provider value={value}>{children}</AudioPlayerContext.Provider>;
}

export function useAudioPlayer() {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) throw new Error('useAudioPlayer must be used within AudioPlayerProvider');
  return ctx;
}
