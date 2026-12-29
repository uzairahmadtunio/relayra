// Queue persistence sync/list (Phase 9, optional Supabase).
// POST /api/queue/sync  { workspaceId, posts: QueuedPost[] }  (max 500)
// GET  /api/queue/list?workspaceId=...
// Auth: a connected Google OR Meta cookie is required, so anonymous
// callers cannot write/read queue data. Same-origin required for POST.
// Honest limit: workspaceId is client-chosen until real user accounts
// exist; rows hold no tokens/secrets (allow-listed fields only).
import {
  getGoogleAuth,
  isDriveId,
  requireSameOrigin,
  safeMessage,
  sendJson,
} from '../_google.js';
import { readMetaCookie } from '../_meta.js';
import { dbConfigured, dbListQueue, dbNotConfigured, dbUpsertQueue } from '../_db.js';

const WORKSPACE_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/;
const PLATFORMS = ['youtube', 'facebook', 'instagram', 'tiktok'];
const STATUSES = ['scheduled', 'publishing', 'published', 'failed', 'draft', 'skipped', 'paused'];
const MAX_POSTS = 500;

function str(v, max) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

// Allow-list: only queue fields the scheduler/UI need. Anything else
// (tokens, cookies, arbitrary blobs) is dropped before it reaches the DB.
function sanitisePost(p) {
  if (!p || typeof p !== 'object') return null;
  if (!ID_RE.test(String(p.id || ''))) return null;
  if (!PLATFORMS.includes(p.platform)) return null;
  if (!STATUSES.includes(p.status)) return null;
  const scheduledFor = str(p.scheduledFor, 40);
  if (scheduledFor && Number.isNaN(Date.parse(scheduledFor))) return null;
  return {
    id: String(p.id),
    projectId: str(p.projectId, 128),
    projectName: str(p.projectName, 200),
    videoNumber: Number.isFinite(p.videoNumber) ? p.videoNumber : 0,
    assetCode: str(p.assetCode, 64),
    title: str(p.title, 300),
    caption: str(p.caption, 5000),
    platform: p.platform,
    scheduledFor,
    dateKey: str(p.dateKey, 16),
    timeSlot: str(p.timeSlot, 16),
    status: p.status,
    source: str(p.source, 32),
    driveFileId: isDriveId(p.driveFileId) ? p.driveFileId : undefined,
    coverFileId: isDriveId(p.coverFileId) ? p.coverFileId : undefined,
    pageId: /^\d{5,30}$/.test(String(p.pageId || '')) ? String(p.pageId) : undefined,
    igId: /^\d{5,30}$/.test(String(p.igId || '')) ? String(p.igId) : undefined,
    publishAttemptedAt: str(p.publishAttemptedAt, 40) || undefined,
    lastError: str(p.lastError, 300) || undefined,
    publishedUrl:
      typeof p.publishedUrl === 'string' && p.publishedUrl.startsWith('https://')
        ? p.publishedUrl.slice(0, 500)
        : undefined,
  };
}

async function requireConnected(req, res) {
  const meta = readMetaCookie(req);
  if (meta && meta.userToken) return true;
  const google = await getGoogleAuth(req, res).catch(() => null);
  if (google) return true;
  sendJson(res, 401, {
    error: 'not_connected',
    message: 'Queue sync ke liye Google ya Facebook connect lazmi hai.',
  });
  return false;
}

export default async function handler(req, res) {
  const action = req.query?.action;
  if (action !== 'sync' && action !== 'list') {
    return sendJson(res, 404, { error: 'not_found', message: 'Unknown queue action.' });
  }
  if (!dbConfigured()) return dbNotConfigured(res, sendJson);

  try {
    if (action === 'sync') {
      if (req.method !== 'POST') {
        return sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
      }
      if (!requireSameOrigin(req, res)) return;
      if (!(await requireConnected(req, res))) return;
      const { workspaceId, posts } = req.body || {};
      if (!WORKSPACE_RE.test(String(workspaceId || '')) || !Array.isArray(posts)) {
        return sendJson(res, 400, {
          error: 'invalid_fields',
          message: 'workspaceId aur posts[] lazmi hain.',
        });
      }
      if (posts.length > MAX_POSTS) {
        return sendJson(res, 413, {
          error: 'too_many',
          message: `Ek sync mein max ${MAX_POSTS} posts.`,
        });
      }
      const now = new Date().toISOString();
      const rows = posts
        .map(sanitisePost)
        .filter(Boolean)
        .map((payload) => ({
          id: `${workspaceId}:${payload.id}`,
          workspace_id: String(workspaceId),
          payload,
          updated_at: now,
        }));
      const saved = await dbUpsertQueue(rows);
      return sendJson(res, 200, { configured: true, saved, skipped: posts.length - saved });
    }

    // list
    if (req.method !== 'GET') {
      return sendJson(res, 405, { error: 'method', message: 'Sirf GET.' });
    }
    if (!(await requireConnected(req, res))) return;
    const workspaceId = String(req.query?.workspaceId || '');
    if (!WORKSPACE_RE.test(workspaceId)) {
      return sendJson(res, 400, { error: 'invalid_fields', message: 'workspaceId sahi nahi hai.' });
    }
    const rows = await dbListQueue(workspaceId);
    return sendJson(res, 200, {
      configured: true,
      posts: rows.map((r) => r.payload).filter(Boolean),
    });
  } catch (e) {
    return sendJson(res, e.status || 502, {
      error: 'db_error',
      message: safeMessage(e.message, 'Database sync fail ho gaya.'),
    });
  }
}
