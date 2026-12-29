// Shared helpers for Meta (Facebook/Instagram) OAuth serverless functions.
// Tokens live only in an AES-256-GCM encrypted httpOnly cookie.
// Never log tokens or secrets.
import crypto from 'node:crypto';
import { parseCookies, cookieHeader, sendJson, requireSameOrigin } from './_google.js';

export { parseCookies, cookieHeader, sendJson, requireSameOrigin };

export const META_REDIRECT_URI =
  'https://relayra-kappa.vercel.app/api/auth/meta/callback';
export const META_SCOPES = [
  'pages_show_list',
  'pages_manage_posts',
  'pages_read_engagement',
  'instagram_basic',
  'instagram_content_publish',
];
export const META_TOKEN_COOKIE = 'relayra_meta';
export const META_STATE_COOKIE = 'relayra_meta_state';
export const GRAPH = 'https://graph.facebook.com/v21.0';

export function metaConfigured() {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

function key() {
  const secret =
    process.env.META_APP_SECRET || '';
  if (!secret) throw new Error('META_APP_SECRET not configured');
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptMeta(obj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([
    cipher.update(JSON.stringify(obj), 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
}

export function decryptMeta(value) {
  if (!process.env.META_APP_SECRET) return null;
  try {
    const buf = Buffer.from(value, 'base64url');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key(),
      buf.subarray(0, 12)
    );
    decipher.setAuthTag(buf.subarray(12, 28));
    const dec = Buffer.concat([
      decipher.update(buf.subarray(28)),
      decipher.final(),
    ]);
    return JSON.parse(dec.toString('utf8'));
  } catch {
    return null;
  }
}

// Multi-account: cookie holds a map of Meta connections (one per Facebook
// login, each with its own Pages + linked IG accounts). Legacy single
// payload reads as a one-entry map.
export function readMetaConnections(req) {
  const cookies = parseCookies(req);
  const data = cookies[META_TOKEN_COOKIE] ? decryptMeta(cookies[META_TOKEN_COOKIE]) : null;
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
  const accountId = String(data.accountId || data.user?.id || 'default');
  const connectionId = data.connectionId || `meta:${accountId}`;
  return {
    connections: {
      [connectionId]: {
        ...data, connectionId, provider: 'meta', accountId,
        accountLabel: data.accountLabel || data.user?.name || accountId, label: data.label || '',
      },
    },
    defaultConnectionId: connectionId,
  };
}

// Legacy/default connection (or the requested one).
export function readMetaCookie(req, connectionId) {
  const map = readMetaConnections(req);
  return (
    (connectionId && map.connections[connectionId]) ||
    (map.defaultConnectionId && map.connections[map.defaultConnectionId]) ||
    Object.values(map.connections)[0] ||
    null
  );
}
