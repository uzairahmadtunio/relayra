import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, LogOut, RotateCcw, Unplug } from 'lucide-react';
import { Modal, SwitchToggle } from './UiPrimitives';
import { PLAN_LIMITS } from '../store/seedData';
import type {
  BillingState,
  NotificationSettings,
  PlanTier,
  SettingsTab,
  UserProfile,
} from '../types';

const TIER_ORDER: PlanTier[] = ['Free', 'Creator', 'Pro', 'Agency'];

export function SettingsBillingView({
  tab,
  onTabChange,
  user,
  billing,
  notifications,
  connectedAccountsCount,
  postsUsed,
  storageUsedGb,
  teamUsed,
  onUpdateProfile,
  onUpdateNotifications,
  onUpgradePlan,
  onDisconnectAllAccounts,
  onResetDemo,
  onSignOut,
  defaultPostingTimes = [],
  onSetPostingTimes,
  isDemo = false,
}: {
  tab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  user: UserProfile;
  billing: BillingState;
  notifications: NotificationSettings;
  connectedAccountsCount: number;
  postsUsed: number;
  storageUsedGb: number;
  teamUsed: number;
  onUpdateProfile: (updates: Partial<UserProfile>) => void;
  onUpdateNotifications: (updates: Partial<NotificationSettings>) => void;
  onUpgradePlan: (plan: PlanTier) => void;
  onDisconnectAllAccounts: () => void;
  onResetDemo?: () => void;
  onSignOut: () => void;
  defaultPostingTimes?: string[];
  onSetPostingTimes?: (times:string[])=>void;
  isDemo?: boolean;
}) {
  const [name, setName] = useState(user.name);
  const [workspaceName, setWorkspaceName] = useState(user.workspaceName);
  const [timezone, setTimezone] = useState(user.timezone || 'Asia/Karachi');
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [profileError, setProfileError] = useState('');
  const [postingTimesText, setPostingTimesText] = useState(defaultPostingTimes.join(', '));
  useEffect(()=>setPostingTimesText(defaultPostingTimes.join(', ')),[defaultPostingTimes.join(',')]);

  useEffect(() => {
    setName(user.name);
    setWorkspaceName(user.workspaceName);
    setTimezone(user.timezone || 'Asia/Karachi');
  }, [user.name, user.workspaceName, user.timezone]);

  const usageMetrics = [
    {
      label: 'Scheduled Posts in Queue',
      used: postsUsed,
      limit: billing.postsLimit,
      unit: 'entries',
    },
    {
      label: 'Estimated Indexed Storage',
      used: storageUsedGb,
      limit: billing.storageLimitGb,
      unit: 'GB',
    },
    {
      label: 'Team Seats',
      used: teamUsed,
      limit: billing.teamLimit,
      unit: 'seats',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
          Settings & Billing
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          Configure workspace details, Asia/Karachi timezone, notifications, plans, and connected
          accounts.
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {([
          { id: 'workspace', label: 'Workspace' },
          { id: 'billing', label: 'Billing & Plan' },
          { id: 'profile', label: 'Profile' },
          { id: 'notifications', label: 'Notifications' },
        ] as { id: SettingsTab; label: string }[]).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTabChange(item.id)}
            className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
              tab === item.id
                ? 'bg-white text-[#0A1128] shadow-xs'
                : 'text-[#64748B] hover:text-[#0A1128]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'workspace' && (
        <div className="space-y-6 max-w-2xl">
          <div className="card-surface p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0A1128]">Workspace Settings</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Applied across posting slots, calendar days, and team invitations.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
                  Workspace name
                </label>
                <input
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
                  Timezone
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="Asia/Karachi">Asia/Karachi (PKT, UTC+5)</option>
                  <option value="Asia/Dubai">Asia/Dubai (GST, UTC+4)</option>
                  <option value="UTC">UTC (UTC+0)</option>
                  <option value="Europe/London">Europe/London (GMT/BST)</option>
                  <option value="America/New_York">America/New_York (EST/EDT)</option>
                </select>
              </div>
            </div>

            <div><label className="block text-xs font-semibold text-[#0A1128] mb-1.5">Default posting times (24-hour, comma separated)</label>
            <input value={postingTimesText} onChange={e=>setPostingTimesText(e.target.value)} placeholder="09:00, 13:00, 20:30" className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm min-h-[44px]"/>
            <p className="text-xs text-[#64748B] mt-1">Composer starts at the first time and offers these as quick picks.</p>
            <button type="button" onClick={()=>onSetPostingTimes?.(postingTimesText.split(',').map(x=>x.trim()).filter(Boolean))} className="mt-2 px-4 py-2 rounded-lg border border-[#E6EBF1] text-sm font-semibold min-h-[40px]">Save posting times</button></div>
            {workspaceError && (
              <p className="text-xs font-medium text-red-600" role="alert">{workspaceError}</p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (workspaceName.trim().length < 2) {
                    setWorkspaceError('Workspace name is required (at least 2 characters).');
                    return;
                  }
                  setWorkspaceError('');
                  onUpdateProfile({ workspaceName: workspaceName.trim(), timezone });
                }}
                className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold min-h-[44px]"
              >
                Save Workspace
              </button>
              {onResetDemo && (
                <button
                  type="button"
                  onClick={onResetDemo}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1128] min-h-[44px]"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restore Demo Data
                </button>
              )}
            </div>
          </div>

          {/* Notification Toggles inline in Workspace or dedicated tab */}
          <div className="card-surface p-6 divide-y divide-[#E6EBF1]">
            <div className="pb-4">
              <h3 className="font-display text-base font-bold text-[#0A1128]">Quick Notifications</h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Control alerts for Drive mismatches and queue failures.
              </p>
            </div>
            {[
              {
                key: 'missingAssets' as const,
                title: 'Missing Drive asset alerts',
                desc: 'Notify when a video is uploaded without a matching cover or caption.',
              },
              {
                key: 'failedPublishes' as const,
                title: 'Failed publish notifications',
                desc: 'Alert immediately if any connected platform rejects an upload.',
              },
            ].map((row) => (
              <div key={row.key} className="py-4 last:pb-0 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#0A1128]">{row.title}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">{row.desc}</p>
                </div>
                <SwitchToggle
                  checked={notifications[row.key]}
                  onChange={() =>
                    onUpdateNotifications({ [row.key]: !notifications[row.key] })
                  }
                  label={row.title}
                />
              </div>
            ))}
          </div>

          {/* Danger Zone */}
          <div className="rounded-xl border border-red-200 bg-red-50/40 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display text-base font-bold text-red-900">Danger Zone</h3>
                <p className="text-xs text-red-800/80 mt-1 leading-relaxed">
                  Disconnect all currently linked accounts ({connectedAccountsCount} active).
                  Automated publishing will pause until you reconnect each channel from
                  Integrations.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={connectedAccountsCount === 0}
                onClick={() => setConfirmDisconnectOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors min-h-[42px]"
              >
                <Unplug className="w-4 h-4" />
                Disconnect All Accounts
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-700 min-h-[42px]"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-[#0A1128] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold text-[#16C784]">Active Workspace Tier</p>
              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <h2 className="font-display text-3xl font-bold">{billing.plan} Plan</h2>
                <span className="text-xs font-medium text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2.5 py-1 rounded-md">
                  Pricing to be announced
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300">
                Billing is not enabled yet, so plans cannot be changed. Final pricing will be
                announced at launch; your current plan stays as shown.
              </p>
            </div>
            <button
              type="button"
              disabled
              title="Billing is not enabled yet"
              className="px-6 py-3 rounded-lg bg-white/10 text-slate-300 text-sm font-semibold whitespace-nowrap min-h-[44px] self-start lg:self-center cursor-not-allowed"
            >
              Billing coming soon
            </button>
          </div>

          <div className="card-surface p-6 space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0A1128]">{isDemo ? 'Demo Sample Usage' : 'Live Workspace Usage'}</h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                {isDemo
                  ? 'These numbers come from the demo sample data only — they are not your real usage and do not count against any plan.'
                  : 'Calculated directly from your active queue, indexed Drive sets, and team roster.'}
              </p>
            </div>
            <div className="grid md:grid-cols-3 gap-6">
              {usageMetrics.map((m) => {
                const pct = Math.min(100, Math.round((m.used / Math.max(1, m.limit)) * 100));
                return (
                  <div key={m.label} className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#0A1128]">{m.label}</span>
                      <span className="font-mono text-[#64748B] tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct > 85 ? 'bg-amber-500' : 'bg-[#16C784]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {m.used.toLocaleString()} / {m.limit.toLocaleString()} {m.unit}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {TIER_ORDER.map((tierId) => {
              const info = PLAN_LIMITS[tierId];
              const current = billing.plan === tierId;
              return (
                <div
                  key={tierId}
                  className={`card-surface p-6 flex flex-col justify-between ${
                    current ? 'ring-2 ring-[#16C784] border-[#16C784]' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-lg font-bold text-[#0A1128]">{tierId}</h4>
                      {current && (
                        <span className="text-xs font-semibold text-[#0F9D68]">Active</span>
                      )}
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">{info.audience}</p>
                    <p className="mt-4 text-xs font-semibold text-[#0A1128] bg-[#F5F7FA] border border-[#E6EBF1] rounded-lg px-3 py-2">
                      {tierId === 'Free' ? 'Free forever' : 'Pricing to be announced'}
                    </p>
                    <ul className="mt-5 space-y-2.5 text-xs text-[#334155]">
                      {info.features.map((f) => (
                        <li key={f} className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-[#16C784] shrink-0" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    disabled
                    title="Billing is not enabled yet"
                    className="mt-6 w-full py-2.5 px-4 rounded-lg text-xs font-semibold min-h-[42px] bg-slate-100 text-slate-500 cursor-not-allowed"
                  >
                    {current ? 'Current plan' : 'Coming soon'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="card-surface p-6 max-w-2xl space-y-5">
          <div className="flex items-center gap-4">
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border border-[#E6EBF1]"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#0A1128] text-[#16C784] font-bold flex items-center justify-center border border-[#E6EBF1]" aria-hidden="true">
                {(user.name || 'R').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-display text-lg font-bold text-[#0A1128]">{user.name}</p>
              <p className="text-xs text-[#64748B]">
                {user.email} · {user.role}
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-[#E6EBF1]">
            <div>
              <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">Full name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
                Workspace name
              </label>
              <input
                type="text"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
              Default timezone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full sm:w-72 rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
            >
              <option value="Asia/Karachi">Asia/Karachi (PKT, UTC+5)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST, UTC+4)</option>
              <option value="UTC">UTC (UTC+0)</option>
              <option value="Europe/London">Europe/London (GMT/BST)</option>
              <option value="America/New_York">America/New_York (EST/EDT)</option>
            </select>
          </div>

          {profileError && (
            <p className="text-xs font-medium text-red-600" role="alert">{profileError}</p>
          )}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                if (name.trim().length < 2) {
                  setProfileError('Full name is required (at least 2 characters).');
                  return;
                }
                if (workspaceName.trim().length < 2) {
                  setProfileError('Workspace name is required (at least 2 characters).');
                  return;
                }
                setProfileError('');
                onUpdateProfile({ name: name.trim(), workspaceName: workspaceName.trim(), timezone });
              }}
              className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold min-h-[44px]"
            >
              Save Profile
            </button>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="card-surface p-6 max-w-2xl divide-y divide-[#E6EBF1]">
          {[
            {
              key: 'missingAssets' as const,
              title: 'Missing Drive asset alerts',
              desc: 'Email me when a video is uploaded without a matching cover or caption.',
            },
            {
              key: 'failedPublishes' as const,
              title: 'Failed publish notifications',
              desc: 'Notify immediately if any platform API returns an upload error.',
            },
            {
              key: 'inboxApprovals' as const,
              title: 'Inbox approval reminders',
              desc: 'Ping team managers when complete packages are waiting in Smart Inbox.',
            },
            {
              key: 'weeklyDigest' as const,
              title: 'Weekly operations digest',
              desc: 'Receive a Monday summary of queue volume, stock runway, and upcoming posts.',
            },
          ].map((row) => (
            <div
              key={row.key}
              className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
            >
              <div>
                <p className="text-sm font-semibold text-[#0A1128]">{row.title}</p>
                <p className="text-xs text-[#64748B] mt-0.5">{row.desc}</p>
              </div>
              <SwitchToggle
                checked={notifications[row.key]}
                onChange={() =>
                  onUpdateNotifications({ [row.key]: !notifications[row.key] })
                }
                label={row.title}
              />
            </div>
          ))}
        </div>
      )}

      {/* Confirmation Modal for Danger Zone */}
      <Modal
        open={confirmDisconnectOpen}
        onClose={() => setConfirmDisconnectOpen(false)}
        title="Disconnect all accounts?"
        subtitle={`This will disconnect ${connectedAccountsCount} active integration(s) immediately.`}
      >
        <div className="space-y-4">
          <p className="text-sm text-[#475569] leading-relaxed">
            Scheduled items will remain safely in your queue, but automated uploads and Google
            Drive folder syncing will pause until you reconnect your accounts.
          </p>
          <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmDisconnectOpen(false)}
              className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onDisconnectAllAccounts();
                setConfirmDisconnectOpen(false);
              }}
              className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold min-h-[44px]"
            >
              Confirm Disconnect
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
