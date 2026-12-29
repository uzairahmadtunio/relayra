import { useCallback, useEffect, useState } from 'react';
import type { ConnectionProvider, ConnectionSummary } from '../types';

// Loads every connected account (all Gmails / Meta logins / TikToks) from
// the three status endpoints. Each status returns `connections[]` plus
// legacy single-account fields for older UI.
export interface ConnectionsState {
  google: ConnectionSummary[];
  meta: ConnectionSummary[];
  tiktok: ConnectionSummary[];
  metaConfigured: boolean;
  tiktokConfigured: boolean;
  loading: boolean;
  reload: () => void;
}

export function useConnections(): ConnectionsState {
  const [google, setGoogle] = useState<ConnectionSummary[]>([]);
  const [meta, setMeta] = useState<ConnectionSummary[]>([]);
  const [tiktok, setTiktok] = useState<ConnectionSummary[]>([]);
  const [metaConfigured, setMetaConfigured] = useState(false);
  const [tiktokConfigured, setTiktokConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch('/api/auth/google/status').then((r) => r.json()).catch(() => null),
      fetch('/api/auth/meta/status').then((r) => r.json()).catch(() => null),
      fetch('/api/auth/tiktok/status').then((r) => r.json()).catch(() => null),
    ]).then(([g, m, t]) => {
      if (!alive) return;
      setGoogle(Array.isArray(g?.connections) ? g.connections : []);
      setMeta(Array.isArray(m?.connections) ? m.connections : []);
      setTiktok(Array.isArray(t?.connections) ? t.connections : []);
      setMetaConfigured(Boolean(m?.configured));
      setTiktokConfigured(Boolean(t?.configured));
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { google, meta, tiktok, metaConfigured, tiktokConfigured, loading, reload };
}

// Start OAuth for ANOTHER account of a provider, with an optional label so
// the user can tell accounts apart ("Showstopper Gmail", "Client FB").
export function connectUrl(provider: ConnectionProvider, workspaceId?: string): string {
  const label = window.prompt(
    provider === 'google'
      ? 'Label for this Google account (optional, e.g. "Showstopper Gmail"). You will choose the Gmail on the next screen.'
      : provider === 'meta'
        ? 'Label for this Facebook account (optional, e.g. "Client Pages").'
        : 'Label for this TikTok account (optional, e.g. "Aestix TikTok").',
    ''
  );
  if (label === null) return '';
  const params = new URLSearchParams();
  if (workspaceId) params.set('workspaceId', workspaceId);
  if (label.trim()) params.set('label', label.trim().slice(0, 60));
  const qs = params.toString();
  return `/api/auth/${provider}/start${qs ? `?${qs}` : ''}`;
}

export function connectionDisplayName(c: ConnectionSummary): string {
  return c.label ? `${c.label} (${c.accountLabel})` : c.accountLabel;
}
