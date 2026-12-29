import crypto from 'node:crypto';
import { storeServerToken, deleteServerToken, workspaceCookie } from './_tokens.js';
import { META_REDIRECT_URI, META_SCOPES, META_STATE_COOKIE, cookieHeader, metaConfigured, sendJson, GRAPH, META_TOKEN_COOKIE, encryptMeta, parseCookies, readMetaCookie, requireSameOrigin } from './_meta.js';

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
  res.setHeader('Set-Cookie', [cookieHeader(META_STATE_COOKIE, state, 600), workspaceCookie(req)]);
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

    const payload = {
      userToken,
      expiry: Date.now() + expiresIn * 1000,
      user: me ? { id: me.id, name: me.name || null } : null,
      pages,
    };

    await storeServerToken(req, 'meta', payload); // Phase 10: 24/7 cron
    res.setHeader('Set-Cookie', [
      cookieHeader(META_TOKEN_COOKIE, encryptMeta(payload), 60 * 60 * 24 * 60),
      cookieHeader(META_STATE_COOKIE, '', 0),
    ]);
    res.writeHead(302, { Location: '/?meta=connected' });
    res.end();
  } catch {
    fail();
  }
}

// --- api/auth/meta/status.js ---
export function status(req, res) {
  if (!metaConfigured()) {
    sendJson(res, 200, { configured: false, connected: false });
    return;
  }
  const data = readMetaCookie(req);
  if (!data || !data.userToken) {
    sendJson(res, 200, { configured: true, connected: false });
    return;
  }
  sendJson(res, 200, {
    configured: true,
    connected: true,
    user: data.user || null,
    pages: (data.pages || []).map((p) => ({ id: p.id, name: p.name })),
    instagram: (data.pages || [])
      .filter((p) => p.instagram)
      .map((p) => ({
        id: p.instagram.id,
        username: p.instagram.username || null,
        pageId: p.id,
        pageName: p.name,
      })),
  });
}

// --- api/auth/meta/disconnect.js ---
export async function disconnect(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
    return;
  }
  if (!requireSameOrigin(req, res)) return;
  await deleteServerToken(req, 'meta');
  res.setHeader('Set-Cookie', cookieHeader(META_TOKEN_COOKIE, '', 0));
  sendJson(res, 200, { connected: false });
}
