import { getGoogleAuth, isDriveId, notConnected, requireSameOrigin, safeMessage, sendJson } from '../_google.js';
import { publishYouTube } from '../_publish.js';

// POST { driveFileId, title, description?, tags?, privacyStatus?, coverFileId? }
// Engine: api/_publish.js (shared with cron). Vercel time limits apply.
export const config = { maxDuration: 300 };

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
  if (!requireSameOrigin(req, res)) return;
  const auth = await getGoogleAuth(req, res);
  if (!auth) return notConnected(res);
  const { driveFileId, title, description, tags, privacyStatus, coverFileId } = req.body || {};
  if (!isDriveId(driveFileId) || (coverFileId && !isDriveId(coverFileId))) {
    return sendJson(res, 400, { error: 'invalid_file', message: 'driveFileId / coverFileId sahi nahi hai.' });
  }
  if (typeof title !== 'string' || !title.trim()) {
    return sendJson(res, 400, { error: 'missing_fields', message: 'title lazmi hai.' });
  }
  if (
    (description !== undefined && typeof description !== 'string') ||
    (tags !== undefined && (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string' || t.length > 100)))
  ) {
    return sendJson(res, 400, { error: 'invalid_fields', message: 'description / tags ki type sahi nahi hai.' });
  }
  try {
    const result = await publishYouTube({
      accessToken: auth.accessToken, driveFileId, title, description, tags, privacyStatus, coverFileId,
    });
    return sendJson(res, 200, result);
  } catch (e) {
    return sendJson(res, e.status || 502, {
      error: e.error || 'publish_error',
      message: safeMessage(e.message, 'Publish fail ho gaya.'),
    });
  }
}
