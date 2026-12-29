// Multi-account connection model (shared by Google / Meta / TikTok).
//
// A workspace can hold MANY connections per provider — e.g. three Gmails,
// each with its own YouTube channels + Drive, two Facebook logins with
// different Pages/IG accounts, several TikTok accounts. Every connection:
//   { connectionId, provider, accountId, accountLabel, label, ...tokens }
// connectionId is stable: `${provider}:${accountId}` where accountId is
// the provider's own id (Google email/sub, Meta user id, TikTok open_id).
// Projects bind to a connectionId + target (channel/page/ig/folder), so
// publishing always uses the exact account the project selected.
//
// Cookie storage: one encrypted cookie per provider holding a map
//   { connections: { [connectionId]: payload }, defaultConnectionId }
// Backward compatible: a legacy single-payload cookie (pre-multi-account)
// is read as a one-entry map, so existing connected users keep working.
import { parseCookies, cookieHeader } from './_google.js';

export const LABEL_COOKIE_SUFFIX = '_label';
const LABEL_RE = /^[\p{L}\p{N} .@_+-]{1,60}$/u;
const CONNECTION_ID_RE = /^(google|meta|tiktok):[A-Za-z0-9@._+-]{1,128}$/;

export function makeConnectionId(provider, accountId) {
  return `${provider}:${String(accountId || 'default').toLowerCase()}`;
}

export function validConnectionId(v) {
  return typeof v === 'string' && CONNECTION_ID_RE.test(v) ? v : null;
}

export function accountIdFromConnectionId(connectionId) {
  const id = validConnectionId(connectionId || '');
  return id ? id.slice(id.indexOf(':') + 1) : null;
}

// Optional user-chosen label from ?label= on OAuth start ("Showstopper Gmail").
export function labelFromReq(req) {
  try {
    const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
    const raw = (url.searchParams.get('label') || '').trim();
    return LABEL_RE.test(raw) ? raw : '';
  } catch {
    return '';
  }
}

export function labelCookieName(provider) {
  return `relayra_${provider}${LABEL_COOKIE_SUFFIX}`;
}

export function labelCookie(req, provider) {
  return cookieHeader(labelCookieName(provider), encodeURIComponent(labelFromReq(req)), 600);
}

export function readLabelCookie(req, provider) {
  const raw = parseCookies(req)[labelCookieName(provider)] || '';
  try {
    const label = decodeURIComponent(raw).trim();
    return LABEL_RE.test(label) ? label : '';
  } catch {
    return '';
  }
}

// Normalise a decrypted cookie value into { connections, defaultConnectionId }.
// Legacy payloads (single account object) become a one-entry map.
export function normaliseConnectionMap(provider, data, legacyAccountId) {
  if (!data || typeof data !== 'object') return { connections: {}, defaultConnectionId: null };
  if (data.connections && typeof data.connections === 'object') {
    const connections = {};
    for (const [id, payload] of Object.entries(data.connections)) {
      if (payload && typeof payload === 'object') connections[id] = payload;
    }
    const ids = Object.keys(connections);
    return {
      connections,
      defaultConnectionId:
        data.defaultConnectionId && connections[data.defaultConnectionId]
          ? data.defaultConnectionId
          : ids[0] || null,
    };
  }
  const accountId = legacyAccountId(data) || 'default';
  const connectionId = data.connectionId || makeConnectionId(provider, accountId);
  const payload = {
    ...data,
    connectionId,
    provider,
    accountId: data.accountId || accountId,
    accountLabel: data.accountLabel || data.email || data.user?.name || data.user?.username || accountId,
    label: data.label || '',
  };
  return { connections: { [connectionId]: payload }, defaultConnectionId: connectionId };
}

export function readConnectionMap(req, cookieName, decrypt, provider, legacyAccountId) {
  const cookies = parseCookies(req);
  const data = cookies[cookieName] ? decrypt(cookies[cookieName]) : null;
  return normaliseConnectionMap(provider, data, legacyAccountId);
}

// Pick requested connection, else default, else first. Null when none.
export function pickConnection(map, connectionId) {
  const wanted = validConnectionId(connectionId || '');
  if (wanted) return map.connections[wanted] || null;
  if (map.defaultConnectionId && map.connections[map.defaultConnectionId]) {
    return map.connections[map.defaultConnectionId];
  }
  const first = Object.values(map.connections)[0];
  return first || null;
}

// Insert/replace one connection (reconnecting the same account updates it,
// connecting a different account ADDS it — never overwrites others).
export function upsertConnection(map, payload) {
  const connections = { ...map.connections, [payload.connectionId]: payload };
  return { connections, defaultConnectionId: payload.connectionId };
}

export function removeConnection(map, connectionId) {
  const wanted = validConnectionId(connectionId || '');
  if (!wanted) return { connections: {}, defaultConnectionId: null };
  const connections = { ...map.connections };
  delete connections[wanted];
  const ids = Object.keys(connections);
  return {
    connections,
    defaultConnectionId:
      map.defaultConnectionId && connections[map.defaultConnectionId]
        ? map.defaultConnectionId
        : ids[0] || null,
  };
}

export function connectionCookie(cookieName, encrypt, map, maxAgeSeconds) {
  if (!Object.keys(map.connections).length) return cookieHeader(cookieName, '', 0);
  return cookieHeader(cookieName, encrypt(map), maxAgeSeconds);
}

// Public summary (never tokens) for status endpoints / Integrations UI.
export function publicConnection(payload, extra = {}) {
  return {
    id: payload.connectionId,
    provider: payload.provider,
    accountId: payload.accountId,
    accountLabel: payload.accountLabel || payload.accountId,
    label: payload.label || '',
    ...extra,
  };
}
