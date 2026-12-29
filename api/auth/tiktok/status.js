import { readTikTokCookie, sendJson, tiktokConfigured } from '../../_tiktok.js';

export default function handler(req, res) {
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
