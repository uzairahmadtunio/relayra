import React, { useState } from 'react';
import { CheckCircle2, Clock3, FolderSync, Pause, Pencil, Play, Plus, RotateCcw, Search, SkipForward, Trash2 } from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { MediaThumbnail, StatusIndicator } from './UiPrimitives';
import type { IntegrationItem, Platform, Project, QueuedPost } from '../types';
import { destinationLabel } from './projectGuards';

type QueueTab = 'all' | 'scheduled' | 'paused' | 'publishing' | 'failed' | 'published' | 'skipped';

export function QueueView({
  posts,
  projects,
  integrations,
  onMarkPublished,
  onRetry,
  onDelete,
  onUpdatePost,
  onSetPostStatus,
  onOpenComposer,
  onOpenAutomation,
}: {
  posts: QueuedPost[];
  projects: Project[];
  integrations: IntegrationItem[];
  onMarkPublished: (id: string) => void;
  onRetry: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdatePost?: (id: string, updates: { title?: string; caption?: string; dateKey?: string; timeSlot?: string }) => boolean;
  onSetPostStatus?: (id: string, status: 'paused' | 'skipped' | 'scheduled') => void;
  onOpenComposer: () => void;
  onOpenAutomation: () => void;
}) {
  const [tab, setTab] = useState<QueueTab>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<Platform | 'all'>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<QueuedPost | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editError, setEditError] = useState('');
  const openEdit = (post: QueuedPost) => {
    setEditing(post); setEditTitle(post.title); setEditCaption(post.caption || '');
    setEditDate(post.dateKey); setEditTime(post.timeSlot); setEditError('');
  };
  const saveEdit = () => {
    if (!editing || !onUpdatePost) return;
    if (!editTitle.trim()) { setEditError('Title is required.'); return; }
    const dt = new Date(`${editDate}T${editTime}`);
    if (!editDate || !editTime || Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
      setEditError('Choose a future date and time.'); return;
    }
    if (onUpdatePost(editing.id, { title: editTitle, caption: editCaption, dateKey: editDate, timeSlot: editTime })) setEditing(null);
    else setEditError('This entry can no longer be edited.');
  };

  const counts = {
    all: posts.length,
    scheduled: posts.filter((p) => p.status === 'scheduled').length,
    paused: posts.filter((p) => p.status === 'paused').length,
    skipped: posts.filter((p) => p.status === 'skipped').length,
    publishing: posts.filter((p) => p.status === 'publishing').length,
    failed: posts.filter((p) => p.status === 'failed').length,
    published: posts.filter((p) => p.status === 'published').length,
  };

  const filtered = [...posts].sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor)).filter((p) => {
    const matchesTab = tab === 'all' || p.status === tab;
    const matchesProject = projectFilter === 'all' || p.projectId === projectFilter;
    const matchesPlatform = platformFilter === 'all' || p.platform === platformFilter;
    const q = search.toLowerCase();
    const matchesQuery =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.projectName.toLowerCase().includes(q) ||
      p.platform.toLowerCase().includes(q) ||
      p.assetCode.toLowerCase().includes(q);
    return matchesTab && matchesProject && matchesPlatform && matchesQuery;
  });

  const isPlatformConnected = (platform: Platform) => {
    const integ = integrations.find((i) => i.id === platform);
    return integ ? integ.connected : false;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Publishing Queue
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Filter by status, project, or platform. Mark connected entries published or retry failed
            jobs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAutomation}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-[#0A1128] text-xs font-semibold min-h-[42px]"
          >
            <FolderSync className="w-3.5 h-3.5" />
            Smart Inbox
          </button>
          <button
            type="button"
            onClick={onOpenComposer}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[42px]"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Manual Post
          </button>
        </div>
      </div>

      <p className="flex items-start gap-2 text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
        <Clock3 className="w-4 h-4 shrink-0 mt-0.5" />
        <span><strong>Timing note:</strong> with RELAYRA open, due posts publish at their exact minute. If the browser is closed, the free-plan server check runs once a day (08:00 PKT), so a post can publish later than its scheduled time — never earlier, and paused/skipped entries never publish.</span>
      </p>

      {/* Status Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {([
          { id: 'all', label: 'All' },
          { id: 'scheduled', label: 'Scheduled' },
          { id: 'paused', label: 'Paused' },
          { id: 'publishing', label: 'Publishing' },
          { id: 'failed', label: 'Failed' },
          { id: 'published', label: 'Published' },
          { id: 'skipped', label: 'Skipped' },
        ] as { id: QueueTab; label: string }[]).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors tabular-nums min-h-[36px] whitespace-nowrap ${
              tab === item.id
                ? 'bg-white text-[#0A1128] shadow-xs'
                : 'text-[#64748B] hover:text-[#0A1128]'
            }`}
          >
            {item.label} ({counts[item.id]})
          </button>
        ))}
      </div>

      {/* Project, Platform & Search Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title or set #..."
            className="w-full rounded-lg border border-[#E6EBF1] bg-white pl-10 pr-4 py-2 text-sm min-h-[42px]"
          />
        </div>
        <select
          value={projectFilter}
          aria-label="Filter queue by project"
          onChange={(e) => setProjectFilter(e.target.value)}
          className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2 text-sm text-[#0A1128] min-h-[42px]"
        >
          <option value="all">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={platformFilter}
          aria-label="Filter queue by platform"
          onChange={(e) => setPlatformFilter(e.target.value as Platform | 'all')}
          className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2 text-sm text-[#0A1128] min-h-[42px]"
        >
          <option value="all">All platforms</option>
          <option value="youtube">YouTube</option>
          <option value="instagram">Instagram</option>
          <option value="facebook">Facebook</option>
          <option value="tiktok">TikTok</option>
        </select>
      </div>

      {/* Table */}
      <div className="card-surface overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="font-display text-base font-bold text-[#0A1128]">
              No matching queue entries
            </p>
            <p className="text-xs text-[#64748B]">
              Reset filters, approve an inbox package, or compose a new post.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setTab('all');
                  setProjectFilter('all');
                  setPlatformFilter('all');
                  setSearch('');
                }}
                className="px-4 py-2 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1128] min-h-[40px]"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={onOpenComposer}
                className="px-4 py-2 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold min-h-[40px]"
              >
                Compose Post
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E6EBF1] text-xs font-semibold text-[#64748B] text-left">
                  <th className="px-6 py-3">Post & Source</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Scheduled</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EBF1]">
                {filtered.slice(0, 60).map((post) => {
                  const pl = post.platform;
                  const connected = isPlatformConnected(pl);
                  return (
                    <tr key={post.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3.5 min-w-[240px]">
                          <MediaThumbnail src={post.thumbnail} alt={post.title} />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0A1128] truncate max-w-md">
                              {post.title}
                            </p>
                            <p className="text-xs text-[#64748B] mt-0.5">
                              <span className="font-semibold text-[#334155]">{post.projectName}</span>
                              <span aria-hidden="true"> → </span>
                              <span>{destinationLabel(post, projects.find((pr) => pr.id === post.projectId))}</span>
                              <span aria-hidden="true"> · </span>
                              <span>
                                {post.source === 'inbox-approved'
                                  ? 'Approved from Inbox'
                                  : post.source === 'manual'
                                  ? 'Manual Composer'
                                  : 'Drive Auto-slot'}
                              </span>
                            </p>
                            {post.errorMessage && (
                              <p className="text-xs text-red-600 mt-0.5">{post.errorMessage}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${PLATFORM_META[pl].chipClass}`}
                        >
                          <PlatformIcon platform={pl} className="w-3.5 h-3.5" />
                          {PLATFORM_META[pl].label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="text-xs font-mono font-semibold text-[#0A1128] tabular-nums">
                          {post.dateKey}
                        </p>
                        <p className="text-xs font-mono text-[#64748B] tabular-nums">
                          {post.timeSlot}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusIndicator status={post.status} />
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {(post.status === 'scheduled' || post.status === 'publishing') && (
                            <button
                              type="button"
                              onClick={() => onMarkPublished(post.id)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[34px] border transition-colors ${
                                connected
                                  ? 'bg-[#E8F9F2] hover:bg-[#d5f4e6] text-[#0F9D68] border-[#16C784]/40'
                                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {connected ? 'Mark Published' : 'Publish (setup pending)'}
                            </button>
                          )}
                          {post.status === 'failed' && (
                            <button
                              type="button"
                              onClick={() => onRetry(post.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold min-h-[34px]"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-[#16C784]" />
                              Retry
                            </button>
                          )}
                          {(post.status === 'scheduled' || post.status === 'paused' || post.status === 'failed') && (
                            <button type="button" onClick={() => openEdit(post)} aria-label={`Edit ${post.title}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1128] min-h-[34px]">
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                          )}
                          {post.status === 'scheduled' && onSetPostStatus && (
                            <button type="button" onClick={() => onSetPostStatus(post.id, 'paused')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800 min-h-[34px]">
                              <Pause className="w-3.5 h-3.5" /> Pause
                            </button>
                          )}
                          {(post.status === 'paused' || post.status === 'skipped') && onSetPostStatus && (
                            <button type="button" onClick={() => onSetPostStatus(post.id, 'scheduled')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#16C784]/40 bg-[#E8F9F2] hover:bg-[#d5f4e6] text-xs font-semibold text-[#0F9D68] min-h-[34px]">
                              <Play className="w-3.5 h-3.5" /> Resume
                            </button>
                          )}
                          {(post.status === 'scheduled' || post.status === 'paused') && onSetPostStatus && (
                            <button type="button" onClick={() => { if (window.confirm(`Skip "${post.title}"? It will not publish. You can resume it later from the Skipped tab.`)) onSetPostStatus(post.id, 'skipped'); }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#475569] min-h-[34px]">
                              <SkipForward className="w-3.5 h-3.5" /> Skip
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDelete(post.id)}
                            aria-label={`Remove ${post.title} on ${PLATFORM_META[pl].label}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors min-h-[34px] min-w-[34px] inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="Edit queue entry">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3 max-h-[92dvh] overflow-y-auto">
            <h2 className="font-display text-lg font-bold text-[#0A1128]">Edit queue entry</h2>
            <p className="text-xs text-[#64748B]">{editing.projectName} → {PLATFORM_META[editing.platform].label}. Calendar and Library update from this same entry.</p>
            <label className="block text-xs font-semibold text-[#334155]">Title
              <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6EBF1] px-3 py-2 text-sm min-h-[42px]" />
            </label>
            <label className="block text-xs font-semibold text-[#334155]">Caption
              <textarea value={editCaption} onChange={(e) => setEditCaption(e.target.value)} rows={4} className="mt-1 w-full rounded-lg border border-[#E6EBF1] px-3 py-2 text-sm" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[#334155]">Date
                <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6EBF1] px-3 py-2 text-sm min-h-[42px]" />
              </label>
              <label className="block text-xs font-semibold text-[#334155]">Time
                <input type="time" value={editTime} onChange={(e) => setEditTime(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6EBF1] px-3 py-2 text-sm min-h-[42px]" />
              </label>
            </div>
            {editError && <p className="text-xs text-red-600">{editError}</p>}
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-xs font-semibold min-h-[42px]">Cancel</button>
              <button type="button" onClick={saveEdit} className="px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold min-h-[42px]">Save changes</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
