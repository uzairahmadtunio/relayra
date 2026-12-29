// Server-side platform token storage (Phase 10).
// On OAuth callback the same encrypted payload that goes into the browser
// cookie is also upserted into Supabase `relayra_tokens` (AES-256-GCM,
// key derived from the provider client secret — see _google.js/_meta.js),
// so the cron publisher can publish 24/7 without a browser open.
// Best-effort: if Supabase/table is missing, connect still succeeds via
// cookie; cron then honestly reports tokens_missing.
import { parseCookies, cookieHeader, encrypt, decrypt } from './_google.js';
import { encryptMeta, decryptMeta } from './_meta.js';
import { dbConfigured, dbUpsertToken, dbGetToken, dbDeleteToken } from './_db.js';

export const WORKSPACE_COOKIE = 'relayra_workspace';
// Must match frontend DEFAULT_WORKSPACE_ID (src/store/seedData.ts) so
// queue rows and tokens land under the same workspace by default.
export const DEFAULT_WORKSPACE = 'ws-default';
const WORKSPACE_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function validWorkspaceId(v) {
  return typeof v === 'string' && WORKSPACE_RE.test(v) ? v : null;
}

// workspace_id from ?workspaceId= (start) or cookie (callback), else default.
export function workspaceFromReq(req) {
  try {
    const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
    const q = validWorkspaceId(url.searchParams.get('workspaceId') || '');
    if (q) return q;
  } catch { /* fall through */ }
  const cookies = parseCookies(req);
  return validWorkspaceId(cookies[WORKSPACE_COOKIE] || '') || DEFAULT_WORKSPACE;
}

export function workspaceCookie(req) {
  return cookieHeader(WORKSPACE_COOKIE, workspaceFromReq(req), 60 * 60 * 24 * 180);
}

const CODEC = {
  google: { enc: encrypt, dec: decrypt },
  meta: { enc: encryptMeta, dec: decryptMeta },
};

export async function storeServerToken(req, provider, payload) {
  if (!dbConfigured() || !CODEC[provider]) return false;
  try {
    await dbUpsertToken(workspaceFromReq(req), provider, CODEC[provider].enc(payload));
    return true;
  } catch {
    return false; // table may not exist yet — cookie flow unaffected
  }
}

export async function deleteServerToken(req, provider) {
  if (!dbConfigured()) return;
  try { await dbDeleteToken(workspaceFromReq(req), provider); } catch { /* best effort */ }
}

// Load + decrypt stored payload. Tries the row workspace, then defaults,
// so tokens connected before workspace tagging still work.
export async function loadServerToken(workspaceId, provider) {
  if (!dbConfigured() || !CODEC[provider]) return null;
  const candidates = [...new Set([workspaceId, DEFAULT_WORKSPACE, 'default'].filter(Boolean))];
  for (const ws of candidates) {
    try {
      const enc = await dbGetToken(ws, provider);
      if (enc) {
        const data = CODEC[provider].dec(enc);
        if (data) return { data, workspaceId: ws };
      }
    } catch { return null; }
  }
  return null;
}

// Fresh Google access token from stored payload (refresh + persist rotation).
export async function googleAccessFromStored(workspaceId) {
  const found = await loadServerToken(workspaceId, 'google');
  if (!found?.data?.access_token) return null;
  const { data } = found;
  if (data.expiry && data.expiry - Date.now() > 60_000) {
    return { accessToken: data.access_token, data };
  }
  if (!data.refresh_token) return null;
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        refresh_token: data.refresh_token,
        grant_type: 'refresh_token',
      }),
    });
    if (!r.ok) return null;
    const tokens = await r.json();
    if (!tokens.access_token) return null;
    const updated = {
      ...data,
      access_token: tokens.access_token,
      expiry: Date.now() + (tokens.expires_in || 3600) * 1000,
    };
    try { await dbUpsertToken(found.workspaceId, 'google', encrypt(updated)); } catch { /* keep going */ }
    return { accessToken: updated.access_token, data: updated };
  } catch {
    return null;
  }
}
