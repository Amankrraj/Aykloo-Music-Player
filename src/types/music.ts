export interface Track {
  id: string;
  title: string;
  artist: string;
  artistHandle?: string;
  verified?: boolean;
  genre: string;
  mood?: string;
  albumId?: string;
  albumName?: string;
  year?: string;
  duration: number;
  playCount?: number;
  favoriteCount?: number;
  bpm?: number | null;
  artworkUrl: string;
  artworkLargeUrl?: string;
  streamUrl: string;
  downloadUrl: string;
  audioSpec: string;
  isLocalUpload?: boolean;
}

export interface AlbumDetail {
  id: string;
  title: string;
  artist: string;
  year: string;
  songCount: number;
  artworkUrl: string;
  tracks: Track[];
}

export interface Playlist {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  coverUrl: string;
  trackCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlaylistTrackItem {
  id: string;
  ownerId: string;
  playlistId: string;
  trackId: string;
  title: string;
  artist: string;
  artworkUrl: string;
  duration: number;
  genre: string;
  position: number;
}

export type ThemeMode = 'dark' | 'light';
export type InkMode = 'auto' | 'pinned';
export type RepeatMode = 'off' | 'all' | 'one';
export type NavTab = 'home' | 'radio' | 'explore' | 'library';

export interface UserPreferences {
  ownerId: string;
  themeMode: ThemeMode;
  inkMode: InkMode;
  pinnedAccentHex: string;
  reducedMotion: boolean;
}

export interface DynamicPalette {
  accentHex: string;
  accentRgb: string;
  secondaryRgb: string;
  auraCoreRgb: string;
  contrastText: string;
  glowPrimary: string;
  glowSecondary: string;
}

export interface CachedTrackRecord {
  id: string;
  title: string;
  artist: string;
  genre: string;
  duration: number;
  artworkUrl: string;
  audioSpec: string;
  sizeBytes: number;
  downloadedAt: number;
  blob: Blob;
}
