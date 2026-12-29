import crypto from 'node:crypto';
import { TIKTOK_REDIRECT_URI, TIKTOK_SCOPES, TIKTOK_STATE_COOKIE, cookieHeader, tiktokConfigured, tiktokNotConfigured, TIKTOK_API, TIKTOK_TOKEN_COOKIE, encryptTikTok, parseCookies, tiktokTokenRequest, readTikTokCookie, sendJson, requireSameOrigin } from './_tiktok.js';

// --- api/auth/tiktok/start.js ---
export function start(req, res) {
  if (!tiktokConfigured()) {
    tiktokNotConfigured(res);
    return;
  }
  const state = crypto.randomBytes(24).toString('base64url');
  const params = new URLSearchParams({
    client_key: process.env.TIKTOK_CLIENT_KEY,
    scope: TIKTOK_SCOPES.join(','),
    response_type: 'code',
    redirect_uri: TIKTOK_REDIRECT_URI,
    state,
  });
  res.setHeader('Set-Cookie', cookieHeader(TIKTOK_STATE_COOKIE, state, 600));
  res.writeHead(302, {
    Location: `https://www.tiktok.com/v2/auth/authorize/?${params}`,
  });
  res.end();
}

// --- api/auth/tiktok/callback.js ---
export async function callback(req, res) {
  const fail = () => {
    res.writeHead(302, { Location: '/?tiktok=error' });
    res.end();
  };
  if (!tiktokConfigured()) return fail();

  const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(req);
  if (!code || !state || state !== cookies[TIKTOK_STATE_COOKIE]) return fail();

  try {
    // 1) Code -> access + refresh tokens
    const tokens = await tiktokTokenRequest({
      grant_type: 'authorization_code',
      code,
      redirect_uri: TIKTOK_REDIRECT_URI,
    });

    // 2) Basic profile (display name / username) for the Integrations card.
    let user = null;
    try {
      const r = await fetch(
        `${TIKTOK_API}/v2/user/info/?fields=open_id,display_name,username,avatar_url`,
        { headers: { Authorization: `Bearer ${tokens.access_token}` } }
      );
      const body = await r.json().catch(() => null);
      const u = body?.data?.user;
      if (u) {
        user = {
          openId: u.open_id || tokens.open_id || null,
          displayName: u.display_name || null,
          username: u.username || null,
          avatarUrl: u.avatar_url || null,
        };
      }
    } catch {
      // Profile fetch is cosmetic; the connection itself already succeeded.
    }

    const payload = {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      expiry: Date.now() + (tokens.expires_in || 86400) * 1000,
      refreshExpiry: tokens.refresh_expires_in
        ? Date.now() + tokens.refresh_expires_in * 1000
        : null,
      openId: tokens.open_id || user?.openId || null,
      scope: tokens.scope || null,
      user,
    };

    res.setHeader('Set-Cookie', [
      cookieHeader(TIKTOK_TOKEN_COOKIE, encryptTikTok(payload), 60 * 60 * 24 * 180),
      cookieHeader(TIKTOK_STATE_COOKIE, '', 0),
    ]);
    res.writeHead(302, { Location: '/?tiktok=connected' });
    res.end();
  } catch {
    fail();
  }
}

// --- api/auth/tiktok/status.js ---
export function status(req, res) {
  if (!tiktokConfigured()) {
    sendJson(res, 200, { configured: false, connected: false });
    return;
  }
  const data = readTikTokCookie(req);
  if (!data || !data.accessToken) {
    sendJson(res, 200, { configured: true, connected: false });
    return;
  }
  // Tokens are never exposed; only profile + scope + expiry state.
  sendJson(res, 200, {
    configured: true,
    connected: true,
    user: data.user || null,
    scope: data.scope || null,
    tokenExpired: Boolean(data.expiry && data.expiry < Date.now()),
    // Public posting stays blocked until TikTok's Content Posting API audit
    // passes; an unaudited app can only post privately.
    auditNote:
      'Public posting ke liye TikTok Content Posting API audit lazmi hai; audit se pehle posts private rahengi.',
  });
}

// --- api/auth/tiktok/disconnect.js ---
export function disconnect(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
    return;
  }
  if (!requireSameOrigin(req, res)) return;
  res.setHeader('Set-Cookie', cookieHeader(TIKTOK_TOKEN_COOKIE, '', 0));
  sendJson(res, 200, { connected: false });
}
