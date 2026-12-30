import React from 'react';
import {
  ArrowRight,
  CalendarPlus,
  FolderSync,
  PenSquare,
  Plus,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { MediaThumbnail, StatusIndicator } from './UiPrimitives';
import { formatDateKey } from '../store/seedData';
import type {
  ActivityEvent,
  AppView,
  Project,
  QueuedPost,
  SmartInboxPackage,
  UserProfile,
} from '../types';
import { destinationLabel } from './projectGuards';

export function DashboardView({
  user,
  projects,
  posts,
  inbox,
  activities,
  onNavigate,
  onOpenNewProject,
}: {
  user: UserProfile;
  projects: Project[];
  posts: QueuedPost[];
  inbox: SmartInboxPackage[];
  activities: ActivityEvent[];
  onNavigate: (view: AppView) => void;
  onOpenNewProject: () => void;
}) {
  const firstName = user.name.split(' ')[0] || 'there';
  const todayKey = formatDateKey(new Date());

  // Derive EVERY stat directly from real live state
  const scheduledTodayCount = posts.filter(
    (p) =>
      p.dateKey === todayKey &&
      (p.status === 'scheduled' || p.status === 'publishing')
  ).length;
  const activeProjects = projects.filter((p) => p.active).length;
  const totalSetsRemaining = projects.reduce(
    (sum, p) => sum + Math.max(0, p.totalSets - p.publishedSets),
    0
  );
  const needsReviewCount = inbox.filter(
    (i) =>
      !i.hasVideo ||
      !i.hasCover ||
      !i.hasCaption ||
      i.status === 'needs_review' ||
      i.status === 'ready' ||
      i.status === 'detected'
  ).length;
  const missingAssetCount = inbox.filter(
    (i) => !i.hasVideo || !i.hasCover || !i.hasCaption
  ).length;
  const totalScheduledQueue = posts.filter(
    (p) => p.status === 'scheduled' || p.status === 'publishing'
  ).length;
  const failedCount = posts.filter((p) => p.status === 'failed').length;
  const publishedCount = posts.filter((p) => p.status === 'published').length;

  // Publishing overview derived from the real queue (no sample series).
  const overviewData = (() => {
    const byDay = new Map<string, { day: string; scheduled: number; published: number }>();
    for (const post of posts) {
      const row = byDay.get(post.dateKey) || { day: post.dateKey.slice(5), scheduled: 0, published: 0 };
      if (post.status === 'published') row.published += 1;
      else if (post.status === 'scheduled' || post.status === 'publishing') row.scheduled += 1;
      byDay.set(post.dateKey, row);
    }
    const rows = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, r]) => r);
    return rows.length ? rows.slice(0, 14) : [{ day: 'No data', scheduled: 0, published: 0 }];
  })();

  const upcomingPosts = posts
    .filter((p) => p.status === 'scheduled' || p.status === 'publishing')
    .slice(0, 5);

  const stats = [
    {
      label: 'Scheduled Today',
      value: scheduledTodayCount.toLocaleString(),
      meta: `${totalScheduledQueue} total in 14d queue`,
      highlight: true,
      note: `${publishedCount} published from queue`,
    },
    {
      label: 'Active Projects',
      value: `${activeProjects} / ${projects.length}`,
      meta: `${projects.length - activeProjects} paused`,
      highlight: true,
      note: 'connected Drive streams',
    },
    {
      label: 'Stock Remaining',
      value: totalSetsRemaining.toLocaleString(),
      meta: `${projects.length} folders`,
      highlight: true,
      note: 'unpublished content sets',
    },
    {
      label: 'Needs Review',
      value: String(needsReviewCount),
      meta: missingAssetCount > 0 ? `${missingAssetCount} missing asset` : 'Complete sets',
      highlight: needsReviewCount === 0,
      note: failedCount > 0 ? `${failedCount} failed queue job(s)` : 'Inbox packages awaiting action',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Welcome back, {firstName}!
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Live status across {projects.length} projects and {posts.length} queued platform
            entries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('queue')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-[#0A1128] text-xs font-semibold transition-colors min-h-[40px]"
          >
            View Queue
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenNewProject}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold transition-colors min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5 text-[#16C784]" />
            New Project
          </button>
        </div>
      </div>

      {/* 4 Real State Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card-surface p-5">
            <p className="text-xs font-medium text-[#64748B]">{stat.label}</p>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <p className="font-display text-3xl font-bold text-[#0A1128] tabular-nums tracking-tight">
                {stat.value}
              </p>
              <span
                className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                  stat.highlight ? 'text-[#0F9D68]' : 'text-amber-700'
                }`}
              >
                {stat.meta}
              </span>
            </div>
            <p className="mt-2 text-xs text-[#64748B]">{stat.note}</p>
          </div>
        ))}
      </div>

      {/* Publishing Overview Chart + Quick Actions */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 card-surface p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0A1128]">
                Publishing Overview
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Scheduled slots vs. completed releases across all channels
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#16C784] rounded-full" />
                Published
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#0A1128] rounded-full" />
                Scheduled
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={overviewData}
                margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="relayraEmerald" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16C784" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#16C784" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EBF1" vertical={false} />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1128',
                    border: '1px solid #1E2E58',
                    borderRadius: '10px',
                    color: '#FFFFFF',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="scheduled"
                  name="Scheduled"
                  stroke="#0A1128"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  fill="transparent"
                />
                <Area
                  type="monotone"
                  dataKey="published"
                  name="Published"
                  stroke="#16C784"
                  strokeWidth={2.5}
                  fill="url(#relayraEmerald)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 card-surface p-6 flex flex-col">
          <h2 className="font-display text-lg font-bold text-[#0A1128]">Quick Actions</h2>
          <p className="text-xs text-[#64748B] mt-0.5 mb-5">
            Jump straight into common daily workflows
          </p>

          <div className="space-y-2.5 flex-1">
            {[
              {
                label: 'Compose manual post',
                sub: 'Upload media, validate, save draft or schedule',
                icon: PenSquare,
                onClick: () => onNavigate('composer'),
              },
              {
                label: 'Review Smart Content Inbox',
                sub: `${needsReviewCount} package(s) awaiting review`,
                icon: FolderSync,
                onClick: () => onNavigate('automation'),
              },
              {
                label: 'Create new project',
                sub: 'Link a Google Drive folder & posting slots',
                icon: Plus,
                onClick: onOpenNewProject,
              },
              {
                label: 'Open release calendar',
                sub: `${scheduledTodayCount} entries queued for today`,
                icon: CalendarPlus,
                onClick: () => onNavigate('calendar'),
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.onClick}
                  className="w-full flex items-center gap-3.5 p-3 rounded-xl border border-[#E6EBF1] hover:border-[#16C784] hover:bg-[#F5F7FA] transition-colors text-left min-h-[56px]"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#0A1128] text-[#16C784] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#0A1128] truncate">{action.label}</p>
                    <p className="text-xs text-[#64748B] truncate">{action.sub}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Upcoming Posts + Recent Activity */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 card-surface overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6EBF1] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0A1128]">Upcoming Posts</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Next 5 platform entries in queue</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('queue')}
              className="text-xs font-semibold text-[#0A1128] hover:text-[#16C784] whitespace-nowrap"
            >
              Open full queue
            </button>
          </div>
          {upcomingPosts.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[#0A1128]">No upcoming posts scheduled</p>
              <p className="text-xs text-[#64748B]">
                Resume a project or approve an inbox package to populate your queue.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('automation')}
                className="px-4 py-2 rounded-lg bg-[#16C784] text-[#0A1128] text-xs font-semibold min-h-[38px]"
              >
                Open Smart Inbox
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E6EBF1]">
              {upcomingPosts.map((post) => (
                <div
                  key={post.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <MediaThumbnail src={post.thumbnail} alt={post.title} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0A1128] truncate">{post.title}</p>
                      <div className="flex items-center gap-2 text-xs text-[#64748B] mt-0.5">
                        <span className="truncate">{post.projectName} → {destinationLabel(post, projects.find((pr) => pr.id === post.projectId))}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <PlatformIcon
                            platform={post.platform}
                            className={`w-3.5 h-3.5 ${PLATFORM_META[post.platform].iconColor}`}
                          />
                          {PLATFORM_META[post.platform].label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="hidden sm:inline text-xs font-mono text-[#64748B] tabular-nums">
                      {post.dateKey.slice(5)} · {post.timeSlot}
                    </span>
                    <StatusIndicator status={post.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 card-surface overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6EBF1] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0A1128]">Recent Activity</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Live actions logged from workspace</p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#16C784]" />
          </div>
          {activities.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#64748B]">No recent actions logged yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E6EBF1]">
              {activities.slice(0, 7).map((ev) => (
                <div key={ev.id} className="px-6 py-3.5 flex items-start justify-between gap-4">
                  <p className="text-sm text-[#334155] leading-snug">
                    <span className="font-semibold text-[#0A1128]">{ev.actor}</span> {ev.action}{' '}
                    <span className="font-medium text-[#0A1128]">{ev.target}</span>
                  </p>
                  <span className="text-xs text-[#64748B] whitespace-nowrap shrink-0 tabular-nums">
                    {ev.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
