import React, { useState } from 'react';
import { CheckCircle2, FolderSync, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { MediaThumbnail, StatusIndicator } from './UiPrimitives';
import type { IntegrationItem, Platform, Project, QueuedPost } from '../types';
import { destinationLabel } from './projectGuards';

type QueueTab = 'all' | 'scheduled' | 'publishing' | 'failed' | 'published';

export function QueueView({
  posts,
  projects,
  integrations,
  onMarkPublished,
  onRetry,
  onDelete,
  onOpenComposer,
  onOpenAutomation,
}: {
  posts: QueuedPost[];
  projects: Project[];
  integrations: IntegrationItem[];
  onMarkPublished: (id: string) => void;
  onRetry: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenComposer: () => void;
  onOpenAutomation: () => void;
}) {
  const [tab, setTab] = useState<QueueTab>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<Platform | 'all'>('all');
  const [search, setSearch] = useState('');

  const counts = {
    all: posts.length,
    scheduled: posts.filter((p) => p.status === 'scheduled').length,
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

      {/* Status Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {([
          { id: 'all', label: 'All' },
          { id: 'scheduled', label: 'Scheduled' },
          { id: 'publishing', label: 'Publishing' },
          { id: 'failed', label: 'Failed' },
          { id: 'published', label: 'Published' },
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
    </div>
  );
}
