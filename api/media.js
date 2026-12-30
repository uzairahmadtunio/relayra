// GET /api/media?token=... — temporary signed stream of a private Drive
// file for Instagram's video_url fetch. Drive permissions are never
// changed; access requires the unguessable 30-minute HMAC token minted by
// /api/meta/publish (or cron) after ownership checks.
import { Readable } from 'node:stream';
import { isDriveId, sendJson } from './_google.js';
import { verifyMediaToken } from './_media-token.js';
import { googleAccessFromStored } from './_tokens.js';

export const config = { maxDuration: 300 };

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'method', message: 'Sirf GET.' });
  }
  const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
  const data = verifyMediaToken(url.searchParams.get('token') || '');
  if (!data || !isDriveId(data.f)) {
    return sendJson(res, 403, { error: 'invalid_token', message: 'Ye temporary link expire ya invalid hai.' });
  }
  const google = await googleAccessFromStored(data.w, data.c || undefined);
  if (!google?.accessToken) {
    return sendJson(res, 401, { error: 'google_not_connected', message: 'Google connection server par nahi hai.' });
  }
  const headers = { Authorization: `Bearer ${google.accessToken}` };
  if (req.headers.range) headers.Range = req.headers.range;
  const upstream = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(data.f)}?alt=media`,
    { headers }
  );
  if (!upstream.ok || !upstream.body) {
    return sendJson(res, 502, { error: 'drive_fetch_failed', message: 'Drive file stream nahi ho saki.' });
  }
  res.statusCode = upstream.status;
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const v = upstream.headers.get(h);
    if (v) res.setHeader(h, v);
  }
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'HEAD') return res.end();
  Readable.fromWeb(upstream.body).pipe(res);
}
