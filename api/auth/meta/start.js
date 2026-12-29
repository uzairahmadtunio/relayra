import crypto from 'node:crypto';
import {
  META_REDIRECT_URI,
  META_SCOPES,
  META_STATE_COOKIE,
  cookieHeader,
  metaConfigured,
  sendJson,
} from '../../_meta.js';

export default function handler(req, res) {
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
  res.setHeader('Set-Cookie', cookieHeader(META_STATE_COOKIE, state, 600));
  res.writeHead(302, {
    Location: `https://www.facebook.com/v21.0/dialog/oauth?${params}`,
  });
  res.end();
}
