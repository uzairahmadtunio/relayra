import crypto from 'node:crypto';
import { storeServerToken, deleteServerToken, workspaceCookie } from './_tokens.js';
import { META_REDIRECT_URI, META_SCOPES, META_STATE_COOKIE, cookieHeader, metaConfigured, sendJson, GRAPH, META_TOKEN_COOKIE, encryptMeta, parseCookies, readMetaCookie, readMetaConnections, requireSameOrigin } from './_meta.js';
import { makeConnectionId, upsertConnection, removeConnection, connectionCookie, publicConnection, labelCookie, readLabelCookie, validConnectionId } from './_connections.js';

// --- api/auth/meta/start.js ---
export function start(req, res) {
  if (!metaConfigured()) {
    sendJson(res, 503, {
      configured: false,
      error: 'meta_not_configured',
      message:
        'Meta app abhi setup nahi hua. META_APP_ID aur META_APP_SECRET dalne ke baad Facebook/Instagram connect hoga.',
    });
    return;
  }
  const state = crypto.randomBytes(24).toString('base64url');
  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID,
    redirect_uri: META_REDIRECT_URI,
    scope: META_SCOPES.join(','),
    response_type: 'code',
    state,
  });
  res.setHeader('Set-Cookie', [cookieHeader(META_STATE_COOKIE, state, 600), labelCookie(req, 'meta'), workspaceCookie(req)]);
  res.writeHead(302, {
    Location: `https://www.facebook.com/v21.0/dialog/oauth?${params}`,
  });
  res.end();
}

// --- api/auth/meta/callback.js ---
async function graphJson(path, token) {
  const r = await fetch(`${GRAPH}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}

export async function callback(req, res) {
  const fail = () => {
    res.writeHead(302, { Location: '/?meta=error' });
    res.end();
  };
  if (!metaConfigured()) return fail();

  const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(req);
  if (!code || !state || state !== cookies[META_STATE_COOKIE]) return fail();

  try {
    // 1) Code -> short-lived user token
    const shortParams = new URLSearchParams({
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      redirect_uri: META_REDIRECT_URI,
      code,
    });
    const shortRes = await fetch(`${GRAPH}/oauth/access_token?${shortParams}`);
    if (!shortRes.ok) return fail();
    const short = await shortRes.json();
    if (!short.access_token) return fail();

    // 2) Short-lived -> long-lived user token (~60 days). Fall back to short.
    let userToken = short.access_token;
    let expiresIn = short.expires_in || 3600;
    const longParams = new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      fb_exchange_token: short.access_token,
    });
    const longRes = await fetch(`${GRAPH}/oauth/access_token?${longParams}`);
    if (longRes.ok) {
      const long = await longRes.json().catch(() => null);
      if (long?.access_token) {
        userToken = long.access_token;
        expiresIn = long.expires_in || expiresIn;
      }
    }

    // 3) User + Pages (with Page tokens) + linked Instagram accounts.
    const [me, accounts] = await Promise.all([
      graphJson('/me?fields=id,name', userToken),
      graphJson(
        '/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,name}&limit=25',
        userToken
      ),
    ]);

    const pages = (accounts?.data || []).slice(0, 15).map((p) => ({
      id: p.id,
      name: p.name,
      accessToken: p.access_token || null,
      instagram: p.instagram_business_account
        ? {
            id: p.instagram_business_account.id,
            username: p.instagram_business_account.username || null,
            name: p.instagram_business_account.name || null,
          }
        : null,
    }));

    const accountId = String(me?.id || 'default');
    const payload = {
      connectionId: makeConnectionId('meta', accountId),
      provider: 'meta',
      accountId,
      accountLabel: me?.name || accountId,
      label: readLabelCookie(req, 'meta'),
      userToken,
      expiry: Date.now() + expiresIn * 1000,
      user: me ? { id: me.id, name: me.name || null } : null,
      pages,
    };

    await storeServerToken(req, 'meta', payload); // per-account server row
    const map = upsertConnection(readMetaConnections(req), payload);
    res.setHeader('Set-Cookie', [
      connectionCookie(META_TOKEN_COOKIE, encryptMeta, map, 60 * 60 * 24 * 60),
      cookieHeader(META_STATE_COOKIE, '', 0),
    ]);
    res.writeHead(302, { Location: '/?meta=connected' });
    res.end();
  } catch {
    fail();
  }
}

// --- api/auth/meta/status.js ---
function publicMeta(c) {
  return publicConnection(c, {
    user: c.user || null,
    pages: (c.pages || []).map((p) => ({ id: p.id, name: p.name })),
    instagram: (c.pages || [])
      .filter((p) => p.instagram)
      .map((p) => ({
        id: p.instagram.id,
        username: p.instagram.username || null,
        pageId: p.id,
        pageName: p.name,
      })),
  });
}

export function status(req, res) {
  if (!metaConfigured()) {
    sendJson(res, 200, { configured: false, connected: false, connections: [] });
    return;
  }
  const map = readMetaConnections(req);
  const list = Object.values(map.connections).filter((c) => c.userToken);
  const first = list.find((c) => c.connectionId === map.defaultConnectionId) || list[0];
  if (!first) {
    sendJson(res, 200, { configured: true, connected: false, connections: [] });
    return;
  }
  const legacy = publicMeta(first);
  sendJson(res, 200, {
    configured: true,
    connected: true,
    connections: list.map(publicMeta),
    defaultConnectionId: map.defaultConnectionId,
    user: legacy.user,
    pages: legacy.pages,
    instagram: legacy.instagram,
  });
}

// --- api/auth/meta/disconnect.js ---
export async function disconnect(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
    return;
  }
  if (!requireSameOrigin(req, res)) return;
  const connectionId = validConnectionId(req.body?.connectionId || '');
  await deleteServerToken(req, 'meta', connectionId || undefined);
  const map = removeConnection(readMetaConnections(req), connectionId);
  res.setHeader('Set-Cookie', connectionCookie(META_TOKEN_COOKIE, encryptMeta, map, 60 * 60 * 24 * 60));
  sendJson(res, 200, { connected: Object.keys(map.connections).length > 0, connections: Object.keys(map.connections) });
}
