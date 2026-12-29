import crypto from 'node:crypto';
import { storeServerToken, deleteServerToken, workspaceCookie } from './_tokens.js';
import { REDIRECT_URI, SCOPES, AUTH_SCOPES, STATE_COOKIE, MODE_COOKIE, SESSION_COOKIE, cookieHeader, TOKEN_COOKIE, encrypt, parseCookies, decrypt, requireSameOrigin } from './_google.js';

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
      : { access_type: 'offline', prompt: 'consent' }),
  });
  res.setHeader('Set-Cookie', [
    cookieHeader(STATE_COOKIE, state, 600),
    cookieHeader(MODE_COOKIE, mode, 600),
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

    const payload = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token || null,
      expiry: Date.now() + (tokens.expires_in || 3600) * 1000,
      email: userinfo?.email || driveAbout?.user?.emailAddress || null,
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

    await storeServerToken(req, 'google', payload); // Phase 10: 24/7 cron
    res.setHeader('Set-Cookie', [
      cookieHeader(TOKEN_COOKIE, encrypt(payload), 60 * 60 * 24 * 180),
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
  const cookies = parseCookies(req);
  const data = cookies[TOKEN_COOKIE] ? decrypt(cookies[TOKEN_COOKIE]) : null;
  if (!data) {
    res.status(200).json({ connected: false });
    return;
  }
  res.status(200).json({
    connected: true,
    email: data.email || null,
    channels: data.channels || [],
    driveUser: data.driveUser || null,
  });
}

// --- api/auth/google/disconnect.js ---
export async function disconnect(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method', message: 'Sirf POST.' });
    return;
  }
  if (!requireSameOrigin(req, res)) return;
  await deleteServerToken(req, 'google');
  res.setHeader('Set-Cookie', cookieHeader(TOKEN_COOKIE, '', 0));
  res.status(200).json({ connected: false });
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
