import {
  Loader2,
  Pause,
  Play,
  SkipForward,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { ArtworkImage } from './ArtworkImage';

interface MiniPlayerProps {
  onNotify?: (msg: string) => void;
  onRequireAuth?: () => void;
}

export function MiniPlayer(_props: MiniPlayerProps) {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    togglePlayPause,
    playNext,
    setIsNowPlayingOpen,
  } = useAudioPlayer();

  if (!currentTrack) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="lg:hidden fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-4 left-2.5 right-2.5 md:left-[216px] md:right-5 z-40">
      <div
        onClick={() => setIsNowPlayingOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsNowPlayingOpen(true);
          }
        }}
        className="relative overflow-hidden rounded-[26px] border border-slate-300/80 dark:border-white/15 backdrop-blur-2xl shadow-[0_10px_34px_rgba(0,0,0,0.22)] cursor-pointer transition-transform duration-150 active:scale-[0.995] bg-white/85 dark:bg-[#191620]/90"
      >
        {/* Subtle progress hairline along bottom */}
        <div className="absolute bottom-0 left-4 right-4 h-[2px] bg-black/5 dark:bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full transition-all duration-150"
            style={{
              width: `${progressPct}%`,
              backgroundColor: 'var(--auris-accent)',
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-2.5 py-2">
          {/* Left: Square Cover + Title & Artist · 44.1 kHz */}
          <div className="flex items-center gap-3 min-w-0 flex-1 pl-0.5">
            <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 bg-zinc-900 shadow-sm ring-1 ring-black/10 dark:ring-white/10">
              <ArtworkImage
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                className="w-full h-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold truncate text-slate-900 dark:text-white leading-tight">
                {currentTrack.title}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-300/80 truncate mt-0.5">
                {currentTrack.artist} · 44.1 kHz
              </div>
            </div>
          </div>

          {/* Right: Circular Frosted Play/Pause + Next */}
          <div
            className="flex items-center gap-1 shrink-0 pr-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-200/80 dark:bg-white/15 text-slate-900 dark:text-white hover:bg-slate-300/80 dark:hover:bg-white/25 transition-transform active:scale-90"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={playNext}
              aria-label="Next track"
              className="w-9 h-9 flex items-center justify-center rounded-full text-slate-800 dark:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-transform active:scale-90"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
