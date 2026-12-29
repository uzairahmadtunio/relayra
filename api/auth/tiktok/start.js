import crypto from 'node:crypto';
import {
  TIKTOK_REDIRECT_URI,
  TIKTOK_SCOPES,
  TIKTOK_STATE_COOKIE,
  cookieHeader,
  tiktokConfigured,
  tiktokNotConfigured,
} from '../../_tiktok.js';

export default function handler(req, res) {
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
