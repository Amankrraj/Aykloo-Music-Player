import express from 'express';
import type { Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';
import {
  consumeOAuthState,
  createSpotifySession,
  deleteSpotifySession,
  getRedirectUri,
  getSpotifyCredentials,
  getSpotifySession,
  getSpotifySessionId,
  getValidSpotifyAccessToken,
  isSameTrustedOrigin,
  issueOAuthState,
  renderOAuthCallbackHtml,
} from './server/spotifyOAuth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const AUDIUS_BASE = 'https://api.audius.co/v1';
const SAAVN_BASE = 'https://www.jiosaavn.com/api.php';
const APP_NAME = 'Auris';
const TRACK_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

const SAAVN_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  cookie: 'L=hindi%2Cenglish%2Cpunjabi',
  'X-Forwarded-For': '49.36.128.1',
  Referer: 'https://www.jiosaavn.com/',
};

interface SaavnArtist {
  id?: string;
  name?: string;
}

interface SaavnSongRaw {
  id?: string;
  title?: string;
  song?: string;
  subtitle?: string;
  image?: string;
  language?: string;
  year?: string | number;
  play_count?: string | number;
  more_info?: {
    duration?: string | number;
    encrypted_media_url?: string;
    '320kbps'?: string | boolean;
    language?: string;
    singers?: string;
    music?: string;
    album?: string;
    album_id?: string;
    artistMap?: {
      primary_artists?: SaavnArtist[];
      artists?: SaavnArtist[];
    };
  };
}

interface AudiusUser {
  id?: string;
  name?: string;
  handle?: string;
  is_verified?: boolean;
}

interface AudiusArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface AudiusTrack {
  id?: string;
  title?: string;
  genre?: string;
  mood?: string;
  tags?: string;
  duration?: number;
  play_count?: number;
  favorite_count?: number;
  is_downloadable?: boolean;
  bpm?: number | null;
  release_date?: string | null;
  artwork?: AudiusArtwork | null;
  user?: AudiusUser | null;
}

export interface NormalizedTrack {
  id: string;
  title: string;
  artist: string;
  artistHandle: string;
  verified: boolean;
  genre: string;
  mood: string;
  albumId?: string;
  albumName?: string;
  year?: string;
  duration: number;
  playCount: number;
  favoriteCount: number;
  bpm: number | null;
  artworkUrl: string;
  artworkLargeUrl: string;
  streamUrl: string;
  downloadUrl: string;
  audioSpec: string;
}

interface CachedSaavnEntry {
  encUrl: string;
  resolvedUrl?: string;
  expiresAt: number;
}

const saavnMediaCache = new Map<string, CachedSaavnEntry>();

function decodeEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeFilename(input: string): string {
  return (
    input
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'Auris-Track'
  );
}

function isAllowedArtworkUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function capitalizeWord(str: string): string {
  if (!str) return 'Music';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function normalizeSaavnTrack(raw: SaavnSongRaw, genreHint?: string): NormalizedTrack | null {
  const rawId = raw?.id?.trim();
  if (!rawId || !TRACK_ID_REGEX.test(rawId)) return null;
  const rawTitle = raw.title || raw.song;
  const encUrl = raw.more_info?.encrypted_media_url;
  if (!rawTitle || !encUrl) return null;

  const trackId = `js_${rawId}`;
  saavnMediaCache.set(trackId, {
    encUrl,
    expiresAt: Date.now() + 60 * 60 * 1000,
  });

  const title = decodeEntities(rawTitle);
  const primaryArtists =
    raw.more_info?.artistMap?.primary_artists?.map((a) => a.name).filter(Boolean) || [];
  const rawArtist =
    primaryArtists.slice(0, 2).join(', ') ||
    raw.more_info?.singers ||
    raw.more_info?.music ||
    raw.subtitle?.split('-')[0] ||
    'Featured Artist';
  const artist = decodeEntities(rawArtist) || 'Featured Artist';

  const durationNum = Number(raw.more_info?.duration || 0);
  const duration = Number.isFinite(durationNum) && durationNum > 0 ? Math.round(durationNum) : 0;
  if (duration < 15) return null;

  const playCountNum = Number(raw.play_count || 0);
  const rawImg = (raw.image || '').replace(/^http:/, 'https:');
  const mediumImg = rawImg ? rawImg.replace(/150x150|50x50/g, '500x500') : '';
  const proxiedMedium = mediumImg
    ? `/api/artwork?url=${encodeURIComponent(mediumImg)}`
    : '/src/assets/images/cover_midnight_ambient_1797579574246.jpg';

  const lang = raw.language || raw.more_info?.language || '';
  const genreLabel = genreHint || (lang ? capitalizeWord(lang) : 'Popular');
  const is320 = raw.more_info?.['320kbps'] === 'true' || raw.more_info?.['320kbps'] === true;
  const albumName = decodeEntities(raw.more_info?.album || '');
  const albumId = raw.more_info?.album_id?.trim() || undefined;
  const year = raw.year ? String(raw.year) : undefined;

  return {
    id: trackId,
    title,
    artist,
    artistHandle: artist.toLowerCase().replace(/[^a-z0-9]+/g, ''),
    verified: true,
    genre: genreLabel,
    mood: albumName,
    albumId,
    albumName: albumName || undefined,
    year,
    duration,
    playCount: Number.isFinite(playCountNum) ? playCountNum : 0,
    favoriteCount: 0,
    bpm: null,
    artworkUrl: proxiedMedium,
    artworkLargeUrl: proxiedMedium,
    streamUrl: `/api/tracks/${encodeURIComponent(trackId)}/stream`,
    downloadUrl: `/api/tracks/${encodeURIComponent(trackId)}/download?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`,
    audioSpec: is320 ? '320 kbps AAC · 44.1 kHz' : '160 kbps AAC · 44.1 kHz',
  };
}

function normalizeAudiusTrack(t: AudiusTrack): NormalizedTrack | null {
  if (!t || !t.id || !TRACK_ID_REGEX.test(t.id) || !t.title) return null;
  const rawMediumArt = t.artwork?.['480x480'] || t.artwork?.['150x150'] || '';
  const rawLargeArt = t.artwork?.['1000x1000'] || rawMediumArt;

  const proxiedMedium = rawMediumArt
    ? `/api/artwork?url=${encodeURIComponent(rawMediumArt)}`
    : '/src/assets/images/cover_midnight_ambient_1797579574246.jpg';
  const proxiedLarge = rawLargeArt
    ? `/api/artwork?url=${encodeURIComponent(rawLargeArt)}`
    : proxiedMedium;

  const artistName = t.user?.name?.trim() || t.user?.handle?.trim() || 'Independent Artist';

  return {
    id: t.id,
    title: t.title.trim(),
    artist: artistName,
    artistHandle: t.user?.handle || '',
    verified: Boolean(t.user?.is_verified),
    genre: t.genre?.trim() || 'Electronic',
    mood: t.mood?.trim() || '',
    duration:
      typeof t.duration === 'number' && Number.isFinite(t.duration)
        ? Math.max(0, Math.round(t.duration))
        : 0,
    playCount: typeof t.play_count === 'number' ? t.play_count : 0,
    favoriteCount: typeof t.favorite_count === 'number' ? t.favorite_count : 0,
    bpm: typeof t.bpm === 'number' && t.bpm > 0 ? Math.round(t.bpm) : null,
    artworkUrl: proxiedMedium,
    artworkLargeUrl: proxiedLarge,
    streamUrl: `/api/tracks/${encodeURIComponent(t.id)}/stream`,
    downloadUrl: `/api/tracks/${encodeURIComponent(t.id)}/download?title=${encodeURIComponent(t.title.trim())}&artist=${encodeURIComponent(artistName)}`,
    audioSpec: '320 kbps MP3 · 44.1 kHz',
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15000
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSaavnPlaylist(listId: string, genreHint?: string, limit = 25): Promise<NormalizedTrack[]> {
  try {
    const resp = await fetchWithTimeout(
      `${SAAVN_BASE}?__call=playlist.getDetails&listid=${encodeURIComponent(listId)}&api_version=4&_format=json&_marker=0&ctx=web6dot0`,
      { headers: SAAVN_HEADERS },
      10000
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as { list?: SaavnSongRaw[] };
    const list = Array.isArray(data.list) ? data.list : [];
    return list
      .slice(0, limit)
      .map((item) => normalizeSaavnTrack(item, genreHint))
      .filter((t): t is NormalizedTrack => t !== null);
  } catch {
    return [];
  }
}

async function searchSaavnSongs(query: string, limit = 24, genreHint?: string): Promise<NormalizedTrack[]> {
  try {
    const resp = await fetchWithTimeout(
      `${SAAVN_BASE}?__call=search.getResults&q=${encodeURIComponent(query)}&p=1&n=${limit}&_format=json&_marker=0&api_version=4&ctx=web6dot0`,
      { headers: SAAVN_HEADERS },
      10000
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as { results?: SaavnSongRaw[] };
    const list = Array.isArray(data.results) ? data.results : [];
    return list
      .map((item) => normalizeSaavnTrack(item, genreHint))
      .filter((t): t is NormalizedTrack => t !== null);
  } catch {
    return [];
  }
}

async function searchAudiusSongs(query: string, limit = 10): Promise<NormalizedTrack[]> {
  try {
    const params = new URLSearchParams({
      query,
      app_name: APP_NAME,
      limit: String(limit),
    });
    const upstream = await fetchWithTimeout(`${AUDIUS_BASE}/tracks/search?${params.toString()}`, {}, 9000);
    if (!upstream.ok) return [];
    const payload = (await upstream.json()) as { data?: AudiusTrack[] };
    return (payload.data || [])
      .map(normalizeAudiusTrack)
      .filter((item): item is NormalizedTrack => item !== null && item.duration > 10);
  } catch {
    return [];
  }
}

async function fetchAudiusTrending(genre?: string, time = 'week', limit = 15): Promise<NormalizedTrack[]> {
  try {
    const params = new URLSearchParams({
      app_name: APP_NAME,
      time,
      limit: String(limit),
    });
    if (genre && genre.toLowerCase() !== 'all') {
      params.set('genre', genre);
    }
    const upstream = await fetchWithTimeout(`${AUDIUS_BASE}/tracks/trending?${params.toString()}`, {}, 9000);
    if (!upstream.ok) return [];
    const payload = (await upstream.json()) as { data?: AudiusTrack[] };
    return (payload.data || [])
      .map(normalizeAudiusTrack)
      .filter((item): item is NormalizedTrack => item !== null && item.duration > 10);
  } catch {
    return [];
  }
}

function dedupeTracks(lists: NormalizedTrack[][], max = 48): NormalizedTrack[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const out: NormalizedTrack[] = [];

  for (const list of lists) {
    for (const track of list) {
      const dedupeKey = `${track.title.toLowerCase()}::${track.artist.toLowerCase()}`;
      if (seenIds.has(track.id) || seenKeys.has(dedupeKey)) continue;
      seenIds.add(track.id);
      seenKeys.add(dedupeKey);
      out.push(track);
      if (out.length >= max) return out;
    }
  }
  return out;
}

function interleaveLists(lists: NormalizedTrack[][], max = 40): NormalizedTrack[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const out: NormalizedTrack[] = [];
  const maxLen = Math.max(0, ...lists.map((l) => l.length));

  for (let i = 0; i < maxLen; i++) {
    for (const list of lists) {
      const track = list[i];
      if (!track) continue;
      const dedupeKey = `${track.title.toLowerCase()}::${track.artist.toLowerCase()}`;
      if (seenIds.has(track.id) || seenKeys.has(dedupeKey)) continue;
      seenIds.add(track.id);
      seenKeys.add(dedupeKey);
      out.push(track);
      if (out.length >= max) return out;
    }
  }
  return out;
}

async function resolveSaavnMediaUrl(trackId: string): Promise<string | null> {
  const cached = saavnMediaCache.get(trackId);
  if (cached?.resolvedUrl && cached.expiresAt > Date.now()) {
    return cached.resolvedUrl;
  }

  let encUrl = cached?.encUrl;
  const rawId = trackId.slice(3); // remove 'js_'

  if (!encUrl) {
    const detailsResp = await fetchWithTimeout(
      `${SAAVN_BASE}?__call=song.getDetails&pids=${encodeURIComponent(rawId)}&api_version=4&_format=json&_marker=0&ctx=web6dot0`,
      { headers: SAAVN_HEADERS },
      10000
    );
    if (!detailsResp.ok) return null;
    const detailsJson = (await detailsResp.json()) as { songs?: SaavnSongRaw[] };
    const songObj = detailsJson.songs?.[0];
    encUrl = songObj?.more_info?.encrypted_media_url;
  }

  if (!encUrl) return null;

  const authResp = await fetchWithTimeout(
    `${SAAVN_BASE}?__call=song.generateAuthToken&url=${encodeURIComponent(encUrl)}&bitrate=320&api_version=4&_format=json&ctx=web6dot0&_marker=0`,
    { headers: SAAVN_HEADERS },
    10000
  );
  if (!authResp.ok) return null;
  const authJson = (await authResp.json()) as { auth_url?: string };
  if (!authJson.auth_url) return null;

  // Direct aac.saavncdn.com path streams seamlessly with HTTP 206 Range requests
  const cleanAac = authJson.auth_url.replace('web.saavncdn.com', 'aac.saavncdn.com').split('?')[0];

  saavnMediaCache.set(trackId, {
    encUrl,
    resolvedUrl: cleanAac,
    expiresAt: Date.now() + 45 * 60 * 1000,
  });

  return cleanAac;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'aykloo-audio-proxy' });
  });

  // --- Spotify OAuth 2.0 & Sync Endpoints ---
  app.get('/api/auth/status', (req: Request, res: Response) => {
    const { configured } = getSpotifyCredentials();
    const sessionId = getSpotifySessionId(req);
    const session = getSpotifySession(sessionId);
    res.json({
      configured,
      connected: Boolean(session),
      redirectUri: getRedirectUri(),
      profile: session?.profile || null,
    });
  });

  app.get('/api/auth/url', (_req: Request, res: Response) => {
    const { clientId, configured } = getSpotifyCredentials();
    const redirectUri = getRedirectUri();
    if (!configured) {
      return res.status(503).json({
        configured: false,
        redirectUri,
        error: 'Spotify OAuth secrets (SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET) are not configured yet.',
      });
    }

    const state = issueOAuthState(res);
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: 'user-read-private user-library-read playlist-read-private playlist-read-collaborative',
      state,
      show_dialog: 'true',
    });

    res.json({
      configured: true,
      redirectUri,
      url: `https://accounts.spotify.com/authorize?${params.toString()}`,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';

    if (errorParam) {
      return res.status(400).send(renderOAuthCallbackHtml(false, `Spotify returned: ${errorParam}`));
    }

    if (!code || !state || !consumeOAuthState(req, res, state)) {
      return res.status(400).send(renderOAuthCallbackHtml(false, 'Invalid or expired authorization state.'));
    }

    const { clientId, clientSecret, configured } = getSpotifyCredentials();
    if (!configured) {
      return res.status(500).send(renderOAuthCallbackHtml(false, 'Spotify OAuth credentials are missing on the server.'));
    }

    try {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      const tokenBody = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri(),
      });

      const tokenResp = await fetchWithTimeout(
        'https://accounts.spotify.com/api/token',
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: tokenBody.toString(),
        },
        12000
      );

      if (!tokenResp.ok) {
        return res.status(500).send(renderOAuthCallbackHtml(false, 'Failed to exchange Spotify authorization code.'));
      }

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };

      if (!tokenData.access_token) {
        return res.status(500).send(renderOAuthCallbackHtml(false, 'Spotify did not issue an access token.'));
      }

      const profileResp = await fetchWithTimeout(
        'https://api.spotify.com/v1/me',
        {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        },
        10000
      );

      let profile = { id: 'spotify-user', displayName: 'Spotify Listener', imageUrl: '' };
      if (profileResp.ok) {
        const me = (await profileResp.json()) as {
          id?: string;
          display_name?: string;
          images?: Array<{ url?: string }>;
        };
        const rawAvatar = me.images?.[0]?.url || '';
        profile = {
          id: me.id || 'spotify-user',
          displayName: me.display_name || me.id || 'Spotify Listener',
          imageUrl: rawAvatar && isAllowedArtworkUrl(rawAvatar)
            ? `/api/artwork?url=${encodeURIComponent(rawAvatar)}`
            : '',
        };
      }

      createSpotifySession(res, {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || '',
        expiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
        profile,
      });

      return res.status(200).send(renderOAuthCallbackHtml(true));
    } catch {
      return res.status(500).send(renderOAuthCallbackHtml(false, 'Unexpected error completing Spotify login.'));
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!isSameTrustedOrigin(req)) {
      return res.status(403).json({ error: 'Forbidden origin' });
    }
    deleteSpotifySession(req, res);
    res.json({ ok: true });
  });

  interface SpotifyRawTrack {
    id?: string;
    name?: string;
    duration_ms?: number;
    artists?: Array<{ name?: string }>;
    album?: {
      name?: string;
      release_date?: string;
      images?: Array<{ url?: string }>;
    };
  }

  function mapSpotifyTrack(raw: SpotifyRawTrack | null | undefined) {
    if (!raw || !raw.id || !raw.name) return null;
    const rawImg = raw.album?.images?.[0]?.url || '';
    const artworkUrl =
      rawImg && isAllowedArtworkUrl(rawImg)
        ? `/api/artwork?url=${encodeURIComponent(rawImg)}`
        : '/src/assets/images/cover_midnight_ambient_1797579574246.jpg';
    const artist =
      raw.artists?.map((a) => a.name).filter(Boolean).slice(0, 2).join(', ') || 'Spotify Artist';
    return {
      spotifyId: raw.id,
      title: raw.name,
      artist,
      albumName: raw.album?.name || '',
      year: raw.album?.release_date ? raw.album.release_date.slice(0, 4) : '',
      duration: Math.max(0, Math.round((raw.duration_ms || 0) / 1000)),
      artworkUrl,
    };
  }

  app.get('/api/spotify/library', async (req: Request, res: Response) => {
    const sessionId = getSpotifySessionId(req);
    const session = getSpotifySession(sessionId);
    const accessToken = await getValidSpotifyAccessToken(sessionId);
    if (!session || !accessToken) {
      return res.status(401).json({ error: 'Spotify session expired or not connected' });
    }

    try {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [tracksResp, playlistsResp] = await Promise.all([
        fetchWithTimeout('https://api.spotify.com/v1/me/tracks?limit=50', { headers }, 12000),
        fetchWithTimeout('https://api.spotify.com/v1/me/playlists?limit=25', { headers }, 12000),
      ]);

      if (tracksResp.status === 401 || playlistsResp.status === 401) {
        return res.status(401).json({ error: 'Spotify authorization expired. Please reconnect.' });
      }

      const likedTracks: Array<NonNullable<ReturnType<typeof mapSpotifyTrack>>> = [];
      if (tracksResp.ok) {
        const data = (await tracksResp.json()) as {
          items?: Array<{ track?: SpotifyRawTrack | null }>;
        };
        for (const item of data.items || []) {
          const mapped = mapSpotifyTrack(item.track);
          if (mapped) likedTracks.push(mapped);
        }
      }

      const playlists: Array<{
        id: string;
        name: string;
        description: string;
        owner: string;
        trackCount: number;
        artworkUrl: string;
      }> = [];
      if (playlistsResp.ok) {
        const data = (await playlistsResp.json()) as {
          items?: Array<{
            id?: string;
            name?: string;
            description?: string;
            owner?: { display_name?: string };
            tracks?: { total?: number };
            images?: Array<{ url?: string }>;
          }>;
        };
        for (const pl of data.items || []) {
          if (!pl?.id || !pl.name) continue;
          const rawImg = pl.images?.[0]?.url || '';
          playlists.push({
            id: pl.id,
            name: pl.name,
            description: decodeEntities(pl.description || ''),
            owner: pl.owner?.display_name || 'Spotify',
            trackCount: pl.tracks?.total || 0,
            artworkUrl:
              rawImg && isAllowedArtworkUrl(rawImg)
                ? `/api/artwork?url=${encodeURIComponent(rawImg)}`
                : '/src/assets/images/cover_midnight_ambient_1797579574246.jpg',
          });
        }
      }

      res.json({
        profile: session.profile,
        likedTracks,
        playlists,
      });
    } catch {
      res.status(502).json({ error: 'Unable to sync Spotify library right now.' });
    }
  });

  app.get('/api/spotify/playlists/:id/tracks', async (req: Request, res: Response) => {
    const playlistId = String(req.params.id || '').trim();
    if (!TRACK_ID_REGEX.test(playlistId)) {
      return res.status(400).json({ error: 'Invalid Spotify playlist ID' });
    }

    const sessionId = getSpotifySessionId(req);
    const accessToken = await getValidSpotifyAccessToken(sessionId);
    if (!accessToken) {
      return res.status(401).json({ error: 'Spotify session expired or not connected' });
    }

    try {
      const upstream = await fetchWithTimeout(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=50`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        12000
      );
      if (upstream.status === 401) {
        return res.status(401).json({ error: 'Spotify authorization expired' });
      }
      if (!upstream.ok) {
        return res.status(502).json({ error: 'Failed to load Spotify playlist tracks' });
      }

      const data = (await upstream.json()) as {
        items?: Array<{ track?: SpotifyRawTrack | null }>;
      };
      const tracks = (data.items || [])
        .map((item) => mapSpotifyTrack(item.track))
        .filter((t): t is NonNullable<ReturnType<typeof mapSpotifyTrack>> => t !== null);

      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Unable to fetch Spotify playlist tracks' });
    }
  });

  app.get('/api/spotify/match', async (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim() : '';
    if (!title) {
      return res.status(400).json({ error: 'Track title is required' });
    }

    const cleanTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, '').trim() || title;
    const primaryArtist = artist.split(',')[0].trim();
    const query = `${cleanTitle} ${primaryArtist}`.trim().slice(0, 120);

    try {
      const [saavnHits, audiusHits] = await Promise.all([
        searchSaavnSongs(query, 5),
        searchAudiusSongs(query, 3),
      ]);
      const best = saavnHits[0] || audiusHits[0] || null;
      res.json({ track: best });
    } catch {
      res.status(502).json({ error: 'Unable to match track' });
    }
  });

  app.post('/api/spotify/match-batch', async (req: Request, res: Response) => {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const items = rawItems.slice(0, 20) as Array<{ title?: string; artist?: string }>;
    if (items.length === 0) {
      return res.json({ tracks: [] });
    }

    try {
      const resolved = await Promise.all(
        items.map(async (item) => {
          const title = typeof item.title === 'string' ? item.title.trim() : '';
          const artist = typeof item.artist === 'string' ? item.artist.trim() : '';
          if (!title) return null;
          const cleanTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, '').trim() || title;
          const primaryArtist = artist.split(',')[0].trim();
          const query = `${cleanTitle} ${primaryArtist}`.trim().slice(0, 120);
          const saavnHits = await searchSaavnSongs(query, 2);
          if (saavnHits[0]) return saavnHits[0];
          const audiusHits = await searchAudiusSongs(query, 2);
          return audiusHits[0] || null;
        })
      );
      res.json({ tracks: resolved.filter((t): t is NormalizedTrack => t !== null) });
    } catch {
      res.status(502).json({ error: 'Batch match failed' });
    }
  });

  app.get('/api/tracks/trending', async (req: Request, res: Response) => {
    try {
      const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : 'All';
      const time =
        typeof req.query.time === 'string' && ['week', 'month', 'allTime'].includes(req.query.time)
          ? req.query.time
          : 'week';

      const g = genre.toLowerCase();
      let tracks: NormalizedTrack[] = [];

      if (!genre || g === 'all') {
        const [intl, hindi, punjabi, trendingToday] = await Promise.all([
          fetchSaavnPlaylist('1134595537', 'International', 14),
          fetchSaavnPlaylist('1134543272', 'Hindi', 14),
          fetchSaavnPlaylist('1134543511', 'Punjabi', 12),
          fetchSaavnPlaylist('110858205', 'Trending', 14),
        ]);
        tracks = interleaveLists([intl, trendingToday, hindi, punjabi], 42);
      } else if (g === 'international') {
        const [intl, chartbusters] = await Promise.all([
          fetchSaavnPlaylist('1134595537', 'International', 25),
          fetchSaavnPlaylist('1302090358', 'International', 25),
        ]);
        tracks = dedupeTracks([intl, chartbusters], 40);
      } else if (g === 'hindi') {
        const [hindiHits, hindiRomance, hindiSearched] = await Promise.all([
          fetchSaavnPlaylist('1134543272', 'Hindi', 24),
          fetchSaavnPlaylist('903166403', 'Hindi', 15),
          fetchSaavnPlaylist('946682072', 'Hindi', 15),
        ]);
        tracks = dedupeTracks([hindiHits, hindiSearched, hindiRomance], 42);
      } else if (g === 'punjabi') {
        const [punjabiHits, punjabiSearched] = await Promise.all([
          fetchSaavnPlaylist('1134543511', 'Punjabi', 25),
          fetchSaavnPlaylist('946945296', 'Punjabi', 20),
        ]);
        tracks = dedupeTracks([punjabiHits, punjabiSearched], 40);
      } else if (g === 'pop') {
        const [intlPop, chartbusters, loveEng] = await Promise.all([
          fetchSaavnPlaylist('1134595537', 'Pop', 22),
          fetchSaavnPlaylist('945969391', 'Pop', 18),
          fetchSaavnPlaylist('87510850', 'Pop', 15),
        ]);
        tracks = dedupeTracks([intlPop, chartbusters, loveEng], 40);
      } else if (g === 'electronic') {
        const [edmChart, audiusEdm] = await Promise.all([
          fetchSaavnPlaylist('142311985', 'Electronic', 26),
          fetchAudiusTrending('Electronic', time, 14),
        ]);
        tracks = dedupeTracks([edmChart, audiusEdm], 38);
      } else if (g === 'hip-hop/rap' || g === 'hip-hop') {
        const [hiphopList, rapSearch, audiusHipHop] = await Promise.all([
          fetchSaavnPlaylist('87109788', 'Hip-Hop/Rap', 20),
          searchSaavnSongs('Hip Hop Rap Hits', 15, 'Hip-Hop/Rap'),
          fetchAudiusTrending('Hip-Hop/Rap', time, 10),
        ]);
        tracks = dedupeTracks([hiphopList, rapSearch, audiusHipHop], 36);
      } else if (g === 'lo-fi' || g === 'lofi') {
        const [lofiHindi, lofiChill, audiusLofi] = await Promise.all([
          searchSaavnSongs('Lofi Chill Beats', 18, 'Lo-Fi'),
          searchSaavnSongs('Hindi Lofi Slowed', 14, 'Lo-Fi'),
          fetchAudiusTrending('Lo-Fi', time, 10),
        ]);
        tracks = dedupeTracks([lofiChill, lofiHindi, audiusLofi], 36);
      } else if (g === 'rock') {
        const [rockSaavn, audiusRock] = await Promise.all([
          searchSaavnSongs('Rock Classic Hits Linkin Park Coldplay', 24, 'Rock'),
          fetchAudiusTrending('Rock', time, 12),
        ]);
        tracks = dedupeTracks([rockSaavn, audiusRock], 34);
      } else if (g === 'ambient') {
        const [ambientSaavn, audiusAmbient] = await Promise.all([
          searchSaavnSongs('Ambient Piano Instrumental', 20, 'Ambient'),
          fetchAudiusTrending('Ambient', time, 14),
        ]);
        tracks = dedupeTracks([ambientSaavn, audiusAmbient], 34);
      } else {
        const [saavnGenre, audiusGenre] = await Promise.all([
          searchSaavnSongs(genre, 24, genre),
          fetchAudiusTrending(genre, time, 12),
        ]);
        tracks = dedupeTracks([saavnGenre, audiusGenre], 34);
      }

      if (tracks.length === 0) {
        tracks = await fetchAudiusTrending(genre === 'All' ? '' : genre, time, 25);
      }

      res.json({ tracks });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load trending tracks';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/tracks/search', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!q) {
        return res.json({ tracks: [] });
      }
      if (q.length > 120) {
        return res.status(400).json({ error: 'Search query too long' });
      }

      const [saavnTracks, audiusTracks] = await Promise.all([
        searchSaavnSongs(q, 24),
        searchAudiusSongs(q, 8),
      ]);

      const tracks = dedupeTracks([saavnTracks, audiusTracks], 32);
      res.json({ tracks });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Search failed';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/albums/:id', async (req: Request, res: Response) => {
    const albumId = String(req.params.id || '').trim();
    if (!TRACK_ID_REGEX.test(albumId)) {
      return res.status(400).json({ error: 'Invalid album ID' });
    }

    try {
      const upstream = await fetchWithTimeout(
        `${SAAVN_BASE}?__call=content.getAlbumDetails&albumid=${encodeURIComponent(albumId)}&api_version=4&_format=json&_marker=0&ctx=web6dot0`,
        { headers: SAAVN_HEADERS },
        10000
      );
      if (!upstream.ok) {
        return res.status(502).json({ error: 'Album lookup failed' });
      }
      const data = (await upstream.json()) as {
        id?: string;
        title?: string;
        subtitle?: string;
        year?: string | number;
        image?: string;
        list?: SaavnSongRaw[];
        more_info?: {
          artistMap?: { primary_artists?: SaavnArtist[] };
        };
      };

      const rawImg = (data.image || '').replace(/^http:/, 'https:').replace(/150x150|50x50/g, '500x500');
      const artworkUrl = rawImg
        ? `/api/artwork?url=${encodeURIComponent(rawImg)}`
        : '/src/assets/images/cover_midnight_ambient_1797579574246.jpg';

      const tracks = (Array.isArray(data.list) ? data.list : [])
        .map((item) => normalizeSaavnTrack(item))
        .filter((t): t is NormalizedTrack => t !== null);

      const artist = decodeEntities(
        data.more_info?.artistMap?.primary_artists?.map((a) => a.name).filter(Boolean).slice(0, 2).join(', ') ||
          data.subtitle ||
          tracks[0]?.artist ||
          'Artist'
      );

      res.json({
        album: {
          id: data.id || albumId,
          title: decodeEntities(data.title || tracks[0]?.albumName || 'Album'),
          artist,
          year: String(data.year || tracks[0]?.year || '2025'),
          songCount: tracks.length,
          artworkUrl,
          tracks,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load album';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/tracks/:id/stream', async (req: Request, res: Response) => {
    const trackId = String(req.params.id || '');
    if (!TRACK_ID_REGEX.test(trackId)) {
      return res.status(400).json({ error: 'Invalid track ID' });
    }

    try {
      const headers: Record<string, string> = {};
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }

      let upstreamUrl = '';
      if (trackId.startsWith('js_')) {
        const resolved = await resolveSaavnMediaUrl(trackId);
        if (!resolved) {
          return res.status(404).json({ error: 'Track audio not found' });
        }
        upstreamUrl = resolved;
      } else {
        upstreamUrl = `${AUDIUS_BASE}/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
      }

      let upstream = await fetchWithTimeout(
        upstreamUrl,
        { headers, redirect: 'follow' },
        25000
      );

      // Fallback from 320 kbps to 160 kbps AAC if an older track lacks 320 kbps asset
      if (!upstream.ok && upstream.status !== 206 && trackId.startsWith('js_') && upstreamUrl.includes('_320.mp4')) {
        upstream = await fetchWithTimeout(
          upstreamUrl.replace('_320.mp4', '_160.mp4'),
          { headers, redirect: 'follow' },
          25000
        );
      }

      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status === 404 ? 404 : 502).json({ error: 'Stream unavailable' });
      }

      res.status(upstream.status);
      const forwardHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
      for (const h of forwardHeaders) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      if (!upstream.headers.get('content-type')) {
        res.setHeader('Content-Type', trackId.startsWith('js_') ? 'audio/mp4' : 'audio/mpeg');
      }
      res.setHeader('Cache-Control', 'public, max-age=3600');

      if (!upstream.body) {
        return res.end();
      }
      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Audio stream error' });
      }
    }
  });

  app.get('/api/tracks/:id/download', async (req: Request, res: Response) => {
    const trackId = String(req.params.id || '');
    if (!TRACK_ID_REGEX.test(trackId)) {
      return res.status(400).json({ error: 'Invalid track ID' });
    }

    const title = typeof req.query.title === 'string' ? req.query.title : 'Track';
    const artist = typeof req.query.artist === 'string' ? req.query.artist : 'Artist';
    const safeName = sanitizeFilename(`${artist} - ${title}`);

    try {
      let upstreamUrl = '';
      if (trackId.startsWith('js_')) {
        const resolved = await resolveSaavnMediaUrl(trackId);
        if (!resolved) {
          return res.status(404).json({ error: 'Download unavailable for this track' });
        }
        upstreamUrl = resolved;
      } else {
        upstreamUrl = `${AUDIUS_BASE}/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
      }

      let upstream = await fetchWithTimeout(upstreamUrl, { redirect: 'follow' }, 45000);
      if (!upstream.ok && trackId.startsWith('js_') && upstreamUrl.includes('_320.mp4')) {
        upstream = await fetchWithTimeout(
          upstreamUrl.replace('_320.mp4', '_160.mp4'),
          { redirect: 'follow' },
          45000
        );
      }

      if (!upstream.ok) {
        return res.status(502).json({ error: 'Download unavailable for this track' });
      }

      const contentType = upstream.headers.get('content-type') || (trackId.startsWith('js_') ? 'audio/mp4' : 'audio/mpeg');
      const ext = contentType.includes('mp4') || contentType.includes('aac') ? 'm4a' : 'mp3';

      res.setHeader('Content-Type', contentType);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.${ext}"`);

      if (!upstream.body) {
        return res.end();
      }
      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Failed to download audio' });
      }
    }
  });

  app.get('/api/lyrics', async (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim() : '';
    if (!title) {
      return res.status(400).json({ error: 'Track title is required' });
    }

    try {
      const cleanTitle = title.replace(/\(From\s+"[^"]+"\)/gi, '').replace(/\[[^\]]+\]/g, '').trim();
      const params = new URLSearchParams({
        track_name: (cleanTitle || title).slice(0, 140),
      });
      if (artist) {
        params.set('artist_name', artist.split(',')[0].trim().slice(0, 100));
      }

      const upstream = await fetchWithTimeout(
        `https://lrclib.net/api/search?${params.toString()}`,
        {
          headers: {
            'User-Agent': 'AurisWeb/1.0 (https://auris.shehriyar.ink)',
          },
        },
        8000
      );

      if (!upstream.ok) {
        return res.json({ syncedLyrics: null, plainLyrics: null, instrumental: false });
      }

      const list = (await upstream.json()) as Array<{
        instrumental?: boolean;
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
      }>;

      const best =
        list.find((item) => Boolean(item.syncedLyrics)) ||
        list.find((item) => Boolean(item.plainLyrics)) ||
        list[0];

      res.json({
        instrumental: Boolean(best?.instrumental),
        syncedLyrics: best?.syncedLyrics || null,
        plainLyrics: best?.plainLyrics || null,
      });
    } catch {
      res.json({ syncedLyrics: null, plainLyrics: null, instrumental: false });
    }
  });

  app.get('/api/artwork', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl || !isAllowedArtworkUrl(rawUrl)) {
      return res.status(400).json({ error: 'Invalid artwork URL' });
    }

    try {
      const upstream = await fetchWithTimeout(rawUrl, { redirect: 'follow' }, 10000);
      const contentType = upstream.headers.get('content-type') || '';
      if (!upstream.ok || !contentType.startsWith('image/')) {
        return res.redirect('/src/assets/images/cover_midnight_ambient_1797579574246.jpg');
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');

      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.send(buffer);
    } catch {
      res.redirect('/src/assets/images/cover_midnight_ambient_1797579574246.jpg');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Auris server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
