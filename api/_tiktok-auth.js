import crypto from 'node:crypto';
import { storeServerToken, deleteServerToken, workspaceCookie } from './_tokens.js';
import { makeConnectionId, upsertConnection, removeConnection, connectionCookie, publicConnection, labelCookie, readLabelCookie, validConnectionId } from './_connections.js';
import { TIKTOK_REDIRECT_URI, TIKTOK_SCOPES, TIKTOK_STATE_COOKIE, cookieHeader, tiktokConfigured, tiktokNotConfigured, TIKTOK_API, TIKTOK_TOKEN_COOKIE, encryptTikTok, parseCookies, tiktokTokenRequest, readTikTokCookie, readTikTokConnections, sendJson, requireSameOrigin } from './_tiktok.js';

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
  res.setHeader('Set-Cookie', [cookieHeader(TIKTOK_STATE_COOKIE, state, 600), labelCookie(req, 'tiktok'), workspaceCookie(req)]);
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

    const accountId = String(tokens.open_id || user?.openId || 'default');
    const payload = {
      connectionId: makeConnectionId('tiktok', accountId),
      provider: 'tiktok',
      accountId,
      accountLabel: user?.username ? `@${user.username}` : user?.displayName || accountId,
      label: readLabelCookie(req, 'tiktok'),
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

    await storeServerToken(req, 'tiktok', payload); // per-account server row
    const map = upsertConnection(readTikTokConnections(req), payload);
    res.setHeader('Set-Cookie', [
      connectionCookie(TIKTOK_TOKEN_COOKIE, encryptTikTok, map, 60 * 60 * 24 * 180),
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
    sendJson(res, 200, { configured: false, connected: false, connections: [] });
    return;
  }
  const map = readTikTokConnections(req);
  const list = Object.values(map.connections).filter((c) => c.accessToken);
  const connections = list.map((c) =>
    publicConnection(c, {
      user: c.user || null,
      scope: c.scope || null,
      tokenExpired: Boolean(c.expiry && c.expiry < Date.now()),
    })
  );
  const first = list.find((c) => c.connectionId === map.defaultConnectionId) || list[0];
  if (!first) {
    sendJson(res, 200, { configured: true, connected: false, connections: [] });
    return;
  }
  sendJson(res, 200, {
    configured: true,
    connected: true,
    connections,
    defaultConnectionId: map.defaultConnectionId,
    user: first.user || null,
    scope: first.scope || null,
    tokenExpired: Boolean(first.expiry && first.expiry < Date.now()),
    auditNote:
      'Public posting ke liye TikTok Content Posting API audit lazmi hai; audit se pehle posts private rahengi.',
  });
}

// --- api/auth/tiktok/disconnect.js ---
export async function disconnect(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
    return;
  }
  if (!requireSameOrigin(req, res)) return;
  const connectionId = validConnectionId(req.body?.connectionId || '');
  await deleteServerToken(req, 'tiktok', connectionId || undefined);
  const map = removeConnection(readTikTokConnections(req), connectionId);
  res.setHeader('Set-Cookie', connectionCookie(TIKTOK_TOKEN_COOKIE, encryptTikTok, map, 60 * 60 * 24 * 180));
  sendJson(res, 200, { connected: Object.keys(map.connections).length > 0, connections: Object.keys(map.connections) });
}
