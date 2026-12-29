import crypto from 'node:crypto';
import { storeServerToken, deleteServerToken, workspaceCookie } from './_tokens.js';
import { REDIRECT_URI, SCOPES, AUTH_SCOPES, STATE_COOKIE, MODE_COOKIE, SESSION_COOKIE, cookieHeader, TOKEN_COOKIE, encrypt, parseCookies, decrypt, requireSameOrigin, readGoogleConnections } from './_google.js';
import { makeConnectionId, upsertConnection, removeConnection, connectionCookie, publicConnection, labelCookie, readLabelCookie, validConnectionId } from './_connections.js';

// --- api/auth/google/start.js ---
export function start(req, res) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    res.status(500).json({ error: 'GOOGLE_CLIENT_ID not configured' });
    return;
  }
  // mode=auth  -> Continue with Google (identity scopes only, session cookie)
  // mode=connect (default) -> Drive/YouTube integration (offline tokens)
  const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
  const mode = url.searchParams.get('mode') === 'auth' ? 'auth' : 'connect';
  const state = crypto.randomBytes(24).toString('base64url');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: (mode === 'auth' ? AUTH_SCOPES : SCOPES).join(' '),
    state,
    ...(mode === 'auth'
      ? { prompt: 'select_account' }
      : { access_type: 'offline', prompt: 'select_account consent' }), // select_account: add another Gmail
  });
  res.setHeader('Set-Cookie', [
    cookieHeader(STATE_COOKIE, state, 600),
    cookieHeader(MODE_COOKIE, mode, 600),
    labelCookie(req, 'google'),
    workspaceCookie(req),
  ]);
  res.writeHead(302, {
    Location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
  });
  res.end();
}

// --- api/auth/google/callback.js ---
async function getJson(url, accessToken) {
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}

export async function callback(req, res) {
  const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(req);

  const mode = cookies[MODE_COOKIE] === 'auth' ? 'auth' : 'connect';
  if (!code || !state || state !== cookies[STATE_COOKIE]) {
    res.writeHead(302, { Location: mode === 'auth' ? '/?auth=error' : '/?google=error' });
    res.end();
    return;
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) throw new Error('token exchange failed');
    const tokens = await tokenRes.json();

    if (mode === 'auth') {
      const userinfo = await getJson(
        'https://www.googleapis.com/oauth2/v3/userinfo',
        tokens.access_token
      );
      if (!userinfo?.email || userinfo.email_verified === false) {
        throw new Error('unverified google account');
      }
      // Session only: never overwrite Drive/YouTube connection tokens.
      const session = {
        provider: 'google',
        email: userinfo.email,
        name: userinfo.name || userinfo.email.split('@')[0],
        picture: userinfo.picture || '',
        iat: Date.now(),
        exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
      };
      res.setHeader('Set-Cookie', [
        cookieHeader(SESSION_COOKIE, encrypt(session), 60 * 60 * 24 * 30),
        cookieHeader(STATE_COOKIE, '', 0),
        cookieHeader(MODE_COOKIE, '', 0),
      ]);
      res.writeHead(302, { Location: '/?auth=google' });
      res.end();
      return;
    }

    const [userinfo, channels, driveAbout] = await Promise.all([
      getJson('https://www.googleapis.com/oauth2/v3/userinfo', tokens.access_token),
      getJson(
        'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
        tokens.access_token
      ),
      getJson(
        'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)',
        tokens.access_token
      ),
    ]);

    const email = userinfo?.email || driveAbout?.user?.emailAddress || null;
    const accountId = String(email || userinfo?.sub || 'default').toLowerCase();
    const payload = {
      connectionId: makeConnectionId('google', accountId),
      provider: 'google',
      accountId,
      accountLabel: email || accountId,
      label: readLabelCookie(req, 'google'),
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token || null,
      expiry: Date.now() + (tokens.expires_in || 3600) * 1000,
      email,
      channels: (channels?.items || []).map((c) => ({
        id: c.id,
        title: c.snippet?.title || c.id,
      })),
      driveUser: driveAbout?.user
        ? {
            displayName: driveAbout.user.displayName || null,
            emailAddress: driveAbout.user.emailAddress || null,
          }
        : null,
    };

    await storeServerToken(req, 'google', payload); // per-account server row
    const map = upsertConnection(readGoogleConnections(req), payload);
    res.setHeader('Set-Cookie', [
      connectionCookie(TOKEN_COOKIE, encrypt, map, 60 * 60 * 24 * 180),
      cookieHeader(STATE_COOKIE, '', 0),
      cookieHeader(MODE_COOKIE, '', 0),
    ]);
    res.writeHead(302, { Location: '/?google=connected' });
    res.end();
  } catch {
    res.writeHead(302, { Location: mode === 'auth' ? '/?auth=error' : '/?google=error' });
    res.end();
  }
}

// --- api/auth/google/status.js ---
export function status(req, res) {
  const map = readGoogleConnections(req);
  const list = Object.values(map.connections);
  const connections = list.map((c) =>
    publicConnection(c, {
      email: c.email || null,
      channels: c.channels || [],
      driveUser: c.driveUser || null,
    })
  );
  const first = list.find((c) => c.connectionId === map.defaultConnectionId) || list[0];
  if (!first) {
    res.status(200).json({ connected: false, connections: [] });
    return;
  }
  // Legacy single-account fields kept for older UI code.
  res.status(200).json({
    connected: true,
    connections,
    defaultConnectionId: map.defaultConnectionId,
    email: first.email || null,
    channels: first.channels || [],
    driveUser: first.driveUser || null,
  });
}

// --- api/auth/google/disconnect.js ---
export async function disconnect(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method', message: 'Sirf POST.' });
    return;
  }
  if (!requireSameOrigin(req, res)) return;
  const connectionId = validConnectionId(req.body?.connectionId || '');
  await deleteServerToken(req, 'google', connectionId || undefined);
  const map = removeConnection(readGoogleConnections(req), connectionId);
  res.setHeader('Set-Cookie', connectionCookie(TOKEN_COOKIE, encrypt, map, 60 * 60 * 24 * 180));
  res.status(200).json({ connected: Object.keys(map.connections).length > 0, connections: Object.keys(map.connections) });
}

// --- api/auth/google/session.js ---
export function session(req, res) {
  const cookies = parseCookies(req);
  const data = cookies[SESSION_COOKIE] ? decrypt(cookies[SESSION_COOKIE]) : null;
  if (!data?.email || (data.exp && data.exp < Date.now())) {
    res.status(200).json({ authenticated: false });
    return;
  }
  res.status(200).json({
    authenticated: true,
    provider: 'google',
    email: data.email,
    name: data.name || '',
    picture: data.picture || '',
  });
}

// --- api/auth/google/signout.js ---
export function signout(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method', message: 'POST only.' });
    return;
  }
  if (!requireSameOrigin(req, res)) return;
  res.setHeader('Set-Cookie', cookieHeader(SESSION_COOKIE, '', 0));
  res.status(200).json({ authenticated: false });
}
