// Short-lived signed media URLs for Instagram publishing.
// Instagram's Graph API only accepts a public video_url. Instead of making
// the user's Drive file public (permission change — never done silently),
// RELAYRA mints a 30-minute HMAC-signed URL to /api/media which streams the
// private Drive file using the server-stored Google token. The URL is
// unguessable, expires quickly, and reveals no Drive file id or token.
import crypto from 'node:crypto';

const TTL_MS = 30 * 60 * 1000;

function secret() {
  return process.env.META_APP_SECRET || process.env.GOOGLE_CLIENT_SECRET || '';
}

export function mediaTokenConfigured() {
  return Boolean(secret());
}

export function mintMediaToken({ fileId, workspaceId, connectionId }) {
  const payload = Buffer.from(
    JSON.stringify({ f: fileId, w: workspaceId, c: connectionId || '', exp: Date.now() + TTL_MS })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyMediaToken(token) {
  if (!secret() || typeof token !== 'string' || token.length > 1024) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.f || !data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function mediaUrlFor(req, opts) {
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'relayra-kappa.vercel.app';
  return `https://${host}/api/media?token=${encodeURIComponent(mintMediaToken(opts))}`;
}
