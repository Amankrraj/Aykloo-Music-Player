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
} from './server/spotifyOAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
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
  resolvedUrls?: string[];
  expiresAt: number;
}

const saavnMediaCache = new Map<string, CachedSaavnEntry>();

function upgradeArtworkUrl(rawUrl: string): string {
  const httpsUrl = (rawUrl || '').trim().replace(/^http:/i, 'https:');
  if (!httpsUrl) return '';
  // JioSaavn CDN thumbnails: upgrade 50x50 / 150x150 / 250x250 -> crisp 500x500
  if (/saavncdn\.com/i.test(httpsUrl)) {
    return httpsUrl.replace(/\b(50x50|150x150|200x200|250x250)\b/g, '500x500');
  }
  // Google / YouTube Music lh3 thumbnails: upgrade small dimensions -> 544px crisp artwork
  if (/googleusercontent\.com|ggpht\.com/i.test(httpsUrl)) {
    if (/=w\d+-h\d+/i.test(httpsUrl)) {
      return httpsUrl.replace(/=w\d+-h\d+[^&\s]*/i, '=w544-h544-l90-rj');
    }
    if (/=s\d+/i.test(httpsUrl)) {
      return httpsUrl.replace(/=s\d+[^&\s]*/i, '=s544-l90-rj');
    }
  }
  return httpsUrl;
}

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
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '::' ||
      host.startsWith('10.') ||
      host.startsWith('127.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:') ||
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
  const mediumImg = upgradeArtworkUrl(raw.image || '');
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

function buildSaavnCandidates(authUrl: string): string[] {
  const candidates: string[] = [];
  const pushUnique = (u: string) => {
    if (u && !candidates.includes(u)) candidates.push(u);
  };

  const cleanAac = authUrl.replace('web.saavncdn.com', 'aac.saavncdn.com').split('?')[0];
  pushUnique(cleanAac);
  pushUnique(authUrl);
  if (cleanAac.includes('_320.mp4')) {
    pushUnique(cleanAac.replace('_320.mp4', '_160.mp4'));
    pushUnique(cleanAac.replace('_320.mp4', '_96.mp4'));
  }
  if (authUrl.includes('_320.mp4')) {
    pushUnique(authUrl.replace('_320.mp4', '_160.mp4'));
    pushUnique(authUrl.replace('_320.mp4', '_96.mp4'));
  }
  return candidates;
}

async function resolveSaavnCandidateUrls(
  trackId: string,
  forceRefresh = false
): Promise<string[]> {
  const cached = saavnMediaCache.get(trackId);
  if (!forceRefresh && cached?.resolvedUrls?.length && cached.expiresAt > Date.now()) {
    return cached.resolvedUrls;
  }

  let encUrl = forceRefresh ? undefined : cached?.encUrl;
  const rawId = trackId.slice(3); // remove 'js_'

  if (!encUrl) {
    const detailsResp = await fetchWithTimeout(
      `${SAAVN_BASE}?__call=song.getDetails&pids=${encodeURIComponent(rawId)}&api_version=4&_format=json&_marker=0&ctx=web6dot0`,
      { headers: SAAVN_HEADERS },
      10000
    );
    if (!detailsResp.ok) return [];
    const detailsJson = (await detailsResp.json()) as Record<string, unknown>;
    const songsArr = Array.isArray(detailsJson.songs)
      ? (detailsJson.songs as SaavnSongRaw[])
      : [];
    const keyedSong = detailsJson[rawId] as SaavnSongRaw | undefined;
    const songObj = songsArr[0] || keyedSong;
    encUrl = songObj?.more_info?.encrypted_media_url;
  }

  if (!encUrl) return [];

  const authResp = await fetchWithTimeout(
    `${SAAVN_BASE}?__call=song.generateAuthToken&url=${encodeURIComponent(encUrl)}&bitrate=320&api_version=4&_format=json&ctx=web6dot0&_marker=0`,
    { headers: SAAVN_HEADERS },
    10000
  );
  if (!authResp.ok) return [];
  const authJson = (await authResp.json()) as { auth_url?: string };
  if (!authJson.auth_url) return [];

  const candidates = buildSaavnCandidates(authJson.auth_url);

  saavnMediaCache.set(trackId, {
    encUrl,
    resolvedUrls: candidates,
    expiresAt: Date.now() + 45 * 60 * 1000,
  });

  return candidates;
}

