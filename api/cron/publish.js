import { sendJson } from '../_google.js';
import { dbConfigured, dbCountDue } from '../_db.js';

// Daily Vercel Cron heartbeat (see "crons" in vercel.json).
//
// HONEST LIMITATION: the scheduling queue currently lives in the browser
// (localStorage, see src/store/useRelayraStore.ts) and platform tokens live
// in per-browser encrypted cookies. A server cron therefore cannot see due
// posts and cannot publish them — scheduled posts publish only while
// RELAYRA is open in the browser (AppShell 60s checker). This endpoint is
// a truthful no-op report, NOT a fake publisher: it proves the cron wiring
// + CRON_SECRET auth work, and becomes the real publisher once queue +
// tokens move to a server database. Do not claim 24/7 scheduling until then.
//
// Auth: Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` when the
// CRON_SECRET env var is set. Fail closed if it is not set.
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'method', message: 'Sirf GET.' });
  }
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return sendJson(res, 503, {
      ok: false,
      error: 'cron_not_configured',
      message: 'CRON_SECRET env var set nahi hai. Vercel project settings mein dalne ke baad cron chalega.',
    });
  }
  if (req.headers.authorization !== `Bearer ${secret}`) {
    return sendJson(res, 401, { ok: false, error: 'unauthorized', message: 'Cron secret match nahi hua.' });
  }
  // Phase 9: if Supabase is configured, report how many synced posts are
  // due. Still no server publish: platform tokens are per-browser cookies
  // until server-side token storage lands. Honest count, not fake publish.
  let dueInDb = null;
  if (dbConfigured()) {
    dueInDb = await dbCountDue(new Date().toISOString()).catch(() => null);
  }
  return sendJson(res, 200, {
    ok: true,
    published: 0,
    dueInDb,
    dbConfigured: dbConfigured(),
    checkedAt: new Date().toISOString(),
    reason: dbConfigured() ? 'tokens_browser_cookie' : 'queue_browser_local',
    message:
      'Cron chal raha hai lekin queue abhi browser-local hai, is liye server se publish nahi ho sakta. Scheduled posts RELAYRA browser mein khula honay par publish hoti hain. Database anay par yehi endpoint asal publisher banega.',
  });
}
