import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeId } from '../lib/formatters';
import type {
  InkMode,
  Playlist,
  PlaylistTrackItem,
  ThemeMode,
  Track,
  UserPreferences,
} from '../types/music';

const LOCAL_PREFS_KEY = 'auris_guest_prefs_v1';
const LOCAL_FAVS_KEY = 'aykloo_local_favorites_v1';
const LOCAL_PLAYLISTS_KEY = 'aykloo_local_playlists_v1';
const LOCAL_PL_TRACKS_KEY = 'aykloo_local_playlist_tracks_v1';

const DEFAULT_PREFS: Omit<UserPreferences, 'ownerId'> = {
  themeMode: 'dark',
  inkMode: 'auto',
  pinnedAccentHex: '#E59866',
  reducedMotion: false,
};

interface FavoriteDoc {
  ownerId: string;
  trackId: string;
  title: string;
  artist: string;
  artworkUrl: string;
  duration: number;
  genre: string;
}

export interface SyncedPlaylistInput {
  name: string;
  description?: string;
  artworkUrl?: string;
  tracks: Track[];
}

export interface SyncedImportSummary {
  addedFavorites: number;
  syncedPlaylists: number;
  totalTracks: number;
}

interface CloudLibraryContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;
  preferences: Omit<UserPreferences, 'ownerId'>;
  updatePreferences: (patch: Partial<Omit<UserPreferences, 'ownerId'>>) => Promise<void>;
  favorites: Track[];
  favoriteIds: Set<string>;
  toggleFavorite: (track: Track) => Promise<boolean>;
  removeFavorite: (trackId: string) => Promise<void>;
  playlists: Playlist[];
  allPlaylistTracks: Track[];
  createPlaylist: (name: string, description?: string) => Promise<string | null>;
  renamePlaylist: (playlistId: string, name: string, description: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<boolean>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromLibrary: (trackId: string) => Promise<void>;
  loadPlaylistTracks: (playlistId: string) => Promise<PlaylistTrackItem[]>;
  importSyncedLibrary: (payload: {
    favorites: Track[];
    playlists: SyncedPlaylistInput[];
  }) => Promise<SyncedImportSummary>;
}

const CloudLibraryContext = createContext<CloudLibraryContextValue | null>(null);

const DEFAULT_COVER_URL = '/src/assets/images/cover_analog_pulse_1797579573595.jpg';

function sanitizeTrackFields(track: Track) {
  return {
    trackId: sanitizeId(track.id),
    title: (track.title || '').trim().slice(0, 200) || 'Untitled',
    artist: (track.artist || '').trim().slice(0, 150) || 'Unknown Artist',
    artworkUrl: (typeof track.artworkUrl === 'string' ? track.artworkUrl : '').trim().slice(0, 600),
    duration: Number.isFinite(Number(track.duration))
      ? Math.max(0, Math.min(86400, Math.round(Number(track.duration))))
      : 0,
    genre: (track.genre || 'Music').trim().slice(0, 80) || 'Music',
  };
}

