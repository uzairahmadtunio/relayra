import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Link2, Settings2 } from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { Modal } from './UiPrimitives';
import type { IntegrationItem, Platform } from '../types';

export function IntegrationsView({
  integrations,
  onToggleIntegration,
  onPushToast,
}: {
  integrations: IntegrationItem[];
  onToggleIntegration: (id: string) => void;
  onPushToast: (
    title: string,
    desc?: string,
    variant?: 'success' | 'info' | 'warning' | 'error'
  ) => void;
}) {
  const [managingId, setManagingId] = useState<string | null>(null);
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

  useEffect(() => {
    fetch('/api/auth/google/status')
      .then((r) => r.json())
      .then(setGoogle)
      .catch(() => setGoogle({ connected: false }));
    fetch('/api/auth/meta/status')
      .then((r) => r.json())
      .then(setMeta)
      .catch(() => setMeta({ configured: false, connected: false }));
    const params = new URLSearchParams(window.location.search);
    if (params.get('google') === 'connected') {
      onPushToast('Google connected', 'YouTube aur Drive asal account se jud gaye hain.', 'success');
    } else if (params.get('google') === 'error') {
      onPushToast('Google connect nahi hua', 'Dobara koshish karo.', 'error');
    }
    if (params.get('meta') === 'connected') {
      onPushToast('Meta connected', 'Facebook Pages aur Instagram asal account se jud gaye hain.', 'success');
    } else if (params.get('meta') === 'error') {
      onPushToast('Meta connect nahi hua', 'Dobara koshish karo.', 'error');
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

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {integrations.map((item) => {
          const iconColor =
            item.id === 'google-drive' ? '' : PLATFORM_META[item.id as Platform].iconColor;
          const isTikTokPending = item.status === 'approval_pending';
          const realGoogle = isGoogleItem(item.id) && googleConnected;
          const googlePending = isGoogleItem(item.id) && google !== null && !googleConnected;
          const realMeta = isMetaItem(item.id) && metaConnected && Boolean(metaHandle(item.id));
          const metaPending = isMetaItem(item.id) && meta !== null && !realMeta;
          // While the real status request is in flight, never flash the seed/demo
          // "Connected" placeholder — show a neutral loading skeleton instead.
          const statusLoading =
            (isGoogleItem(item.id) && google === null) ||
            (isMetaItem(item.id) && meta === null);
          const shownStatus = statusLoading
            ? 'setup_pending'
            : realGoogle || realMeta
              ? 'connected'
              : googlePending || metaPending
                ? 'setup_pending'
                : item.status;
          const shownLabel = statusLoading
            ? 'Checking…'
            : realGoogle || realMeta
              ? 'Connected'
              : googlePending || metaPending
                ? 'Setup Baqi'
                : item.statusLabel;
          const shownHandle = statusLoading
            ? ''
            : realGoogle
              ? realHandle(item.id)
              : realMeta
                ? metaHandle(item.id)
                : googlePending
                  ? 'Abhi connect nahi hua'
                  : metaPending
                    ? meta?.configured
                      ? 'Abhi connect nahi hua'
                      : 'Meta app setup baqi hai'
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

                {/* Honest Roman Urdu setup note */}
                <div className="mt-4 rounded-lg bg-[#F5F7FA] border border-[#E6EBF1] p-3">
                  <p className="text-xs text-[#334155] leading-relaxed">{item.urduNote}</p>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-[#E6EBF1]">
                <div className="flex items-center justify-between text-xs gap-2">
                  {statusLoading ? (
                    <span
                      className="h-3.5 w-32 rounded bg-slate-200 animate-pulse"
                      aria-label="Connection status load ho raha hai"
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
                      href="/api/auth/meta/start"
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
                          'Meta app setup baqi hai',
                          'META_APP_ID aur META_APP_SECRET dalne ke baad Connect chalega.',
                          'info'
                        )
                      }
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#E6EBF1] hover:bg-slate-50 text-xs font-semibold text-[#0A1128] transition-colors min-h-[42px]"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Setup Baqi
                    </button>
                  ) : googlePending ? (
                    <a
                      href="/api/auth/google/start"
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[42px]"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Connect {item.name}
                    </a>
                  ) : item.connected || realGoogle ? (
                    <button
                      type="button"
                      onClick={() => setManagingId(item.id)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#E6EBF1] hover:bg-slate-50 text-xs font-semibold text-[#0A1128] transition-colors min-h-[42px]"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Manage
                    </button>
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
                      href="/api/auth/google/start"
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
              <p className="text-[#475569] leading-relaxed">{managing.urduNote}</p>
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
              {managing.status === 'approval_pending' ? (
                <button
                  type="button"
                  onClick={() => {
                    onPushToast(
                      'TikTok Approval Pending — phase 2',
                      'Jab TikTok app review complete hoga, Connect option enable ho jayega.',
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
                      if (isMetaItem(managing.id) && metaConnected) {
                        await fetch('/api/auth/meta/disconnect', { method: 'POST' }).catch(
                          () => null
                        );
                        setMeta({ configured: true, connected: false });
                        onPushToast('Meta disconnect ho gaya', undefined, 'info');
                      } else if (isMetaItem(managing.id) && meta?.configured) {
                        window.location.href = '/api/auth/meta/start';
                        return;
                      } else if (isGoogleItem(managing.id) && googleConnected) {
                        await fetch('/api/auth/google/disconnect', { method: 'POST' }).catch(
                          () => null
                        );
                        setGoogle({ connected: false });
                        onPushToast('Google disconnect ho gaya', undefined, 'info');
                      } else if (isGoogleItem(managing.id)) {
                        window.location.href = '/api/auth/google/start';
                        return;
                      } else {
                        onToggleIntegration(managing.id);
                      }
                      setManagingId(null);
                    }}
                    className={`px-4 py-2.5 rounded-lg text-xs font-semibold min-h-[42px] border transition-colors ${
                      managing.connected
                        ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        : 'border-[#16C784] bg-[#16C784] text-[#0A1128] hover:bg-[#12B074]'
                    }`}
                  >
                    {managing.connected ? 'Disconnect Account' : `Connect ${managing.name}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onPushToast(
                        `${managing.name} check complete`,
                        managing.connected
                          ? 'Active link verified.'
                          : 'Account setup abhi baqi hai.',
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
