import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import type { ActivityEvent, Platform, QueuedPost } from '../types';

type MetricKey = 'queued' | 'success' | 'views' | 'engagement';
const PLATFORMS: Platform[] = ['youtube', 'instagram', 'tiktok', 'facebook'];

export function AnalyticsView({
  posts,
  activities,
}: {
  posts: QueuedPost[];
  activities: ActivityEvent[];
}) {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [metric, setMetric] = useState<MetricKey>('queued');

  // Real queue volume per platform derived from live state
  const platformBars = useMemo(() => {
    const total = Math.max(1, posts.length);
    return PLATFORMS.map((pl) => {
      const count = posts.filter((p) => p.platform === pl).length;
      const failed = posts.filter((p) => p.platform === pl && p.status === 'failed').length;
      return {
        platform: pl,
        label: PLATFORM_META[pl].label,
        count,
        share: Math.round((count / total) * 100),
        failed,
      };
    }).sort((a, b) => b.count - a.count);
  }, [posts]);

  // Real 7-bucket scheduled timeline from queue state
  const realQueueSeries = useMemo(() => {
    const countsByDate = new Map<string, number>();
    posts.forEach((p) => {
      countsByDate.set(p.dateKey, (countsByDate.get(p.dateKey) ?? 0) + 1);
    });
    const sorted = Array.from(countsByDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, range === '7d' ? 7 : 10);

    if (sorted.length === 0) {
      return [{ date: 'No data', queued: 0, success: null, views: null, engagement: null }];
    }

    return sorted.map(([dateKey, count]) => {
      const day = posts.filter((p) => p.dateKey === dateKey);
      const published = day.filter((p) => p.status === 'published').length;
      const failed = day.filter((p) => p.status === 'failed').length;
      const attempts = published + failed;
      return {
        date: dateKey.slice(5),
        queued: count,
        // No attempts / no insights API = null (shown as —), never a fake 0.
        success: attempts > 0 ? Math.round((published / attempts) * 1000) / 10 : null,
        views: null,
        engagement: null,
      };
    });
  }, [posts, range]);

  const cards: {
    key: MetricKey;
    label: string;
    value: string;
    tag: string;
    isSample: boolean;
    note: string;
  }[] = [
    {
      key: 'queued',
      label: 'Queued Platform Entries',
      value: posts.length.toLocaleString(),
      tag: 'Live',
      isSample: false,
      note: `${activities.length} logged workspace actions`,
    },
    {
      key: 'success',
      label: 'Publish Success',
      value: (() => {
        const published = posts.filter((p) => p.status === 'published').length;
        const failed = posts.filter((p) => p.status === 'failed').length;
        const attempts = published + failed;
        return attempts > 0 ? `${Math.round((published / attempts) * 1000) / 10}%` : '—';
      })(),
      tag: 'Live',
      isSample: false,
      note: (() => {
        const published = posts.filter((p) => p.status === 'published').length;
        const failed = posts.filter((p) => p.status === 'failed').length;
        return published + failed > 0
          ? `${published} of ${published + failed} publish attempts`
          : 'No publish attempts yet — not 0%';
      })(),
    },
    {
      key: 'views',
      label: 'Views',
      value: '—',
      tag: 'Not connected',
      isSample: true,
      note: 'Connect platform insights APIs for live views',
    },
    {
      key: 'engagement',
      label: 'Engagement',
      value: '—',
      tag: 'Not connected',
      isSample: true,
      note: 'Connect platform insights APIs for likes, saves & shares',
    },
  ];

  const metricLabel =
    metric === 'queued'
      ? 'Queued Entries'
      : metric === 'success'
      ? 'Publish Success %'
      : metric === 'views'
      ? 'Views'
      : 'Engagement';

  const isSampleMetric = metric === 'views' || metric === 'engagement';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Analytics
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Queue volume is live from your workspace; audience views and engagement are clearly
            shown as “—” (not zero) until platform insights APIs are connected — zero would be a fake measurement.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start shrink-0">
          {([
            { id: '7d', label: '7 Days' },
            { id: '30d', label: '30 Days' },
            { id: '90d', label: '90 Days' },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors min-h-[34px] ${
                range === item.id
                  ? 'bg-white text-[#0A1128] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0A1128]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card) => {
          const active = metric === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setMetric(card.key)}
              className={`card-surface p-6 text-left transition-all ${
                active ? 'ring-2 ring-[#16C784] border-[#16C784]' : 'hover:border-slate-300'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#64748B] break-words min-w-0">{card.label}</p>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                    card.isSample
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/35'
                  }`}
                >
                  {card.tag}
                </span>
              </div>
              <p className="mt-3 font-display text-3xl font-bold text-[#0A1128] tabular-nums tracking-tight">
                {card.value}
              </p>
              <p className="mt-2 text-xs text-[#64748B] break-words leading-relaxed">{card.note}</p>
            </button>
          );
        })}
      </div>

      {/* Line Chart + Live Platform Bars */}
      <div className="grid lg:grid-cols-12 gap-4 sm:gap-6 items-stretch min-w-0">
        <div className="lg:col-span-8 card-surface p-4 sm:p-6 flex flex-col min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0A1128]">{metricLabel} Trend</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {isSampleMetric
                  ? 'No insights data yet — connect YouTube, Instagram, and TikTok insights for real reach.'
                  : 'Derived directly from your live publishing queue by scheduled date.'}
              </p>
            </div>
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${
                isSampleMetric
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/35'
              }`}
            >
              {isSampleMetric ? 'Insights not connected' : 'Live Queue Data'}
            </span>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={realQueueSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EBF1" vertical={false} />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={24}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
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
                <Line
                  type="monotone"
                  dataKey={metric}
                  name={metricLabel}
                  stroke="#16C784"
                  strokeWidth={2.75}
                  connectNulls={false}
                  dot={{ r: 3.5, fill: '#0A1128', stroke: '#16C784', strokeWidth: 2 }}
                  activeDot={{ r: 5.5, fill: '#16C784', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 card-surface p-4 sm:p-6 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="font-display text-lg font-bold text-[#0A1128]">Platform Share</h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/35">
                Live
              </span>
            </div>
            <p className="text-xs text-[#64748B] mb-6">
              Distribution of queued posts by destination network
            </p>
            <div className="space-y-5">
              {platformBars.map((item) => (
                <div key={item.platform} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#0A1128]">
                      <PlatformIcon
                        platform={item.platform}
                        className={`w-4 h-4 ${PLATFORM_META[item.platform].iconColor}`}
                      />
                      {item.label}
                    </span>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="font-semibold text-[#0A1128]">
                        {item.count} posts
                      </span>
                      <span className="text-[#64748B]">{item.share}%</span>
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${item.share}%`,
                        backgroundColor: PLATFORM_META[item.platform].barColor,
                      }}
                    />
                  </div>
                  {item.failed > 0 && (
                    <p className="text-[11px] text-red-600 tabular-nums">
                      {item.failed} failed job(s) pending retry
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#E6EBF1] text-xs text-[#64748B] flex items-center justify-between">
            <span>Top queued channel</span>
            <span className="font-semibold text-[#0A1128]">
              {platformBars[0]?.label} ({platformBars[0]?.share ?? 0}%)
            </span>
          </div>
        </div>
      </div>

      {/* Per-platform insights: honest placeholders, no invented numbers */}
      <section className="card-surface p-4 sm:p-6" aria-label="Platform insights status">
        <h2 className="font-display text-lg font-bold text-[#0A1128]">Platform insights</h2>
        <p className="text-xs text-[#64748B] mt-0.5 mb-4">Views, watch time and engagement per platform appear here only after that platform's insights API is connected and approved. Until then each platform shows its real queue count and “—” for audience metrics.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PLATFORMS.map((pl) => {
            const queued = posts.filter((p) => p.platform === pl && p.status === 'scheduled').length;
            const published = posts.filter((p) => p.platform === pl && p.status === 'published').length;
            return (
              <div key={pl} className="rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] p-4">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0A1128]">
                  <PlatformIcon platform={pl} className={`w-4 h-4 ${PLATFORM_META[pl].iconColor}`} /> {PLATFORM_META[pl].label}
                </p>
                <dl className="mt-3 space-y-1 text-xs text-[#475569]">
                  <div className="flex justify-between"><dt>Queued in Relayra</dt><dd className="font-semibold text-[#0A1128] tabular-nums">{queued}</dd></div>
                  <div className="flex justify-between"><dt>Published via Relayra</dt><dd className="font-semibold text-[#0A1128] tabular-nums">{published}</dd></div>
                  <div className="flex justify-between"><dt>Views</dt><dd className="font-semibold">—</dd></div>
                  <div className="flex justify-between"><dt>Engagement</dt><dd className="font-semibold">—</dd></div>
                </dl>
                <p className="mt-3 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">Insights not connected</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
