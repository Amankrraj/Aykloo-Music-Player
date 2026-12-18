import { useState } from 'react';
import { FolderPlus, ListMusic, Plus, X } from 'lucide-react';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface PlaylistModalProps {
  trackToAdd: Track | null;
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function PlaylistModal({ trackToAdd, open, onClose, onNotify }: PlaylistModalProps) {
  const { playlists, createPlaylist, addTrackToPlaylist } = useCloudLibrary();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleCreateAndMaybeAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const createdId = await createPlaylist(name.trim(), description.trim());
      if (createdId && trackToAdd) {
        await addTrackToPlaylist(createdId, trackToAdd);
        onNotify(`Created "${name.trim()}" and added "${trackToAdd.title}"`);
      } else if (createdId) {
        onNotify(`Created playlist "${name.trim()}"`);
      }
      setName('');
      setDescription('');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handlePickPlaylist = async (playlistId: string, playlistName: string) => {
    if (!trackToAdd || busy) return;
    setBusy(true);
    try {
      await addTrackToPlaylist(playlistId, trackToAdd);
      onNotify(`Added "${trackToAdd.title}" to "${playlistName}"`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={trackToAdd ? 'Add to Playlist' : 'Create Playlist'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131316] p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ListMusic className="w-5 h-5" style={{ color: 'var(--auris-accent)' }} />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {trackToAdd ? 'Add to Playlist' : 'New Cloud Playlist'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {trackToAdd && (
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100 dark:bg-white/5">
            <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0">
              <ArtworkImage
                src={trackToAdd.artworkUrl}
                alt={trackToAdd.title}
                className="w-full h-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium truncate text-slate-900 dark:text-white">
                {trackToAdd.title}
              </div>
              <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                {trackToAdd.artist}
              </div>
            </div>
          </div>
        )}

        {trackToAdd && playlists.length > 0 && (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Choose an existing playlist
            </div>
            {playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                disabled={busy}
                onClick={() => handlePickPlaylist(pl.id, pl.name)}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/8 text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-zinc-800">
                    <ArtworkImage src={pl.coverUrl} alt={pl.name} className="w-full h-full" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate text-slate-900 dark:text-white">
                      {pl.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                      {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'}
                    </div>
                  </div>
                </div>
                <Plus className="w-4 h-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleCreateAndMaybeAdd} className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-zinc-400">
            <FolderPlus className="w-4 h-4" />
            <span>{trackToAdd ? 'Or create a new playlist' : 'Playlist details'}</span>
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
            placeholder="Playlist name (e.g. Late Night Studio)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--auris-accent)]"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            placeholder="Optional note or mood"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--auris-accent)]"
          />
          <button
            type="submit"
            disabled={!name.trim() || busy}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-50"
            style={{
              backgroundColor: 'var(--auris-accent)',
              color: 'var(--auris-accent-contrast)',
            }}
          >
            {busy ? 'Saving...' : trackToAdd ? 'Create & Add Track' : 'Create Playlist'}
          </button>
        </form>
      </div>
    </div>
  );
}
