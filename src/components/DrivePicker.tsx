import React, { useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, FileText, Film, Folder, Image as ImageIcon, Loader2, RefreshCw, Upload } from 'lucide-react';
import type { Project } from '../types';

type DriveFolder = { id: string; name: string };
type ScanSet = {
  number: number;
  video: { id: string; name: string } | null;
  cover: { id: string; name: string } | null;
  caption: { id: string; name: string } | null;
  captionText: string | null;
  ambiguous?: Record<string, { id: string; name: string }[]>;
  complete: boolean;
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
  }) => void;
}) {
  const youtubeProjects = projects.filter((p) => p.platforms.includes('youtube'));
  const [projectId, setProjectId] = useState('');
  const [state, setState] = useState<'loading' | 'not-connected' | 'ready' | 'error'>('loading');
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [folderId, setFolderId] = useState('');
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [publishing, setPublishing] = useState<number | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch('/api/drive/folders')
      .then(async (r) => {
        if (r.status === 401) { setState('not-connected'); return; }
        if (!r.ok) throw new Error('folders fail');
        const data = await r.json();
        setFolders(data.folders || []);
        setState('ready');
      })
      .catch(() => setState('error'));
  }, []);

  const runScan = async () => {
    if (!folderId) return;
    setScanning(true); setMessage(''); setScan(null);
    try {
      const r = await fetch(`/api/drive/scan?folderId=${encodeURIComponent(folderId)}`);
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.message || 'Scan fail ho gaya.');
      setScan(data);
    } catch (e: any) {
      setMessage(e.message || 'Scan fail ho gaya.');
    } finally { setScanning(false); }
  };

  const publish = async (set: ScanSet) => {
    if (!set.video) return;
    const title = (set.captionText || '').split('\n')[0].trim() || set.video.name.replace(/\.[^.]+$/, '');
    if (!window.confirm(`"${title}" YouTube par Unlisted publish karein?`)) return;
    setPublishing(set.number); setMessage('');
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
        }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.message || 'Publish fail ho gaya.');
      setMessage(`Publish ho gaya: ${data.url}${data.thumbnailSet ? ' (thumbnail lag gaya)' : ''}`);
    } catch (e: any) {
      setMessage(e.message || 'Publish fail ho gaya.');
    } finally { setPublishing(null); }
  };

  return (
    <div className="card-surface overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E6EBF1]">
        <h2 className="font-display text-base font-bold text-[#0A1128]">Asal Drive Folder</h2>
        <p className="text-xs text-[#64748B] mt-0.5">Connected Google Drive se folder chunein, numbered sets (001.mp4 · 001.jpg · 001.txt) asal data se scan hongay.</p>
      </div>
      <div className="px-6 py-5 space-y-4">
        {state === 'loading' && <p className="text-sm text-[#64748B] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Drive folders load ho rahe hain…</p>}
        {state === 'not-connected' && (
          <p className="text-sm text-[#475569]">Google account abhi connect nahi hai. <a href="/api/auth/google/start" className="font-semibold text-[#0F9D68] underline">Connect karein</a> phir asal folders yahan ayenge.</p>
        )}
        {state === 'error' && <p className="text-sm text-red-600 flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Drive folders load nahi hue. Page refresh kar ke dobara dekhein.</p>}
        {state === 'ready' && (
          <>
            <div className="flex flex-col sm:flex-row gap-3">
              <select value={projectId || youtubeProjects[0]?.id || ''} onChange={(e) => setProjectId(e.target.value)} className="sm:w-52 min-h-[42px] rounded-lg border border-[#E6EBF1] px-3 text-sm text-[#0A1128] bg-white" aria-label="Project chunein">
                {youtubeProjects.length === 0 && <option value="">YouTube project nahi hai</option>}
                {youtubeProjects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.postingTimes.join(' · ')})</option>)}
              </select>
              <select value={folderId} onChange={(e) => setFolderId(e.target.value)} className="flex-1 min-h-[42px] rounded-lg border border-[#E6EBF1] px-3 text-sm text-[#0A1128] bg-white" aria-label="Drive folder chunein">
                <option value="">Folder chunein ({folders.length} folders)</option>
                {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <button type="button" onClick={runScan} disabled={!folderId || scanning} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold min-h-[42px] disabled:opacity-50">
                <RefreshCw className={`w-4 h-4 text-[#16C784] ${scanning ? 'animate-spin' : ''}`} />
                {scanning ? 'Scan ho raha hai…' : 'Scan karein'}
              </button>
            </div>
            {message && <p className="text-sm text-[#0A1128] bg-[#F5F7FA] border border-[#E6EBF1] rounded-lg px-3 py-2 break-all">{message}</p>}
            {scan && (
              <>
                <p className="text-xs text-[#64748B]">
                  {scan.counts.totalFiles} files · {scan.counts.sets} sets · {scan.counts.complete} complete · {scan.counts.incomplete} incomplete
                  {scan.counts.ambiguous > 0 && ` · ${scan.counts.ambiguous} ambiguous (guess nahi kiya)`}
                  {scan.counts.unnumbered > 0 && ` · ${scan.counts.unnumbered} bina number`}
                </p>
                <div className="divide-y divide-[#E6EBF1] border border-[#E6EBF1] rounded-lg max-h-96 overflow-y-auto">
                  {scan.sets.map((set) => (
                    <div key={set.number} className="px-4 py-3 flex items-center gap-3 hover:bg-[#F8FAFC]">
                      <span className="font-mono text-xs font-bold text-[#0A1128] w-10">{String(set.number).padStart(3, '0')}</span>
                      <span className="flex items-center gap-2 text-xs flex-1 min-w-0">
                        <span className={set.video ? 'text-[#0F9D68]' : 'text-slate-300'} title={set.video?.name || 'Video missing'}><Film className="w-4 h-4" /></span>
                        <span className={set.cover ? 'text-[#0F9D68]' : 'text-slate-300'} title={set.cover?.name || 'Cover missing'}><ImageIcon className="w-4 h-4" /></span>
                        <span className={set.caption ? 'text-[#0F9D68]' : 'text-slate-300'} title={set.caption?.name || 'Caption missing'}><FileText className="w-4 h-4" /></span>
                        <span className="truncate text-[#475569]">{set.video?.name || set.cover?.name || set.caption?.name || 'Ambiguous — check karein'}</span>
                      </span>
                      {set.complete
                        ? <span className="text-[11px] font-semibold text-[#0F9D68] bg-[#E8F9F2] px-2 py-0.5 rounded-md inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Ready</span>
                        : <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">Incomplete</span>}
                      <button type="button" disabled={!set.video || !onScheduleDriveSet || youtubeProjects.length === 0} onClick={() => {
                        const pid = projectId || youtubeProjects[0]?.id;
                        if (!pid || !set.video || !onScheduleDriveSet) return;
                        const title = (set.captionText || '').split('\n')[0].trim() || set.video.name.replace(/\.[^.]+$/, '');
                        onScheduleDriveSet({ projectId: pid, videoNumber: set.number, driveFileId: set.video.id, coverFileId: set.cover?.id, title, caption: set.captionText || '' });
                        setMessage(`Set ${String(set.number).padStart(3, '0')} aglay project slot par schedule ho gaya. Queue mein dekhein.`);
                      }} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#16C784] text-[#0F9D68] hover:bg-[#E8F9F2] text-[11px] font-semibold disabled:opacity-40">
                        <CalendarClock className="w-3.5 h-3.5" />
                        Schedule
                      </button>
                      <button type="button" disabled={!set.video || publishing !== null} onClick={() => publish(set)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16C784] hover:bg-[#0F9D68] text-white text-[11px] font-semibold disabled:opacity-40">
                        {publishing === set.number ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        YouTube
                      </button>
                    </div>
                  ))}
                  {scan.sets.length === 0 && <p className="px-4 py-6 text-sm text-[#64748B] flex items-center gap-2"><Folder className="w-4 h-4" /> Is folder mein numbered sets nahi mile.</p>}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
