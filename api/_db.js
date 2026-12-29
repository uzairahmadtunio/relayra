// Optional Supabase persistence (Phase 9). REST only, no SDK dependency.
// Env: SUPABASE_URL + SUPABASE_SERVICE_KEY (server-only, never sent to client).
// Table (create once in Supabase SQL editor — see SUPABASE_SETUP.md):
//   relayra_queue(id text primary key, workspace_id text not null,
//                 payload jsonb not null, updated_at timestamptz default now())
// When env is missing every caller must fail closed with configured:false;
// the browser-local queue keeps working as the fallback.
import { safeMessage } from './_google.js';

export function dbConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);
}

export function dbNotConfigured(res, sendJson) {
  return sendJson(res, 503, {
    configured: false,
    error: 'db_not_configured',
    message:
      'Database abhi setup nahi hai (SUPABASE_URL / SUPABASE_SERVICE_KEY baqi). Queue is device par local chal rahi hai.',
  });
}

function base() {
  return String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
}

export async function dbRest(path, options = {}) {
  const key = process.env.SUPABASE_SERVICE_KEY || '';
  const r = await fetch(`${base()}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await r.json().catch(() => null);
  if (!r.ok) {
    throw {
      status: r.status >= 400 && r.status < 600 ? r.status : 502,
      message: safeMessage(body?.message || body?.hint, `Database request fail (${r.status}).`),
    };
  }
  return body;
}

// Upsert queue rows. Rows are pre-sanitised by the caller.
export async function dbUpsertQueue(rows) {
  if (!rows.length) return 0;
  await dbRest('relayra_queue?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  });
  return rows.length;
}

export async function dbListQueue(workspaceId, limit = 500) {
  const q = new URLSearchParams({
    select: 'id,payload,updated_at',
    workspace_id: `eq.${workspaceId}`,
    order: 'updated_at.desc',
    limit: String(Math.min(Math.max(limit, 1), 500)),
  });
  const rows = await dbRest(`relayra_queue?${q}`);
  return Array.isArray(rows) ? rows : [];
}

export async function dbCountDue(nowIso) {
  const q = new URLSearchParams({
    select: 'id',
    'payload->>status': 'eq.scheduled',
    'payload->>scheduledFor': `lte.${nowIso}`,
    limit: '500',
  });
  const rows = await dbRest(`relayra_queue?${q}`);
  return Array.isArray(rows) ? rows.length : 0;
}

// --- Phase 10 + multi-account: server token storage ---
// relayra_tokens key is (workspace_id, provider, account_id): one row per
// connected account, so several Gmails / Meta logins / TikToks coexist.
// MIGRATION (SUPABASE_SETUP.md): add account_id + account_label columns and
// extend the primary key. Until it runs, writes for the 'default' account
// fall back to the legacy (workspace_id, provider) shape so the existing
// single connection keeps working; extra accounts need the migration.
export async function dbUpsertToken(workspaceId, provider, encryptedPayload, accountId = 'default', accountLabel = '') {
  const row = {
    workspace_id: workspaceId, provider,
    account_id: String(accountId || 'default').toLowerCase(),
    account_label: String(accountLabel || '').slice(0, 200),
    encrypted_payload: encryptedPayload, updated_at: new Date().toISOString(),
  };
  try {
    await dbRest('relayra_tokens?on_conflict=workspace_id,provider,account_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([row]),
    });
  } catch (e) {
    if (row.account_id !== 'default') throw e; // needs migration, fail honestly
    await dbRest('relayra_tokens?on_conflict=workspace_id,provider', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ workspace_id: workspaceId, provider, encrypted_payload: encryptedPayload, updated_at: row.updated_at }]),
    });
  }
}
export async function dbListTokens(workspaceId, provider) {
  const q = new URLSearchParams({ select: 'account_id,account_label,encrypted_payload,updated_at', workspace_id: `eq.${workspaceId}`, provider: `eq.${provider}`, order: 'updated_at.desc', limit: '50' });
  try {
    const rows = await dbRest(`relayra_tokens?${q}`);
    return Array.isArray(rows) ? rows : [];
  } catch {
    // Pre-migration table has no account columns: read legacy shape.
    const q2 = new URLSearchParams({ select: 'encrypted_payload,updated_at', workspace_id: `eq.${workspaceId}`, provider: `eq.${provider}`, limit: '1' });
    const rows = await dbRest(`relayra_tokens?${q2}`);
    return (Array.isArray(rows) ? rows : []).map((r) => ({ ...r, account_id: 'default', account_label: '' }));
  }
}
export async function dbGetToken(workspaceId, provider, accountId) {
  const rows = await dbListTokens(workspaceId, provider);
  if (!rows.length) return null;
  if (accountId) {
    const wanted = String(accountId).toLowerCase();
    const hit = rows.find((r) => String(r.account_id || 'default').toLowerCase() === wanted);
    return hit ? hit.encrypted_payload : null;
  }
  return rows[0].encrypted_payload;
}
export async function dbDeleteToken(workspaceId, provider, accountId) {
  const params = { workspace_id: `eq.${workspaceId}`, provider: `eq.${provider}` };
  if (accountId) params.account_id = `eq.${String(accountId).toLowerCase()}`;
  try {
    await dbRest(`relayra_tokens?${new URLSearchParams(params)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  } catch {
    if (!accountId) throw new Error('token delete failed');
    // Pre-migration: only the legacy single row can exist; deleting a
    // non-default account server-side is a no-op until migration runs.
  }
}
export async function dbListDueQueue(nowIso, limit = 20) {
  const q = new URLSearchParams({ select: 'id,workspace_id,payload,updated_at', 'payload->>status': 'eq.scheduled', 'payload->>scheduledFor': `lte.${nowIso}`, order: 'updated_at.asc', limit: String(Math.min(Math.max(limit,1),50)) });
  const rows = await dbRest(`relayra_queue?${q}`);
  return Array.isArray(rows) ? rows : [];
}
// Atomic claim: only succeeds if row is still 'scheduled' in DB.
// Returns claimed row or null (another runner/browser won).
export async function dbClaimQueueRow(id, payload) {
  const q = new URLSearchParams({ id: `eq.${id}`, 'payload->>status': 'eq.scheduled' });
  const rows = await dbRest(`relayra_queue?${q}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ payload, updated_at: new Date().toISOString() }),
  });
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}
export async function dbUpdateQueueRow(id, payload) {
  const q = new URLSearchParams({ id: `eq.${id}` });
  await dbRest(`relayra_queue?${q}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ payload, updated_at: new Date().toISOString() }),
  });
}
