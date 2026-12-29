// Shared helpers for TikTok OAuth serverless functions (phase 2, ready-to-use).
// Tokens live only in an AES-256-GCM encrypted httpOnly cookie.
// Never log tokens or secrets.
//
// Honest status: until TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET are set in
// Vercel env, every endpoint reports configured:false. Even after that,
// TikTok's Content Posting API audit is required before posts can be public;
// an unaudited app can only post privately to a handful of test users.
import crypto from 'node:crypto';
import { parseCookies, cookieHeader, sendJson, safeMessage, requireSameOrigin } from './_google.js';

export { parseCookies, cookieHeader, sendJson, safeMessage, requireSameOrigin };

export const TIKTOK_REDIRECT_URI =
  'https://relayra-kappa.vercel.app/api/auth/tiktok/callback';
export const TIKTOK_SCOPES = ['user.info.basic', 'video.upload', 'video.publish'];
export const TIKTOK_TOKEN_COOKIE = 'relayra_tiktok';
export const TIKTOK_STATE_COOKIE = 'relayra_tiktok_state';
export const TIKTOK_API = 'https://open.tiktokapis.com';

export function tiktokConfigured() {
  return Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET);
}

function key() {
  const secret =
    process.env.TIKTOK_CLIENT_SECRET || '';
  if (!secret) throw new Error('TIKTOK_CLIENT_SECRET not configured');
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptTikTok(obj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([
    cipher.update(JSON.stringify(obj), 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
}

export function decryptTikTok(value) {
  if (!process.env.TIKTOK_CLIENT_SECRET) return null;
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

// Multi-account: cookie holds a map of TikTok connections (one per
// TikTok account). Legacy single payload reads as a one-entry map.
export function readTikTokConnections(req) {
  const cookies = parseCookies(req);
  const data = cookies[TIKTOK_TOKEN_COOKIE] ? decryptTikTok(cookies[TIKTOK_TOKEN_COOKIE]) : null;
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
  const accountId = String(data.accountId || data.openId || data.user?.openId || 'default');
  const connectionId = data.connectionId || `tiktok:${accountId}`;
  return {
    connections: {
      [connectionId]: {
        ...data, connectionId, provider: 'tiktok', accountId,
        accountLabel: data.accountLabel || (data.user?.username ? `@${data.user.username}` : accountId),
        label: data.label || '',
      },
    },
    defaultConnectionId: connectionId,
  };
}

export function readTikTokCookie(req, connectionId) {
  const map = readTikTokConnections(req);
  return (
    (connectionId && map.connections[connectionId]) ||
    (map.defaultConnectionId && map.connections[map.defaultConnectionId]) ||
    Object.values(map.connections)[0] ||
    null
  );
}

// POST to TikTok's OAuth token endpoint (code exchange / refresh).
// Returns parsed JSON or throws {status,message} with a sanitised message.
export async function tiktokTokenRequest(fields) {
  const r = await fetch(`${TIKTOK_API}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_key: process.env.TIKTOK_CLIENT_KEY || '',
      client_secret: process.env.TIKTOK_CLIENT_SECRET || '',
      ...fields,
    }),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok || body?.error || !body?.access_token) {
    throw {
      status: r.ok ? 502 : r.status,
      message: safeMessage(
        body?.error_description || body?.error,
        'TikTok token request fail ho gayi.'
      ),
    };
  }
  return body;
}

// Returns { accessToken, data } or null when not connected / refresh failed.
// Refreshes the access token when expired (or within 60s of expiry) and
// rewrites the encrypted cookie so later calls stay valid.
export async function getTikTokAuth(req, res, connectionId) {
  const map = readTikTokConnections(req);
  const data = readTikTokCookie(req, connectionId);
  if (!data || !data.accessToken) return null;
  if (data.expiry && data.expiry - Date.now() > 60_000) {
    return { accessToken: data.accessToken, data };
  }
  if (!data.refreshToken || !tiktokConfigured()) return null;
  try {
    const tokens = await tiktokTokenRequest({
      grant_type: 'refresh_token',
      refresh_token: data.refreshToken,
    });
    const updated = {
      ...data,
      accessToken: tokens.access_token,
      // TikTok rotates refresh tokens; keep the newest one.
      refreshToken: tokens.refresh_token || data.refreshToken,
      expiry: Date.now() + (tokens.expires_in || 86400) * 1000,
      scope: tokens.scope || data.scope,
    };
    if (res) {
      const nextMap = {
        connections: { ...map.connections, [updated.connectionId || data.connectionId]: updated },
        defaultConnectionId: map.defaultConnectionId,
      };
      res.setHeader(
        'Set-Cookie',
        cookieHeader(TIKTOK_TOKEN_COOKIE, encryptTikTok(nextMap), 60 * 60 * 24 * 180)
      );
    }
    return { accessToken: updated.accessToken, data: updated };
  } catch {
    return null;
  }
}

export function tiktokNotConfigured(res) {
  sendJson(res, 503, {
    configured: false,
    error: 'tiktok_not_configured',
    message:
      'TikTok app abhi setup nahi hua. TIKTOK_CLIENT_KEY aur TIKTOK_CLIENT_SECRET dalne ke baad TikTok connect hoga. Public posting ke liye TikTok Content Posting API audit bhi lazmi hai.',
  });
}
