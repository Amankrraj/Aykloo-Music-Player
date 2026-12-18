import { useRef } from 'react';
import {
  Download,
  HardDrive,
  Pause,
  Play,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { formatBytes, formatDuration } from '../lib/formatters';
import { triggerFileDownload } from '../lib/offlineCache';
import type { Track } from '../types/music';

interface DownloadsViewProps {
  onNotify: (msg: string) => void;
}

export function DownloadsView({ onNotify }: DownloadsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    offlineTracks,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    deleteOfflineTrack,
    importLocalFiles,
  } = useAudioPlayer();

  const totalBytes = offlineTracks.reduce((acc, item) => acc + (item.sizeBytes || 0), 0);

  const mappedTracks: Track[] = offlineTracks.map((item) => ({
    id: item.id,
    title: item.title,
    artist: item.artist,
    genre: item.genre,
    duration: item.duration,
    artworkUrl: item.artworkUrl,
    artworkLargeUrl: item.artworkUrl,
    streamUrl: '',
    downloadUrl: '',
    audioSpec: item.audioSpec,
    isLocalUpload: item.id.startsWith('local_'),
  }));

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const count = await importLocalFiles(files);
    onNotify(
      count > 0
        ? `Imported ${count} ${count === 1 ? 'audio file' : 'audio files'} for offline playback`
        : 'No supported audio files selected'
    );
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Downloads &amp; Offline Library
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            {offlineTracks.length} {offlineTracks.length === 1 ? 'track' : 'tracks'} cached ·{' '}
            {formatBytes(totalBytes)} on device
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.webm,.alac,.aiff,.wma"
            multiple
            onChange={handleImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-medium text-slate-800 dark:text-zinc-100 transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>Import Local Audio</span>
          </button>

          {mappedTracks.length > 0 && (
            <button
              type="button"
              onClick={() => playTrack(mappedTracks[0], mappedTracks)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap"
              style={{
                backgroundColor: 'var(--auris-accent)',
                color: 'var(--auris-accent-contrast)',
              }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play All</span>
            </button>
          )}
        </div>
      </div>

      {offlineTracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center space-y-3">
          <HardDrive className="w-8 h-8 mx-auto text-slate-400 dark:text-zinc-500" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No offline downloads yet
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
            Click the download icon on any online track to save an MP3 to your device and cache it here for instant offline listening, or import your own FLAC/MP3/WAV files.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#131316] p-1.5">
          {offlineTracks.map((record, idx) => {
            const track = mappedTracks[idx];
            const isCurrent = currentTrack?.id === record.id;
            return (
              <div
                key={record.id}
                onClick={() => {
                  if (isCurrent) togglePlayPause();
                  else playTrack(track, mappedTracks);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isCurrent) togglePlayPause();
                    else playTrack(track, mappedTracks);
                  }
                }}
                className={`group flex items-center gap-3 md:gap-4 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                  isCurrent
                    ? 'bg-slate-200/70 dark:bg-white/[0.08]'
                    : 'hover:bg-slate-100 dark:hover:bg-white/[0.045]'
                }`}
              >
                <div className="w-7 text-center text-sm font-mono-tabular text-slate-400 dark:text-zinc-500 shrink-0">
                  {isCurrent && isPlaying ? (
                    <Pause className="w-4 h-4 mx-auto" style={{ color: 'var(--auris-accent)' }} />
                  ) : (
                    <span>{idx + 1}</span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div
                    className="text-[15px] font-medium truncate text-slate-900 dark:text-white"
                    style={isCurrent ? { color: 'var(--auris-accent)' } : undefined}
                  >
                    {record.title}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                    <span className="truncate">{record.artist}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0 font-mono-tabular">{formatBytes(record.sizeBytes)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerFileDownload(record.blob, record.artist, record.title);
                      onNotify(`Exporting "${record.title}"`);
                    }}
                    title="Save audio file to device"
                    aria-label="Export audio file"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                  >
                    <Download className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await deleteOfflineTrack(record.id);
                      onNotify(`Removed "${record.title}" from offline cache`);
                    }}
                    title="Remove from offline cache"
                    aria-label="Remove offline track"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-slate-200/70 dark:hover:bg-white/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <span className="w-12 text-right text-xs font-mono-tabular text-slate-500 dark:text-zinc-400 hidden sm:inline-block">
                    {formatDuration(record.duration)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
