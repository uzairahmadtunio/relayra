import {
  REDIRECT_URI,
  STATE_COOKIE,
  TOKEN_COOKIE,
  cookieHeader,
  encrypt,
  parseCookies,
} from '../../_google.js';

async function getJson(url, accessToken) {
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(req);

  if (!code || !state || state !== cookies[STATE_COOKIE]) {
    res.writeHead(302, { Location: '/?google=error' });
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

    res.setHeader('Set-Cookie', [
      cookieHeader(TOKEN_COOKIE, encrypt(payload), 60 * 60 * 24 * 180),
      cookieHeader(STATE_COOKIE, '', 0),
    ]);
    res.writeHead(302, { Location: '/?google=connected' });
    res.end();
  } catch {
    res.writeHead(302, { Location: '/?google=error' });
    res.end();
  }
}
