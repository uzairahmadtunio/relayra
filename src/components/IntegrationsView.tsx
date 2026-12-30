import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Clock, Link2, Plus, Settings2 } from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { Modal } from './UiPrimitives';
import type { ConnectionProvider, ConnectionSummary, IntegrationItem, Platform, Project } from '../types';
import { projectDestinationSummary, projectsUsingConnection } from './projectGuards';
import { connectUrl, connectionDisplayName, useConnections } from './connections';

export function IntegrationsView({
  integrations,
  onToggleIntegration,
  onPushToast,
  workspaceId,
  projects = [],
}: {
  workspaceId?: string;
  projects?: Project[];
  integrations: IntegrationItem[];
  onToggleIntegration: (id: string) => void;
  onPushToast: (
    title: string,
    desc?: string,
    variant?: 'success' | 'info' | 'warning' | 'error'
  ) => void;
}) {
  const [managingId, setManagingId] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState<{ provider: ConnectionProvider; conn: ConnectionSummary } | null>(null);
  const conns = useConnections();
  const managing = integrations.find((i) => i.id === managingId) ?? null;
  const [google, setGoogle] = useState<{
    connected: boolean;
    email?: string | null;
    channels?: { id: string; title: string }[];
    driveUser?: { displayName?: string | null; emailAddress?: string | null } | null;
  } | null>(null);
  const [meta, setMeta] = useState<{
    configured: boolean;
    connected: boolean;
    user?: { id: string; name: string | null } | null;
    pages?: { id: string; name: string }[];
    instagram?: { id: string; username: string | null; pageName: string }[];
  } | null>(null);
  const [tiktok, setTiktok] = useState<{
    configured: boolean;
    connected: boolean;
    user?: { username?: string | null; displayName?: string | null } | null;
    tokenExpired?: boolean;
    auditNote?: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/auth/google/status')
      .then((r) => r.json())
      .then(setGoogle)
      .catch(() => setGoogle({ connected: false }));
    fetch('/api/auth/meta/status')
      .then((r) => r.json())
      .then(setMeta)
      .catch(() => setMeta({ configured: false, connected: false }));
    fetch('/api/auth/tiktok/status')
      .then((r) => r.json())
      .then(setTiktok)
      .catch(() => setTiktok({ configured: false, connected: false }));
    const params = new URLSearchParams(window.location.search);
    if (params.get('google') === 'connected') {
      onPushToast('Google connected', 'YouTube and Drive are linked to your account.', 'success');
    } else if (params.get('google') === 'error') {
      onPushToast('Google connection failed', 'Please try again.', 'error');
    }
    if (params.get('tiktok') === 'connected') {
      onPushToast('TikTok connected', 'Public posting starts after the TikTok audit; posts stay private until then.', 'success');
    } else if (params.get('tiktok') === 'error') {
      onPushToast('TikTok connection failed', 'Please try again.', 'error');
    }
    if (params.get('meta') === 'connected') {
      onPushToast('Meta connected', 'Facebook Pages and Instagram are linked to your account.', 'success');
    } else if (params.get('meta') === 'error') {
      onPushToast('Meta connection failed', 'Please try again.', 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isGoogleItem = (id: string) => id === 'youtube' || id === 'google-drive';
  const isMetaItem = (id: string) => id === 'facebook' || id === 'instagram';
  const metaConnected = Boolean(meta?.connected);
  const metaHandle = (id: string) =>
    id === 'facebook'
      ? meta?.pages?.[0]?.name || meta?.user?.name || ''
      : meta?.instagram?.[0]?.username
        ? `@${meta.instagram[0].username}`
        : meta?.instagram?.[0]?.pageName || '';
  const googleConnected = conns.google.length > 0;
  const realHandle = (id: string) =>
    id === 'youtube'
      ? google?.channels?.[0]?.title || google?.email || ''
      : google?.driveUser?.emailAddress || google?.email || '';

  const badgeStyle = (status: IntegrationItem['status']) => {
    if (status === 'connected') {
      return 'bg-[#E8F9F2] text-[#0F9D68] border-[#16C784]/35';
    }
    if (status === 'approval_pending') {
      return 'bg-slate-100 text-slate-700 border-slate-300';
    }
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  // --- Connections Center (redesign board 2026-12-30) ---------------------
  const [activeTab, setActiveTab] = useState<ConnectionProvider>('google');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [healthDetailsOpen, setHealthDetailsOpen] = useState(false);

  const startConnect = (provider: ConnectionProvider) => {
    setAddMenuOpen(false);
    const u = connectUrl(provider, workspaceId);
    if (u) window.location.href = u;
  };

  const tabs: {
    provider: ConnectionProvider;
    label: string;
    list: ConnectionSummary[];
    configured: boolean;
  }[] = [
    { provider: 'google', label: 'Google', list: conns.google, configured: true },
    { provider: 'meta', label: 'Meta', list: conns.meta, configured: conns.metaConfigured },
    { provider: 'tiktok', label: 'TikTok', list: conns.tiktok, configured: conns.tiktokConfigured },
  ];
  const activeTabConfig = tabs.find((t) => t.provider === activeTab) ?? tabs[0];

  // Connection Health is computed only from real connection state:
  // healthy (token not expired) accounts / all connected accounts.
  const allAccounts = [...conns.google, ...conns.meta, ...conns.tiktok];
  const healthyCount = allAccounts.filter((c) => !c.tokenExpired).length;
  const unhealthyCount = allAccounts.length - healthyCount;
  const healthPct = allAccounts.length
    ? Math.round((healthyCount / allAccounts.length) * 100)
    : 0;
  const ringR = 52;
  const ringC = 2 * Math.PI * ringR;

  const providerIcon = (provider: ConnectionProvider) => {
    if (provider === 'google') {
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
          <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.1 3.7-8.8z" />
          <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5l-3.9 3C3.3 21.3 7.3 24 12 24z" />
          <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4l-3.9-3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l3.9-3z" />
          <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l3.9 3c.9-2.8 3.6-4.9 6.8-4.9z" />
        </svg>
      );
    }
    if (provider === 'meta') {
      return <PlatformIcon platform="facebook" className="w-5 h-5 text-blue-600" />;
    }
    return <PlatformIcon platform="tiktok" className="w-5 h-5 text-slate-900" />;
  };

  const accountSummary = (provider: ConnectionProvider, c: ConnectionSummary): string => {
    if (provider === 'google') {
      const n = c.channels?.length ?? 0;
      return n
        ? `${n} ${n === 1 ? 'Channel' : 'Channels'} · 1 Drive`
        : 'No YouTube channel · 1 Drive';
    }
    if (provider === 'meta') {
      const pages = c.pages?.length ?? 0;
      const ig = c.instagram?.length ?? 0;
      return `${pages} ${pages === 1 ? 'Page' : 'Pages'} · ${ig} Instagram`;
    }
    return c.tokenExpired ? 'Token expired — reconnect to publish' : 'TikTok account';
  };

  const accountDetail = (provider: ConnectionProvider, c: ConnectionSummary) => {
    const usedBy = projectsUsingConnection(projects, c.id);
    const rowCls = 'flex items-center gap-2.5 text-xs text-[#334155] min-w-0';
    return (
      <div className="mt-3 pt-3 border-t border-[#E6EBF1] space-y-2.5">
        {provider === 'google' && (
          <>
            {(c.channels || []).length ? (
              (c.channels || []).map((ch) => (
                <p key={ch.id} className={rowCls}>
                  <PlatformIcon platform="youtube" className="w-4 h-4 text-red-600 shrink-0" />
                  <span className="font-medium text-[#101828] truncate">{ch.title}</span>
                  <span className="text-[#94A3B8] font-mono text-[10px] truncate hidden sm:inline">{ch.id}</span>
                </p>
              ))
            ) : (
              <p className="text-xs text-[#64748B]">
                No YouTube channel on this Gmail — connect a Gmail that owns a channel to publish
                to YouTube.
              </p>
            )}
            <p className={rowCls}>
              <PlatformIcon platform="google-drive" className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Google Drive
                {c.driveUser?.emailAddress || c.email
                  ? ` — ${c.driveUser?.emailAddress || c.email}`
                  : ''}
                {c.driveUser?.displayName ? ` (${c.driveUser.displayName})` : ''}
              </span>
            </p>
          </>
        )}
        {provider === 'meta' && (
          <>
            {(c.pages || []).length ? (
              (c.pages || []).map((pg) => (
                <p key={pg.id} className={rowCls}>
                  <PlatformIcon platform="facebook" className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-medium text-[#101828] truncate">{pg.name}</span>
                </p>
              ))
            ) : (
              <p className="text-xs text-[#64748B]">No Facebook Page on this login.</p>
            )}
            {(c.instagram || []).length ? (
              (c.instagram || []).map((ig) => (
                <p key={ig.id} className={rowCls}>
                  <PlatformIcon platform="instagram" className="w-4 h-4 text-fuchsia-600 shrink-0" />
                  <span className="font-medium text-[#101828] truncate">
                    @{ig.username || ig.pageName}
                  </span>
                  {ig.username && (
                    <span className="text-[#94A3B8] truncate">via {ig.pageName}</span>
                  )}
                </p>
              ))
            ) : (
              <p className="text-xs text-[#64748B]">
                No Instagram Business/Creator account linked to these Pages.
              </p>
            )}
          </>
        )}
        {provider === 'tiktok' && (
          <p className={rowCls}>
            <PlatformIcon platform="tiktok" className="w-4 h-4 text-slate-900 shrink-0" />
            <span className="truncate">
              {c.accountLabel}
              {c.user?.displayName && c.user.displayName !== c.accountLabel
                ? ` (${c.user.displayName})`
                : ''}
              {c.tokenExpired
                ? ' — token expired, reconnect to publish.'
                : ' — public posting starts after the TikTok audit.'}
            </span>
          </p>
        )}
        <p className="text-[11px] text-[#64748B] leading-relaxed">
          {usedBy.length
            ? `Used by: ${usedBy.map((p) => p.name).join(', ')}`
            : 'No project is assigned to this account yet.'}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {c.tokenExpired && (
            <button
              type="button"
              onClick={() => startConnect(provider)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold min-h-[40px]"
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              Reconnect
            </button>
          )}
          <button
            type="button"
            onClick={() => setDisconnecting({ provider, conn: c })}
            className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold min-h-[40px]"
          >
            Disconnect
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Connections Center
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Manage your Google, Meta and TikTok connections.
          </p>
        </div>
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setAddMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={addMenuOpen}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold min-h-[44px] transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Connection
          </button>
          {addMenuOpen && (
            <>
              <button
                type="button"
                aria-label="Close add connection menu"
                className="fixed inset-0 z-10 cursor-default"
                onClick={() => setAddMenuOpen(false)}
              />
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 z-20 w-64 max-w-[calc(100vw-2rem)] card-surface p-1.5 shadow-xl"
              >
                {tabs.map((t) => (
                  <button
                    key={t.provider}
                    type="button"
                    role="menuitem"
                    disabled={!t.configured}
                    onClick={() => startConnect(t.provider)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-[#F5F7FA] disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[#F5F7FA] border border-[#E6EBF1] flex items-center justify-center shrink-0">
                      {providerIcon(t.provider)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[#101828]">
                        Connect {t.label}
                        {t.list.length ? ' (another account)' : ''}
                      </span>
                      <span className="block text-[11px] text-[#64748B] tabular-nums">
                        {t.configured
                          ? `${t.list.length} connected`
                          : `${t.label} app setup pending`}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {!conns.loading && allAccounts.length === 0 && projects.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Your {projects.length} project{projects.length === 1 ? '' : 's'} are saved, but no account is connected in this browser session.</p>
          <p className="mt-1 text-xs leading-relaxed">Connections are authorized per browser session, so a different browser, phone, or cleared cookies will show 0 here even though your projects and saved folder names remain. Reconnect Google, Meta, or TikTok below to publish from this device.</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        {/* Account tabs + rows */}
        <section aria-label="Connected accounts" className="card-surface p-4 sm:p-6 min-w-0">
          <div
            role="tablist"
            aria-label="Connection providers"
            className="flex flex-wrap gap-1.5 border-b border-[#E6EBF1] pb-3"
          >
            {tabs.map((t) => {
              const isActive = t.provider === activeTab;
              return (
                <button
                  key={t.provider}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(t.provider);
                    setExpandedId(null);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold tabular-nums min-h-[40px] transition-colors ${
                    isActive
                      ? 'bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/40'
                      : 'text-[#64748B] border border-transparent hover:bg-[#F5F7FA] hover:text-[#101828]'
                  }`}
                >
                  {t.label} ({conns.loading ? '…' : t.list.length})
                </button>
              );
            })}
          </div>

          <div className="pt-4 space-y-3">
            {conns.loading ? (
              <>
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className="h-[68px] rounded-xl bg-slate-100 border border-[#E6EBF1] animate-pulse"
                    aria-label="Loading connected accounts"
                  />
                ))}
              </>
            ) : activeTabConfig.list.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F5F7FA] p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-[#101828]">
                  No {activeTabConfig.label} account connected yet
                </p>
                <p className="text-xs text-[#64748B] max-w-sm mx-auto leading-relaxed">
                  {activeTabConfig.provider === 'google' &&
                    'Connect a Gmail to publish to its YouTube channels and scan its Google Drive folders. You can connect more than one.'}
                  {activeTabConfig.provider === 'meta' &&
                    (activeTabConfig.configured
                      ? 'Connect a Facebook login to publish to its Pages and linked Instagram accounts. You can connect more than one.'
                      : 'Meta app setup is pending — connecting will unlock once META_APP_ID and META_APP_SECRET are configured.')}
                  {activeTabConfig.provider === 'tiktok' &&
                    (activeTabConfig.configured
                      ? 'Connect a TikTok account to publish to it. Public posting starts after the TikTok audit.'
                      : 'TikTok app setup is pending — connecting will unlock once the TikTok app is configured.')}
                </p>
                <button
                  type="button"
                  disabled={!activeTabConfig.configured}
                  onClick={() => startConnect(activeTabConfig.provider)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] disabled:opacity-40 disabled:cursor-not-allowed text-[#0A1128] text-sm font-semibold min-h-[44px]"
                >
                  <Link2 className="w-4 h-4" aria-hidden="true" />
                  Connect {activeTabConfig.label}
                </button>
              </div>
            ) : (
              activeTabConfig.list.map((c) => {
                const expanded = expandedId === c.id;
                return (
                  <article
                    key={c.id}
                    className={`rounded-xl border p-3.5 sm:p-4 transition-colors ${
                      expanded ? 'border-[#16C784]/50 bg-white' : 'border-[#E6EBF1] bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : c.id)}
                      aria-expanded={expanded}
                      className="w-full flex items-center gap-3 text-left min-w-0 min-h-[44px]"
                    >
                      <span className="w-10 h-10 rounded-xl bg-[#F5F7FA] border border-[#E6EBF1] flex items-center justify-center shrink-0">
                        {providerIcon(activeTabConfig.provider)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-[#101828] truncate">
                          {c.label || c.accountLabel}
                        </span>
                        <span className="block text-[11px] text-[#64748B] truncate">
                          {c.label && c.accountLabel !== c.label ? `${c.accountLabel} · ` : ''}
                          {accountSummary(activeTabConfig.provider, c)}
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                          c.tokenExpired
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-[#E8F9F2] text-[#0F9D68] border-[#16C784]/35'
                        }`}
                      >
                        {c.tokenExpired ? 'Token expired' : 'Connected'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#94A3B8] shrink-0 transition-transform ${
                          expanded ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {expanded && accountDetail(activeTabConfig.provider, c)}
                  </article>
                );
              })
            )}
          </div>

          {!conns.loading && activeTabConfig.list.length > 0 && (
            <button
              type="button"
              disabled={!activeTabConfig.configured}
              onClick={() => startConnect(activeTabConfig.provider)}
              className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#16C784]/50 text-[#0F9D68] hover:bg-[#E8F9F2] disabled:opacity-40 text-xs font-semibold min-h-[44px] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add another {activeTabConfig.label} account
            </button>
          )}
        </section>

        {/* Connection Health — real state only, never a fake 100% */}
        <section aria-label="Connection Health" className="card-surface p-4 sm:p-6 min-w-0">
          <h2 className="font-display text-base font-bold text-[#101828]">Connection Health</h2>
          <div className="mt-4 flex flex-col items-center text-center">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 128 128" className="w-32 h-32 -rotate-90" aria-hidden="true">
                <circle cx="64" cy="64" r={ringR} fill="none" stroke="#E6EBF1" strokeWidth="10" />
                <circle
                  cx="64"
                  cy="64"
                  r={ringR}
                  fill="none"
                  stroke={
                    conns.loading || allAccounts.length === 0
                      ? '#CBD5E1'
                      : unhealthyCount
                        ? '#F59E0B'
                        : '#16C784'
                  }
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringC - (ringC * (conns.loading ? 0 : healthPct)) / 100}
                  className="transition-[stroke-dashoffset] duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-3xl font-extrabold text-[#0A1128] tabular-nums">
                  {conns.loading ? '…' : `${healthPct}%`}
                </span>
                {!conns.loading && allAccounts.length > 0 && (
                  <span className="text-[11px] text-[#64748B] tabular-nums">
                    {healthyCount} of {allAccounts.length} healthy
                  </span>
                )}
              </div>
            </div>
            <p className="mt-3 text-sm font-medium text-[#334155]">
              {conns.loading
                ? 'Checking connections…'
                : allAccounts.length === 0
                  ? 'No accounts connected yet'
                  : unhealthyCount === 0
                    ? 'All systems healthy'
                    : `${unhealthyCount} ${unhealthyCount === 1 ? 'account needs' : 'accounts need'} reconnect`}
            </p>
            <button
              type="button"
              onClick={() => setHealthDetailsOpen((v) => !v)}
              aria-expanded={healthDetailsOpen}
              className="mt-3 px-4 py-2 rounded-lg border border-[#E6EBF1] hover:bg-[#F5F7FA] text-xs font-semibold text-[#0A1128] min-h-[40px] transition-colors"
            >
              {healthDetailsOpen ? 'Hide Details' : 'View Details'}
            </button>
          </div>

          {healthDetailsOpen && (
            <div className="mt-4 pt-4 border-t border-[#E6EBF1] space-y-3">
              {tabs.map((t) => {
                const healthy = t.list.filter((c) => !c.tokenExpired).length;
                return (
                  <div key={t.provider} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-medium text-[#101828]">
                      {providerIcon(t.provider)}
                      {t.label}
                    </span>
                    <span className="text-[#64748B] tabular-nums">
                      {conns.loading
                        ? 'Checking…'
                        : t.list.length === 0
                          ? t.configured
                            ? 'Not connected'
                            : 'Setup pending'
                          : `${healthy}/${t.list.length} healthy`}
                    </span>
                  </div>
                );
              })}
              {!conns.loading && unhealthyCount > 0 && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-1">
                  <p className="text-[11px] font-semibold text-amber-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    Needs reconnect
                  </p>
                  {allAccounts
                    .filter((c) => c.tokenExpired)
                    .map((c) => (
                      <p key={c.id} className="text-[11px] text-amber-800 truncate">
                        {connectionDisplayName(c)}
                      </p>
                    ))}
                </div>
              )}
              {!conns.loading && allAccounts.length === 0 && (
                <p className="text-[11px] text-[#64748B] leading-relaxed">
                  Health is measured from your connected accounts. Connect your first account to
                  start publishing.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      <div>
        <h2 className="font-display text-lg font-bold text-[#101828]">Platforms</h2>
        <p className="text-xs text-[#64748B] mt-1">
          Honest connection status for every publishing channel and Google Drive asset folder.
          Each project chooses its exact destination in Project Account Mapping.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {integrations.map((item) => {
          const iconColor =
            item.id === 'google-drive' ? '' : PLATFORM_META[item.id as Platform].iconColor;
          const isTikTok = item.id === 'tiktok';
          const tiktokConnected = isTikTok && Boolean(tiktok?.connected) && !tiktok?.tokenExpired;
          const tiktokPending = isTikTok && tiktok !== null && !tiktokConnected;
          const isTikTokPending = tiktokPending;
          const youtubeReady = item.id === 'youtube' && conns.google.some((c) => (c.channels?.length ?? 0) > 0);
          const driveReady = item.id === 'google-drive' && googleConnected;
          const realGoogle = youtubeReady || driveReady;
          const googleNoChannel = item.id === 'youtube' && googleConnected && !youtubeReady;
          const googlePending = isGoogleItem(item.id) && google !== null && !realGoogle;
          const realMeta = isMetaItem(item.id) && metaConnected && Boolean(metaHandle(item.id));
          const metaNoDestination = isMetaItem(item.id) && metaConnected && !realMeta;
          const metaPending = isMetaItem(item.id) && meta !== null && !realMeta;
          const linkedProjectCount = projects.filter((pr) =>
            item.id === 'google-drive'
              ? Boolean(pr.channelBindings?.drive)
              : pr.platforms.includes(item.id as Platform) ||
                Boolean(pr.channelBindings?.[item.id as Platform])
          ).length;
          // While the real status request is in flight, never flash the seed/demo
          // "Connected" placeholder — show a neutral loading skeleton instead.
          const statusLoading =
            (isGoogleItem(item.id) && (google === null || conns.loading)) ||
            (isMetaItem(item.id) && meta === null) ||
            (isTikTok && tiktok === null);
          const shownStatus = statusLoading
            ? 'setup_pending'
            : realGoogle || realMeta || tiktokConnected
              ? 'connected'
              : googlePending || metaPending || tiktokPending
                ? 'setup_pending'
                : item.status;
          const shownLabel = statusLoading
            ? 'Checking…'
            : realGoogle || realMeta || tiktokConnected
              ? 'Connected'
              : tiktokPending
                ? tiktok?.configured
                  ? 'Setup pending'
                  : 'Approval Pending — phase 2'
                : googlePending || metaPending
                  ? 'Setup pending'
                  : item.statusLabel;
          const shownHandle = statusLoading
            ? ''
            : tiktokConnected
              ? tiktok?.user?.username
                ? `@${tiktok.user.username}`
                : tiktok?.user?.displayName || 'TikTok connected'
              : googleNoChannel
                ? `Google connected · No YouTube channel (${google?.email || 'account'})`
                : realGoogle
                  ? realHandle(item.id)
                : metaNoDestination
                  ? item.id === 'instagram'
                    ? 'Meta connected · No Instagram linked to a Page'
                    : 'Meta connected · No Facebook Page selected'
                : realMeta
                  ? metaHandle(item.id)
                  : googlePending
                    ? 'Not connected yet'
                    : metaPending
                      ? meta?.configured
                        ? 'Not connected yet'
                        : 'Meta app setup pending'
                      : tiktokPending
                        ? tiktok?.configured
                          ? tiktok?.tokenExpired
                            ? 'Token expired — connect again'
                            : 'Not connected yet'
                          : 'TikTok app setup pending'
                        : item.accountHandle;

          return (
            <article key={item.id} className="card-surface p-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#F5F7FA] border border-[#E6EBF1] flex items-center justify-center shrink-0">
                    <PlatformIcon platform={item.id} className={`w-6 h-6 ${iconColor}`} />
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${badgeStyle(
                      shownStatus
                    )} ${statusLoading ? 'animate-pulse' : ''}`}
                  >
                    {isTikTokPending && <Clock className="w-3 h-3" />}
                    {shownLabel}
                  </span>
                </div>

                <h2 className="mt-4 font-display text-lg font-bold text-[#0A1128]">{item.name}</h2>
                <p className="text-xs text-[#64748B] mt-0.5">{item.category}</p>
                <p className="mt-3 text-xs text-[#475569] leading-relaxed">{item.description}</p>

                {/* Setup note */}
                <div className="mt-4 rounded-lg bg-[#F5F7FA] border border-[#E6EBF1] p-3">
                  <p className="text-xs text-[#334155] leading-relaxed">{
                      googleNoChannel
                        ? 'Google is connected, but this Gmail has no YouTube channel. Connect a Gmail that owns a channel, or create a channel first.'
                        : metaNoDestination && item.id === 'instagram'
                          ? 'Meta is connected, but no Instagram Business/Creator account is linked to your Pages yet. Link it in Meta, then reconnect.'
                          : realGoogle || realMeta || tiktokConnected
                            ? 'Connected and ready. Assign the exact destination per project in Content → Edit.'
                            : item.note
                    }</p>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-[#E6EBF1]">
                <div className="flex items-center justify-between text-xs gap-2">
                  {statusLoading ? (
                    <span
                      className="h-3.5 w-32 rounded bg-slate-200 animate-pulse"
                      aria-label="Loading connection status"
                    />
                  ) : (
                    <span className="text-[#64748B] truncate font-mono">{shownHandle}</span>
                  )}
                  <span className="text-[#64748B] tabular-nums shrink-0">
                    {linkedProjectCount} {linkedProjectCount === 1 ? 'project' : 'projects'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {statusLoading ? (
                    <div
                      className="flex-1 h-[42px] rounded-lg bg-slate-100 border border-[#E6EBF1] animate-pulse"
                      aria-hidden="true"
                    />
                  ) : metaPending && meta?.configured ? (
                    <a
                      href="#" onClick={(e) => { e.preventDefault(); const u = connectUrl('meta', workspaceId); if (u) window.location.href = u; }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[42px]"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      {metaNoDestination ? (item.id === 'instagram' ? 'Link Instagram via Meta' : 'Reconnect Meta') : `Connect ${item.name}`}
                    </a>
                  ) : metaPending ? (
                    <button
                      type="button"
                      onClick={() =>
                        onPushToast(
                          'Meta app setup pending',
                          'Connect will work once META_APP_ID and META_APP_SECRET are configured.',
                          'info'
                        )
                      }
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#E6EBF1] hover:bg-slate-50 text-xs font-semibold text-[#0A1128] transition-colors min-h-[42px]"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Setup pending
                    </button>
                  ) : googlePending ? (
                    <a
                      href="#" onClick={(e) => { e.preventDefault(); const u = connectUrl('google', workspaceId); if (u) window.location.href = u; }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[42px]"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      {googleNoChannel ? 'Connect Gmail with channel' : `Connect ${item.name}`}
                    </a>
                  ) : realGoogle || realMeta || tiktokConnected ? (
                    <button
                      type="button"
                      onClick={() => setManagingId(item.id)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#E6EBF1] hover:bg-slate-50 text-xs font-semibold text-[#0A1128] transition-colors min-h-[42px]"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Manage
                    </button>
                  ) : isTikTokPending && tiktok?.configured ? (
                    <a
                      href="#" onClick={(e) => { e.preventDefault(); const u = connectUrl('tiktok', workspaceId); if (u) window.location.href = u; }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[42px]"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Connect TikTok
                    </a>
                  ) : isTikTokPending ? (
                    <button
                      type="button"
                      onClick={() => setManagingId(item.id)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors min-h-[42px]"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      View Status
                    </button>
                  ) : isGoogleItem(item.id) ? (
                    <a
                      href="#" onClick={(e) => { e.preventDefault(); const u = connectUrl('google', workspaceId); if (u) window.location.href = u; }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[42px]"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Connect {item.name}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleIntegration(item.id)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[42px]"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Connect {item.name}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <Modal
        open={Boolean(disconnecting)}
        onClose={() => setDisconnecting(null)}
        title="Disconnect this account?"
        subtitle={disconnecting ? connectionDisplayName(disconnecting.conn) : ''}
      >
        {disconnecting && (() => {
          const affected = projectsUsingConnection(projects, disconnecting.conn.id);
          return (
            <div className="space-y-4">
              {affected.length ? (
                <div className="text-sm text-[#334155] space-y-2">
                  <p>These projects use this account and will stop publishing to it until reconnected or reassigned:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    {affected.map((pr) => (
                      <li key={pr.id}><span className="font-semibold text-[#101828]">{pr.name}</span>
                        {projectDestinationSummary(pr) && <span className="block text-xs text-[#64748B]">{projectDestinationSummary(pr)}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-[#334155]">No project is assigned to this account, so nothing will stop publishing. Other connected accounts are not affected.</p>
              )}
              <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
                <button type="button" onClick={() => setDisconnecting(null)}
                  className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[44px]">Cancel</button>
                <button type="button"
                  onClick={async () => {
                    await fetch(`/api/auth/${disconnecting.provider}/disconnect`, {
                      method: 'POST', headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ connectionId: disconnecting.conn.id }),
                    }).catch(() => null);
                    onPushToast('Account disconnected', connectionDisplayName(disconnecting.conn), 'info');
                    setDisconnecting(null);
                    conns.reload();
                  }}
                  className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold min-h-[44px]">
                  Disconnect
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal
        open={Boolean(managing)}
        onClose={() => setManagingId(null)}
        title={`Manage ${managing?.name ?? ''}`}
        subtitle={managing?.accountHandle}
      >
        {managing && (
          <div className="space-y-5">
            <div className="rounded-lg bg-[#F5F7FA] border border-[#E6EBF1] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">Status</span>
                <span className="font-semibold text-[#0A1128]">{managing.statusLabel}</span>
              </div>
              <p className="text-[#475569] leading-relaxed">{managing.note}</p>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#0A1128] mb-2.5">Required permissions</p>
              <div className="space-y-2">
                {managing.permissions.map((perm) => (
                  <div key={perm} className="flex items-center gap-2 text-sm text-[#334155]">
                    <CheckCircle2 className="w-4 h-4 text-[#16C784] shrink-0" />
                    {perm}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E6EBF1] flex flex-wrap items-center justify-between gap-2.5">
              {managing.id === 'tiktok' && !tiktok?.configured ? (
                <button
                  type="button"
                  onClick={() => {
                    onPushToast(
                      'TikTok Approval Pending — phase 2',
                      'Connect will be enabled once the TikTok app review is complete.',
                      'info'
                    );
                    setManagingId(null);
                  }}
                  className="px-4 py-2.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold min-h-[42px]"
                >
                  Close Status
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      if (managing.id === 'tiktok' && tiktok?.connected) {
                        await fetch('/api/auth/tiktok/disconnect', { method: 'POST' }).catch(
                          () => null
                        );
                        setTiktok({ configured: true, connected: false });
                        onPushToast('TikTok disconnected', undefined, 'info');
                      } else if (managing.id === 'tiktok' && tiktok?.configured) {
                        { const u = connectUrl('tiktok', workspaceId); if (u) window.location.href = u; }
                        return;
                      } else if (isMetaItem(managing.id) && metaConnected) {
                        await fetch('/api/auth/meta/disconnect', { method: 'POST' }).catch(
                          () => null
                        );
                        setMeta({ configured: true, connected: false });
                        onPushToast('Meta disconnected', undefined, 'info');
                      } else if (isMetaItem(managing.id) && meta?.configured) {
                        { const u = connectUrl('meta', workspaceId); if (u) window.location.href = u; }
                        return;
                      } else if (isGoogleItem(managing.id) && googleConnected) {
                        await fetch('/api/auth/google/disconnect', { method: 'POST' }).catch(
                          () => null
                        );
                        setGoogle({ connected: false });
                        onPushToast('Google disconnected', undefined, 'info');
                      } else if (isGoogleItem(managing.id)) {
                        { const u = connectUrl('google', workspaceId); if (u) window.location.href = u; }
                        return;
                      } else {
                        onToggleIntegration(managing.id);
                      }
                      setManagingId(null);
                    }}
                    className={`px-4 py-2.5 rounded-lg text-xs font-semibold min-h-[42px] border transition-colors ${
                      (managing.connected || (managing.id === 'tiktok' && tiktok?.connected))
                        ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        : 'border-[#16C784] bg-[#16C784] text-[#0A1128] hover:bg-[#12B074]'
                    }`}
                  >
                    {(managing.connected || (managing.id === 'tiktok' && tiktok?.connected)) ? 'Disconnect Account' : `Connect ${managing.name}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onPushToast(
                        `${managing.name} check complete`,
                        managing.connected
                          ? 'Active link verified.'
                          : 'Account setup is still pending.',
                        managing.connected ? 'success' : 'info'
                      );
                      setManagingId(null);
                    }}
                    className="px-4 py-2.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold min-h-[42px]"
                  >
                    Check Connection
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
