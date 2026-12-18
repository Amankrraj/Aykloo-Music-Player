import type { CachedTrackRecord, Track } from '../types/music';

const DB_NAME = 'auris_offline_library';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveTrackOffline(track: Track, blob: Blob): Promise<CachedTrackRecord> {
  const db = await openDatabase();
  const record: CachedTrackRecord = {
    id: track.id,
    title: track.title,
    artist: track.artist,
    genre: track.genre,
    duration: track.duration,
    artworkUrl: track.artworkUrl,
    audioSpec: track.audioSpec,
    sizeBytes: blob.size,
    downloadedAt: Date.now(),
    blob,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllOfflineTracks(): Promise<CachedTrackRecord[]> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as CachedTrackRecord[]) || [];
        items.sort((a, b) => b.downloadedAt - a.downloadedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getOfflineTrack(trackId: string): Promise<CachedTrackRecord | null> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(trackId);
      req.onsuccess = () => resolve((req.result as CachedTrackRecord) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function removeOfflineTrack(trackId: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function triggerFileDownload(blob: Blob, artist: string, title: string): void {
  const cleanName = `${artist} - ${title}`
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .trim()
    .slice(0, 120);
  const type = (blob.type || '').toLowerCase();
  const ext = type.includes('flac')
    ? 'flac'
    : type.includes('wav')
      ? 'wav'
      : type.includes('ogg') || type.includes('opus')
        ? 'ogg'
        : type.includes('mp4') || type.includes('aac') || type.includes('m4a')
          ? 'm4a'
          : 'mp3';
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${cleanName || 'Aykloo-Track'}.${ext}`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

