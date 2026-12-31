import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileText,
  Film,
  Folder,
  Image as ImageIcon,
  RefreshCw,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { DrivePicker } from './DrivePicker';
import { connectionDisplayName, useConnections } from './connections';
import { MediaThumbnail, Modal, SwitchToggle } from './UiPrimitives';
import { INBOX_STATUS_META, formatDateKey } from '../store/seedData';
import type {
  AutomationConfig,
  AutomationRule,
  DriveDetection,
  DriveFolderMonitor,
  InboxPackageStatus,
  Platform,
  Project,
  SmartInboxPackage,
} from '../types';

const ALL_PLATFORMS: Platform[] = ['youtube', 'instagram', 'facebook', 'tiktok'];

type InboxFilter = 'all' | 'ready' | 'attention' | 'scheduled' | 'rejected';

export function AutomationView({
  projects,
  automation,
  rules,
  folders,
  detections,
  inbox,
  onUpdateAutomation,
  onToggleRule,
  onRunScan,
  onApprovePackage,
  onFixPackage,
  onRejectPackage,
  onSetPackageStatus,
  onScheduleDriveSet,
}: {
  projects: Project[];
  automation: AutomationConfig;
  rules: AutomationRule[];
  folders: DriveFolderMonitor[];
  detections: DriveDetection[];
  inbox: SmartInboxPackage[];
  onUpdateAutomation: (updates: Partial<AutomationConfig>) => void;
  onToggleRule: (ruleId: string) => void;
  onRunScan: () => void;
  onApprovePackage: (
    pkgId: string,
    schedule: { date: string; time: string; platforms: Platform[] }
  ) => void;
  onFixPackage: (
    pkgId: string,
    updates: { videoFile?: string; coverFile?: string; captionText?: string }
  ) => void;
  onRejectPackage: (pkgId: string, reason: string) => void;
  onSetPackageStatus: (pkgId: string, status: InboxPackageStatus) => void;
  onScheduleDriveSet?: (payload: {
    projectId: string;
    videoNumber: number;
    driveFileId: string;
    coverFileId?: string;
    title: string;
    caption: string;
    platform?: 'youtube' | 'facebook';
    pageId?: string;
  }) => void;
}) {
  const conns = useConnections();
  const [sectionTab, setSectionTab] = useState<'inbox' | 'rules'>('inbox');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [scanning, setScanning] = useState(false);

  // Approve modal state
  const [approvingPkg, setApprovingPkg] = useState<SmartInboxPackage | null>(null);
  const [schedDate, setSchedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return formatDateKey(d);
  });
  const [schedTime, setSchedTime] = useState('15:00');
  const [schedPlatforms, setSchedPlatforms] = useState<Platform[]>([]);
  const [schedError, setSchedError] = useState('');

  // Reject modal state
  const [rejectingPkg, setRejectingPkg] = useState<SmartInboxPackage | null>(null);
  const [rejectReason, setRejectReason] = useState('Needs revision before publishing.');

  // Fix missing asset modal state
  const [fixingPkg, setFixingPkg] = useState<SmartInboxPackage | null>(null);
  const [fixVideo, setFixVideo] = useState('');
  const [fixCover, setFixCover] = useState('');
  const [fixCaption, setFixCaption] = useState('');
  const [fixError, setFixError] = useState('');

  const isMissingAssets = (pkg: SmartInboxPackage) =>
    !pkg.hasVideo || !pkg.hasCover || !pkg.hasCaption;

  const counts = {
    all: inbox.length,
    ready: inbox.filter(
      (i) => !isMissingAssets(i) && ['detected', 'processing', 'ready', 'approved'].includes(i.status)
    ).length,
    attention: inbox.filter((i) => isMissingAssets(i) || i.status === 'needs_review').length,
    scheduled: inbox.filter((i) =>
      ['scheduled', 'publishing', 'published'].includes(i.status)
    ).length,
    rejected: inbox.filter((i) => i.status === 'rejected').length,
  };

  const activeList = inbox.filter((pkg) => {
    if (filter === 'all') return true;
    if (filter === 'ready') {
      return (
        !isMissingAssets(pkg) &&
        ['detected', 'processing', 'ready', 'approved'].includes(pkg.status)
      );
    }
    if (filter === 'attention') return isMissingAssets(pkg) || pkg.status === 'needs_review';
    if (filter === 'scheduled') {
      return ['scheduled', 'publishing', 'published'].includes(pkg.status);
    }
    if (filter === 'rejected') return pkg.status === 'rejected';
    return true;
  });

  const handleScan = () => {
    setScanning(true);
    onRunScan();
    window.setTimeout(() => setScanning(false), 750);
  };

  const openApproveModal = (pkg: SmartInboxPackage) => {
    const project = projects.find((p) => p.id === pkg.projectId);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setSchedDate(pkg.scheduledDate || formatDateKey(tomorrow));
    setSchedTime(pkg.scheduledTime || project?.postingTimes[0] || '15:00');
    setSchedPlatforms(pkg.scheduledPlatforms || project?.platforms || ['instagram']);
    setSchedError('');
    setApprovingPkg(pkg);
  };

  const openFixModal = (pkg: SmartInboxPackage) => {
    setFixingPkg(pkg);
    setFixVideo(pkg.hasVideo ? '' : `Videos/${pkg.assetCode}.mp4`);
    setFixCover(pkg.hasCover ? '' : `Covers/${pkg.assetCode}.jpg`);
    setFixCaption(
      pkg.hasCaption
        ? ''
        : `${pkg.title} — save this set and follow for more practical breakdowns.`
    );
    setFixError('');
  };

  const submitFix = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fixingPkg) return;
    if (!fixingPkg.hasVideo && !fixVideo.trim()) {
      setFixError('Enter the missing video filename.');
      return;
    }
    if (!fixingPkg.hasCover && !fixCover.trim()) {
      setFixError('Enter the missing cover filename.');
      return;
    }
    if (!fixingPkg.hasCaption && !fixCaption.trim()) {
      setFixError('Add the missing caption text.');
      return;
    }
    onFixPackage(fixingPkg.id, {
      videoFile: fixVideo,
      coverFile: fixCover,
      captionText: fixCaption,
    });
    setFixingPkg(null);
  };

  const confirmApprove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingPkg) return;
    if (schedPlatforms.length === 0) {
      setSchedError('Select at least one destination platform.');
      return;
    }
    if (!schedDate || !schedTime) {
      setSchedError('Choose both a schedule date and time.');
      return;
    }
    onApprovePackage(approvingPkg.id, {
      date: schedDate,
      time: schedTime,
      platforms: schedPlatforms,
    });
    setApprovingPkg(null);
  };

  const confirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingPkg) return;
    onRejectPackage(rejectingPkg.id, rejectReason.trim() || 'Rejected during review');
    setRejectingPkg(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
            Google Drive Automation
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Map folders and automate content detection — fix missing assets, then approve
            packages into your multi-platform queue.
          </p>
        </div>
        <button
          type="button"
          onClick={handleScan}
          disabled={scanning || conns.loading || conns.google.length === 0}
          title={conns.google.length === 0 ? 'Connect a Google account first — there is no Drive to scan yet' : undefined}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-xs font-bold transition-colors min-h-[42px] self-start sm:self-auto disabled:opacity-70 shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Scanning Drive...' : 'Scan Folders Now'}
        </button>
      </div>

      {/* Section Switcher: Inbox & Folders vs Automation Rules */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button
          type="button"
          onClick={() => setSectionTab('inbox')}
          className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors min-h-[38px] ${
            sectionTab === 'inbox'
              ? 'bg-white text-[#101828] shadow-xs'
              : 'text-[#64748B] hover:text-[#101828]'
          }`}
        >
          Inbox & Folders ({inbox.length})
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('rules')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold transition-colors min-h-[38px] ${
            sectionTab === 'rules'
              ? 'bg-white text-[#101828] shadow-xs'
              : 'text-[#64748B] hover:text-[#101828]'
          }`}
        >
          <Zap className="w-3.5 h-3.5 text-[#0F9D68]" />
          Automation Rules ({rules.filter((r) => r.enabled).length}/{rules.length})
        </button>
      </div>

      {sectionTab === 'rules' ? (
        <div className="card-surface overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6EBF1]">
            <h2 className="font-display text-lg font-bold text-[#101828]">Automation Rules</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Turn workflow rules on or off. Changes persist automatically across reloads.
            </p>
          </div>
          <div className="divide-y divide-[#E6EBF1]">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#101828]">{rule.title}</h3>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                        rule.enabled
                          ? 'bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/35'
                          : 'bg-slate-100 text-[#64748B] border border-slate-200'
                      }`}
                    >
                      {rule.enabled ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569]">
                    <span className="font-semibold text-[#101828]">When:</span> {rule.trigger}{' '}
                    <span className="mx-1.5 text-slate-300">→</span>
                    <span className="font-semibold text-[#101828]">Then:</span> {rule.action}
                  </p>
                  <p className="text-xs text-[#64748B]">{rule.description}</p>
                </div>
                <SwitchToggle
                  checked={rule.enabled}
                  onChange={() => onToggleRule(rule.id)}
                  label={`Toggle rule ${rule.title}`}
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
      <>
      {/* Connected Account + Monitored Folders */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 card-surface p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#F5F7FA] border border-[#E6EBF1] flex items-center justify-center shrink-0">
                  <PlatformIcon platform="google-drive" className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-[#101828]">Google Drive</h2>
                  <p className="text-xs text-[#64748B] break-words">
                    {conns.loading
                      ? 'Checking connection…'
                      : conns.google.length
                        ? `${conns.google.length} account${conns.google.length === 1 ? '' : 's'} connected`
                        : 'No Google account connected in this browser session'}
                  </p>
                </div>
              </div>
              <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${conns.google.length ? 'text-[#0F9D68] bg-[#E8F9F2] border-[#16C784]/30' : 'text-amber-800 bg-amber-50 border-amber-200'}`}>
                {conns.loading ? 'Checking…' : conns.google.length ? 'Connected' : 'Not connected'}
              </span>
            </div>
            {conns.google.length > 0 && (
              <ul className="mt-4 space-y-2">
                {conns.google.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#F5F7FA] border border-[#E6EBF1] px-3.5 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-[#101828] break-words">{connectionDisplayName(c)}</span>
                      <span className="block text-[11px] text-[#64748B] tabular-nums">
                        {(c.channels || []).length} YouTube channel{(c.channels || []).length === 1 ? '' : 's'} · Drive source
                      </span>
                    </span>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${c.tokenExpired ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-[#E8F9F2] text-[#0F9D68] border-[#16C784]/30'}`}>
                      {c.tokenExpired ? 'Reconnect' : 'Connected'}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-6 pt-5 border-t border-[#E6EBF1] space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#101828]">Auto-detect new sets</p>
                  <p className="text-xs text-[#64748B]">
                    Poll folders every {automation.pollingIntervalMinutes} minutes for new uploads.
                  </p>
                </div>
                <SwitchToggle
                  checked={automation.autoDetect}
                  onChange={() => onUpdateAutomation({ autoDetect: !automation.autoDetect })}
                  label="Toggle auto-detect new sets"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#101828]">Require approval</p>
                  <p className="text-xs text-[#64748B]">
                    Hold complete packages in Smart Inbox before scheduling.
                  </p>
                </div>
                <SwitchToggle
                  checked={automation.requireApproval}
                  onChange={() =>
                    onUpdateAutomation({ requireApproval: !automation.requireApproval })
                  }
                  label="Toggle require approval"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E6EBF1] flex items-center justify-between text-xs text-[#64748B]">
            <span>Naming convention</span>
            <span className="font-mono font-semibold text-[#101828]">001.mp4 · 001.jpg · 001.txt</span>
          </div>
        </div>

        <div className="lg:col-span-7 card-surface overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E6EBF1] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#101828]">Folder Mappings</h2>
              <p className="text-xs text-[#64748B] mt-0.5 break-words">
                Each project's Drive subfolders, with live file counts where scanned.
              </p>
            </div>
            <span className="text-xs font-medium text-[#64748B] tabular-nums whitespace-nowrap">
              {projects.length} project{projects.length === 1 ? '' : 's'}
            </span>
          </div>
          {projects.length === 0 ? (
            <p className="px-5 sm:px-6 py-6 text-xs text-[#64748B]">
              No projects yet — create one to map its Videos, Covers and Captions folders.
            </p>
          ) : (
            <div className="divide-y divide-[#E6EBF1]">
              {projects.map((project) => {
                const sub = project.driveSubfolders || { videos: 'Videos', covers: 'Covers', captions: 'Captions' };
                const monitor = folders.find((f) => f.projectId === project.id);
                const rows = [
                  { label: 'Videos', folder: sub.videos, count: monitor?.subfolders.videos },
                  { label: 'Covers', folder: sub.covers, count: monitor?.subfolders.covers },
                  { label: 'Captions', folder: sub.captions, count: monitor?.subfolders.captions },
                ];
                return (
                  <div key={project.id} className="px-5 sm:px-6 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#101828] break-words">{project.name}</p>
                      <span className="text-[11px] text-[#64748B] font-mono break-words">
                        {conns.google.length === 0
                          ? `${project.driveFolder || 'No folder set'} · not synced (Drive not connected)`
                          : monitor ? `${monitor.path} · synced ${monitor.lastSyncedAt}` : project.driveFolder}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {rows.map((row) => (
                        <li key={row.label} className="flex items-center gap-3 rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] px-3.5 py-2.5">
                          <Folder className="w-4 h-4 text-[#16C784] shrink-0" />
                          <span className="flex-1 min-w-0 text-xs text-[#101828] break-words">
                            <span className="font-semibold">{row.label}</span>
                            <span className="text-[#64748B]"> → </span>
                            <span className="font-mono">{row.folder}</span>
                            {typeof row.count === 'number' && (
                              <span className="text-[#64748B] tabular-nums"> · {row.count} files</span>
                            )}
                          </span>
                          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${conns.google.length === 0 ? 'bg-amber-50 text-amber-800 border-amber-200' : project.active ? 'bg-[#E8F9F2] text-[#0F9D68] border-[#16C784]/30' : 'bg-slate-100 text-[#64748B] border-slate-200'}`}>
                            {conns.google.length === 0 ? 'Not connected' : project.active ? 'Active' : 'Paused'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <DrivePicker projects={projects} onScheduleDriveSet={onScheduleDriveSet} />

      {/* Smart Content Inbox + Recent Detections */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 card-surface overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6EBF1] space-y-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#101828]">
                Smart Content Inbox
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Missing assets display exact items needed with a Fix action that moves them to Ready.
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {([
                { id: 'all', label: 'All' },
                { id: 'ready', label: 'Ready to Approve' },
                { id: 'attention', label: 'Needs Attention' },
                { id: 'scheduled', label: 'Scheduled' },
                { id: 'rejected', label: 'Rejected' },
              ] as { id: InboxFilter; label: string }[]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap tabular-nums min-h-[34px] ${
                    filter === t.id
                      ? t.id === 'attention'
                        ? 'bg-white text-amber-800 shadow-xs'
                        : 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#64748B] hover:text-[#101828]'
                  }`}
                >
                  {t.label} ({counts[t.id]})
                </button>
              ))}
            </div>
          </div>

          {activeList.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="font-display text-base font-bold text-[#101828]">
                No packages in this inbox view
              </p>
              <p className="text-xs text-[#64748B]">
                Run a Drive scan to detect newly uploaded sets or switch tabs.
              </p>
              <button
                type="button"
                onClick={handleScan}
                disabled={conns.loading || conns.google.length === 0}
                title={conns.google.length === 0 ? 'Connect a Google account first' : undefined}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#101828] text-white text-xs font-semibold min-h-[40px] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#16C784]" />
                Scan Drive Folders
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E6EBF1]">
              {activeList.map((pkg) => {
                const missingAssets = isMissingAssets(pkg);
                const missingLabels = [
                  !pkg.hasVideo && 'Video (.mp4)',
                  !pkg.hasCover && 'Cover (.jpg)',
                  !pkg.hasCaption && 'Caption (.txt)',
                ].filter(Boolean) as string[];
                const statusMeta = INBOX_STATUS_META[pkg.status];
                const canApprove =
                  !missingAssets &&
                  ['detected', 'processing', 'ready', 'needs_review', 'approved'].includes(
                    pkg.status
                  );

                return (
                  <div
                    key={pkg.id}
                    className="p-5 flex flex-col gap-3.5 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0">
                        <MediaThumbnail
                          src={pkg.thumbnail}
                          alt={pkg.title}
                          className="w-20 h-14 rounded-lg object-cover"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                            <span className="font-mono font-bold text-[#101828]">
                              #{pkg.assetCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{pkg.projectName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{pkg.detectedAt}</span>
                          </div>
                          <p className="text-sm font-semibold text-[#101828] break-words">{pkg.title}</p>
                          {pkg.captionPreview && (
                            <p className="text-xs text-[#64748B] line-clamp-1">
                              {pkg.captionPreview}
                            </p>
                          )}
                          {missingAssets && (
                            <p className="text-xs font-medium text-amber-800">
                              Missing: {missingLabels.join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {missingAssets && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-amber-900 bg-amber-100/80 border border-amber-200 whitespace-nowrap">
                            <AlertTriangle className="w-3 h-3" />
                            Needs Attention
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap ${statusMeta.cls}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            pkg.hasVideo ? 'text-[#0F9D68] font-medium' : 'text-red-600 font-medium'
                          }`}
                        >
                          <Film className="w-3.5 h-3.5" />
                          {pkg.hasVideo ? pkg.videoFile : 'Missing video'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            pkg.hasCover ? 'text-[#0F9D68] font-medium' : 'text-amber-700 font-medium'
                          }`}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          {pkg.hasCover ? pkg.coverFile : 'Missing cover'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            pkg.hasCaption
                              ? 'text-[#0F9D68] font-medium'
                              : 'text-amber-700 font-medium'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {pkg.hasCaption ? pkg.captionFile : 'Missing caption'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {pkg.status === 'scheduled' && pkg.scheduledDate && (
                          <span className="text-xs font-mono text-[#101828] tabular-nums">
                            {pkg.scheduledDate} · {pkg.scheduledTime} (
                            {(pkg.scheduledPlatforms ?? []).length} ch)
                          </span>
                        )}

                        {pkg.status === 'rejected' && (
                          <button
                            type="button"
                            onClick={() =>
                              onSetPackageStatus(pkg.id, missingAssets ? 'needs_review' : 'ready')
                            }
                            className="px-3 py-1.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#101828] min-h-[36px]"
                          >
                            Restore
                          </button>
                        )}

                        {canApprove && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReason('Needs revised hook or cover framing.');
                                setRejectingPkg(pkg);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-xs font-semibold text-[#64748B] transition-colors min-h-[36px]"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => openApproveModal(pkg)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-xs font-semibold transition-colors whitespace-nowrap min-h-[36px]"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve & Schedule
                            </button>
                          </>
                        )}

                        {missingAssets && pkg.status !== 'rejected' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReason(`Missing ${missingLabels.join(', ')}.`);
                                setRejectingPkg(pkg);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-red-50 text-xs font-semibold text-[#64748B] min-h-[36px]"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => openFixModal(pkg)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#101828] hover:bg-[#1B2A44] text-white text-xs font-semibold transition-colors whitespace-nowrap min-h-[36px]"
                            >
                              <Wrench className="w-3.5 h-3.5 text-[#16C784]" />
                              Fix Missing
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {pkg.status === 'rejected' && pkg.rejectReason && (
                      <p className="text-xs text-red-700 bg-red-50/70 border border-red-100 rounded-lg px-3 py-2">
                        Rejected reason: {pkg.rejectReason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 card-surface overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6EBF1]">
            <h2 className="font-display text-base font-bold text-[#101828]">Recent Detections</h2>
            <p className="text-xs text-[#64748B] mt-0.5">Live folder watcher log</p>
          </div>
          <div className="divide-y divide-[#E6EBF1]">
            {detections.map((det) => (
              <div key={det.id} className="px-6 py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#101828]">{det.fileName}</span>
                  <span className="text-[#64748B] tabular-nums shrink-0">{det.timestamp}</span>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">
                  <span className="font-medium text-[#101828]">{det.projectName}</span> ·{' '}
                  {det.action}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
      </>
      )}

      {/* Fix Missing Assets Modal */}
      <Modal
        open={Boolean(fixingPkg)}
        onClose={() => setFixingPkg(null)}
        title={`Fix Missing Assets — #${fixingPkg?.assetCode ?? ''}`}
        subtitle="Provide the missing file(s) or caption below to mark this package Ready."
      >
        {fixingPkg && (
          <form onSubmit={submitFix} className="space-y-4">
            {!fixingPkg.hasVideo && (
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1.5">
                  Missing Video file path (.mp4)
                </label>
                <input
                  type="text"
                  value={fixVideo}
                  onChange={(e) => setFixVideo(e.target.value)}
                  className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
                />
              </div>
            )}
            {!fixingPkg.hasCover && (
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1.5">
                  Missing Cover file path (.jpg)
                </label>
                <input
                  type="text"
                  value={fixCover}
                  onChange={(e) => setFixCover(e.target.value)}
                  className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
                />
              </div>
            )}
            {!fixingPkg.hasCaption && (
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1.5">
                  Missing Caption text
                </label>
                <textarea
                  rows={3}
                  value={fixCaption}
                  onChange={(e) => setFixCaption(e.target.value)}
                  className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm"
                />
              </div>
            )}
            {fixError && (
              <p className="text-xs font-medium text-red-600" role="alert">
                {fixError}
              </p>
            )}
            <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setFixingPkg(null)}
                className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-sm font-semibold min-h-[44px]"
              >
                Fix & Mark Ready
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Approve & Schedule Modal */}
      <Modal
        open={Boolean(approvingPkg)}
        onClose={() => setApprovingPkg(null)}
        title={`Approve & Schedule #${approvingPkg?.assetCode ?? ''}`}
        subtitle={`${approvingPkg?.projectName ?? ''} — creates one independent queue entry per platform.`}
      >
        <form onSubmit={confirmApprove} className="space-y-4">
          {approvingPkg && (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F5F7FA] border border-[#E6EBF1]">
              <MediaThumbnail src={approvingPkg.thumbnail} alt={approvingPkg.title} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#101828] break-words">
                  {approvingPkg.title}
                </p>
                <p className="text-xs text-[#64748B] break-words">{approvingPkg.captionPreview}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1.5">
                Schedule date
              </label>
              <input
                type="date"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1.5">
                Schedule time
              </label>
              <input
                type="time"
                value={schedTime}
                onChange={(e) => setSchedTime(e.target.value)}
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101828] mb-2">
              Destination platforms
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {ALL_PLATFORMS.map((pl) => {
                const selected = schedPlatforms.includes(pl);
                return (
                  <button
                    key={pl}
                    type="button"
                    onClick={() =>
                      setSchedPlatforms((prev) =>
                        prev.includes(pl) ? prev.filter((item) => item !== pl) : [...prev, pl]
                      )
                    }
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors min-h-[44px] ${
                      selected
                        ? 'border-[#16C784] bg-[#E8F9F2] text-[#101828]'
                        : 'border-[#E6EBF1] bg-white text-[#64748B]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <PlatformIcon
                        platform={pl}
                        className={`w-4 h-4 ${PLATFORM_META[pl].iconColor}`}
                      />
                      {PLATFORM_META[pl].label}
                    </span>
                    {selected && <Check className="w-4 h-4 text-[#0F9D68]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {schedError && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {schedError}
            </p>
          )}

          <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setApprovingPkg(null)}
              className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-sm font-semibold min-h-[44px]"
            >
              Queue {schedPlatforms.length} Platform{schedPlatforms.length === 1 ? '' : 's'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Package Modal */}
      <Modal
        open={Boolean(rejectingPkg)}
        onClose={() => setRejectingPkg(null)}
        title={`Reject Package #${rejectingPkg?.assetCode ?? ''}`}
        subtitle="Provide a short note so editors know what to update in Google Drive."
      >
        <form onSubmit={confirmReject} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#101828] mb-1.5">
              Rejection reason
            </label>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRejectingPkg(null)}
              className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold min-h-[44px]"
            >
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
