import React, { useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, FileText, Film, Folder, Image as ImageIcon, Loader2, RefreshCw, Upload } from 'lucide-react';
import type { Project } from '../types';
import { connectionDisplayName, useConnections } from './connections';

type DriveFolder = { id: string; name: string; path?: string };
type ScanSet = {
  number: number;
  video: { id: string; name: string } | null;
  cover: { id: string; name: string } | null;
  caption: { id: string; name: string } | null;
  captionText: string | null;
  ambiguous?: Record<string, { id: string; name: string }[]>;
  complete: boolean;
  readyToPublish?: boolean;
  missing?: string[];
};
type ScanResult = {
  sets: ScanSet[];
  counts: { totalFiles: number; sets: number; complete: number; incomplete: number; ambiguous: number; unnumbered: number };
};

export function DrivePicker({
  projects = [],
  onScheduleDriveSet,
}: {
  projects?: Project[];
  onScheduleDriveSet?: (payload: {
    projectId: string;
    videoNumber: number;
    driveFileId: string;
    coverFileId?: string;
    title: string;
    caption: string;
    platform?: 'youtube' | 'facebook';
    pageId?: string;
    connectionId?: string;
    driveConnectionId?: string;
    channelId?: string;
  }) => void;
}) {
  const youtubeProjects = projects.filter((p) => p.platforms.includes('youtube'));
  const [projectId, setProjectId] = useState('');
  const [state, setState] = useState<'loading' | 'not-connected' | 'ready' | 'error'>('loading');
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [folderId, setFolderId] = useState('');
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [meta, setMeta] = useState<{
    configured: boolean;
    connected: boolean;
    pages?: { id: string; name: string }[];
    instagram?: { id: string; username: string | null; pageId?: string; pageName: string }[];
  } | null>(null);
  const [pageId, setPageId] = useState('');
  const conns = useConnections();
  const [driveConnectionId, setDriveConnectionId] = useState('');
  const [metaConnectionId, setMetaConnectionId] = useState('');
  const project = projects.find((p) => p.id === projectId) || youtubeProjects[0];
  const effectiveDriveConnectionId =
    driveConnectionId || project?.channelBindings?.drive?.connectionId || conns.google[0]?.id || '';

  useEffect(() => {
    fetch('/api/auth/meta/status')
      .then((r) => r.json())
      .then((d) => {
        setMeta(d);
        if (d?.pages?.[0]?.id) setPageId(d.pages[0].id);
      })
      .catch(() => setMeta({ configured: false, connected: false }));
  }, []);

  useEffect(() => {
    if (conns.loading) return;
    setState('loading'); setFolders([]); setFolderId(''); setScan(null);
    fetch(`/api/drive/folders${effectiveDriveConnectionId ? `?connectionId=${encodeURIComponent(effectiveDriveConnectionId)}` : ''}`)
      .then(async (r) => {
        if (r.status === 401) { setState('not-connected'); return; }
        if (!r.ok) throw new Error('folders fail');
        const data = await r.json();
        setFolders(data.folders || []);
        setState('ready');
      })
      .catch(() => setState('error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveDriveConnectionId, conns.loading]);

  const runScan = async () => {
    if (!folderId) return;
    setScanning(true); setMessage(''); setScan(null);
    try {
      const r = await fetch(`/api/drive/scan?folderId=${encodeURIComponent(folderId)}${effectiveDriveConnectionId ? `&connectionId=${encodeURIComponent(effectiveDriveConnectionId)}` : ''}`);
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.message || 'Scan failed.');
      setScan(data);
    } catch (e: any) {
      setMessage(e.message || 'Scan failed.');
    } finally { setScanning(false); }
  };

  const publish = async (set: ScanSet) => {
    if (!set.video) return;
    const title = (set.captionText || '').split('\n')[0].trim() || set.video.name.replace(/\.[^.]+$/, '');
    if (!window.confirm(`Publish "${title}" to YouTube as Unlisted?`)) return;
    setPublishing(`youtube-${set.number}`); setMessage('');
    try {
      const r = await fetch('/api/youtube/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driveFileId: set.video.id,
          coverFileId: set.cover?.id,
          title,
          description: set.captionText || '',
          privacyStatus: 'unlisted',
          connectionId: project?.channelBindings?.youtube?.connectionId || effectiveDriveConnectionId || undefined,
          driveConnectionId: effectiveDriveConnectionId || undefined,
          channelId: project?.channelBindings?.youtube?.channelId,
        }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.message || 'Publish failed.');
      setMessage(`Published: ${data.url}${data.thumbnailSet ? ' (thumbnail set)' : ''}`);
    } catch (e: any) {
      setMessage(e.message || 'Publish failed.');
    } finally { setPublishing(null); }
  };

  const publishFacebook = async (set: ScanSet) => {
    if (!set.video || !pageId) return;
    const pageName = meta?.pages?.find((p) => p.id === pageId)?.name || 'Facebook Page';
    const title = (set.captionText || '').split('\n')[0].trim() || set.video.name.replace(/\.[^.]+$/, '');
    if (!window.confirm(`Publish "${title}" to the Facebook Page "${pageName}"?`)) return;
    setPublishing(`facebook-${set.number}`); setMessage('');
    try {
      const r = await fetch('/api/meta/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'facebook',
          pageId,
          connectionId: metaConnectionId || undefined,
          driveConnectionId: effectiveDriveConnectionId || undefined,
          driveFileId: set.video.id,
          caption: set.captionText || '',
          title,
        }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.message || 'Facebook publish failed.');
      setMessage(`Published to Facebook: ${data.url || ''} ${data.note || ''}`.trim());
    } catch (e: any) {
      setMessage(e.message || 'Facebook publish failed.');
    } finally { setPublishing(null); }
  };

  const igLinked = Boolean(meta?.instagram?.length);
  const igAccount = meta?.instagram?.find((i) => i.id === project?.channelBindings?.instagram?.igId) || meta?.instagram?.[0];
  const igReason = !meta?.connected
    ? 'Instagram: connect Meta in Integrations first'
    : !igLinked
      ? 'Instagram: no IG account is linked to a Page — link a Business/Creator IG to your Facebook Page, then reconnect Meta'
      : `Instagram: publish to @${igAccount?.username || 'linked account'} via a temporary secure stream (Drive file stays private)`;

  const publishInstagram = async (set: ScanSet) => {
    if (!set.video || !igAccount) return;
    const title = (set.captionText || '').split('\n')[0].trim() || set.video.name.replace(/\.[^.]+$/, '');
    if (!window.confirm(`Publish "${title}" to Instagram @${igAccount.username || ''}? The Drive file stays private; Instagram fetches it through a temporary secure link.`)) return;
    setPublishing(`instagram-${set.number}`); setMessage('');
    try {
      const r = await fetch('/api/meta/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'instagram',
          igId: igAccount.id,
          connectionId: metaConnectionId || project?.channelBindings?.instagram?.connectionId || undefined,
          driveConnectionId: effectiveDriveConnectionId || undefined,
          driveFileId: set.video.id,
          caption: set.captionText || '',
          title,
        }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok && r.status !== 202) throw new Error(data?.message || 'Instagram publish failed.');
      setMessage(data?.url ? `Published to Instagram: ${data.url}` : (data?.message || 'Instagram is processing the video.'));
    } catch (e: any) {
      setMessage(e.message || 'Instagram publish failed.');
    } finally { setPublishing(null); }
  };

  return (
    <div className="card-surface overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E6EBF1]">
        <h2 className="font-display text-base font-bold text-[#0A1128]">Google Drive Folder</h2>
        <p className="text-xs text-[#64748B] mt-0.5">Choose a folder from your connected Google Drive to scan real numbered sets recursively (001.mp4 · Video-43.mp4 · m001.mp4 + f001.png · dm-001.txt optional).</p>
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">Note: scheduled Drive sets are stored server-side for the daily cron and also publish from this browser when due. On the free plan the server check runs once a day, so exact-minute publishing needs RELAYRA open.</p>
      </div>
      <div className="px-6 py-5 space-y-4">
        {state === 'loading' && <p className="text-sm text-[#64748B] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading Drive folders…</p>}
        {state === 'not-connected' && (
          <p className="text-sm text-[#475569]">Your Google account is not connected yet. <a href="/api/auth/google/start" className="font-semibold text-[#0F9D68] underline">Connect Google</a> and your real folders will appear here.</p>
        )}
        {state === 'error' && <p className="text-sm text-red-600 flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Drive folders could not be loaded. Refresh the page and try again.</p>}
        {state === 'ready' && (
          <>
            <div className="flex flex-col sm:flex-row gap-3">
              <select value={projectId || youtubeProjects[0]?.id || ''} onChange={(e) => setProjectId(e.target.value)} className="sm:w-52 min-h-[42px] rounded-lg border border-[#E6EBF1] px-3 text-sm text-[#0A1128] bg-white" aria-label="Select project">
                {youtubeProjects.length === 0 && <option value="">No YouTube project</option>}
                {youtubeProjects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.postingTimes.join(' · ')})</option>)}
              </select>
              <select value={pageId} onChange={(e) => {
                  setPageId(e.target.value);
                  const owner = conns.meta.find((c) => (c.pages || []).some((p) => p.id === e.target.value));
                  setMetaConnectionId(owner?.id || '');
                }} disabled={!meta?.pages?.length} className="sm:w-52 min-h-[42px] rounded-lg border border-[#E6EBF1] px-3 text-sm text-[#0A1128] bg-white disabled:opacity-50" aria-label="Select Facebook Page">
                {!meta?.pages?.length && <option value="">{meta === null ? 'Facebook check…' : 'No Facebook Page connected'}</option>}
                {conns.meta.flatMap((c) => (c.pages || []).map((p) => (
                  <option key={`${c.id}|${p.id}`} value={p.id}>{p.name} — {connectionDisplayName(c)}</option>
                )))}
              </select>
              <select value={effectiveDriveConnectionId} onChange={(e) => setDriveConnectionId(e.target.value)} disabled={!conns.google.length} className="sm:w-56 min-h-[42px] rounded-lg border border-[#E6EBF1] px-3 text-sm text-[#0A1128] bg-white disabled:opacity-50" aria-label="Select Google Drive account">
                {!conns.google.length && <option value="">No Google account connected</option>}
                {conns.google.map((c) => <option key={c.id} value={c.id}>Drive: {connectionDisplayName(c)}</option>)}
              </select>
              <select value={folderId} onChange={(e) => setFolderId(e.target.value)} className="flex-1 min-h-[42px] rounded-lg border border-[#E6EBF1] px-3 text-sm text-[#0A1128] bg-white" aria-label="Select Drive folder">
                <option value="">Select a folder ({folders.length} folders)</option>
                {folders.map((f) => <option key={f.id} value={f.id}>{f.path || f.name}</option>)}
              </select>
              <button type="button" onClick={runScan} disabled={!folderId || scanning} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold min-h-[42px] disabled:opacity-50">
                <RefreshCw className={`w-4 h-4 text-[#16C784] ${scanning ? 'animate-spin' : ''}`} />
                {scanning ? 'Scanning…' : 'Scan folder'}
              </button>
            </div>
            {message && <p className="text-sm text-[#0A1128] bg-[#F5F7FA] border border-[#E6EBF1] rounded-lg px-3 py-2 break-all">{message}</p>}
            {scan && (
              <>
                <p className="text-xs text-[#64748B]">
                  {scan.counts.totalFiles} files · {scan.counts.sets} sets · {scan.counts.complete} complete · {scan.counts.incomplete} incomplete
                  {scan.counts.ambiguous > 0 && ` · ${scan.counts.ambiguous} ambiguous (not guessed)`}
                  {scan.counts.unnumbered > 0 && ` · ${scan.counts.unnumbered} unnumbered`}
                </p>
                <p className="text-[11px] text-[#64748B]">{igReason}. The Facebook button publishes directly from Drive to the selected Page.</p>
                <div className="divide-y divide-[#E6EBF1] border border-[#E6EBF1] rounded-lg max-h-96 overflow-y-auto">
                  {scan.sets.map((set) => (
                    <div key={set.number} className="px-4 py-3 flex flex-wrap items-center gap-2 hover:bg-[#F8FAFC]">
                      <span className="font-mono text-xs font-bold text-[#0A1128] w-10">{String(set.number).padStart(3, '0')}</span>
                      <span className="flex items-center gap-2 text-xs flex-1 min-w-0">
                        <span className={set.video ? 'text-[#0F9D68]' : 'text-slate-300'} title={set.video?.name || 'Video missing'}><Film className="w-4 h-4" /></span>
                        <span className={set.cover ? 'text-[#0F9D68]' : 'text-slate-300'} title={set.cover?.name || 'Cover missing'}><ImageIcon className="w-4 h-4" /></span>
                        <span className={set.caption ? 'text-[#0F9D68]' : 'text-slate-300'} title={set.caption?.name || 'Caption missing'}><FileText className="w-4 h-4" /></span>
                        <span className="truncate text-[#475569]">{set.video?.name || set.cover?.name || set.caption?.name || 'Ambiguous — please check'}</span>
                      </span>
{set.complete
                        ? <span className="text-[11px] font-semibold text-[#0F9D68] bg-[#E8F9F2] px-2 py-0.5 rounded-md inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Ready{!set.caption ? ' · caption optional' : ''}</span>
                        : set.readyToPublish
                          ? <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">Publishable · cover missing</span>
                          : <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">Incomplete</span>}
                      <button type="button" disabled={!set.video || !onScheduleDriveSet || youtubeProjects.length === 0} onClick={() => {
                        const pid = projectId || youtubeProjects[0]?.id;
                        if (!pid || !set.video || !onScheduleDriveSet) return;
                        const title = (set.captionText || '').split('\n')[0].trim() || set.video.name.replace(/\.[^.]+$/, '');
                        onScheduleDriveSet({ projectId: pid, videoNumber: set.number, driveFileId: set.video.id, coverFileId: set.cover?.id, title, caption: set.captionText || '',
                          connectionId: project?.channelBindings?.youtube?.connectionId || effectiveDriveConnectionId || undefined,
                          driveConnectionId: effectiveDriveConnectionId || undefined,
                          channelId: project?.channelBindings?.youtube?.channelId });
                        setMessage(`Set ${String(set.number).padStart(3, '0')} scheduled at the next project slot. See it in the Queue.`);
                      }} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#16C784] text-[#0F9D68] hover:bg-[#E8F9F2] text-[11px] font-semibold disabled:opacity-40">
                        <CalendarClock className="w-3.5 h-3.5" />
                        Schedule
                      </button>
                      <button type="button" disabled={!set.video || publishing !== null} onClick={() => publish(set)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16C784] hover:bg-[#0F9D68] text-white text-[11px] font-semibold disabled:opacity-40">
                        {publishing === `youtube-${set.number}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        YouTube
                      </button>
                      <button type="button" disabled={!set.video || !pageId || publishing !== null} title={pageId ? 'Publish to the Facebook Page now' : 'No Facebook Page connected — connect Meta in Integrations'} onClick={() => publishFacebook(set)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#1466D6] text-white text-[11px] font-semibold disabled:opacity-40">
                        {publishing === `facebook-${set.number}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        Facebook
                      </button>
                      <button type="button" disabled={!set.video || !pageId || !onScheduleDriveSet || youtubeProjects.length === 0} title={pageId ? 'Schedule for Facebook at the next project slot' : 'No Facebook Page connected'} onClick={() => {
                        const pid = projectId || youtubeProjects[0]?.id;
                        if (!pid || !set.video || !onScheduleDriveSet || !pageId) return;
                        const title = (set.captionText || '').split('\n')[0].trim() || set.video.name.replace(/\.[^.]+$/, '');
                        onScheduleDriveSet({ projectId: pid, videoNumber: set.number, driveFileId: set.video.id, coverFileId: set.cover?.id, title, caption: set.captionText || '', platform: 'facebook', pageId,
                          connectionId: metaConnectionId || project?.channelBindings?.facebook?.connectionId || undefined,
                          driveConnectionId: effectiveDriveConnectionId || undefined });
                        setMessage(`Set ${String(set.number).padStart(3, '0')} scheduled for Facebook at the next project slot. See it in the Queue.`);
                      }} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1877F2] text-[#1877F2] hover:bg-blue-50 text-[11px] font-semibold disabled:opacity-40">
                        <CalendarClock className="w-3.5 h-3.5" />
                        FB Schedule
                      </button>
                      <button type="button" disabled={!set.video || !igLinked || publishing !== null} title={igReason} aria-label={igReason}
                        onClick={() => publishInstagram(set)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#F58529] to-[#DD2A7B] text-white text-[11px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed">
                        {publishing === `instagram-${set.number}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        Instagram
                      </button>
                    </div>
                  ))}
                  {scan.sets.length === 0 && <p className="px-4 py-6 text-sm text-[#64748B] flex items-center gap-2"><Folder className="w-4 h-4" /> No numbered sets found in this folder.</p>}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
