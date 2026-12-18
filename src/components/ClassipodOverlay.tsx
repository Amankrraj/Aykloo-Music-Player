import { useState } from 'react';
import {
  BatteryFull,
  ChevronRight,
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { formatDuration } from '../lib/formatters';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

type PodScreen = 'menu' | 'coverflow' | 'songs' | 'favorites' | 'nowplaying';

interface ClassipodOverlayProps {
  open: boolean;
  onClose: () => void;
  catalogTracks: Track[];
}

export function ClassipodOverlay({ open, onClose, catalogTracks }: ClassipodOverlayProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playTrack,
    togglePlayPause,
    playNext,
    playPrev,
  } = useAudioPlayer();
  const { favorites } = useCloudLibrary();

  const [screen, setScreen] = useState<PodScreen>('menu');
  const [menuIndex, setMenuIndex] = useState(0);
  const [coverIndex, setCoverIndex] = useState(0);
  const [songIndex, setSongIndex] = useState(0);

  if (!open) return null;

  const menuItems: { label: string; target: PodScreen }[] = [
    { label: 'Cover Flow', target: 'coverflow' },
    { label: 'Online Songs', target: 'songs' },
    { label: 'Favorites', target: 'favorites' },
    { label: 'Now Playing', target: 'nowplaying' },
  ];

  const activeList = screen === 'favorites' ? favorites : catalogTracks;
  const coverTracks = catalogTracks.slice(0, 12);

  const handleWheelPrev = () => {
    if (screen === 'menu') {
      setMenuIndex((i) => (i > 0 ? i - 1 : menuItems.length - 1));
    } else if (screen === 'coverflow' && coverTracks.length > 0) {
      setCoverIndex((i) => (i > 0 ? i - 1 : coverTracks.length - 1));
    } else if ((screen === 'songs' || screen === 'favorites') && activeList.length > 0) {
      setSongIndex((i) => (i > 0 ? i - 1 : activeList.length - 1));
    } else {
      playPrev();
    }
  };

  const handleWheelNext = () => {
    if (screen === 'menu') {
      setMenuIndex((i) => (i + 1) % menuItems.length);
    } else if (screen === 'coverflow' && coverTracks.length > 0) {
      setCoverIndex((i) => (i + 1) % coverTracks.length);
    } else if ((screen === 'songs' || screen === 'favorites') && activeList.length > 0) {
      setSongIndex((i) => (i + 1) % activeList.length);
    } else {
      playNext();
    }
  };

  const handleCenterSelect = () => {
    if (screen === 'menu') {
      const picked = menuItems[menuIndex];
      setSongIndex(0);
      setScreen(picked.target);
    } else if (screen === 'coverflow' && coverTracks[coverIndex]) {
      playTrack(coverTracks[coverIndex], coverTracks, 'Classipod · Cover Flow');
      setScreen('nowplaying');
    } else if ((screen === 'songs' || screen === 'favorites') && activeList[songIndex]) {
      playTrack(activeList[songIndex], activeList, 'Classipod');
      setScreen('nowplaying');
    } else if (screen === 'nowplaying') {
      togglePlayPause();
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Classipod Classic Player"
      onClick={onClose}
    >
      {/* Classic Anodized Aluminum / Matte Slate iPod Shell */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[340px] rounded-[38px] p-5 border border-zinc-400/30 bg-gradient-to-b from-zinc-200 via-zinc-300 to-zinc-400 dark:from-zinc-800 dark:via-zinc-900 dark:to-black shadow-2xl select-none"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Exit Classipod Mode"
          className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-zinc-900 text-white border border-white/20 flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
        >
          <X className="w-4 h-4" />
        </button>

        {/* LCD Screen */}
        <div className="rounded-xl overflow-hidden border-2 border-zinc-900/90 bg-white text-zinc-900 shadow-inner h-[230px] flex flex-col">
          {/* LCD Status Bar */}
          <div className="flex items-center justify-between px-2.5 py-1 bg-gradient-to-b from-zinc-100 to-zinc-200 border-b border-zinc-300 text-[11px] font-semibold">
            <span className="truncate">
              {screen === 'menu'
                ? 'Aykloo Classic'
                : screen === 'coverflow'
                  ? 'Cover Flow'
                  : screen === 'songs'
                    ? 'Online Songs'
                    : screen === 'favorites'
                      ? 'Favorites'
                      : 'Now Playing'}
            </span>
            <div className="flex items-center gap-1.5 text-zinc-700">
              {isPlaying && <Play className="w-3 h-3 fill-current text-blue-600" />}
              <BatteryFull className="w-4 h-4 text-emerald-600" />
            </div>
          </div>

          {/* LCD Content */}
          <div className="flex-1 overflow-hidden relative flex flex-col">
            {screen === 'menu' && (
              <div className="grid grid-cols-12 h-full">
                <div className="col-span-7 border-r border-zinc-200 py-1">
                  {menuItems.map((item, idx) => {
                    const selected = idx === menuIndex;
                    return (
                      <button
                        key={item.target}
                        type="button"
                        onClick={() => {
                          setMenuIndex(idx);
                          setSongIndex(0);
                          setScreen(item.target);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold text-left ${
                          selected
                            ? 'bg-gradient-to-b from-blue-500 to-blue-600 text-white'
                            : 'text-zinc-800 hover:bg-zinc-100'
                        }`}
                      >
                        <span>{item.label}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
                <div className="col-span-5 bg-zinc-900 flex items-center justify-center p-2">
                  {currentTrack ? (
                    <ArtworkImage
                      src={currentTrack.artworkUrl}
                      alt={currentTrack.title}
                      className="w-full aspect-square rounded-md shadow"
                    />
                  ) : (
                    <Disc3 className="w-10 h-10 text-zinc-500" />
                  )}
                </div>
              </div>
            )}

            {screen === 'coverflow' && (
              <div className="h-full bg-gradient-to-b from-zinc-900 to-black text-white flex flex-col items-center justify-center p-3">
                {coverTracks.length === 0 ? (
                  <p className="text-xs text-zinc-400">No catalog tracks loaded yet</p>
                ) : (
                  <>
                    <div className="flex items-center justify-center gap-2 w-full overflow-hidden py-1">
                      {[-1, 0, 1].map((offset) => {
                        const idx = (coverIndex + offset + coverTracks.length) % coverTracks.length;
                        const track = coverTracks[idx];
                        const isCenter = offset === 0;
                        return (
                          <button
                            key={`${track.id}-${offset}`}
                            type="button"
                            onClick={() => {
                              if (isCenter) {
                                playTrack(track, coverTracks, 'Classipod · Cover Flow');
                                setScreen('nowplaying');
                              } else {
                                setCoverIndex(idx);
                              }
                            }}
                            className="transition-all duration-200 shrink-0"
                            style={{
                              transform:
                                offset === 0
                                  ? 'scale(1)'
                                  : offset < 0
                                    ? 'perspective(300px) rotateY(28deg) scale(0.75)'
                                    : 'perspective(300px) rotateY(-28deg) scale(0.75)',
                              opacity: isCenter ? 1 : 0.6,
                            }}
                          >
                            <div className="w-24 h-24 rounded-md overflow-hidden shadow-lg ring-1 ring-white/20">
                              <ArtworkImage
                                src={track.artworkUrl}
                                alt={track.title}
                                className="w-full h-full"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-center mt-2 w-full px-2">
                      <div className="text-xs font-semibold truncate">
                        {coverTracks[coverIndex]?.title}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {coverTracks[coverIndex]?.artist}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {(screen === 'songs' || screen === 'favorites') && (
              <div className="h-full overflow-y-auto py-1">
                {activeList.length === 0 ? (
                  <div className="h-full flex items-center justify-center p-4 text-center text-xs text-zinc-500">
                    {screen === 'favorites'
                      ? 'No favorites saved yet.'
                      : 'Catalog is empty.'}
                  </div>
                ) : (
                  activeList.slice(0, 30).map((track, idx) => {
                    const selected = idx === songIndex;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => {
                          setSongIndex(idx);
                          playTrack(track, activeList, 'Classipod');
                          setScreen('nowplaying');
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 text-left text-xs ${
                          selected
                            ? 'bg-gradient-to-b from-blue-500 to-blue-600 text-white'
                            : 'text-zinc-800 hover:bg-zinc-100'
                        }`}
                      >
                        <span className="truncate font-medium pr-2">{track.title}</span>
                        <span
                          className={`text-[10px] font-mono-tabular shrink-0 ${
                            selected ? 'text-blue-100' : 'text-zinc-500'
                          }`}
                        >
                          {formatDuration(track.duration)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {screen === 'nowplaying' && (
              <div className="h-full p-3 flex flex-col justify-between bg-white">
                {currentTrack ? (
                  <>
                    <div className="flex items-center gap-3">
                      <div className="w-24 h-24 rounded-md overflow-hidden shrink-0 shadow border border-zinc-200 bg-zinc-900">
                        <ArtworkImage
                          src={currentTrack.artworkUrl}
                          alt={currentTrack.title}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs font-bold text-zinc-900 truncate">
                          {currentTrack.title}
                        </div>
                        <div className="text-[11px] font-medium text-zinc-600 truncate">
                          {currentTrack.artist}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {currentTrack.genre}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="h-2.5 w-full rounded-full bg-zinc-200 overflow-hidden border border-zinc-300">
                        <div
                          className="h-full bg-gradient-to-b from-blue-400 to-blue-600"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] font-mono-tabular text-zinc-600">
                        <span>{formatDuration(currentTime)}</span>
                        <span>-{formatDuration(Math.max(0, duration - currentTime))}</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                    Select a song from Cover Flow or Songs
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Classic Touch Click-Wheel */}
        <div className="mt-6 flex justify-center">
          <div className="relative w-[210px] h-[210px] rounded-full bg-white dark:bg-zinc-900 border border-zinc-400/50 dark:border-white/10 shadow-inner flex items-center justify-center">
            {/* Top: MENU */}
            <button
              type="button"
              onClick={() => setScreen('menu')}
              className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 text-[11px] font-bold tracking-wider text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              MENU
            </button>

            {/* Left: Prev / Scroll Up */}
            <button
              type="button"
              onClick={handleWheelPrev}
              aria-label="Wheel previous"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            {/* Right: Next / Scroll Down */}
            <button
              type="button"
              onClick={handleWheelNext}
              aria-label="Wheel next"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            {/* Bottom: Play / Pause */}
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label="Play or Pause"
              className="absolute bottom-3 left-1/2 -translate-x-1/2 w-10 h-10 flex items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
            </button>

            {/* Center SELECT Button */}
            <button
              type="button"
              onClick={handleCenterSelect}
              aria-label="Select"
              className="w-[74px] h-[74px] rounded-full bg-gradient-to-b from-zinc-200 to-zinc-300 dark:from-zinc-700 dark:to-zinc-800 border border-zinc-400/50 dark:border-white/15 shadow-md active:scale-95 transition-transform"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