function playlistItemToTrack(item: PlaylistTrackItem): Track {
  return {
    id: item.trackId,
    title: item.title,
    artist: item.artist,
    artworkUrl: item.artworkUrl,
    artworkLargeUrl: item.artworkUrl,
    duration: item.duration,
    genre: item.genre,
    streamUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/stream`,
    downloadUrl: `/api/tracks/${encodeURIComponent(item.trackId)}/download?title=${encodeURIComponent(item.title)}&artist=${encodeURIComponent(item.artist)}`,
    audioSpec: '320 kbps MP3 · 44.1 kHz',
  };
}

function flattenLocalPlaylistTracks(): Track[] {
  const map = loadLocalPlaylistTracksMap();
  const seen = new Set<string>();
  const merged: Track[] = [];
  for (const list of Object.values(map)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item?.trackId || seen.has(item.trackId)) continue;
      seen.add(item.trackId);
      merged.push(playlistItemToTrack(item));
    }
  }
  return merged;
}

function loadLocalFavorites(): Track[] {
  try {
    const raw = localStorage.getItem(LOCAL_FAVS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Track[]) : [];
  } catch {
    return [];
  }
}

function saveLocalFavorites(items: Track[]): void {
  try {
    localStorage.setItem(LOCAL_FAVS_KEY, JSON.stringify(items.slice(0, 500)));
  } catch {
    // ignore storage errors
  }
}

function loadLocalPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(LOCAL_PLAYLISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Playlist[]) : [];
  } catch {
    return [];
  }
}

function saveLocalPlaylists(items: Playlist[]): void {
  try {
    localStorage.setItem(LOCAL_PLAYLISTS_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // ignore storage errors
  }
}

function loadLocalPlaylistTracksMap(): Record<string, PlaylistTrackItem[]> {
  try {
    const raw = localStorage.getItem(LOCAL_PL_TRACKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PlaylistTrackItem[]>) : {};
  } catch {
    return {};
  }
}

function saveLocalPlaylistTracksMap(map: Record<string, PlaylistTrackItem[]>): void {
  try {
    localStorage.setItem(LOCAL_PL_TRACKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function loadLocalPrefs(): Omit<UserPreferences, 'ownerId'> {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<Omit<UserPreferences, 'ownerId'>>;
    return {
      themeMode: 'dark',
      inkMode: parsed.inkMode === 'pinned' ? 'pinned' : 'auto',
      pinnedAccentHex:
        typeof parsed.pinnedAccentHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.pinnedAccentHex)
          ? parsed.pinnedAccentHex
          : DEFAULT_PREFS.pinnedAccentHex,
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function CloudLibraryProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<Omit<UserPreferences, 'ownerId'>>(loadLocalPrefs);
  const [favorites, setFavorites] = useState<Track[]>(loadLocalFavorites);
  const [playlists, setPlaylists] = useState<Playlist[]>(loadLocalPlaylists);
  const [allPlaylistTracks, setAllPlaylistTracks] = useState<Track[]>(flattenLocalPlaylistTracks);

  // Always lock dark mode & reducedMotion classes on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('dark');
    document.body.className = 'bg-[#000000] text-zinc-100 antialiased selection:bg-white/20';

    if (preferences.reducedMotion) {
      root.classList.add('reduced-motion');
    } else {
      root.classList.remove('reduced-motion');
    }
  }, [preferences.reducedMotion]);

  // Auth listener & profile bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        const profileRef = doc(db, 'users', nextUser.uid);
        try {
          const snap = await getDoc(profileRef);
          if (!snap.exists()) {
            await setDoc(profileRef, {
              uid: nextUser.uid,
              displayName: (nextUser.displayName || 'Aykloo Listener').slice(0, 100),
              email: (nextUser.email || '').slice(0, 200),
              photoUrl: (nextUser.photoURL || '').slice(0, 600),
              createdAt: serverTimestamp(),
            });
          } else {
            await updateDoc(profileRef, {
              displayName: (nextUser.displayName || 'Aykloo Listener').slice(0, 100),
              email: (nextUser.email || '').slice(0, 200),
              photoUrl: (nextUser.photoURL || '').slice(0, 600),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${nextUser.uid}`);
        }
      } else {
        setFavorites(loadLocalFavorites());
        setPlaylists(loadLocalPlaylists());
        setPreferences(loadLocalPrefs());
      }
    });
    return unsubscribe;
  }, []);

  // Cloud listeners when authenticated
  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;

    const prefPath = `users/${uid}/preferences/theme`;
    const unsubPrefs = onSnapshot(
      doc(db, 'users', uid, 'preferences', 'theme'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<UserPreferences>;
          setPreferences({
            themeMode: 'dark',
            inkMode: data.inkMode === 'pinned' ? 'pinned' : 'auto',
            pinnedAccentHex:
              typeof data.pinnedAccentHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.pinnedAccentHex)
                ? data.pinnedAccentHex
                : DEFAULT_PREFS.pinnedAccentHex,
            reducedMotion: Boolean(data.reducedMotion),
          });
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, prefPath)
    );

    const favPath = `users/${uid}/favorites`;
    const favQuery = query(
      collection(db, 'users', uid, 'favorites'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubFavs = onSnapshot(
      favQuery,
      (snap) => {
        const items: Track[] = snap.docs.map((d) => {
          const data = d.data() as FavoriteDoc;
          return {
            id: data.trackId,
            title: data.title,
            artist: data.artist,
            artworkUrl: data.artworkUrl,
            artworkLargeUrl: data.artworkUrl,
            duration: data.duration,
            genre: data.genre,
            streamUrl: `/api/tracks/${encodeURIComponent(data.trackId)}/stream`,
            downloadUrl: `/api/tracks/${encodeURIComponent(data.trackId)}/download?title=${encodeURIComponent(data.title)}&artist=${encodeURIComponent(data.artist)}`,
            audioSpec: '320 kbps MP3 · 44.1 kHz',
          };
        });
        setFavorites(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, favPath)
    );

    const plPath = `users/${uid}/playlists`;
    const plQuery = query(
      collection(db, 'users', uid, 'playlists'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const unsubPlaylists = onSnapshot(
      plQuery,
      (snap) => {
        const items: Playlist[] = snap.docs.map((d) => {
          const data = d.data() as Omit<Playlist, 'id'>;
          return {
            id: d.id,
            ownerId: data.ownerId,
            name: data.name,
            description: data.description,
            coverUrl: data.coverUrl,
            trackCount: data.trackCount || 0,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });
        setPlaylists(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, plPath)
    );

    return () => {
      unsubPrefs();
      unsubFavs();
      unsubPlaylists();
    };
  }, [authReady, uid]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (authBusy) return false;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in popup was closed. Tap Sign In whenever you are ready.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      } else {
        setAuthError('Could not complete sign-in. Please try again.');
      }
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy]);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const updatePreferences = useCallback(
    async (patch: Partial<Omit<UserPreferences, 'ownerId'>>) => {
      const next: Omit<UserPreferences, 'ownerId'> = {
        themeMode: 'dark' as ThemeMode,
        inkMode: (patch.inkMode ?? preferences.inkMode) as InkMode,
        pinnedAccentHex:
          patch.pinnedAccentHex && /^#[0-9a-fA-F]{6}$/.test(patch.pinnedAccentHex)
            ? patch.pinnedAccentHex
            : preferences.pinnedAccentHex,
        reducedMotion: patch.reducedMotion ?? preferences.reducedMotion,
      };
      setPreferences(next);
      try {
        localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }

      if (uid) {
        const prefPath = `users/${uid}/preferences/theme`;
        try {
          await setDoc(doc(db, 'users', uid, 'preferences', 'theme'), {
            ownerId: uid,
            themeMode: next.themeMode,
            inkMode: next.inkMode,
            pinnedAccentHex: next.pinnedAccentHex,
            reducedMotion: next.reducedMotion,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, prefPath);
        }
      }
    },
    [preferences, uid]
  );

  const favoriteIds = React.useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  const toggleFavorite = useCallback(
    async (track: Track): Promise<boolean> => {
      const safe = sanitizeTrackFields(track);
      if (!uid) {
        setFavorites((prev) => {
          const exists = prev.some((t) => sanitizeId(t.id) === safe.trackId || t.id === track.id);
          const next = exists
            ? prev.filter((t) => sanitizeId(t.id) !== safe.trackId && t.id !== track.id)
            : [track, ...prev];
          saveLocalFavorites(next);
          return next;
        });
        return true;
      }
      const favPath = `users/${uid}/favorites/${safe.trackId}`;
      const favRef = doc(db, 'users', uid, 'favorites', safe.trackId);
      try {
        const existingSnap = await getDoc(favRef);
        if (existingSnap.exists()) {
          await deleteDoc(favRef);
        } else {
          await setDoc(favRef, {
            ownerId: uid,
            trackId: safe.trackId,
            title: safe.title,
            artist: safe.artist,
            artworkUrl: safe.artworkUrl,
            duration: safe.duration,
            genre: safe.genre,
            createdAt: serverTimestamp(),
          });
        }
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, favPath);
      }
    },
    [uid]
  );

  const removeFavorite = useCallback(
    async (trackId: string) => {
      const safeTrackId = sanitizeId(trackId);
      if (!uid) {
        setFavorites((prev) => {
          const next = prev.filter((t) => sanitizeId(t.id) !== safeTrackId && t.id !== trackId);
          saveLocalFavorites(next);
          return next;
        });
        return;
      }
      const favPath = `users/${uid}/favorites/${safeTrackId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'favorites', safeTrackId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, favPath);
      }
    },
    [uid]
  );

  const createPlaylist = useCallback(
    async (name: string, description = ''): Promise<string | null> => {
      const cleanName = name.trim().slice(0, 100);
      if (!cleanName) return null;
      const playlistId = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      if (!uid) {
        const nextPl: Playlist = {
          id: playlistId,
          ownerId: 'local',
          name: cleanName,
          description: description.trim().slice(0, 300),
          coverUrl: '/src/assets/images/cover_analog_pulse_1797579573595.jpg',
          trackCount: 0,
        };
        setPlaylists((prev) => {
          const next = [nextPl, ...prev];
          saveLocalPlaylists(next);
          return next;
        });
        return playlistId;
      }
      const path = `users/${uid}/playlists/${playlistId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'playlists', playlistId), {
          ownerId: uid,
          name: cleanName,
          description: description.trim().slice(0, 300),
          coverUrl: '/src/assets/images/cover_analog_pulse_1797579573595.jpg',
          trackCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return playlistId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const renamePlaylist = useCallback(
    async (playlistId: string, name: string, description: string) => {
      const cleanName = name.trim().slice(0, 100);
      if (!cleanName) return;
      if (!uid) {
        setPlaylists((prev) => {
          const next = prev.map((pl) =>
            pl.id === playlistId
              ? { ...pl, name: cleanName, description: description.trim().slice(0, 300) }
              : pl
          );
          saveLocalPlaylists(next);
          return next;
        });
        return;
      }
      const safeId = sanitizeId(playlistId);
      const path = `users/${uid}/playlists/${safeId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'playlists', safeId), {
          name: cleanName,
          description: description.trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const deletePlaylist = useCallback(
    async (playlistId: string) => {
      if (!uid) {
        setPlaylists((prev) => {
          const next = prev.filter((pl) => pl.id !== playlistId);
          saveLocalPlaylists(next);
          return next;
        });
        const map = loadLocalPlaylistTracksMap();
        delete map[playlistId];
        saveLocalPlaylistTracksMap(map);
        setAllPlaylistTracks(flattenLocalPlaylistTracks());
        return;
      }
      const safeId = sanitizeId(playlistId);
      const path = `users/${uid}/playlists/${safeId}`;
      try {
        const tracksSnap = await getDocs(
          query(
            collection(db, 'users', uid, 'playlists', safeId, 'tracks'),
            where('ownerId', '==', uid),
            limit(200)
          )
        );
        const batch = writeBatch(db);
        tracksSnap.docs.forEach((d) => batch.delete(d.ref));
        batch.delete(doc(db, 'users', uid, 'playlists', safeId));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: Track): Promise<boolean> => {
      const safePlaylistId = sanitizeId(playlistId);
      const safe = sanitizeTrackFields(track);
      if (!uid) {
        const map = loadLocalPlaylistTracksMap();
        const existingList = map[playlistId] || [];
        if (existingList.some((t) => t.trackId === safe.trackId || t.id === track.id)) {
          return true;
        }
        const item: PlaylistTrackItem = {
          id: safe.trackId,
          ownerId: 'local',
          playlistId,
          trackId: safe.trackId,
          title: safe.title,
          artist: safe.artist,
          artworkUrl: safe.artworkUrl,
          duration: safe.duration,
          genre: safe.genre,
          position: existingList.length + 1,
        };
        const updatedList = [...existingList, item];
        map[playlistId] = updatedList;
        saveLocalPlaylistTracksMap(map);
        setPlaylists((prev) => {
          const next = prev.map((pl) =>
            pl.id === playlistId
              ? {
                  ...pl,
                  trackCount: updatedList.length,
                  coverUrl:
                    (pl.trackCount === 0 || !pl.coverUrl.startsWith('/api/')) && safe.artworkUrl
                      ? safe.artworkUrl
                      : pl.coverUrl,
                }
              : pl
          );
          saveLocalPlaylists(next);
          return next;
        });
        return true;
      }
      const trackPath = `users/${uid}/playlists/${safePlaylistId}/tracks/${safe.trackId}`;
      try {
        const plRef = doc(db, 'users', uid, 'playlists', safePlaylistId);
        const plSnap = await getDoc(plRef);
        if (!plSnap.exists()) return false;
        const plData = plSnap.data() as Playlist;

        const trackRef = doc(db, 'users', uid, 'playlists', safePlaylistId, 'tracks', safe.trackId);
        const existingTrack = await getDoc(trackRef);
        if (existingTrack.exists()) return true;

        const currentCount = Math.max(0, Math.min(5000, Math.round(Number(plData.trackCount) || 0)));
        const safePosition = Math.max(0, Math.min(100000, currentCount + 1));
        const currentCover = (typeof plData.coverUrl === 'string' ? plData.coverUrl : DEFAULT_COVER_URL).slice(0, 600);

        const batch = writeBatch(db);
        batch.set(trackRef, {
          ownerId: uid,
          playlistId: safePlaylistId,
          trackId: safe.trackId,
          title: safe.title,
          artist: safe.artist,
          artworkUrl: safe.artworkUrl,
          duration: safe.duration,
          genre: safe.genre,
          position: safePosition,
          addedAt: serverTimestamp(),
        });
        batch.update(plRef, {
          trackCount: Math.min(5000, currentCount + 1),
          coverUrl: currentCount === 0 && safe.artworkUrl ? safe.artworkUrl : currentCover,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, trackPath);
      }
    },
    [uid]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const safeTrackId = sanitizeId(trackId);
      if (!uid) {
        const map = loadLocalPlaylistTracksMap();
        const existingList = map[playlistId] || [];
        const updatedList = existingList.filter(
          (t) => t.trackId !== safeTrackId && t.id !== trackId
        );
        map[playlistId] = updatedList;
        saveLocalPlaylistTracksMap(map);
        setPlaylists((prev) => {
          const next = prev.map((pl) =>
            pl.id === playlistId ? { ...pl, trackCount: updatedList.length } : pl
          );
          saveLocalPlaylists(next);
          return next;
        });
        setAllPlaylistTracks(flattenLocalPlaylistTracks());
        return;
      }
      const safePlaylistId = sanitizeId(playlistId);
      const trackPath = `users/${uid}/playlists/${safePlaylistId}/tracks/${safeTrackId}`;
      try {
        const plRef = doc(db, 'users', uid, 'playlists', safePlaylistId);
        const plSnap = await getDoc(plRef);
        if (!plSnap.exists()) return;
        const plData = plSnap.data() as Playlist;

        const batch = writeBatch(db);
        batch.delete(doc(db, 'users', uid, 'playlists', safePlaylistId, 'tracks', safeTrackId));
        batch.update(plRef, {
          trackCount: Math.max(0, (plData.trackCount || 1) - 1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, trackPath);
      }
    },
    [uid]
  );

  const removeTrackFromLibrary = useCallback(
    async (trackId: string) => {
      const safeTrackId = sanitizeId(trackId);
      await removeFavorite(trackId);

      if (!uid) {
        const map = loadLocalPlaylistTracksMap();
        let changed = false;
        const updatedCounts = new Map<string, number>();
        for (const [plId, list] of Object.entries(map)) {
          if (!Array.isArray(list)) continue;
          const filtered = list.filter((t) => t.trackId !== safeTrackId && t.id !== trackId);
          if (filtered.length !== list.length) {
            map[plId] = filtered;
            updatedCounts.set(plId, filtered.length);
            changed = true;
          }
        }
        if (changed) {
          saveLocalPlaylistTracksMap(map);
          setPlaylists((prev) => {
            const next = prev.map((pl) =>
              updatedCounts.has(pl.id) ? { ...pl, trackCount: updatedCounts.get(pl.id)! } : pl
            );
            saveLocalPlaylists(next);
            return next;
          });
          setAllPlaylistTracks(flattenLocalPlaylistTracks());
        }
        return;
      }

      // Remove matching track from any user playlists in Firestore
      try {
        for (const pl of playlists.slice(0, 25)) {
          const safePlId = sanitizeId(pl.id);
          const trackRef = doc(db, 'users', uid, 'playlists', safePlId, 'tracks', safeTrackId);
          const snap = await getDoc(trackRef);
          if (!snap.exists()) continue;
          const plRef = doc(db, 'users', uid, 'playlists', safePlId);
          const plSnap = await getDoc(plRef);
          if (!plSnap.exists()) continue;
          const plData = plSnap.data() as Playlist;
          const batch = writeBatch(db);
          batch.delete(trackRef);
          batch.update(plRef, {
            trackCount: Math.max(0, (plData.trackCount || 1) - 1),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/playlists`);
      }
    },
    [uid, playlists, removeFavorite]
  );

  const loadPlaylistTracks = useCallback(
    async (playlistId: string): Promise<PlaylistTrackItem[]> => {
      if (!uid) {
        const map = loadLocalPlaylistTracksMap();
        return map[playlistId] || [];
      }
      const safeId = sanitizeId(playlistId);
      const path = `users/${uid}/playlists/${safeId}/tracks`;
      try {
        const q = query(
          collection(db, 'users', uid, 'playlists', safeId, 'tracks'),
          where('ownerId', '==', uid),
          orderBy('position', 'asc'),
          limit(200)
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PlaylistTrackItem, 'id'>),
        }));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    },
    [uid]
  );

  useEffect(() => {
    if (!uid) {
      setAllPlaylistTracks(flattenLocalPlaylistTracks());
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const lists = await Promise.all(
          playlists.slice(0, 25).map((pl) => loadPlaylistTracks(pl.id))
        );
        if (cancelled) return;
        const seen = new Set<string>();
        const merged: Track[] = [];
        for (const items of lists) {
          for (const item of items) {
            if (!item?.trackId || seen.has(item.trackId)) continue;
            seen.add(item.trackId);
            merged.push(playlistItemToTrack(item));
          }
        }
        setAllPlaylistTracks(merged);
      } catch {
        // ignore aggregate load failure
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, playlists, loadPlaylistTracks]);

  const importSyncedLibrary = useCallback(
    async (payload: {
      favorites: Track[];
      playlists: SyncedPlaylistInput[];
    }): Promise<SyncedImportSummary> => {
      let addedFavorites = 0;
      let syncedPlaylists = 0;
      let totalTracks = 0;

      // Combine explicit favorites + all tracks from every synced playlist so all songs appear in Library & Favorites
      const allIncomingFavorites: Track[] = [
        ...payload.favorites,
        ...payload.playlists.flatMap((pl) => pl.tracks || []),
      ];

      // 1. Sync favorite songs (deduped)
      const existingFavKeys = new Set(
        favorites.map((f) => `${f.title.toLowerCase()}::${f.artist.toLowerCase()}`)
      );

      if (!uid) {
        const currentFavs = loadLocalFavorites();
        const nextFavs = [...currentFavs];
        for (const t of allIncomingFavorites) {
          const safeId = sanitizeId(t.id);
          const key = `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
          if (
            nextFavs.some((f) => sanitizeId(f.id) === safeId) ||
            existingFavKeys.has(key)
          ) {
            continue;
          }
          existingFavKeys.add(key);
          nextFavs.unshift(t);
          addedFavorites++;
        }
        saveLocalFavorites(nextFavs);
        setFavorites(nextFavs);

        // 2. Sync playlists & their tracks (deduped by playlist name)
        const currentPls = loadLocalPlaylists();
        const nextPls = [...currentPls];
        const tracksMap = loadLocalPlaylistTracksMap();

        for (const incomingPl of payload.playlists) {
          const cleanName = incomingPl.name.trim().slice(0, 100);
          if (!cleanName || incomingPl.tracks.length === 0) continue;

          let existingPl = nextPls.find(
            (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
          );
          if (!existingPl) {
            const newId = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            existingPl = {
              id: newId,
              ownerId: 'local',
              name: cleanName,
              description: (incomingPl.description || '').slice(0, 300),
              coverUrl:
                incomingPl.artworkUrl ||
                incomingPl.tracks[0]?.artworkUrl ||
                '/src/assets/images/cover_analog_pulse_1797579573595.jpg',
              trackCount: 0,
            };
            nextPls.unshift(existingPl);
          }

          const plTracks = tracksMap[existingPl.id] ? [...tracksMap[existingPl.id]] : [];
          let pos = Date.now();
          for (const t of incomingPl.tracks) {
            const safeTrackId = sanitizeId(t.id);
            if (plTracks.some((x) => x.trackId === safeTrackId || x.id === t.id)) continue;
            plTracks.push({
              id: safeTrackId,
              ownerId: 'local',
              playlistId: existingPl.id,
              trackId: safeTrackId,
              title: t.title.slice(0, 200) || 'Untitled',
              artist: t.artist.slice(0, 150) || 'Unknown Artist',
              artworkUrl: t.artworkUrl.slice(0, 600),
              duration: Math.max(0, Math.min(86400, Math.round(t.duration || 0))),
              genre: (t.genre || 'Music').slice(0, 80),
              position: pos++,
            });
            totalTracks++;
          }
          tracksMap[existingPl.id] = plTracks;
          existingPl.trackCount = plTracks.length;
          syncedPlaylists++;
        }

        saveLocalPlaylists(nextPls);
        saveLocalPlaylistTracksMap(tracksMap);
        setPlaylists(nextPls);
        setAllPlaylistTracks(flattenLocalPlaylistTracks());

        return { addedFavorites, syncedPlaylists, totalTracks };
      }

      // Authenticated Firestore sync (batched, strictly bounded to Firestore rules)
      try {
        const existingFavsSnap = await getDocs(
          query(collection(db, 'users', uid, 'favorites'), where('ownerId', '==', uid), limit(500))
        );
        const existingFavIds = new Set<string>(existingFavsSnap.docs.map((d) => d.id));
        for (const d of existingFavsSnap.docs) {
          const data = d.data() as Partial<FavoriteDoc>;
          if (data.title && data.artist) {
            existingFavKeys.add(`${data.title.toLowerCase()}::${data.artist.toLowerCase()}`);
          }
        }

        const favsToInsert: ReturnType<typeof sanitizeTrackFields>[] = [];
        for (const t of allIncomingFavorites) {
          const safe = sanitizeTrackFields(t);
          const key = `${safe.title.toLowerCase()}::${safe.artist.toLowerCase()}`;
          if (existingFavIds.has(safe.trackId) || existingFavKeys.has(key)) continue;
          existingFavIds.add(safe.trackId);
          existingFavKeys.add(key);
          favsToInsert.push(safe);
        }

        for (let i = 0; i < favsToInsert.length; i += 200) {
          const chunk = favsToInsert.slice(i, i + 200);
          const batch = writeBatch(db);
          for (const safe of chunk) {
            const favRef = doc(db, 'users', uid, 'favorites', safe.trackId);
            batch.set(favRef, {
              ownerId: uid,
              trackId: safe.trackId,
              title: safe.title,
              artist: safe.artist,
              artworkUrl: safe.artworkUrl,
              duration: safe.duration,
              genre: safe.genre,
              createdAt: serverTimestamp(),
            });
          }
          await batch.commit();
          addedFavorites += chunk.length;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/favorites`);
      }

      try {
        const existingPlsSnap = await getDocs(
          query(collection(db, 'users', uid, 'playlists'), where('ownerId', '==', uid), limit(100))
        );
        const plByLowerName = new Map<string, { id: string; data: Playlist }>();
        for (const d of existingPlsSnap.docs) {
          const data = d.data() as Playlist;
          if (data.name) {
            plByLowerName.set(data.name.trim().toLowerCase(), { id: d.id, data });
          }
        }

        for (const incomingPl of payload.playlists) {
          const cleanName = incomingPl.name.trim().slice(0, 100);
          if (!cleanName || incomingPl.tracks.length === 0) continue;

          let targetId = plByLowerName.get(cleanName.toLowerCase())?.id;
          let currentCount = plByLowerName.get(cleanName.toLowerCase())?.data.trackCount || 0;
          let currentCover =
            plByLowerName.get(cleanName.toLowerCase())?.data.coverUrl || DEFAULT_COVER_URL;

          if (!targetId) {
            const newId = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            const safeCover = (
              incomingPl.artworkUrl ||
              incomingPl.tracks[0]?.artworkUrl ||
              DEFAULT_COVER_URL
            ).slice(0, 600);
            await setDoc(doc(db, 'users', uid, 'playlists', newId), {
              ownerId: uid,
              name: cleanName,
              description: (incomingPl.description || '').trim().slice(0, 300),
              coverUrl: safeCover,
              trackCount: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            targetId = newId;
            currentCount = 0;
            currentCover = safeCover;
            plByLowerName.set(cleanName.toLowerCase(), {
              id: targetId,
              data: {
                id: targetId,
                ownerId: uid,
                name: cleanName,
                description: (incomingPl.description || '').trim().slice(0, 300),
                coverUrl: safeCover,
                trackCount: 0,
              },
            });
          }

          const existingTracksSnap = await getDocs(
            query(
              collection(db, 'users', uid, 'playlists', targetId, 'tracks'),
              where('ownerId', '==', uid),
              limit(500)
            )
          );
          const existingTrackIds = new Set<string>(existingTracksSnap.docs.map((d) => d.id));
          let nextPos = Math.max(1, Math.min(100000, existingTracksSnap.size + 1));

          const tracksToInsert: ReturnType<typeof sanitizeTrackFields>[] = [];
          for (const t of incomingPl.tracks) {
            const safe = sanitizeTrackFields(t);
            if (existingTrackIds.has(safe.trackId)) continue;
            existingTrackIds.add(safe.trackId);
            tracksToInsert.push(safe);
          }

          if (tracksToInsert.length > 0) {
            const plRef = doc(db, 'users', uid, 'playlists', targetId);
            for (let i = 0; i < tracksToInsert.length; i += 200) {
              const chunk = tracksToInsert.slice(i, i + 200);
              const batch = writeBatch(db);
              for (const safe of chunk) {
                const trackRef = doc(db, 'users', uid, 'playlists', targetId, 'tracks', safe.trackId);
                batch.set(trackRef, {
                  ownerId: uid,
                  playlistId: targetId,
                  trackId: safe.trackId,
                  title: safe.title,
                  artist: safe.artist,
                  artworkUrl: safe.artworkUrl,
                  duration: safe.duration,
                  genre: safe.genre,
                  position: Math.min(100000, nextPos++),
                  addedAt: serverTimestamp(),
                });
              }
              currentCount = Math.min(5000, currentCount + chunk.length);
              const nextCover =
                currentCover === DEFAULT_COVER_URL && chunk[0]?.artworkUrl
                  ? chunk[0].artworkUrl
                  : currentCover.slice(0, 600);
              currentCover = nextCover;
              batch.update(plRef, {
                trackCount: currentCount,
                coverUrl: nextCover,
                updatedAt: serverTimestamp(),
              });
              await batch.commit();
              totalTracks += chunk.length;
            }
          }
          syncedPlaylists++;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/playlists`);
      }

      return { addedFavorites, syncedPlaylists, totalTracks };
    },
    [uid, favorites]
  );

  const value: CloudLibraryContextValue = {
    user,
    authReady,
    authBusy,
    authError,
    clearAuthError,
    signInWithGoogle,
    logout,
    preferences,
    updatePreferences,
    favorites,
    favoriteIds,
    toggleFavorite,
    removeFavorite,
    playlists,
    allPlaylistTracks,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    removeTrackFromLibrary,
    loadPlaylistTracks,
    importSyncedLibrary,
  };

  return <CloudLibraryContext.Provider value={value}>{children}</CloudLibraryContext.Provider>;
}

export function useCloudLibrary() {
  const ctx = useContext(CloudLibraryContext);
  if (!ctx) throw new Error('useCloudLibrary must be used within CloudLibraryProvider');
  return ctx;
}
