import { isDriveId, safeMessage, sendJson } from '../_google.js';
import { dbConfigured, dbListDueQueue, dbClaimQueueRow, dbUpdateQueueRow } from '../_db.js';
import { googleAccessFromStored, loadServerToken } from '../_tokens.js';
import { publishYouTube, publishFacebook } from '../_publish.js';

// 24/7 server publisher (Phase 10). Vercel Cron (vercel.json, daily on
// Hobby) hits this with `Authorization: Bearer <CRON_SECRET>`.
// Flow per due row (max 3 publishes/run): atomic claim in DB
// (scheduled -> publishing, only if still scheduled) -> publish with
// server-stored tokens -> mark published/failed in DB. Claim-first makes
// it idempotent vs the browser checker and vs overlapping cron runs.
// Honest limits: Instagram/TikTok rows are skipped (IG needs public URL,
// TikTok audit pending); rows without driveFileId/tokens fail with a
// recorded reason, never silently. Daily cron = due posts publish on the
// next run, not at the exact minute (Hobby limit).
export const config = { maxDuration: 300 };

const MAX_PER_RUN = 3;

async function publishRow(row) {
  const p = row.payload || {};
  const ws = row.workspace_id;
  if (!isDriveId(p.driveFileId)) {
    throw { message: 'Drive file id nahi hai, server publish nahi ho sakta.' };
  }
  if (p.platform === 'youtube') {
    const google = await googleAccessFromStored(ws);
    if (!google) throw { message: 'Google token server par nahi hai. Integrations se dobara Connect karein.' };
    const r = await publishYouTube({
      accessToken: google.accessToken,
      driveFileId: p.driveFileId,
      coverFileId: isDriveId(p.coverFileId) ? p.coverFileId : undefined,
      title: p.title || 'RELAYRA video',
      description: p.caption || '',
      privacyStatus: 'public',
    });
    return r.url;
  }
  if (p.platform === 'facebook') {
    const meta = await loadServerToken(ws, 'meta');
    const pages = meta?.data?.pages || [];
    if (!meta?.data?.userToken || !pages.length) {
      throw { message: 'Facebook token server par nahi hai. Integrations se dobara Connect karein.' };
    }
    if (meta.data.expiry && meta.data.expiry < Date.now()) {
      throw { message: 'Meta connection expire ho gaya hai. Integrations se dobara Connect karein.' };
    }
    const page = (p.pageId && pages.find((x) => String(x.id) === String(p.pageId))) || pages[0];
    if (!page?.accessToken) throw { message: 'Page token nahi mila. Dobara Connect karein.' };
    const google = await googleAccessFromStored(ws);
    const r = await publishFacebook({
      page,
      driveFileId: p.driveFileId,
      googleAccessToken: google?.accessToken,
      caption: p.caption || '',
      title: p.title || undefined,
    });
    return r.url;
  }
  throw { message: `Platform ${p.platform} server publish abhi supported nahi.` };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'method', message: 'Sirf GET.' });
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return sendJson(res, 503, {
      ok: false, error: 'cron_not_configured',
      message: 'CRON_SECRET env var set nahi hai. Vercel project settings mein dalne ke baad cron chalega.',
    });
  }
  if (req.headers.authorization !== `Bearer ${secret}`) {
    return sendJson(res, 401, { ok: false, error: 'unauthorized', message: 'Cron secret match nahi hua.' });
  }
  if (!dbConfigured()) {
    return sendJson(res, 200, {
      ok: true, published: 0, dbConfigured: false, reason: 'db_not_configured',
      message: 'Database setup nahi hai, server publish nahi ho sakta. Queue browser-local hai.',
      checkedAt: new Date().toISOString(),
    });
  }

  const nowIso = new Date().toISOString();
  let due = [];
  try {
    due = await dbListDueQueue(nowIso, 20);
  } catch (e) {
    return sendJson(res, 200, {
      ok: false, published: 0, dbConfigured: true, reason: 'db_error',
      message: safeMessage(e.message, 'Database se due posts nahi mile. relayra_tokens/queue tables check karein.'),
      checkedAt: nowIso,
    });
  }

  const results = [];
  let attempted = 0;
  for (const row of due) {
    if (attempted >= MAX_PER_RUN) break;
    const p = row.payload || {};
    if (p.platform !== 'youtube' && p.platform !== 'facebook') {
      results.push({ id: p.id || row.id, platform: p.platform, status: 'skipped_unsupported' });
      continue;
    }
    if (p.publishAttemptedAt) {
      results.push({ id: p.id || row.id, platform: p.platform, status: 'skipped_attempted' });
      continue;
    }
    const claimedPayload = { ...p, status: 'publishing', publishAttemptedAt: nowIso };
    let claimed = null;
    try {
      claimed = await dbClaimQueueRow(row.id, claimedPayload);
    } catch (e) {
      results.push({ id: p.id || row.id, platform: p.platform, status: 'claim_error', message: safeMessage(e.message, 'Claim fail.') });
      continue;
    }
    if (!claimed) {
      results.push({ id: p.id || row.id, platform: p.platform, status: 'skipped_claimed' });
      continue;
    }
    attempted += 1;
    try {
      const url = await publishRow(row);
      await dbUpdateQueueRow(row.id, { ...claimedPayload, status: 'published', publishedUrl: url });
      results.push({ id: p.id || row.id, platform: p.platform, status: 'published', url });
    } catch (e) {
      const message = safeMessage(e.message, 'Server publish fail ho gaya.');
      try {
        await dbUpdateQueueRow(row.id, { ...claimedPayload, status: 'failed', lastError: message });
      } catch { /* row stays publishing; browser merge shows attempted */ }
      results.push({ id: p.id || row.id, platform: p.platform, status: 'failed', message });
    }
  }

  return sendJson(res, 200, {
    ok: true,
    dbConfigured: true,
    due: due.length,
    attempted,
    published: results.filter((r) => r.status === 'published').length,
    failed: results.filter((r) => r.status === 'failed').length,
    results,
    checkedAt: nowIso,
  });
}