async function fetchPlayableUpstream(
  trackId: string,
  headers: Record<string, string>,
  timeoutMs: number,
  forceRefresh: boolean
): Promise<globalThis.Response | null> {
  if (!trackId.startsWith('js_')) {
    const audiusUrl = `${AUDIUS_BASE}/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
    const res = await fetchWithTimeout(audiusUrl, { headers, redirect: 'follow' }, timeoutMs);
    return res.ok || res.status === 206 ? res : null;
  }

  const upstreamHeaders: Record<string, string> = {
    'User-Agent': SAAVN_HEADERS['User-Agent'],
    Referer: SAAVN_HEADERS.Referer,
    ...headers,
  };

  const tryCandidates = async (urls: string[]): Promise<globalThis.Response | null> => {
    for (const candidate of urls) {
      try {
        const resp = await fetchWithTimeout(
          candidate,
          { headers: upstreamHeaders, redirect: 'follow' },
          timeoutMs
        );
        if (resp.ok || resp.status === 206) {
          return resp;
        }
      } catch {
        // continue to next candidate
      }
    }
    return null;
  };

  const initialUrls = await resolveSaavnCandidateUrls(trackId, forceRefresh);
  const firstHit = await tryCandidates(initialUrls);
  if (firstHit) return firstHit;

  // Retry once with freshly resolved signed URLs if cached candidates went stale
  if (!forceRefresh) {
    const freshUrls = await resolveSaavnCandidateUrls(trackId, true);
    return tryCandidates(freshUrls);
  }
  return null;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline browser security headers (keeps framing open for embedded preview contexts)
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  // Lightweight per-IP rate limiting with separate buckets for media (artwork/streams) vs API calls
  const apiHits = new Map<string, { count: number; resetAt: number }>();
  const mediaHits = new Map<string, { count: number; resetAt: number }>();
  const checkBucket = (
    bucket: Map<string, { count: number; resetAt: number }>,
    key: string,
    limit: number
  ): boolean => {
    const now = Date.now();
    const entry = bucket.get(key);
    if (!entry || entry.resetAt <= now) {
      if (bucket.size > 5000) {
        for (const [k, v] of bucket.entries()) {
          if (v.resetAt <= now) bucket.delete(k);
        }
      }
      bucket.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  };
  app.use('/api', (req: Request, res: Response, next) => {
    if (req.path === '/health') return next();
    const key = req.ip || 'unknown';
    const isMedia =
      req.path.startsWith('/artwork') ||
      req.path.endsWith('/stream') ||
      req.path.endsWith('/download');
    const allowed = isMedia
      ? checkBucket(mediaHits, key, 1200)
      : checkBucket(apiHits, key, 180);
    if (!allowed) {
      return res.status(429).json({ error: 'Too many requests. Please slow down.' });
    }
    next();
  });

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

  interface RawSyncTrack {
    title: string;
    artist: string;
  }

  function cleanYoutubeTitle(rawTitle: string, channelName = ''): RawSyncTrack {
    let text = decodeEntities(rawTitle)
      .replace(/\[[^\]]*(official|lyric|audio|video|hd|4k|full|mv|music video)[^\]]*\]/gi, '')
      .replace(/\([^)]*(official|lyric|audio|video|hd|4k|full|mv|music video)[^)]*\)/gi, '')
      .replace(/\|.*$/, '')
      .replace(/\s+/g, ' ')
      .trim();

    let artist = decodeEntities(channelName)
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/VEVO$/i, '')
      .trim();

    if (text.includes(' - ')) {
      const parts = text.split(' - ');
      if (parts.length >= 2 && parts[0].trim().length >= 2 && parts[1].trim().length >= 2) {
        if (!artist || /t-series|sony|zee|yrf|tips|speed records|coke studio|saregama/i.test(artist)) {
          artist = parts[0].trim();
        }
        text = parts.slice(1).join(' - ').trim();
      }
    }

    return {
      title: text || decodeEntities(rawTitle).slice(0, 100),
      artist: artist.slice(0, 80),
    };
  }

  async function matchItemsToCatalog(items: RawSyncTrack[], maxTracks = 25): Promise<NormalizedTrack[]> {
    const sliced = items.slice(0, maxTracks);
    const matched: NormalizedTrack[] = [];
    const seenIds = new Set<string>();
    const chunkSize = 5;

    for (let i = 0; i < sliced.length; i += chunkSize) {
      const chunk = sliced.slice(i, i + chunkSize);
      const hits = await Promise.all(
        chunk.map(async (item) => {
          const cleanTitle = item.title.replace(/\([^)]*\)|\[[^\]]*\]/g, '').trim() || item.title;
          const primaryArtist = item.artist.split(',')[0].trim();
          const q = `${cleanTitle} ${primaryArtist}`.trim().slice(0, 120);
          if (!q) return null;
          const saavnHits = await searchSaavnSongs(q, 2);
          if (saavnHits[0]) return saavnHits[0];
          const audiusHits = await searchAudiusSongs(q, 2);
          return audiusHits[0] || null;
        })
      );
      for (const t of hits) {
        if (t && !seenIds.has(t.id)) {
          seenIds.add(t.id);
          matched.push(t);
        }
      }
    }
    return matched;
  }

  function extractYtInitialData(html: string): unknown | null {
    const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
    if (!match?.[1]) return null;
    try {
      return JSON.parse(match[1]);
    } catch {
      return null;
    }
  }

  function collectYtObjects(root: unknown, keyMatch: string[], out: Record<string, unknown>[], depth = 0): void {
    if (!root || typeof root !== 'object' || depth > 28) return;
    if (Array.isArray(root)) {
      for (const item of root) collectYtObjects(item, keyMatch, out, depth + 1);
      return;
    }
    const obj = root as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) {
      if (keyMatch.includes(k) && v && typeof v === 'object') {
        out.push({ [k]: v });
      }
      collectYtObjects(v, keyMatch, out, depth + 1);
    }
  }

  async function fetchYouTubePlaylistRaw(playlistId: string): Promise<{
    title: string;
    artworkUrl: string;
    items: RawSyncTrack[];
  }> {
    const ytHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    let title = `YouTube Music · ${playlistId}`;
    let artworkUrl = '';
    const items: RawSyncTrack[] = [];
    const seenTitles = new Set<string>();

    try {
      const resp = await fetchWithTimeout(
        `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`,
        { headers: ytHeaders },
        12000
      );
      if (resp.ok) {
        const html = await resp.text();
        const data = extractYtInitialData(html) as Record<string, unknown> | null;
        if (data) {
          const metaTitle = (
            (data.metadata as Record<string, unknown> | undefined)
              ?.playlistMetadataRenderer as { title?: string } | undefined
          )?.title;
          if (metaTitle) title = decodeEntities(metaTitle);

          const nodes: Record<string, unknown>[] = [];
          collectYtObjects(data, ['playlistVideoRenderer', 'lockupViewModel'], nodes);

          for (const node of nodes) {
            if (node.playlistVideoRenderer) {
              const r = node.playlistVideoRenderer as {
                title?: { runs?: Array<{ text?: string }>; simpleText?: string };
                shortBylineText?: { runs?: Array<{ text?: string }> };
                thumbnail?: { thumbnails?: Array<{ url?: string }> };
              };
              const rawT = r.title?.runs?.[0]?.text || r.title?.simpleText || '';
              const ch = r.shortBylineText?.runs?.[0]?.text || '';
              if (!artworkUrl && r.thumbnail?.thumbnails?.[0]?.url) {
                artworkUrl = r.thumbnail.thumbnails[r.thumbnail.thumbnails.length - 1]?.url || '';
              }
              if (rawT && !seenTitles.has(rawT.toLowerCase())) {
                seenTitles.add(rawT.toLowerCase());
                items.push(cleanYoutubeTitle(rawT, ch));
              }
            } else if (node.lockupViewModel) {
              const lv = node.lockupViewModel as {
                contentType?: string;
                metadata?: {
                  lockupMetadataViewModel?: {
                    title?: { content?: string };
                    metadata?: {
                      contentMetadataViewModel?: {
                        metadataRows?: Array<{ metadataParts?: Array<{ text?: { content?: string } }> }>;
                      };
                    };
                  };
                };
                contentImage?: {
                  thumbnailViewModel?: { image?: { sources?: Array<{ url?: string }> } };
                };
              };
              if (lv.contentType && lv.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO') continue;
              const rawT = lv.metadata?.lockupMetadataViewModel?.title?.content || '';
              const ch =
                lv.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0]
                  ?.metadataParts?.[0]?.text?.content || '';
              if (!artworkUrl && lv.contentImage?.thumbnailViewModel?.image?.sources?.[0]?.url) {
                artworkUrl = lv.contentImage.thumbnailViewModel.image.sources[0].url;
              }
              if (rawT && !seenTitles.has(rawT.toLowerCase())) {
                seenTitles.add(rawT.toLowerCase());
                items.push(cleanYoutubeTitle(rawT, ch));
              }
            }
            if (items.length >= 50) break;
          }
        }
      }
    } catch {
      // Fallback to RSS feed below
    }

    if (items.length === 0) {
      try {
        const rss = await fetchWithTimeout(
          `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`,
          { headers: ytHeaders },
          9000
        );
        if (rss.ok) {
          const xml = await rss.text();
          const feedTitle = xml.match(/<feed[\s\S]*?<title>([\s\S]*?)<\/title>/)?.[1];
          if (feedTitle) title = decodeEntities(feedTitle);
          const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
          for (const entry of entries.slice(0, 50)) {
            const rawT = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
            const author = entry.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/)?.[1] || '';
            if (rawT) items.push(cleanYoutubeTitle(rawT, author));
          }
        }
      } catch {
        // ignore RSS fallback error
      }
    }

    const safeArt =
      artworkUrl && isAllowedArtworkUrl(artworkUrl)
        ? `/api/artwork?url=${encodeURIComponent(artworkUrl)}`
        : '';

    return { title, artworkUrl: safeArt, items };
  }

  function parseYouTubeMusicInput(rawInput: string): {
    kind: 'playlist' | 'channel' | 'handle' | 'video';
    value: string;
  } | null {
    const trimmed = rawInput.trim();
    if (!trimmed || trimmed.length > 300) return null;

    if (/^https?:\/\//i.test(trimmed)) {
      try {
        const u = new URL(trimmed);
        const host = u.hostname.toLowerCase();
        if (!host.endsWith('youtube.com') && host !== 'youtu.be') return null;
        const listParam = u.searchParams.get('list');
        if (listParam && /^[a-zA-Z0-9_-]{2,80}$/.test(listParam)) {
          return { kind: 'playlist', value: listParam };
        }
        const parts = u.pathname.split('/').filter(Boolean);
        const vParam = u.searchParams.get('v');
        if (vParam && /^[a-zA-Z0-9_-]{8,20}$/.test(vParam)) {
          return { kind: 'video', value: vParam };
        }
        if (host === 'youtu.be' && parts[0] && /^[a-zA-Z0-9_-]{8,20}$/.test(parts[0])) {
          return { kind: 'video', value: parts[0] };
        }
        if (parts[0] === 'shorts' && parts[1] && /^[a-zA-Z0-9_-]{8,20}$/.test(parts[1])) {
          return { kind: 'video', value: parts[1] };
        }
        if (parts[0] === 'channel' && parts[1] && /^UC[a-zA-Z0-9_-]{12,40}$/.test(parts[1])) {
          return { kind: 'channel', value: parts[1] };
        }
        if (parts[0]?.startsWith('@') && /^@[a-zA-Z0-9._-]{2,60}$/.test(parts[0])) {
          return { kind: 'handle', value: parts[0] };
        }
        if ((parts[0] === 'c' || parts[0] === 'user') && parts[1] && /^[a-zA-Z0-9._-]{2,60}$/.test(parts[1])) {
          return { kind: 'handle', value: `@${parts[1]}` };
        }
        return null;
      } catch {
        return null;
      }
    }

    if (/^(PL|OLAK5uy_|RDCLAK|UU|FL|LL)[a-zA-Z0-9_-]{0,80}$/.test(trimmed)) {
      return { kind: 'playlist', value: trimmed };
    }
    if (/^UC[a-zA-Z0-9_-]{12,40}$/.test(trimmed)) {
      return { kind: 'channel', value: trimmed };
    }
    if (/^@[a-zA-Z0-9._-]{2,60}$/.test(trimmed)) {
      return { kind: 'handle', value: trimmed };
    }
    if (/^[a-zA-Z0-9._-]{2,60}$/.test(trimmed)) {
      return { kind: 'handle', value: `@${trimmed}` };
    }
    return null;
  }

  app.post('/api/sync/youtube-music', async (req: Request, res: Response) => {
    const rawInput = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
    const parsed = parseYouTubeMusicInput(rawInput);
    if (!parsed) {
      return res.status(400).json({
        error:
          'Enter a valid YouTube Music handle (@name), Channel ID (UC...), Playlist URL/ID, or Liked Video link.',
      });
    }

    const ytHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    try {
      if (parsed.kind === 'video') {
        const oe = await fetchWithTimeout(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(
            `https://www.youtube.com/watch?v=${parsed.value}`
          )}&format=json`,
          { headers: ytHeaders },
          9000
        );
        if (!oe.ok) {
          return res.status(404).json({ error: 'Could not read that YouTube video.' });
        }
        const meta = (await oe.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
        const cleaned = cleanYoutubeTitle(meta.title || '', meta.author_name || '');
        const matched = await matchItemsToCatalog([cleaned], 1);
        if (matched.length === 0) {
          return res.status(404).json({ error: `No playable audio match found for "${cleaned.title}".` });
        }
        return res.json({
          profile: {
            id: parsed.value,
            displayName: decodeEntities(meta.title || cleaned.title),
            source: 'youtube-music',
          },
          favorites: matched,
          playlists: [],
        });
      }

      if (parsed.kind === 'playlist') {
        const rawPl = await fetchYouTubePlaylistRaw(parsed.value);
        if (rawPl.items.length === 0) {
          return res.status(404).json({
            error:
              'No public songs found for that YouTube Music playlist. Make sure the playlist is Public or Unlisted.',
          });
        }
        const matched = await matchItemsToCatalog(rawPl.items, 50);
        if (matched.length === 0) {
          return res.status(404).json({
            error: 'Could not match playable songs from that playlist.',
          });
        }
        return res.json({
          profile: {
            id: parsed.value,
            displayName: rawPl.title,
            source: 'youtube-music',
          },
          favorites: matched,
          playlists: [
            {
              id: parsed.value,
              name: rawPl.title,
              description: `Synced from YouTube Music (${matched.length} songs)`,
              artworkUrl: rawPl.artworkUrl || matched[0].artworkUrl,
              tracks: matched,
            },
          ],
        });
      }

      // Channel ID or @handle lookup
      const channelPath =
        parsed.kind === 'channel' ? `channel/${encodeURIComponent(parsed.value)}` : encodeURIComponent(parsed.value);
      const chResp = await fetchWithTimeout(
        `https://www.youtube.com/${channelPath}/playlists`,
        { headers: ytHeaders },
        12000
      );

      if (!chResp.ok) {
        return res.status(404).json({
          error: 'YouTube Music channel or handle not found. Check the ID or try a public playlist link.',
        });
      }

      const chHtml = await chResp.text();
      const canonicalId =
        chHtml.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)"/)?.[1] ||
        chHtml.match(/"externalId":"(UC[a-zA-Z0-9_-]+)"/)?.[1] ||
        (parsed.kind === 'channel' ? parsed.value : '');

      const ytData = extractYtInitialData(chHtml) as Record<string, unknown> | null;
      const channelTitle =
        ((ytData?.metadata as Record<string, unknown> | undefined)
          ?.channelMetadataRenderer as { title?: string } | undefined)?.title || parsed.value;

      const discoveredPlaylists: Array<{ id: string; title: string; artworkUrl: string }> = [];
      const seenPlIds = new Set<string>();
      if (ytData) {
        const plNodes: Record<string, unknown>[] = [];
        collectYtObjects(ytData, ['lockupViewModel', 'gridPlaylistRenderer', 'playlistRenderer'], plNodes);
        for (const node of plNodes) {
          if (node.lockupViewModel) {
            const lv = node.lockupViewModel as {
              contentId?: string;
              contentType?: string;
              metadata?: { lockupMetadataViewModel?: { title?: { content?: string } } };
              contentImage?: {
                collectionThumbnailViewModel?: {
                  primaryThumbnail?: {
                    thumbnailViewModel?: { image?: { sources?: Array<{ url?: string }> } };
                  };
                };
              };
            };
            const plId = lv.contentId || '';
            const plTitle = lv.metadata?.lockupMetadataViewModel?.title?.content || '';
            const plImg =
              lv.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image
                ?.sources?.[0]?.url || '';
            if (plId && plTitle && !seenPlIds.has(plId)) {
              seenPlIds.add(plId);
              discoveredPlaylists.push({ id: plId, title: decodeEntities(plTitle), artworkUrl: plImg });
            }
          } else if (node.gridPlaylistRenderer || node.playlistRenderer) {
            const gp = (node.gridPlaylistRenderer || node.playlistRenderer) as {
              playlistId?: string;
              title?: { runs?: Array<{ text?: string }>; simpleText?: string };
              thumbnail?: { thumbnails?: Array<{ url?: string }> };
            };
            const plId = gp.playlistId || '';
            const plTitle = gp.title?.runs?.[0]?.text || gp.title?.simpleText || '';
            const plImg = gp.thumbnail?.thumbnails?.[0]?.url || '';
            if (plId && plTitle && !seenPlIds.has(plId)) {
              seenPlIds.add(plId);
              discoveredPlaylists.push({ id: plId, title: decodeEntities(plTitle), artworkUrl: plImg });
            }
          }
          if (discoveredPlaylists.length >= 6) break;
        }
      }

      // Fetch channel RSS feed for recent/favorite tracks + discovered playlists in parallel
      const [rssRawItems, ...rawPlaylists] = await Promise.all([
        (async (): Promise<RawSyncTrack[]> => {
          if (!canonicalId) return [];
          try {
            const rss = await fetchWithTimeout(
              `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(canonicalId)}`,
              { headers: ytHeaders },
              9000
            );
            if (!rss.ok) return [];
            const xml = await rss.text();
            const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
            return entries.slice(0, 30).map((entry) => {
              const rawT = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
              const author = entry.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/)?.[1] || channelTitle;
              return cleanYoutubeTitle(rawT, author);
            });
          } catch {
            return [];
          }
        })(),
        ...discoveredPlaylists.slice(0, 6).map((pl) => fetchYouTubePlaylistRaw(pl.id)),
      ]);

      const syncedPlaylists: Array<{
        id: string;
        name: string;
        description: string;
        artworkUrl: string;
        tracks: NormalizedTrack[];
      }> = [];

      for (let i = 0; i < rawPlaylists.length; i++) {
        const rawPl = rawPlaylists[i];
        const meta = discoveredPlaylists[i];
        if (!rawPl || rawPl.items.length === 0) continue;
        const matched = await matchItemsToCatalog(rawPl.items, 30);
        if (matched.length === 0) continue;
        syncedPlaylists.push({
          id: meta.id,
          name: meta.title || rawPl.title,
          description: `YouTube Music · ${channelTitle}`,
          artworkUrl: rawPl.artworkUrl || matched[0].artworkUrl,
          tracks: matched,
        });
      }

      const rssMatched = rssRawItems.length > 0 ? await matchItemsToCatalog(rssRawItems, 30) : [];
      const combinedFavsMap = new Map<string, NormalizedTrack>();
      for (const t of rssMatched) {
        if (!combinedFavsMap.has(t.id)) combinedFavsMap.set(t.id, t);
      }
      for (const pl of syncedPlaylists) {
        for (const t of pl.tracks) {
          if (!combinedFavsMap.has(t.id)) combinedFavsMap.set(t.id, t);
        }
      }
      const favoriteTracks = Array.from(combinedFavsMap.values()).slice(0, 120);

      if (syncedPlaylists.length === 0 && favoriteTracks.length === 0) {
        return res.status(404).json({
          error:
            'No public playlists or songs found for that YouTube Music ID. Try pasting a public YouTube Music playlist URL instead.',
        });
      }

      res.json({
        profile: {
          id: canonicalId || parsed.value,
          displayName: decodeEntities(channelTitle),
          source: 'youtube-music',
        },
        favorites: favoriteTracks,
        playlists: syncedPlaylists,
      });
    } catch {
      res.status(502).json({ error: 'Unable to sync YouTube Music right now. Please try again.' });
    }
  });

  app.post('/api/sync/spotify-input', async (req: Request, res: Response) => {
    const rawInput = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
    if (!rawInput || rawInput.length > 300) {
      return res.status(400).json({ error: 'Enter a valid Spotify playlist link or ID.' });
    }

    let playlistId = '';
    const uriMatch = rawInput.match(/^spotify:playlist:([a-zA-Z0-9]{15,30})$/);
    if (uriMatch?.[1]) {
      playlistId = uriMatch[1];
    } else if (/^https?:\/\//i.test(rawInput)) {
      try {
        const u = new URL(rawInput);
        if (!u.hostname.toLowerCase().endsWith('spotify.com')) {
          return res.status(400).json({ error: 'Please paste a valid open.spotify.com link.' });
        }
        const parts = u.pathname.split('/').filter(Boolean);
        const plIndex = parts.indexOf('playlist');
        if (plIndex >= 0 && parts[plIndex + 1] && /^[a-zA-Z0-9]{15,30}$/.test(parts[plIndex + 1])) {
          playlistId = parts[plIndex + 1];
        }
      } catch {
        return res.status(400).json({ error: 'Invalid Spotify URL.' });
      }
    } else if (/^[a-zA-Z0-9]{15,30}$/.test(rawInput)) {
      playlistId = rawInput;
    }

    if (!playlistId) {
      return res.status(400).json({
        error:
          'Paste a Spotify Playlist link (open.spotify.com/playlist/...) or connect your Spotify account above to sync personal Liked Songs.',
      });
    }

    try {
      const resp = await fetchWithTimeout(
        `https://open.spotify.com/embed/playlist/${encodeURIComponent(playlistId)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          },
        },
        12000
      );
      if (!resp.ok) {
        return res.status(404).json({ error: 'Spotify playlist not found or is private.' });
      }
      const html = await resp.text();
      const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      if (!match?.[1]) {
        return res.status(404).json({ error: 'Could not read tracks from that Spotify playlist.' });
      }

      const nextData = JSON.parse(match[1]) as {
        props?: {
          pageProps?: {
            state?: {
              data?: {
                entity?: {
                  name?: string;
                  coverArt?: { sources?: Array<{ url?: string }> };
                  trackList?: Array<{ title?: string; subtitle?: string }>;
                };
              };
            };
          };
        };
      };

      const entity = nextData?.props?.pageProps?.state?.data?.entity;
      const trackList = Array.isArray(entity?.trackList) ? entity.trackList : [];
      if (trackList.length === 0) {
        return res.status(404).json({ error: 'No songs found in that Spotify playlist.' });
      }

      const rawItems: RawSyncTrack[] = trackList
        .filter((t) => Boolean(t?.title))
        .slice(0, 50)
        .map((t) => ({
          title: String(t.title || ''),
          artist: String(t.subtitle || ''),
        }));

      const matched = await matchItemsToCatalog(rawItems, 50);
      if (matched.length === 0) {
        return res.status(404).json({ error: 'Could not match playable tracks from that playlist.' });
      }

      const rawCover = entity?.coverArt?.sources?.[0]?.url || '';
      const artworkUrl =
        rawCover && isAllowedArtworkUrl(rawCover)
          ? `/api/artwork?url=${encodeURIComponent(rawCover)}`
          : matched[0].artworkUrl;
      const playlistName = decodeEntities(entity?.name || 'Spotify Playlist');

      res.json({
        profile: {
          id: playlistId,
          displayName: playlistName,
          source: 'spotify',
        },
        favorites: matched,
        playlists: [
          {
            id: playlistId,
            name: playlistName,
            description: `Synced from Spotify (${matched.length} songs)`,
            artworkUrl,
            tracks: matched,
          },
        ],
      });
    } catch {
      res.status(502).json({ error: 'Unable to sync Spotify playlist right now.' });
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
    const items = rawItems.slice(0, 50) as Array<{ title?: string; artist?: string }>;
    if (items.length === 0) {
      return res.json({ tracks: [] });
    }

    try {
      const tracks = await matchItemsToCatalog(
        items.map((x) => ({
          title: typeof x.title === 'string' ? x.title.trim() : '',
          artist: typeof x.artist === 'string' ? x.artist.trim() : '',
        })),
        50
      );
      res.json({ tracks });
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
      const forceRefresh = req.query.retry === '1';

      const upstream = await fetchPlayableUpstream(trackId, headers, 25000, forceRefresh);
      if (!upstream) {
        return res.status(502).json({ error: 'Stream unavailable' });
      }

      res.status(upstream.status);
      const rawContentType = (upstream.headers.get('content-type') || '').toLowerCase();
      // Normalize video/mp4 or generic octet-stream so HTMLAudioElement always decodes cleanly
      const normalizedType =
        !rawContentType ||
        rawContentType.startsWith('video/mp4') ||
        rawContentType.includes('octet-stream')
          ? trackId.startsWith('js_')
            ? 'audio/mp4'
            : 'audio/mpeg'
          : upstream.headers.get('content-type')!;
      res.setHeader('Content-Type', normalizedType);

      for (const h of ['content-length', 'content-range', 'accept-ranges']) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      if (!upstream.headers.get('accept-ranges')) {
        res.setHeader('Accept-Ranges', 'bytes');
      }
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=1800');

      if (!upstream.body) {
        return res.end();
      }
      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      const cleanup = () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      };
      req.on('close', cleanup);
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
      const upstream = await fetchPlayableUpstream(trackId, {}, 45000, false);
      if (!upstream) {
        return res.status(502).json({ error: 'Download unavailable for this track' });
      }

      const rawCt = (upstream.headers.get('content-type') || '').toLowerCase();
      const contentType =
        !rawCt || rawCt.startsWith('video/mp4') || rawCt.includes('octet-stream')
          ? trackId.startsWith('js_')
            ? 'audio/mp4'
            : 'audio/mpeg'
          : upstream.headers.get('content-type')!;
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
      req.on('close', () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      });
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
    const rawInput = typeof req.query.url === 'string' ? req.query.url : '';
    const upgradedUrl = upgradeArtworkUrl(rawInput);
    if (!upgradedUrl || !isAllowedArtworkUrl(upgradedUrl)) {
      return res.status(400).json({ error: 'Invalid artwork URL' });
    }

    try {
      const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
      let upstream = await fetchWithTimeout(upgradedUrl, { redirect: 'follow' }, 10000);
      let contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

      // If upgraded thumbnail size isn't available, fall back to original URL
      if ((!upstream.ok || !allowedImageTypes.has(contentType)) && upgradedUrl !== rawInput && isAllowedArtworkUrl(rawInput)) {
        upstream = await fetchWithTimeout(rawInput, { redirect: 'follow' }, 10000);
        contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      }

      if (!upstream.ok || !allowedImageTypes.has(contentType)) {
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

  // Live weather proxy (Open-Meteo, zero API key required) for automatic weather-reactive UI
  const weatherCache = new Map<string, { ts: number; data: Record<string, unknown> }>();
  const mapWmoWeather = (code: number): 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog' => {
    if (code === 0 || code === 1) return 'clear';
    if (code === 2 || code === 3) return 'cloudy';
    if (code === 45 || code === 48) return 'fog';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 95 && code <= 99) return 'storm';
    return 'clear';
  };

  app.get('/api/weather', async (req: Request, res: Response) => {
    try {
      const qLat = typeof req.query.lat === 'string' ? Number(req.query.lat) : NaN;
      const qLon = typeof req.query.lon === 'string' ? Number(req.query.lon) : NaN;
      let lat = Number.isFinite(qLat) && qLat >= -90 && qLat <= 90 ? qLat : NaN;
      let lon = Number.isFinite(qLon) && qLon >= -180 && qLon <= 180 ? qLon : NaN;
      let city = '';

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        try {
          const geoRes = await fetchWithTimeout('https://get.geojs.io/v1/ip/geo.json', {}, 4500);
          if (geoRes.ok) {
            const geo = (await geoRes.json()) as {
              latitude?: string | number;
              longitude?: string | number;
              city?: string;
            };
            const glat = Number(geo.latitude);
            const glon = Number(geo.longitude);
            if (Number.isFinite(glat) && Number.isFinite(glon)) {
              lat = glat;
              lon = glon;
              city = typeof geo.city === 'string' ? geo.city : '';
            }
          }
        } catch {
          // ignore geo lookup errors
        }
      }

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        // Fallback coordinates if both geolocation and IP lookup are unavailable
        lat = 28.6139;
        lon = 77.209;
        city = city || 'New Delhi';
      }

      const cacheKey = `${lat.toFixed(1)},${lon.toFixed(1)}`;
      const cached = weatherCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
        return res.json(cached.data);
      }

      const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,weather_code,is_day&timezone=auto`;
      const wxRes = await fetchWithTimeout(meteoUrl, {}, 6000);
      if (!wxRes.ok) {
        return res.status(502).json({ error: 'Weather provider unavailable' });
      }
      const wxJson = (await wxRes.json()) as {
        current?: {
          temperature_2m?: number;
          weather_code?: number;
          is_day?: number;
        };
      };

      const current = wxJson.current || {};
      const weatherCode = Number.isFinite(current.weather_code) ? Number(current.weather_code) : 0;
      const payload = {
        condition: mapWmoWeather(weatherCode),
        isDay: current.is_day === 1,
        temperatureC: Number.isFinite(current.temperature_2m) ? Math.round(Number(current.temperature_2m)) : null,
        city,
        weatherCode,
        hemisphere: lat < 0 ? 'south' : 'north',
        updatedAt: Date.now(),
      };

      weatherCache.set(cacheKey, { ts: Date.now(), data: payload });
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load weather' });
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
