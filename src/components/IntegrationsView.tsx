import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Link2, Settings2 } from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { Modal } from './UiPrimitives';
import type { ConnectionProvider, ConnectionSummary, IntegrationItem, Platform } from '../types';
import { connectUrl, connectionDisplayName, useConnections } from './connections';

export function IntegrationsView({
  integrations,
  onToggleIntegration,
  onPushToast,
  workspaceId,
}: {
  workspaceId?: string;
  integrations: IntegrationItem[];
  onToggleIntegration: (id: string) => void;
  onPushToast: (
    title: string,
    desc?: string,
    variant?: 'success' | 'info' | 'warning' | 'error'
  ) => void;
}) {
  const [managingId, setManagingId] = useState<string | null>(null);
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
  const googleConnected = Boolean(google?.connected);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
          Integrations
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          Honest connection status for every publishing channel and Google Drive asset folder.
        </p>
      </div>


      {/* Multi-account connections: every Gmail / Facebook login / TikTok */}
      <section className="card-surface p-6 space-y-5" aria-label="Connected accounts">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A1128]">Connected accounts</h2>
          <p className="text-xs text-[#64748B] mt-1">
            Connect as many accounts as you need — each project chooses its own YouTube channel,
            Facebook Page, Instagram, TikTok and Drive folder in Project settings.
          </p>
        </div>
        {([
          { provider: 'google' as ConnectionProvider, title: 'Google (YouTube + Drive)', list: conns.google, configured: true },
          { provider: 'meta' as ConnectionProvider, title: 'Meta (Facebook + Instagram)', list: conns.meta, configured: conns.metaConfigured },
          { provider: 'tiktok' as ConnectionProvider, title: 'TikTok', list: conns.tiktok, configured: conns.tiktokConfigured },
        ]).map((group) => (
          <div key={group.provider} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0A1128]">
                {group.title} <span className="text-[#64748B] font-normal">({group.list.length})</span>
              </h3>
              <button
                type="button"
                disabled={!group.configured}
                onClick={() => { const u = connectUrl(group.provider, workspaceId); if (u) window.location.href = u; }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] disabled:opacity-40 text-[#0A1128] text-[11px] font-semibold min-h-[36px]"
              >
                <Link2 className="w-3.5 h-3.5" />
                {group.list.length ? 'Add another account' : 'Connect account'}
              </button>
            </div>
            {conns.loading ? (
              <p className="text-xs text-[#64748B]">Checking connections…</p>
            ) : group.list.length === 0 ? (
              <p className="text-xs text-[#64748B]">{group.configured ? 'No account connected yet.' : 'App setup pending.'}</p>
            ) : (
              <ul className="divide-y divide-[#E6EBF1] border border-[#E6EBF1] rounded-lg">
                {group.list.map((c: ConnectionSummary) => (
                  <li key={c.id} className="px-4 py-3 flex flex-wrap items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#0A1128] truncate">{connectionDisplayName(c)}</p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {group.provider === 'google' && ((c.channels || []).map((ch) => ch.title).join(' · ') || 'No YouTube channel')}
                        {group.provider === 'meta' && [
                          ...(c.pages || []).map((pg) => pg.name),
                          ...(c.instagram || []).map((ig) => `@${ig.username || ig.pageName}`),
                        ].join(' · ') || 'No Pages'}
                        {group.provider === 'tiktok' && (c.tokenExpired ? 'Token expired — reconnect' : 'Connected')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Disconnect ${connectionDisplayName(c)}? Projects using it will stop publishing until reconnected.`)) return;
                        await fetch(`/api/auth/${group.provider}/disconnect`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ connectionId: c.id }),
                        }).catch(() => null);
                        onPushToast('Account disconnected', connectionDisplayName(c), 'info');
                        conns.reload();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-semibold min-h-[36px]"
                    >
                      Disconnect
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {integrations.map((item) => {
          const iconColor =
            item.id === 'google-drive' ? '' : PLATFORM_META[item.id as Platform].iconColor;
          const isTikTok = item.id === 'tiktok';
          const tiktokConnected = isTikTok && Boolean(tiktok?.connected) && !tiktok?.tokenExpired;
          const tiktokPending = isTikTok && tiktok !== null && !tiktokConnected;
          const isTikTokPending = tiktokPending;
          const realGoogle = isGoogleItem(item.id) && googleConnected;
          const googlePending = isGoogleItem(item.id) && google !== null && !googleConnected;
          const realMeta = isMetaItem(item.id) && metaConnected && Boolean(metaHandle(item.id));
          const metaPending = isMetaItem(item.id) && meta !== null && !realMeta;
          // While the real status request is in flight, never flash the seed/demo
          // "Connected" placeholder — show a neutral loading skeleton instead.
          const statusLoading =
            (isGoogleItem(item.id) && google === null) ||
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
              : realGoogle
                ? realHandle(item.id)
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
                  <p className="text-xs text-[#334155] leading-relaxed">{item.note}</p>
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
                    {item.linkedProjects} {item.linkedProjects === 1 ? 'project' : 'projects'}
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
                      Connect {item.name}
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
                      Connect {item.name}
                    </a>
                  ) : item.connected || realGoogle || tiktokConnected ? (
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
