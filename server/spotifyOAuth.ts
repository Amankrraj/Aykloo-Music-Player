import crypto from 'crypto';
import type { Request, Response } from 'express';

export interface SpotifyProfile {
  id: string;
  displayName: string;
  imageUrl: string;
}

export interface SpotifySession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  profile: SpotifyProfile;
  createdAt: number;
}

interface PendingOAuthState {
  nonceHash: string;
  expiresAt: number;
}

const MAX_MAP_ENTRIES = 2000;
const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE_NAME = 'oauth_session';
const STATE_COOKIE_NAME = 'oauth_state_nonce';

const globalStore = globalThis as unknown as {
  __ayklooPendingOAuthStates?: Map<string, PendingOAuthState>;
  __ayklooSpotifySessions?: Map<string, SpotifySession>;
};

const pendingStates: Map<string, PendingOAuthState> =
  globalStore.__ayklooPendingOAuthStates ??
  (globalStore.__ayklooPendingOAuthStates = new Map());

const spotifySessions: Map<string, SpotifySession> =
  globalStore.__ayklooSpotifySessions ??
  (globalStore.__ayklooSpotifySessions = new Map());

function pruneExpiredStates(): void {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) {
      pendingStates.delete(key);
    }
  }
  while (pendingStates.size >= MAX_MAP_ENTRIES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
}

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [key, entry] of spotifySessions.entries()) {
    if (entry.createdAt + SESSION_TTL_MS <= now) {
      spotifySessions.delete(key);
    }
  }
  while (spotifySessions.size >= MAX_MAP_ENTRIES) {
    const oldest = spotifySessions.keys().next().value;
    if (!oldest) break;
    spotifySessions.delete(oldest);
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

export function getSpotifyCredentials(): { clientId: string; clientSecret: string; configured: boolean } {
  const clientId = (process.env['SPOTIFY_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['SPOTIFY_CLIENT_SECRET'] || '').trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export function issueOAuthState(res: Response): string {
  pruneExpiredStates();
  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');

  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: Date.now() + STATE_TTL_MS,
  });

  res.cookie(STATE_COOKIE_NAME, nonce, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/auth/callback',
    maxAge: STATE_TTL_MS,
  });

  return state;
}

export function consumeOAuthState(req: Request, res: Response, state: string): boolean {
  const nonceCookie =
    typeof req.cookies?.[STATE_COOKIE_NAME] === 'string' ? req.cookies[STATE_COOKIE_NAME] : '';

  res.clearCookie(STATE_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/auth/callback',
  });

  if (!state || !nonceCookie) return false;
  const entry = pendingStates.get(state);
  if (!entry) return false;
  pendingStates.delete(state);

  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(nonceCookie), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function createSpotifySession(res: Response, session: Omit<SpotifySession, 'createdAt'>): string {
  pruneExpiredSessions();
  const sessionId = crypto.randomBytes(32).toString('hex');
  spotifySessions.set(sessionId, {
    ...session,
    createdAt: Date.now(),
  });

  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: SESSION_TTL_MS,
  });

  return sessionId;
}

export function getSpotifySessionId(req: Request): string {
  return typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string' ? req.cookies[SESSION_COOKIE_NAME] : '';
}

export function getSpotifySession(sessionId: string): SpotifySession | null {
  if (!sessionId) return null;
  const session = spotifySessions.get(sessionId);
  if (!session) return null;
  if (session.createdAt + SESSION_TTL_MS <= Date.now()) {
    spotifySessions.delete(sessionId);
    return null;
  }
  return session;
}

export function deleteSpotifySession(req: Request, res: Response): void {
  const sessionId = getSpotifySessionId(req);
  if (sessionId) {
    spotifySessions.delete(sessionId);
  }
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

export async function getValidSpotifyAccessToken(sessionId: string): Promise<string | null> {
  const session = getSpotifySession(sessionId);
  if (!session) return null;

  if (session.expiresAt - 60_000 > Date.now()) {
    return session.accessToken;
  }

  if (!session.refreshToken) {
    return session.accessToken;
  }

  const { clientId, clientSecret, configured } = getSpotifyCredentials();
  if (!configured) return null;

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken,
    });
    const resp = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) return null;

    session.accessToken = data.access_token;
    if (data.refresh_token) session.refreshToken = data.refresh_token;
    session.expiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    return session.accessToken;
  } catch {
    return null;
  }
}

export function isSameTrustedOrigin(req: Request): boolean {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (!originHeader) return false;
  try {
    const expectedOrigin = new URL(getAppUrl()).origin;
    const incomingUrl = new URL(originHeader);
    const incomingOrigin = incomingUrl.origin;
    if (incomingOrigin === expectedOrigin) return true;
    // Match reverse-proxy X-Forwarded-Host or direct Host header
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '';
    const hostHeader = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
    if (forwardedHost && incomingUrl.host === forwardedHost) return true;
    if (hostHeader && incomingUrl.host === hostHeader) return true;
    return false;
  } catch {
    return false;
  }
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const safePayload = JSON.stringify(
    success
      ? { type: 'OAUTH_AUTH_SUCCESS' }
      : { type: 'OAUTH_AUTH_ERROR', error: String(errorMessage || 'Spotify authorization failed').slice(0, 200) }
  )
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const statusText = success
    ? 'Spotify connected! Returning to Aykloo...'
    : 'Could not complete Spotify connection.';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Aykloo · Spotify Sync</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #09090b;
      color: #f4f4f5;
      text-align: center;
      padding: 24px;
    }
    .card {
      max-width: 360px;
      padding: 24px;
      border-radius: 20px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.12);
    }
    p { font-size: 14px; color: #a1a1aa; margin: 8px 0 0; }
  </style>
</head>
<body>
  <div class="card">
    <strong>${success ? 'Connected to Spotify' : 'Authorization Failed'}</strong>
    <p>${statusText}</p>
  </div>
  <script>
    (function () {
      var msg = ${safePayload};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(msg, window.location.origin);
        }
      } catch (e) {}
      setTimeout(function () { window.close(); }, 350);
    })();
  </script>
</body>
</html>`;
}
