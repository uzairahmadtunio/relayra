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

export function readMetaCookie(req) {
  const cookies = parseCookies(req);
  return cookies[META_TOKEN_COOKIE]
    ? decryptMeta(cookies[META_TOKEN_COOKIE])
    : null;
}
