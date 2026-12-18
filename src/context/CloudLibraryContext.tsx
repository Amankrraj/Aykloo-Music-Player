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
  playlists: Playlist[];
  createPlaylist: (name: string, description?: string) => Promise<string | null>;
  renamePlaylist: (playlistId: string, name: string, description: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<boolean>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  loadPlaylistTracks: (playlistId: string) => Promise<PlaylistTrackItem[]>;
}

const CloudLibraryContext = createContext<CloudLibraryContextValue | null>(null);

function loadLocalPrefs(): Omit<UserPreferences, 'ownerId'> {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<Omit<UserPreferences, 'ownerId'>>;
    return {
      themeMode: parsed.themeMode === 'light' ? 'light' : 'dark',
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
  const [favorites, setFavorites] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  // Apply themeMode & reducedMotion classes to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.themeMode === 'dark') {
      root.classList.add('dark');
      document.body.className = 'bg-[#09090B] text-zinc-100 antialiased selection:bg-white/20';
    } else {
      root.classList.remove('dark');
      document.body.className = 'bg-[#EEF0F4] text-slate-900 antialiased selection:bg-slate-900/15';
    }

    if (preferences.reducedMotion) {
      root.classList.add('reduced-motion');
    } else {
      root.classList.remove('reduced-motion');
    }
  }, [preferences.themeMode, preferences.reducedMotion]);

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
        setFavorites([]);
        setPlaylists([]);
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
            themeMode: data.themeMode === 'light' ? 'light' : 'dark',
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
        setAuthError('Could not complete Google sign-in. Please try again.');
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
        themeMode: (patch.themeMode ?? preferences.themeMode) as ThemeMode,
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
      if (!uid) return false;
      const safeTrackId = sanitizeId(track.id);
      const favPath = `users/${uid}/favorites/${safeTrackId}`;
      const favRef = doc(db, 'users', uid, 'favorites', safeTrackId);
      try {
        if (favoriteIds.has(safeTrackId)) {
          await deleteDoc(favRef);
        } else {
          await setDoc(favRef, {
            ownerId: uid,
            trackId: safeTrackId,
            title: track.title.slice(0, 200) || 'Untitled',
            artist: track.artist.slice(0, 150) || 'Unknown Artist',
            artworkUrl: track.artworkUrl.slice(0, 600),
            duration: Math.max(0, Math.min(86400, Math.round(track.duration || 0))),
            genre: (track.genre || 'Music').slice(0, 80),
            createdAt: serverTimestamp(),
          });
        }
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, favPath);
      }
    },
    [uid, favoriteIds]
  );

  const createPlaylist = useCallback(
    async (name: string, description = ''): Promise<string | null> => {
      if (!uid) return null;
      const cleanName = name.trim().slice(0, 100);
      if (!cleanName) return null;
      const playlistId = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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
      if (!uid) return;
      const safeId = sanitizeId(playlistId);
      const cleanName = name.trim().slice(0, 100);
      if (!cleanName) return;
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
      if (!uid) return;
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
      if (!uid) return false;
      const safePlaylistId = sanitizeId(playlistId);
      const safeTrackId = sanitizeId(track.id);
      const trackPath = `users/${uid}/playlists/${safePlaylistId}/tracks/${safeTrackId}`;
      try {
        const plRef = doc(db, 'users', uid, 'playlists', safePlaylistId);
        const plSnap = await getDoc(plRef);
        if (!plSnap.exists()) return false;
        const plData = plSnap.data() as Playlist;

        const trackRef = doc(db, 'users', uid, 'playlists', safePlaylistId, 'tracks', safeTrackId);
        const existingTrack = await getDoc(trackRef);
        if (existingTrack.exists()) return true;

        const batch = writeBatch(db);
        batch.set(trackRef, {
          ownerId: uid,
          playlistId: safePlaylistId,
          trackId: safeTrackId,
          title: track.title.slice(0, 200) || 'Untitled',
          artist: track.artist.slice(0, 150) || 'Unknown Artist',
          artworkUrl: track.artworkUrl.slice(0, 600),
          duration: Math.max(0, Math.min(86400, Math.round(track.duration || 0))),
          genre: (track.genre || 'Music').slice(0, 80),
          position: Date.now(),
          addedAt: serverTimestamp(),
        });
        batch.update(plRef, {
          trackCount: Math.min(5000, (plData.trackCount || 0) + 1),
          coverUrl:
            plData.trackCount === 0 && track.artworkUrl
              ? track.artworkUrl.slice(0, 600)
              : plData.coverUrl,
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
      if (!uid) return;
      const safePlaylistId = sanitizeId(playlistId);
      const safeTrackId = sanitizeId(trackId);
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

  const loadPlaylistTracks = useCallback(
    async (playlistId: string): Promise<PlaylistTrackItem[]> => {
      if (!uid) return [];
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
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    loadPlaylistTracks,
  };

  return <CloudLibraryContext.Provider value={value}>{children}</CloudLibraryContext.Provider>;
}

export function useCloudLibrary() {
  const ctx = useContext(CloudLibraryContext);
  if (!ctx) throw new Error('useCloudLibrary must be used within CloudLibraryProvider');
  return ctx;
}
