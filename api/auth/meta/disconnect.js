import { META_TOKEN_COOKIE, cookieHeader, sendJson } from '../../_meta.js';

export default function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
    return;
  }
  res.setHeader('Set-Cookie', cookieHeader(META_TOKEN_COOKIE, '', 0));
  sendJson(res, 200, { connected: false });
}
