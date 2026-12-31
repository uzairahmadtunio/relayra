import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Folder,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { Modal, SwitchToggle } from './UiPrimitives';
import { formatAssetCode, isValidSetRange, isValidTime } from '../store/seedData';
import type { ChannelBindings, Platform, Project, QueuedPost } from '../types';
import { connectUrl, connectionDisplayName, useConnections } from './connections';
import { findDestinationConflicts, findDriveFolderConflict, projectDestinationSummary } from './projectGuards';

const ALL_PLATFORMS: Platform[] = ['youtube', 'instagram', 'facebook', 'tiktok'];

const TIMEZONES = ['Asia/Karachi', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Dhaka', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'UTC'];
const STEP_LABELS = ['Project', 'Accounts', 'Channels', 'Drive', 'Automation', 'Review'];

export function CreateProjectWizardModal({
  open,
  onClose,
  onCreate,
  projects = [],
  workspaceId,
}: {
  open: boolean;
  onClose: () => void;
  projects?: Project[];
  workspaceId?: string;
  onCreate: (payload: {
    name: string;
    description: string;
    platforms: Platform[];
    totalSets: number;
    nextVideoNumber: number;
    postingTimes: string[];
    driveFolder: string;
    driveSubfolders: { videos: string; covers: string; captions: string };
    timezone?: string;
    channelBindings?: ChannelBindings;
    autoDetect?: boolean;
    requireApproval?: boolean;
    active?: boolean;
  }) => void;
}) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [timezone, setTimezone] = useState('Asia/Karachi');
  const [platforms, setPlatforms] = useState<Platform[]>(['youtube', 'instagram']);
  const [bindings, setBindings] = useState<ChannelBindings>({});
  const [driveFolder, setDriveFolder] = useState('');
  const [videosDir, setVideosDir] = useState('Videos');
  const [coversDir, setCoversDir] = useState('Covers');
  const [captionsDir, setCaptionsDir] = useState('Captions');
  const [totalSets, setTotalSets] = useState(1);
  const [nextVideoNumber, setNextVideoNumber] = useState(1);
  const [postingTimes, setPostingTimes] = useState<string[]>(['13:00', '19:30']);
  const [timeInput, setTimeInput] = useState('21:00');
  const [autoDetect, setAutoDetect] = useState(true);
  const [requireApproval, setRequireApproval] = useState(true);
  const [activate, setActivate] = useState(true);
  const [error, setError] = useState('');
  const [driveFolders, setDriveFolders] = useState<{ id: string; name: string; path?: string }[]>([]);
  const [foldersState, setFoldersState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const conns = useConnections();
  const driveConnectionId = bindings.drive?.connectionId || conns.google[0]?.id || '';

  // Real folder picker: list folders from the chosen Drive account.
  useEffect(() => {
    if (!open || step !== 4 || !driveConnectionId) return;
    let cancelled = false;
    setFoldersState('loading');
    fetch(`/api/drive/folders?connectionId=${encodeURIComponent(driveConnectionId)}`)
      .then(async (r) => { if (!r.ok) throw new Error('folders'); return r.json(); })
      .then((d) => { if (!cancelled) { setDriveFolders(d.folders || []); setFoldersState('ready'); } })
      .catch(() => { if (!cancelled) { setDriveFolders([]); setFoldersState('error'); } });
    return () => { cancelled = true; };
  }, [open, step, driveConnectionId]);

  const reset = () => {
    setStep(1); setName(''); setDescription(''); setTimezone('Asia/Karachi');
    setPlatforms(['youtube', 'instagram']); setBindings({}); setDriveFolder('');
    setVideosDir('Videos'); setCoversDir('Covers'); setCaptionsDir('Captions');
    setTotalSets(1); setNextVideoNumber(1); setPostingTimes(['13:00', '19:30']);
    setAutoDetect(true); setRequireApproval(true); setActivate(true); setError('');
  };
  const close = () => { reset(); onClose(); };
  const togglePlatform = (pl: Platform) =>
    setPlatforms((prev) => (prev.includes(pl) ? prev.filter((x) => x !== pl) : [...prev, pl]));

  const conflicts = findDestinationConflicts(projects, bindings);
  const driveConflict = driveFolder.trim()
    ? findDriveFolderConflict(projects, driveFolder, bindings)
    : null;

  const addSlot = () => {
    if (!isValidTime(timeInput)) { setError('Enter a valid 24-hour time (00:00–23:59), e.g. 21:00.'); return; }
    if (postingTimes.includes(timeInput)) { setError('That posting time is already added.'); return; }
    setError(''); setPostingTimes((prev) => [...prev, timeInput].sort());
  };

  const handleNext = () => {
    if (step === 1) {
      if (name.trim().length < 2) { setError('Enter a project name to continue.'); return; }
      if (platforms.length === 0) { setError('Select at least one publishing platform.'); return; }
    }
    if (step === 3 && conflicts.length) {
      setError(`${conflicts[0].targetLabel} already belongs to ${conflicts[0].otherProjectName}. One destination can serve one project — pick another or reassign it there first.`);
      return;
    }
    if (step === 4) {
      if (!driveFolder.trim()) { setError('Enter the Google Drive root folder for this project.'); return; }
      if (!videosDir.trim() || !coversDir.trim() || !captionsDir.trim()) { setError('Enter folder names for Videos, Covers, and Captions.'); return; }
      if (driveConflict) { setError(`That Drive folder is already monitored by ${driveConflict.name}. Choose a different folder.`); return; }
    }
    if (step === 5) {
      if (!isValidSetRange(totalSets, nextVideoNumber)) { setError('Total sets must be at least 1, and the next set number must be between 1 and the total.'); return; }
      if (postingTimes.length === 0 || !postingTimes.every(isValidTime)) { setError('Add at least one valid daily posting time (24-hour HH:mm).'); return; }
    }
    setError('');
    if (step < 6) { setStep(step + 1); return; }
    if (conflicts.length || driveConflict) { setError('Resolve the destination / Drive folder conflict before activating.'); return; }
    onCreate({
      name: name.trim(), description: description.trim(), platforms, totalSets, nextVideoNumber,
      postingTimes, driveFolder: driveFolder.trim(),
      driveSubfolders: { videos: videosDir.trim() || 'Videos', covers: coversDir.trim() || 'Covers', captions: captionsDir.trim() || 'Captions' },
      timezone, channelBindings: bindings, autoDetect, requireApproval, active: activate,
    });
    close();
  };

  const inputCls = 'w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm text-[#101828] min-h-[44px] bg-white';
  const labelCls = 'block text-xs font-semibold text-[#101828] mb-1.5';
  const accountGroups = [
    { provider: 'google' as const, title: 'Google accounts', list: conns.google, configured: true, hint: 'Each Gmail brings its YouTube channels + Drive.' },
    { provider: 'meta' as const, title: 'Meta accounts', list: conns.meta, configured: conns.metaConfigured, hint: 'Facebook Pages + linked Instagram accounts.' },
    { provider: 'tiktok' as const, title: 'TikTok accounts', list: conns.tiktok, configured: conns.tiktokConfigured, hint: 'Public posting after TikTok app approval.' },
  ];

  const youtubeDests = conns.google.flatMap((c) => (c.channels || []).map((ch) => ({ conn: c, ch })));
  const facebookDests = conns.meta.flatMap((c) => (c.pages || []).map((pg) => ({ conn: c, pg })));
  const instagramDests = conns.meta.flatMap((c) => (c.instagram || []).map((ig) => ({ conn: c, ig })));

  return (
    <Modal open={open} onClose={close} title="Create Content Project"
      subtitle={`Step ${step} of 6 — ${STEP_LABELS[step - 1]}`} maxWidth="max-w-xl">
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-2 gap-y-3 mb-6" aria-label="Setup progress">
        {STEP_LABELS.map((label, i) => (
          <div key={label} className="space-y-1.5 min-w-0">
            <div className={`h-1.5 rounded-full ${step >= i + 1 ? 'bg-[#16C784]' : 'bg-slate-200'}`} />
            <p className={`text-[11px] leading-tight font-medium whitespace-normal break-words ${step === i + 1 ? 'text-[#101828]' : 'text-[#64748B]'}`}>
              {i + 1}. {label}
            </p>
          </div>
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <div><label className={labelCls}>Project name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Showstopper" className={inputCls} /></div>
          <div><label className={labelCls}>Description</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short summary of content format and audience." className={inputCls} /></div>
          <div><label className={labelCls}>Timezone</label>
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className={inputCls}>
              {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </select></div>
          <div><label className={labelCls}>Platforms for this project</label>
            <div className="grid grid-cols-2 gap-2.5">
              {ALL_PLATFORMS.map((pl) => {
                const selected = platforms.includes(pl);
                return (
                  <button key={pl} type="button" onClick={() => togglePlatform(pl)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-3 rounded-lg border text-sm font-medium min-h-[44px] ${selected ? 'border-[#16C784] bg-[#E8F9F2] text-[#101828]' : 'border-[#E6EBF1] bg-white text-[#64748B]'}`}>
                    <span className="flex items-center gap-2.5"><PlatformIcon platform={pl} className={`w-4 h-4 ${PLATFORM_META[pl].iconColor}`} />{PLATFORM_META[pl].label}</span>
                    {selected && <Check className="w-4 h-4 text-[#0F9D68]" />}
                  </button>
                );
              })}
            </div></div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-xs text-[#64748B]">Reuse an already-connected account, or connect another one. Connecting opens the provider sign-in; you can return and pick it in the next step. You may also skip and connect later from Integrations.</p>
          {accountGroups.map((g) => (
            <div key={g.provider} className="rounded-lg border border-[#E6EBF1] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#101828]">{g.title} <span className="text-[#64748B] font-normal">({g.list.length} connected)</span></p>
                <button type="button" disabled={!g.configured}
                  onClick={() => { const u = connectUrl(g.provider, workspaceId); if (u) window.location.href = u; }}
                  className="px-3 py-1.5 rounded-lg bg-[#16C784] disabled:opacity-40 text-[#101828] text-[11px] font-semibold min-h-[36px]">
                  {g.list.length ? 'Add another' : 'Connect'}
                </button>
              </div>
              <p className="text-[11px] text-[#64748B]">{g.configured ? g.hint : 'App setup pending — connect will unlock after configuration.'}</p>
              {g.list.map((c) => (
                <p key={c.id} className="text-xs text-[#334155] flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#0F9D68] shrink-0" />{connectionDisplayName(c)}
                  {c.tokenExpired && <span className="text-amber-700 font-semibold">· reconnect needed</span>}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <p className="text-xs text-[#64748B]">Choose the exact channel / Page / account this project publishes to. A destination already used by another project is blocked.</p>
          {conns.loading && <p className="text-xs text-[#64748B]">Loading connected accounts…</p>}
          {!conns.loading && (
            <div className="rounded-lg bg-[#F5F7FA] border border-[#E6EBF1] p-3 text-xs text-[#334155] space-y-1">
              <p><span className="font-semibold">Google:</span> {conns.google.length ? conns.google.map(connectionDisplayName).join(' · ') : 'none connected'}</p>
              <p><span className="font-semibold">Meta:</span> {conns.meta.length ? conns.meta.map(connectionDisplayName).join(' · ') : 'none connected'}</p>
              <p><span className="font-semibold">TikTok:</span> {conns.tiktok.length ? conns.tiktok.map(connectionDisplayName).join(' · ') : 'none connected'}</p>
            </div>
          )}
          {platforms.includes('youtube') && (
            <label className="block"><span className={labelCls}>YouTube channel</span>
              <select value={bindings.youtube ? `${bindings.youtube.connectionId}|${bindings.youtube.channelId}` : ''}
                onChange={(e) => { const [connectionId, channelId] = e.target.value.split('|'); const ch = conns.google.find((c) => c.id === connectionId)?.channels?.find((x) => x.id === channelId);
                  setBindings((b) => ({ ...b, youtube: channelId ? { connectionId, channelId, channelTitle: ch?.title || channelId } : undefined })); }}
                className={inputCls}>
                <option value="">{youtubeDests[0] ? `Decide later (default: ${youtubeDests[0].ch.title} — ${connectionDisplayName(youtubeDests[0].conn)})` : 'No YouTube channel connected yet'}</option>
                {youtubeDests.map(({ conn: c, ch }) => <option key={`${c.id}|${ch.id}`} value={`${c.id}|${ch.id}`}>{ch.title} — {connectionDisplayName(c)}</option>)}
                {conns.google.filter((c) => !(c.channels || []).length).map((c) => <option key={`nochannel-${c.id}`} value="" disabled>No channel on {connectionDisplayName(c)}</option>)}
              </select></label>
          )}
          {platforms.includes('facebook') && (
            <label className="block"><span className={labelCls}>Facebook Page</span>
              <select value={bindings.facebook ? `${bindings.facebook.connectionId}|${bindings.facebook.pageId}` : ''}
                onChange={(e) => { const [connectionId, pageId] = e.target.value.split('|'); const pg = conns.meta.find((c) => c.id === connectionId)?.pages?.find((x) => x.id === pageId);
                  setBindings((b) => ({ ...b, facebook: pageId ? { connectionId, pageId, pageName: pg?.name || pageId } : undefined })); }}
                className={inputCls}>
                <option value="">{facebookDests[0] ? `Decide later (default: ${facebookDests[0].pg.name} — ${connectionDisplayName(facebookDests[0].conn)})` : 'No Facebook Page connected yet'}</option>
                {facebookDests.map(({ conn: c, pg }) => <option key={`${c.id}|${pg.id}`} value={`${c.id}|${pg.id}`}>{pg.name} — {connectionDisplayName(c)}</option>)}
                {conns.meta.filter((c) => !(c.pages || []).length).map((c) => <option key={`nopage-${c.id}`} value="" disabled>No Page on {connectionDisplayName(c)}</option>)}
              </select></label>
          )}
          {platforms.includes('instagram') && (
            <label className="block"><span className={labelCls}>Instagram account</span>
              <select value={bindings.instagram ? `${bindings.instagram.connectionId}|${bindings.instagram.igId}` : ''}
                onChange={(e) => { const [connectionId, igId] = e.target.value.split('|'); const ig = conns.meta.find((c) => c.id === connectionId)?.instagram?.find((x) => x.id === igId);
                  setBindings((b) => ({ ...b, instagram: igId ? { connectionId, igId, username: ig?.username || ig?.pageName || igId } : undefined })); }}
                className={inputCls}>
                <option value="">{instagramDests[0] ? `Decide later (default: @${instagramDests[0].ig.username || instagramDests[0].ig.pageName} — ${connectionDisplayName(instagramDests[0].conn)})` : 'No Instagram account linked yet'}</option>
                {instagramDests.map(({ conn: c, ig }) => <option key={`${c.id}|${ig.id}`} value={`${c.id}|${ig.id}`}>@{ig.username || ig.pageName} — {connectionDisplayName(c)}</option>)}
                {conns.meta.filter((c) => !(c.instagram || []).length).map((c) => <option key={`noig-${c.id}`} value="" disabled>No Instagram linked to {connectionDisplayName(c)}</option>)}
              </select></label>
          )}
          {platforms.includes('tiktok') && (
            <label className="block"><span className={labelCls}>TikTok account</span>
              <select value={bindings.tiktok?.connectionId || ''}
                onChange={(e) => { const conn = conns.tiktok.find((c) => c.id === e.target.value);
                  setBindings((b) => ({ ...b, tiktok: conn ? { connectionId: conn.id, openId: conn.accountId, username: conn.accountLabel } : undefined })); }}
                className={inputCls}>
                <option value="">{conns.tiktok[0] ? `Decide later (default: ${connectionDisplayName(conns.tiktok[0])})` : 'No TikTok account connected yet'}</option>
                {conns.tiktok.map((c) => <option key={c.id} value={c.id}>{connectionDisplayName(c)}</option>)}
              </select></label>
          )}
          {conflicts.map((c) => (
            <p key={`${c.platform}-${c.targetLabel}`} className="text-xs font-medium text-red-600 flex gap-1.5" role="alert">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {c.targetLabel} already belongs to {c.otherProjectName}. Pick another destination.
            </p>
          ))}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <label className="block"><span className={labelCls}>Google Drive account</span>
            <select value={bindings.drive?.connectionId || ''}
              onChange={(e) => { const conn = conns.google.find((c) => c.id === e.target.value);
                setBindings((b) => ({ ...b, drive: conn ? { connectionId: conn.id, accountLabel: conn.accountLabel, folderId: '', folderName: '' } : undefined })); setDriveFolder(''); }}
              className={inputCls}>
              <option value="">Decide later (default connected Drive)</option>
              {conns.google.map((c) => <option key={c.id} value={c.id}>{connectionDisplayName(c)}</option>)}
            </select></label>
          <div><label className={labelCls}>Pick a folder from Drive</label>
            <select value={bindings.drive?.folderId || ''} disabled={!driveConnectionId || foldersState === 'loading'}
              onChange={(e) => {
                const folder = driveFolders.find((f) => f.id === e.target.value);
                const conn = conns.google.find((c) => c.id === driveConnectionId);
                if (!folder || !conn) return;
                setBindings((b) => ({ ...b, drive: { connectionId: conn.id, accountLabel: conn.accountLabel, folderId: folder.id, folderName: folder.path || folder.name } }));
                setDriveFolder(folder.path || folder.name);
              }} className={inputCls}>
              <option value="">{!driveConnectionId ? 'Connect a Google account first' : foldersState === 'loading' ? 'Loading folders…' : foldersState === 'error' ? 'Folders could not load — paste an ID below' : `Select a folder (${driveFolders.length} found)`}</option>
              {driveFolders.map((f) => <option key={f.id} value={f.id}>{f.path || f.name}</option>)}
            </select>
            <p className="text-[11px] text-[#64748B] mt-1">Same-named folders show their full path, and the exact folder ID is saved so duplicates are caught.</p></div>
          <div><label className={labelCls}>Drive root folder (or paste ID / path)</label>
            <input value={driveFolder} onChange={(e) => { setDriveFolder(e.target.value); setBindings((b) => b.drive ? { ...b, drive: { ...b.drive, folderId: '', folderName: '' } } : b); }} placeholder="Paste folder ID or type folder path" className={`${inputCls} font-mono`} /></div>
          {driveConflict && (
            <p className="text-xs font-medium text-red-600 flex gap-1.5" role="alert">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              That folder is already monitored by {driveConflict.name}. Choose a different folder so content never mixes.
            </p>
          )}
          <div className="grid grid-cols-3 gap-3">
            {([['Videos folder', videosDir, setVideosDir], ['Covers folder', coversDir, setCoversDir], ['Captions folder', captionsDir, setCaptionsDir]] as const).map(([label, value, setter]) => (
              <div key={label}><label className={labelCls}>{label}</label>
                <input value={value} onChange={(e) => setter(e.target.value)} className={`${inputCls} font-mono text-xs px-3`} /></div>
            ))}
          </div>
          <p className="rounded-lg bg-[#F5F7FA] border border-[#E6EBF1] p-3.5 text-xs text-[#64748B]">
            Sets match recursively, e.g. <span className="font-mono font-semibold text-[#101828]">{videosDir}/Video-43.mp4</span> or <span className="font-mono font-semibold text-[#101828]">m001.mp4</span> + <span className="font-mono font-semibold text-[#101828]">{coversDir}/f001.png</span>; <span className="font-mono font-semibold text-[#101828]">dm-001.txt</span> caption is optional.
          </p>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className={labelCls}>Total sets in stock</label>
              <input type="number" min={1} value={totalSets} onChange={(e) => setTotalSets(Number(e.target.value))} className={`${inputCls} tabular-nums`} /></div>
            <div><label className={labelCls}>Next set #</label>
              <input type="number" min={1} value={nextVideoNumber} onChange={(e) => setNextVideoNumber(Number(e.target.value))} className={`${inputCls} tabular-nums`} /></div>
          </div>
          <div><label className={labelCls}>Daily posting times ({timezone})</label>
            <div className="flex flex-wrap gap-2 mb-3">
              {postingTimes.map((slot) => (
                <span key={slot} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#101828] text-white text-xs font-mono tabular-nums">
                  {slot}
                  <button type="button" onClick={() => setPostingTimes((prev) => prev.filter((x) => x !== slot))} aria-label={`Remove ${slot}`} className="text-slate-400 hover:text-white"><X className="w-3.5 h-3.5" /></button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input type="time" value={timeInput} onChange={(e) => setTimeInput(e.target.value)} className="rounded-lg border border-[#E6EBF1] px-3 py-2 text-sm font-mono min-h-[44px]" />
              <button type="button" onClick={addSlot} className="px-4 py-2 rounded-lg border border-[#E6EBF1] text-xs font-semibold text-[#101828] min-h-[44px]">Add slot</button>
            </div></div>
          {([['Auto-detect new Drive sets', autoDetect, setAutoDetect], ['Require my approval before publishing', requireApproval, setRequireApproval]] as const).map(([label, value, setter]) => (
            <div key={label} className="flex items-center justify-between gap-3 rounded-lg border border-[#E6EBF1] p-3.5">
              <span className="text-sm font-medium text-[#101828]">{label}</span>
              <SwitchToggle checked={value} onChange={() => setter(!value)} label={label} />
            </div>
          ))}
        </div>
      )}

      {step === 6 && (
        <div className="space-y-4">
          <dl className="rounded-lg border border-[#E6EBF1] divide-y divide-[#E6EBF1] text-sm">
            {[
              ['Project', name || '—'],
              ['Timezone', timezone],
              ['Platforms', platforms.map((pl) => PLATFORM_META[pl].label).join(', ') || '—'],
              ['Destinations', projectDestinationSummary({ channelBindings: bindings } as Project) || 'Decide later in project settings'],
              ['Drive folder', driveFolder || '—'],
              ['Stock', `${totalSets} sets · next #${formatAssetCode(nextVideoNumber)}`],
              ['Posting times', postingTimes.join(' · ')],
              ['Automation', `${autoDetect ? 'Auto-detect on' : 'Auto-detect off'} · ${requireApproval ? 'approval required' : 'no approval step'}`],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col sm:flex-row sm:justify-between gap-0.5 px-4 py-2.5">
                <dt className="text-xs font-semibold text-[#64748B]">{k}</dt>
                <dd className="text-[#101828] font-medium break-words sm:text-right">{v}</dd>
              </div>
            ))}
          </dl>
          {(conflicts.length > 0 || driveConflict) && (
            <p className="text-xs font-medium text-red-600" role="alert">A destination or Drive folder conflict must be resolved before activating.</p>
          )}
          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#E8F9F2] border border-[#16C784]/30 p-3.5">
            <span className="text-sm font-medium text-[#101828]">Activate project now</span>
            <SwitchToggle checked={activate} onChange={() => setActivate(!activate)} label="Activate project now" />
          </div>
          <p className="text-[11px] text-[#64748B]">First Drive scan happens from Automation after creation — nothing is published during setup.</p>
        </div>
      )}

      {error && <p className="mt-4 text-xs font-medium text-red-600" role="alert">{error}</p>}

      <div className="mt-6 pt-5 border-t border-[#E6EBF1] flex items-center justify-between gap-3">
        <button type="button" onClick={() => (step === 1 ? close() : setStep(step - 1))}
          className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium text-[#101828] min-h-[44px]">
          {step === 1 ? 'Cancel' : 'Back'}
        </button>
        <button type="button" onClick={handleNext}
          className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-sm font-semibold min-h-[44px]">
          {step === 6 ? (activate ? 'Create & Activate' : 'Create Project') : 'Continue'}
        </button>
      </div>
    </Modal>
  );
}

export function ContentProjectsView({
  projects,
  posts = [],
  allProjects,
  onToggleActive,
  onSkipNext,
  onUpdateProject,
  onDeleteProject,
  onOpenWizard,
}: {
  projects: Project[];
  posts?: QueuedPost[];
  allProjects?: Project[];
  onToggleActive: (id: string) => void;
  onSkipNext: (id: string) => void;
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  onDeleteProject: (id: string) => void;
  onOpenWizard: () => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [editing, setEditing] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);

  // Edit form fields
  const [editName, setEditName] = useState('');
  const [editTotalSets, setEditTotalSets] = useState(100);
  const [editNext, setEditNext] = useState(1);
  const [editSlots, setEditSlots] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [editPlatforms, setEditPlatforms] = useState<Platform[]>([]);
  const [editBindings, setEditBindings] = useState<ChannelBindings>({});
  const conns = useConnections();
  const [editError, setEditError] = useState('');

  const getStockInfo = (project: Project) => {
    const remaining = Math.max(0, project.totalSets - project.publishedSets);
    const pctRemaining = project.totalSets > 0 ? Math.round((remaining / project.totalSets) * 100) : 0;
    const dailyRate = Math.max(1, project.postingTimes.length);
    const daysLeft = project.postingTimes.length > 0 ? Math.floor(remaining / dailyRate) : 0;
    const isLowStock = daysLeft < 7;
    const upcomingSets: string[] = [];
    for (let i = 0; i < 5; i++) {
      const n = project.nextVideoNumber + i;
      if (n > project.totalSets) break;
      upcomingSets.push(`#${formatAssetCode(n, project.paddingDigits)}`);
    }
    return { remaining, pctRemaining, daysLeft, isLowStock, upcomingSets };
  };

  const filtered = projects.filter((p) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.driveFolder.toLowerCase().includes(q);
    const matchesFilter =
      filter === 'all' ||
      (filter === 'active' && p.active) ||
      (filter === 'paused' && !p.active);
    return matchesSearch && matchesFilter;
  });

  const openEdit = (project: Project) => {
    setEditing(project);
    setEditName(project.name);
    setEditTotalSets(project.totalSets);
    setEditNext(project.nextVideoNumber);
    setEditSlots(project.postingTimes.join(', '));
    setEditFolder(project.driveFolder);
    setEditPlatforms(project.platforms);
    setEditBindings(project.channelBindings || {});
    setEditError('');
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const rawSlots = editSlots.split(',').map((s) => s.trim()).filter(Boolean);
    const invalidSlot = rawSlots.find((slot) => !isValidTime(slot));
    if (editName.trim().length < 2) {
      setEditError('Project name needs at least 2 characters.');
      return;
    }
    if (!editFolder.trim()) {
      setEditError('Enter the Google Drive root folder.');
      return;
    }
    if (!isValidSetRange(editTotalSets, editNext)) {
      setEditError('Total sets must be a whole number of at least 1, and the next set number must be between 1 and the total.');
      return;
    }
    if (rawSlots.length === 0 || invalidSlot) {
      setEditError(
        invalidSlot
          ? `"${invalidSlot}" is not a valid time. Use 24-hour HH:mm between 00:00 and 23:59.`
          : 'Add at least one posting time (24-hour HH:mm).'
      );
      return;
    }
    if (editPlatforms.length === 0) {
      setEditError('Select at least one platform.');
      return;
    }
    const conflicts = findDestinationConflicts(allProjects || projects, editBindings, editing.id);
    if (conflicts.length) {
      setEditError(`${conflicts[0].targetLabel} already belongs to ${conflicts[0].otherProjectName}. One destination can serve one project.`);
      return;
    }
    const driveConflict = findDriveFolderConflict(allProjects || projects, editFolder, editBindings, editing.id);
    if (driveConflict) {
      setEditError(`That Drive folder is already monitored by ${driveConflict.name}. Choose a different folder.`);
      return;
    }
    setEditError('');
    onUpdateProject(editing.id, {
      name: editName.trim(),
      totalSets: editTotalSets,
      nextVideoNumber: editNext,
      postingTimes: [...new Set(rawSlots)].sort(),
      driveFolder: editFolder.trim(),
      platforms: editPlatforms,
      channelBindings: editBindings,
    });
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
            My Projects
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Manage all your content projects in one place.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenWizard}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-sm font-bold transition-colors min-h-[44px] self-start sm:self-auto shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Create Project
        </button>
      </div>

      {/* Search + Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or folder..."
            className="w-full rounded-xl border border-[#E6EBF1] bg-white pl-10 pr-4 py-2 text-sm text-[#101828] min-h-[42px]"
          />
        </div>
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start">
          {([
            { id: 'all', label: `All (${projects.length})` },
            { id: 'active', label: `Active (${projects.filter((x) => x.active).length})` },
            { id: 'paused', label: `Paused (${projects.filter((x) => !x.active).length})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors min-h-[34px] whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#64748B] hover:text-[#101828]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Project Cards Grid */}
      {filtered.length === 0 ? (
        <div className="card-surface p-12 text-center space-y-3">
          <p className="font-display text-lg font-bold text-[#101828]">No matching projects</p>
          <p className="text-sm text-[#64748B]">
            Adjust your search or create a new project to start scheduling.
          </p>
          <button
            type="button"
            onClick={onOpenWizard}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16C784] text-[#101828] text-xs font-semibold min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            Create Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {filtered.map((project) => {
            const { remaining, pctRemaining, daysLeft, isLowStock, upcomingSets } =
              getStockInfo(project);
            const nextCode = formatAssetCode(project.nextVideoNumber, project.paddingDigits);
            const subfolders = project.driveSubfolders || {
              videos: 'Videos',
              covers: 'Covers',
              captions: 'Captions',
            };

            return (
              <article
                key={project.id}
                className="card-surface card-surface-hover overflow-hidden flex flex-col"
              >
                <div className="p-6 flex flex-col gap-5 flex-1">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-[72px] h-[72px] rounded-2xl shrink-0 flex items-center justify-center text-lg font-bold text-white"
                        style={{ backgroundColor: project.accentColor || '#101828' }}
                      >
                        {project.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg font-bold text-[#101828] break-words">
                            {project.name}
                          </h2>
                          {isLowStock && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                              <AlertTriangle className="w-3 h-3" />
                              Low stock ({daysLeft}d)
                            </span>
                          )}
                        </div>
                        {project.description && (
                          <p className="text-xs text-[#64748B] mt-0.5 break-words">{project.description}</p>
                        )}
                        {projectDestinationSummary(project) && (
                          <p className="text-[11px] text-[#64748B] mt-1 break-words">{projectDestinationSummary(project)}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {project.platforms.map((pl) => (
                            <span
                              key={pl}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${PLATFORM_META[pl].chipClass}`}
                            >
                              <PlatformIcon platform={pl} className="w-3 h-3" />
                              {PLATFORM_META[pl].label}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
                          project.active
                            ? 'bg-[#E8F9F2] text-[#0F9D68] border-[#16C784]/35'
                            : 'bg-slate-100 text-[#64748B] border-slate-200'
                        }`}
                      >
                        {project.active ? 'Active' : 'Paused'}
                      </span>
                      <SwitchToggle
                        checked={project.active}
                        onChange={() => onToggleActive(project.id)}
                        label={`Toggle ${project.name} automation`}
                      />
                    </div>
                  </div>

                  {/* Real project stats */}
                  {(() => {
                    const projectPosts = posts.filter((post) => post.projectId === project.id);
                    const relayraPublished = projectPosts.filter((post) => post.status === 'published').length;
                    const relayraQueued = projectPosts.filter((post) => post.status === 'scheduled' || post.status === 'publishing').length;
                    return (
                      <p className="text-[11px] text-[#64748B]">
                        {projectPosts.length === 0
                          ? 'No posts in Relayra yet for this project.'
                          : `${relayraPublished} published · ${relayraQueued} queued in Relayra.`}{' '}
                        Set progress below is from the project record, not platform analytics.
                      </p>
                    );
                  })()}
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { label: 'Sets completed (record)', value: project.publishedSets },
                      { label: 'Stock remaining', value: remaining },
                      { label: 'Days of stock', value: daysLeft },
                    ].map((st) => (
                      <div key={st.label} className="rounded-xl bg-[#F5F7FA] border border-[#E6EBF1] px-3 py-2.5 min-w-0">
                        <p className="font-display text-lg font-bold text-[#101828] tabular-nums">{st.value.toLocaleString()}</p>
                        <p className="text-[11px] text-[#64748B] break-words">{st.label}</p>
                      </div>
                    ))}
                  </div>

                  {/* Stock Intelligence Bar */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#101828]">
                        {remaining} sets remaining ·{' '}
                        <span className={isLowStock ? 'text-amber-800 font-bold' : 'text-[#0F9D68] font-semibold'}>
                          {daysLeft} days of stock left
                        </span>
                      </span>
                      <span className="tabular-nums text-[#64748B]">
                        {remaining} / {project.totalSets} ({pctRemaining}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isLowStock
                            ? 'bg-amber-500'
                            : project.active
                            ? 'bg-[#16C784]'
                            : 'bg-slate-400'
                        }`}
                        style={{ width: `${pctRemaining}%` }}
                      />
                    </div>
                  </div>

                  {/* Upcoming 5 Sets Intelligence */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[#64748B] font-medium">Next 5 sets:</span>
                    {upcomingSets.length > 0 ? (
                      upcomingSets.map((code, idx) => (
                        <span
                          key={code}
                          className={`font-mono px-2 py-0.5 rounded-md tabular-nums ${
                            idx === 0
                              ? 'bg-[#101828] text-[#16C784] font-bold'
                              : 'bg-[#F5F7FA] text-[#334155] border border-[#E6EBF1]'
                          }`}
                        >
                          {code}
                        </span>
                      ))
                    ) : (
                      <span className="text-amber-700 font-medium">Out of stock</span>
                    )}
                  </div>

                  {/* Key Operational Details */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-[#E6EBF1] text-xs">
                    <div>
                      <p className="text-[#64748B]">Next set</p>
                      <p className="mt-1 font-mono text-sm font-bold text-[#101828] tabular-nums">
                        #{nextCode}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B] flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Posting times
                      </p>
                      <p className="mt-1 font-mono font-semibold text-[#101828] tabular-nums">
                        {project.postingTimes.join(' · ')}
                      </p>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <p className="text-[#64748B] flex items-center gap-1">
                        <Folder className="w-3 h-3" />
                        Subfolders
                      </p>
                      <p className="mt-1 font-mono text-[#334155] break-words">
                        {subfolders.videos} / {subfolders.covers} / {subfolders.captions}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="px-6 py-3 bg-[#F8FAFC] border-t border-[#E6EBF1] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleActive(project.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#101828] hover:bg-white border border-transparent hover:border-[#E6EBF1] transition-colors min-h-[38px]"
                  >
                    {project.active ? (
                      <>
                        <Pause className="w-3.5 h-3.5 text-slate-600" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-[#16C784]" />
                        Resume
                      </>
                    )}
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSkipNext(project.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#101828] bg-white border border-[#E6EBF1] hover:border-slate-300 transition-colors min-h-[38px]"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Skip #{nextCode}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(project)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#101828] bg-white border border-[#E6EBF1] hover:border-slate-300 transition-colors min-h-[38px]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(project)}
                      aria-label={`Delete ${project.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100 transition-colors min-h-[38px] min-w-[38px] inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Edit Project Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit ${editing?.name ?? 'Project'}`}
        subtitle="Changes are saved in this browser and refresh your 14-day queue."
      >
        <form onSubmit={saveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#101828] mb-1.5">
              Project name
            </label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101828] mb-1.5">
              Google Drive root folder
            </label>
            <input
              type="text"
              value={editFolder}
              onChange={(e) => setEditFolder(e.target.value)}
              className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1.5">
                Total sets
              </label>
              <input
                type="number"
                min={1}
                value={editTotalSets}
                onChange={(e) => setEditTotalSets(Number(e.target.value))}
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm tabular-nums min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1.5">
                Next set #
              </label>
              <input
                type="number"
                min={1}
                max={editTotalSets}
                value={editNext}
                onChange={(e) => setEditNext(Number(e.target.value))}
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm tabular-nums min-h-[44px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101828] mb-1.5">
              Posting times (comma-separated HH:mm)
            </label>
            <input
              type="text"
              value={editSlots}
              onChange={(e) => setEditSlots(e.target.value)}
              placeholder="13:00, 17:30, 21:30"
              className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101828] mb-2">
              Platforms
            </label>
            <div className="grid grid-cols-2 gap-2">
              {ALL_PLATFORMS.map((pl) => {
                const selected = editPlatforms.includes(pl);
                return (
                  <button
                    key={pl}
                    type="button"
                    onClick={() =>
                      setEditPlatforms((prev) =>
                        prev.includes(pl) ? prev.filter((x) => x !== pl) : [...prev, pl]
                      )
                    }
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-semibold min-h-[40px] ${
                      selected
                        ? 'border-[#16C784] bg-[#E8F9F2] text-[#101828]'
                        : 'border-[#E6EBF1] text-[#64748B]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <PlatformIcon
                        platform={pl}
                        className={`w-3.5 h-3.5 ${PLATFORM_META[pl].iconColor}`}
                      />
                      {PLATFORM_META[pl].label}
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#0F9D68]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-account bindings: which account/channel this project uses */}
          <div className="space-y-3 rounded-lg border border-[#E6EBF1] bg-[#F8FAFC] p-3">
            <p className="text-xs font-semibold text-[#101828]">Accounts for this project</p>
            <p className="text-[11px] text-[#64748B]">Connect accounts in Integrations first. Each project can use a different Gmail, channel, Page or Drive.</p>
            {editPlatforms.includes('youtube') && (
              <label className="block">
                <span className="block text-[11px] font-semibold text-[#475569] mb-1">YouTube channel</span>
                <select
                  value={editBindings.youtube ? `${editBindings.youtube.connectionId}|${editBindings.youtube.channelId}` : ''}
                  onChange={(e) => {
                    const [connectionId, channelId] = e.target.value.split('|');
                    const conn = conns.google.find((c) => c.id === connectionId);
                    const ch = conn?.channels?.find((x) => x.id === channelId);
                    setEditBindings((b) => ({ ...b, youtube: channelId ? { connectionId, channelId, channelTitle: ch?.title || channelId } : undefined }));
                  }}
                  className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Default connected channel</option>
                  {conns.google.flatMap((c) => (c.channels || []).map((ch) => (
                    <option key={`${c.id}|${ch.id}`} value={`${c.id}|${ch.id}`}>{ch.title} — {connectionDisplayName(c)}</option>
                  )))}
                </select>
              </label>
            )}
            {editPlatforms.includes('facebook') && (
              <label className="block">
                <span className="block text-[11px] font-semibold text-[#475569] mb-1">Facebook Page</span>
                <select
                  value={editBindings.facebook ? `${editBindings.facebook.connectionId}|${editBindings.facebook.pageId}` : ''}
                  onChange={(e) => {
                    const [connectionId, pageId] = e.target.value.split('|');
                    const conn = conns.meta.find((c) => c.id === connectionId);
                    const pg = conn?.pages?.find((x) => x.id === pageId);
                    setEditBindings((b) => ({ ...b, facebook: pageId ? { connectionId, pageId, pageName: pg?.name || pageId } : undefined }));
                  }}
                  className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Default connected Page</option>
                  {conns.meta.flatMap((c) => (c.pages || []).map((pg) => (
                    <option key={`${c.id}|${pg.id}`} value={`${c.id}|${pg.id}`}>{pg.name} — {connectionDisplayName(c)}</option>
                  )))}
                </select>
              </label>
            )}
            {editPlatforms.includes('instagram') && (
              <label className="block">
                <span className="block text-[11px] font-semibold text-[#475569] mb-1">Instagram account</span>
                <select
                  value={editBindings.instagram ? `${editBindings.instagram.connectionId}|${editBindings.instagram.igId}` : ''}
                  onChange={(e) => {
                    const [connectionId, igId] = e.target.value.split('|');
                    const conn = conns.meta.find((c) => c.id === connectionId);
                    const ig = conn?.instagram?.find((x) => x.id === igId);
                    setEditBindings((b) => ({ ...b, instagram: igId ? { connectionId, igId, username: ig?.username || ig?.pageName || igId } : undefined }));
                  }}
                  className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Default connected Instagram</option>
                  {conns.meta.flatMap((c) => (c.instagram || []).map((ig) => (
                    <option key={`${c.id}|${ig.id}`} value={`${c.id}|${ig.id}`}>@{ig.username || ig.pageName} — {connectionDisplayName(c)}</option>
                  )))}
                </select>
              </label>
            )}
            {editPlatforms.includes('tiktok') && (
              <label className="block">
                <span className="block text-[11px] font-semibold text-[#475569] mb-1">TikTok account</span>
                <select
                  value={editBindings.tiktok?.connectionId || ''}
                  onChange={(e) => {
                    const conn = conns.tiktok.find((c) => c.id === e.target.value);
                    setEditBindings((b) => ({ ...b, tiktok: conn ? { connectionId: conn.id, openId: conn.accountId, username: conn.accountLabel } : undefined }));
                  }}
                  className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Default connected TikTok</option>
                  {conns.tiktok.map((c) => (
                    <option key={c.id} value={c.id}>{connectionDisplayName(c)}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="block">
              <span className="block text-[11px] font-semibold text-[#475569] mb-1">Google Drive account (content folder)</span>
              <select
                value={editBindings.drive?.connectionId || ''}
                onChange={(e) => {
                  const conn = conns.google.find((c) => c.id === e.target.value);
                  setEditBindings((b) => ({
                    ...b,
                    drive: conn
                      ? { connectionId: conn.id, accountLabel: conn.accountLabel, folderId: b.drive?.folderId || '', folderName: b.drive?.folderName || '' }
                      : undefined,
                  }));
                }}
                className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="">Default connected Drive</option>
                {conns.google.map((c) => (
                  <option key={c.id} value={c.id}>{connectionDisplayName(c)}</option>
                ))}
              </select>
            </label>
          </div>
          {editError && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {editError}
            </p>
          )}
          <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium text-[#101828] min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-sm font-semibold min-h-[44px]"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.name ?? ''}"?`}
        subtitle="This removes the project, its Drive monitor, and its auto-scheduled queue items."
      >
        <div className="space-y-4">
          <p className="text-sm text-[#475569] leading-relaxed">
            This action cannot be undone. Are you sure you want to permanently remove{' '}
            <span className="font-semibold text-[#101828]">{deleting?.name}</span> from your
            workspace?
          </p>
          <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDeleting(null)}
              className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (deleting) onDeleteProject(deleting.id);
                setDeleting(null);
              }}
              className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold min-h-[44px]"
            >
              Delete Project
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
