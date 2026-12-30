import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  FileText,
  Film,
  FolderSync,
  Image as ImageIcon,
  Play,
  Search,
  X,
} from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { MediaThumbnail, Modal, StatusIndicator } from './UiPrimitives';
import { INBOX_STATUS_META } from '../store/seedData';
import { destinationLabel, projectDestinationSummary } from './projectGuards';
import { ContentTools } from './ContentTools';
import type {
  InboxPackageStatus,
  DraftPost,
  Project,
  QueuedPost,
  SmartInboxPackage,
} from '../types';

const STATUS_OPTIONS: { id: InboxPackageStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All statuses' },
  { id: 'ready', label: 'Ready' },
  { id: 'needs_review', label: 'Needs Review' },
  { id: 'processing', label: 'Processing' },
  { id: 'detected', label: 'Detected' },
  { id: 'approved', label: 'Approved' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'publishing', label: 'Publishing' },
  { id: 'published', label: 'Published' },
  { id: 'rejected', label: 'Rejected' },
];

export function ContentLibraryView({
  packages,
  projects,
  posts,
  drafts = [],
  onOpenAutomation,
  onOpenComposer,
  albums = [], voices = [], onSaveAlbum, onDeleteAlbum, onAddAlbumItem, onDeleteAlbumItem, onSaveVoice, onDeleteVoice,
}: {
  packages: SmartInboxPackage[];
  projects: Project[];
  posts: QueuedPost[];
  drafts?: DraftPost[];
  onOpenAutomation: () => void;
  onOpenComposer: () => void;
  albums?: any[]; voices?: any[]; onSaveAlbum?: any; onDeleteAlbum?: any; onAddAlbumItem?: any; onDeleteAlbumItem?: any; onSaveVoice?: any; onDeleteVoice?: any;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<InboxPackageStatus | 'all'>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [previewPkg, setPreviewPkg] = useState<SmartInboxPackage | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter((pkg) => {
      if (projectFilter !== 'all' && pkg.projectId !== projectFilter) return false;
      if (statusFilter !== 'all' && pkg.status !== statusFilter) return false;
      if (!q) return true;
      return (
        pkg.title.toLowerCase().includes(q) ||
        pkg.projectName.toLowerCase().includes(q) ||
        pkg.assetCode.toLowerCase().includes(q) ||
        pkg.captionPreview.toLowerCase().includes(q)
      );
    });
  }, [packages, search, statusFilter, projectFilter]);

  const getLinkedPosts = (pkg: SmartInboxPackage) =>
    posts.filter((p) => p.packageKey === pkg.packageKey || p.packageId === pkg.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Content Library
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Browse all {packages.length} detected content packages with cover, caption, and platform
            status previews.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenComposer}
          className="px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[42px] self-start sm:self-auto"
        >
          Compose Manual Post
        </button>
      </div>

      {/* Filters Bar */}
      <div className="card-surface p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, #code, project, or caption..."
            aria-label="Search content library"
            className="w-full rounded-lg border border-[#E6EBF1] bg-[#F8FAFC] focus:bg-white pl-9 pr-9 py-2 text-sm text-[#0A1128] min-h-[42px]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear library search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          aria-label="Filter library by project"
          className="rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2 text-sm text-[#0A1128] min-h-[42px] sm:w-52"
        >
          <option value="all">All projects</option>
          {projects.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as InboxPackageStatus | 'all')}
          aria-label="Filter library by status"
          className="rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2 text-sm text-[#0A1128] min-h-[42px] sm:w-52"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="card-surface p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-[#F5F7FA] border border-[#E6EBF1] flex items-center justify-center mx-auto text-[#64748B]">
            <FolderSync className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#0A1128]">
            {packages.length === 0
              ? 'No content packages in this workspace yet'
              : 'No packages match your current filters'}
          </h2>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">
            {packages.length === 0
              ? 'Create a project and run a Drive scan inside Automation to populate your library.'
              : 'Try clearing your search term or switching back to all statuses.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {(search || statusFilter !== 'all' || projectFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                  setProjectFilter('all');
                }}
                className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1128] min-h-[42px]"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAutomation}
              className="px-4 py-2.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold min-h-[42px]"
            >
              Open Automation Inbox
            </button>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((pkg) => {
            const meta = INBOX_STATUS_META[pkg.status];
            const missing = !pkg.hasVideo || !pkg.hasCover || !pkg.hasCaption;
            const linked = getLinkedPosts(pkg);

            return (
              <article
                key={pkg.id}
                className="card-surface card-surface-hover overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/9] bg-[#0A1128] overflow-hidden">
                  <MediaThumbnail
                    src={pkg.thumbnail}
                    alt={pkg.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 left-3 font-mono text-[11px] font-bold bg-[#0A1128]/85 text-white px-2 py-0.5 rounded-md">
                    #{pkg.assetCode}
                  </span>
                  <span
                    className={`absolute top-3 right-3 px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.cls}`}
                  >
                    {meta.label}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#64748B]">{pkg.projectName}
                      {(() => { const pr = projects.find((x) => x.id === pkg.projectId); const sum = pr ? projectDestinationSummary(pr) : ''; return sum ? <span> → {sum}</span> : null; })()}
                    </p>
                    <h2 className="font-display text-base font-bold text-[#0A1128] leading-snug line-clamp-2">
                      {pkg.title}
                    </h2>
                    <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                      {pkg.captionPreview || 'Caption missing — needs review before publishing.'}
                    </p>
                  </div>

                  {/* Asset completeness icons */}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] pt-1">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        pkg.hasVideo ? 'text-[#0F9D68]' : 'text-red-700'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5" />
                      Video
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        pkg.hasCover ? 'text-[#0F9D68]' : 'text-amber-800'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      Cover
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        pkg.hasCaption ? 'text-[#0F9D68]' : 'text-amber-800'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Caption
                    </span>
                    {missing && (
                      <span className="ml-auto inline-flex items-center gap-1 text-amber-800 font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Incomplete
                      </span>
                    )}
                  </div>

                  <div className="mt-auto pt-3 border-t border-[#E6EBF1] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#64748B] tabular-nums">
                      {linked.length > 0
                        ? `${linked.length} queue ${linked.length === 1 ? 'entry' : 'entries'}`
                        : pkg.detectedAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewPkg(pkg)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold transition-colors min-h-[36px]"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#16C784]" />
                      Preview
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {(drafts.length > 0 || posts.length > 0) && (
        <section className="card-surface overflow-hidden" aria-label="Drafts and scheduled posts">
          <div className="px-5 py-4 border-b border-[#E6EBF1]">
            <h2 className="font-display text-base font-bold text-[#101828]">Drafts &amp; scheduled</h2>
            <p className="text-xs text-[#64748B] mt-0.5">Same entries as Queue and Calendar — project → exact destination.</p>
          </div>
          <div className="divide-y divide-[#E6EBF1]">
            {drafts.filter((d) => projectFilter === 'all' || d.projectId === projectFilter).map((d) => (
              <div key={d.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-[#101828] truncate">{d.title || 'Untitled draft'}</p>
                  <p className="text-xs text-[#64748B]">{d.projectName} · {d.platforms.map((pl) => PLATFORM_META[pl].label).join(', ')}</p>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">Draft</span>
              </div>
            ))}
            {[...posts].sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor))
              .filter((post) => projectFilter === 'all' || post.projectId === projectFilter)
              .slice(0, 30).map((post) => (
              <div key={post.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-[#101828] truncate">{post.title}</p>
                  <p className="text-xs text-[#64748B]">{post.projectName} → {destinationLabel(post, projects.find((pr) => pr.id === post.projectId))} · {post.dateKey} {post.timeSlot}</p>
                </div>
                <StatusIndicator status={post.status} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Package Preview Modal */}
      {onSaveAlbum && <ContentTools albums={albums} voices={voices} onSaveAlbum={onSaveAlbum} onDeleteAlbum={onDeleteAlbum} onAddItem={onAddAlbumItem} onDeleteItem={onDeleteAlbumItem} onSaveVoice={onSaveVoice} onDeleteVoice={onDeleteVoice} />}
      <Modal
        open={Boolean(previewPkg)}
        onClose={() => setPreviewPkg(null)}
        title={previewPkg ? `Package #${previewPkg.assetCode} — ${previewPkg.title}` : ''}
        subtitle={previewPkg ? `${previewPkg.projectName} · Detected ${previewPkg.detectedAt}` : ''}
        maxWidth="max-w-2xl"
      >
        {previewPkg && (() => {
          const linked = getLinkedPosts(previewPkg);
          const proj = projects.find((p) => p.id === previewPkg.projectId);
          return (
            <div className="space-y-5">
              {/* Video Placeholder + Cover Side by Side */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#0A1128] text-white p-5 flex flex-col items-center justify-center text-center aspect-video border border-[#1E2E58]">
                  <div className="w-12 h-12 rounded-full bg-[#16C784]/15 border border-[#16C784]/40 flex items-center justify-center mb-3">
                    <Play className="w-5 h-5 text-[#16C784] ml-0.5" />
                  </div>
                  <p className="text-xs font-mono font-semibold text-white break-all">
                    {previewPkg.hasVideo ? previewPkg.videoFile : 'Missing video file'}
                  </p>
                  <p className="text-[11px] text-slate-300 mt-1">
                    {previewPkg.hasVideo
                      ? 'Video placeholder — Drive streaming connects in live sync.'
                      : 'Upload .mp4 inside Smart Inbox Fix action.'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E6EBF1] overflow-hidden flex flex-col">
                  <div className="aspect-video bg-slate-100 overflow-hidden relative">
                    <MediaThumbnail
                      src={previewPkg.thumbnail}
                      alt={`Cover for ${previewPkg.title}`}
                      className="w-full h-full object-cover"
                    />
                    {!previewPkg.hasCover && (
                      <div className="absolute inset-0 bg-[#0A1128]/70 flex items-center justify-center text-amber-300 text-xs font-semibold gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        Missing cover image
                      </div>
                    )}
                  </div>
                  <div className="px-3 py-2 bg-[#F8FAFC] text-[11px] font-mono text-[#475569] flex items-center justify-between">
                    <span>{previewPkg.hasCover ? previewPkg.coverFile : 'Covers/missing.jpg'}</span>
                    <span className="font-sans font-semibold text-[#0A1128]">Cover</span>
                  </div>
                </div>
              </div>

              {/* Caption Box */}
              <div className="rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#0A1128] inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#0F9D68]" />
                    Caption ({previewPkg.hasCaption ? previewPkg.captionFile : 'Missing'})
                  </span>
                  <span className="text-[#64748B] tabular-nums">
                    {previewPkg.captionPreview.length} chars
                  </span>
                </div>
                <p className="text-sm text-[#334155] leading-relaxed">
                  {previewPkg.captionPreview || 'No caption text attached yet. Use Fix Missing inside Smart Content Inbox.'}
                </p>
              </div>

              {/* Platform Statuses */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-[#0A1128] uppercase tracking-wider">
                  Platform Statuses
                </h3>
                {linked.length > 0 ? (
                  <div className="divide-y divide-[#E6EBF1] rounded-xl border border-[#E6EBF1] overflow-hidden">
                    {linked.map((post) => (
                      <div
                        key={post.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 bg-white"
                      >
                        <div className="flex items-center gap-2.5 text-sm font-medium text-[#0A1128]">
                          <PlatformIcon
                            platform={post.platform}
                            className={`w-4 h-4 ${PLATFORM_META[post.platform].iconColor}`}
                          />
                          <span>{PLATFORM_META[post.platform].label} · {destinationLabel(post, proj)}</span>
                          <span className="text-xs font-mono text-[#64748B] tabular-nums">
                            {post.dateKey} · {post.timeSlot}
                          </span>
                        </div>
                        <StatusIndicator status={post.status} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E6EBF1] bg-white px-4 py-3 text-xs text-[#64748B] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Not queued yet. Target channels:{' '}
                      <strong className="text-[#0A1128]">
                        {(proj?.platforms || []).map((pl) => PLATFORM_META[pl].label).join(', ') || 'None'}
                      </strong>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold ${
                        INBOX_STATUS_META[previewPkg.status].cls
                      }`}
                    >
                      {INBOX_STATUS_META[previewPkg.status].label}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPreviewPkg(null)}
                  className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[42px]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewPkg(null);
                    onOpenAutomation();
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold min-h-[42px]"
                >
                  Open in Smart Inbox
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
