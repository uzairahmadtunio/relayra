// Shared helpers for Google OAuth serverless functions.
// Tokens are stored only in an AES-256-GCM encrypted httpOnly cookie.
// Never log tokens or secrets.
import crypto from 'node:crypto';

export const REDIRECT_URI =
  'https://relayra-kappa.vercel.app/api/auth/google/callback';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
];

export const TOKEN_COOKIE = 'relayra_google';
export const STATE_COOKIE = 'relayra_oauth_state';
export const MODE_COOKIE = 'relayra_oauth_mode';
export const SESSION_COOKIE = 'relayra_session';
// Sign-in only: identity scopes, no Drive/YouTube access requested.
export const AUTH_SCOPES = ['openid', 'email', 'profile'];

function key() {
  const secret = process.env.GOOGLE_CLIENT_SECRET || '';
  if (!secret) throw new Error('GOOGLE_CLIENT_SECRET not configured');
  return crypto.createHash('sha256').update(secret).digest();
}

// CSRF defence for cookie-authenticated POSTs: SameSite=Lax already blocks
// cross-site POST cookies in modern browsers; this Origin check is the
// second layer. Missing Origin (non-browser client) is rejected too.
export function requireSameOrigin(req, res) {
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';
  let ok = false;
  try { ok = Boolean(origin && host && new URL(origin).host === host); } catch { ok = false; }
  if (!ok) sendJson(res, 403, { error: 'bad_origin', message: 'Request origin match nahi hua.' });
  return ok;
}

export function encrypt(obj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([
    cipher.update(JSON.stringify(obj), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64url');
}

export function decrypt(value) {
  if (!process.env.GOOGLE_CLIENT_SECRET) return null;
  try {
    const buf = Buffer.from(value, 'base64url');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(enc), decipher.final()]);
    return JSON.parse(dec.toString('utf8'));
  } catch {
    return null;
  }
}

export function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

export function cookieHeader(name, value, maxAgeSeconds) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

// Returns { accessToken, data } or null when not connected / refresh failed.
// Refreshes the access token when expired (or within 60s of expiry) and
// rewrites the encrypted cookie so later calls stay valid.
// Multi-account: cookie holds a map of Google connections (one per Gmail).
// connectionId picks the exact Gmail a project bound to; omitted = default
// (most recently connected), preserving single-account behaviour.
export function readGoogleConnections(req) {
  // Lazy require-free inline normalise (avoids circular import with
  // _connections.js, which imports parseCookies from here).
  const cookies = parseCookies(req);
  const data = cookies[TOKEN_COOKIE] ? decrypt(cookies[TOKEN_COOKIE]) : null;
  if (!data || typeof data !== 'object') return { connections: {}, defaultConnectionId: null };
  if (data.connections && typeof data.connections === 'object') {
    const ids = Object.keys(data.connections);
    return {
      connections: data.connections,
      defaultConnectionId:
        data.defaultConnectionId && data.connections[data.defaultConnectionId]
          ? data.defaultConnectionId
          : ids[0] || null,
    };
  }
  const accountId = String(data.accountId || data.email || 'default').toLowerCase();
  const connectionId = data.connectionId || `google:${accountId}`;
  return {
    connections: {
      [connectionId]: {
        ...data, connectionId, provider: 'google', accountId,
        accountLabel: data.accountLabel || data.email || accountId, label: data.label || '',
      },
    },
    defaultConnectionId: connectionId,
  };
}

export async function getGoogleAuth(req, res, connectionId) {
  const map = readGoogleConnections(req);
  const data =
    (connectionId && map.connections[connectionId]) ||
    (map.defaultConnectionId && map.connections[map.defaultConnectionId]) ||
    Object.values(map.connections)[0] ||
    null;
  if (!data || !data.access_token) return null;
  if (data.expiry && data.expiry - Date.now() > 60_000) {
    return { accessToken: data.access_token, data };
  }
  if (!data.refresh_token) return null;
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        refresh_token: data.refresh_token,
        grant_type: 'refresh_token',
      }),
    });
    if (!r.ok) return null;
    const tokens = await r.json();
    if (!tokens.access_token) return null;
    const updated = {
      ...data,
      access_token: tokens.access_token,
      expiry: Date.now() + (tokens.expires_in || 3600) * 1000,
    };
    if (res) {
      const nextMap = {
        connections: { ...map.connections, [updated.connectionId || data.connectionId]: updated },
        defaultConnectionId: map.defaultConnectionId,
      };
      res.setHeader(
        'Set-Cookie',
        cookieHeader(TOKEN_COOKIE, encrypt(nextMap), 60 * 60 * 24 * 180)
      );
    }
    return { accessToken: updated.access_token, data: updated };
  } catch {
    return null;
  }
}

export function sendJson(res, status, obj) {
  res.status(status).json(obj);
}

// Google Drive file/folder IDs: URL-safe base64-ish, no slashes or quotes.
// Anything else is rejected before it reaches a Drive query or URL path.
const DRIVE_ID_RE = /^[A-Za-z0-9_-]{10,128}$/;
export function isDriveId(value) {
  return typeof value === 'string' && DRIVE_ID_RE.test(value);
}

// Error messages returned to the client must never carry tokens or secrets.
// Strip bearer tokens / long opaque strings and cap the length.
export function safeMessage(message, fallback) {
  const text = typeof message === 'string' && message.trim() ? message : fallback;
  return String(text)
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]')
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[redacted]')
    .slice(0, 300);
}

export function notConnected(res) {
  sendJson(res, 401, {
    error: 'not_connected',
    message: 'Google account connect nahi hai. Pehle Integrations se Connect karein.',
  });
}

// Paginated Drive files.list. Returns array of files or throws {status,message}.
export async function driveList(accessToken, q, fields = 'files(id,name,mimeType,size)') {
  const files = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({
      q,
      fields: `nextPageToken,${fields}`,
      pageSize: '1000',
      orderBy: 'name',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!r.ok) {
      const body = await r.json().catch(() => null);
      throw {
        status: r.status,
        message: safeMessage(body?.error?.message, `Drive list failed (${r.status})`),
      };
    }
    const body = await r.json();
    files.push(...(body.files || []));
    pageToken = body.nextPageToken || '';
  } while (pageToken && files.length < 20000);
  return files;
}
