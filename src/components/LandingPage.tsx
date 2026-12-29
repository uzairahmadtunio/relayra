import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FolderSync,
  Layers,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { PlatformIcon, RelayraLogo } from './BrandIcons';
import { ASSETS } from '../store/seedData';
import type { AppView } from '../types';

export function LandingPage({
  onNavigate,
  isAuthenticated = false,
  onViewDemo,
}: {
  onNavigate: (view: AppView) => void;
  isAuthenticated?: boolean;
  onViewDemo?: () => void;
}) {
  const startView: AppView = isAuthenticated ? 'dashboard' : 'auth';
  const [previewTab, setPreviewTab] = useState<'drive' | 'queue'>('drive');

  return (
    <div className="min-h-screen bg-[#0A1128] text-white flex flex-col">
      {/* Top Bar Contract: exactly 3 zones */}
      <header className="w-full border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 h-18 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="whitespace-nowrap shrink-0"
          >
            <RelayraLogo tone="light" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#automation" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Drive Sync
            </a>
            <a href="#platforms" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Platforms
            </a>
            <a href="#pricing" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            Open Workspace
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <main id="top" className="flex-1">
        <section className="max-w-7xl mx-auto px-6 pt-16 pb-20 lg:pt-24 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#16C784] mb-4">
                The Content Operations Platform
              </p>
              <h1
                className="font-display font-bold tracking-tight text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.5rem, 4.4vw, 3.85rem)', textWrap: 'balance' }}
              >
                Prepare once. Manage centrally.{' '}
                <span className="text-[#16C784]">Publish everywhere.</span>
              </h1>
              <p className="mt-6 text-base lg:text-lg text-slate-300 leading-relaxed max-w-xl">
                Connect your Google Drive folders containing numbered video, cover, and caption sets.
                RELAYRA matches every package and distributes across YouTube, Instagram, Facebook, and
                TikTok on your exact daily schedule.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate(startView)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] font-semibold text-sm transition-colors min-h-[44px]"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('auth')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 hover:border-white/40 hover:bg-white/5 text-white font-medium text-sm transition-colors min-h-[44px]"
                >
                  <Play className="w-4 h-4 text-[#16C784]" />
                  Sign In
                </button>
                {onViewDemo && (
                  <button
                    type="button"
                    onClick={onViewDemo}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-slate-300 hover:text-white font-medium text-sm transition-colors min-h-[44px] underline underline-offset-4"
                  >
                    View demo
                  </button>
                )}
              </div>

              {/* Connected Platforms Row */}
              <div id="platforms" className="mt-10 pt-8 border-t border-white/10">
                <p className="text-xs font-medium text-slate-400 mb-4">
                  Direct publishing & folder automation for
                </p>
                <div className="flex flex-wrap items-center gap-6 text-slate-300">
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    <PlatformIcon platform="youtube" className="w-4.5 h-4.5 text-red-400" />
                    YouTube
                  </span>
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    <PlatformIcon platform="instagram" className="w-4.5 h-4.5 text-fuchsia-300" />
                    Instagram
                  </span>
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    <PlatformIcon platform="facebook" className="w-4.5 h-4.5 text-blue-400" />
                    Facebook
                  </span>
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    <PlatformIcon platform="tiktok" className="w-4.5 h-4.5 text-white" />
                    TikTok
                  </span>
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    <PlatformIcon platform="google-drive" className="w-4.5 h-4.5" />
                    Google Drive
                  </span>
                </div>
              </div>
            </div>

            {/* Right Interactive Product Preview */}
            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-xl bg-[#101A36] border border-[#1E2E58] overflow-hidden flex flex-col">
                <div className="px-5 py-3.5 border-b border-[#1E2E58] flex items-center justify-between gap-4">
                  <span className="text-xs font-medium text-slate-300">
                    Workspace Preview · Uzair Aestix
                  </span>
                  <div className="flex items-center gap-1 p-0.5 bg-[#0A1128] rounded-lg border border-[#1E2E58]">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('drive')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewTab === 'drive'
                          ? 'bg-[#16C784] text-[#0A1128]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Drive Sets
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('queue')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewTab === 'queue'
                          ? 'bg-[#16C784] text-[#0A1128]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      14-Day Queue
                    </button>
                  </div>
                </div>

                <div className="relative h-56 overflow-hidden">
                  <img
                    src={ASSETS.thumbAestix}
                    alt="Minimalist studio workspace"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#101A36] via-[#101A36]/40 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between">
                    <div>
                      <p className="text-xs text-[#16C784] font-medium">Next Scheduled Set</p>
                      <p className="text-base font-bold text-white tabular-nums">
                        #007 · Desk lighting architecture
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-200 tabular-nums">
                      Today · 13:00
                    </span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  {previewTab === 'drive' ? (
                    <div className="divide-y divide-[#1E2E58]">
                      {[
                        { file: 'Videos/007.mp4', size: '42.8 MB', state: 'Matched' },
                        { file: 'Covers/007.jpg', size: '1.4 MB', state: 'Matched' },
                        { file: 'Captions/007.txt', size: '0.6 KB', state: 'Matched' },
                      ].map((row) => (
                        <div key={row.file} className="py-3 flex items-center justify-between text-sm">
                          <span className="font-mono text-xs text-slate-200">{row.file}</span>
                          <div className="flex items-center gap-4 text-xs">
                            <span className="text-slate-400 tabular-nums">{row.size}</span>
                            <span className="text-[#16C784] font-medium">{row.state}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#1E2E58]">
                      {[
                        { slot: '13:00', title: '007 — Desk lighting architecture', ch: 'IG · TT' },
                        { slot: '17:30', title: '008 — Color grading rules for reels', ch: 'IG · TT' },
                        { slot: '21:30', title: '009 — Minimal monitor workflow', ch: 'IG · TT' },
                      ].map((row) => (
                        <div key={row.slot} className="py-3 flex items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-xs text-[#16C784] tabular-nums shrink-0">
                              {row.slot}
                            </span>
                            <span className="text-slate-200 truncate">{row.title}</span>
                          </div>
                          <span className="text-xs text-slate-400 shrink-0">{row.ch}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#1E2E58] flex items-center justify-between text-xs text-slate-400">
                    <span>Stock remaining: 541 of 548 sets</span>
                    <span className="text-slate-200 tabular-nums">180 days runway</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column Stats Strip below the hero split */}
          <div className="mt-16 grid grid-cols-2 lg:grid-cols-4 gap-px bg-white/10 rounded-xl overflow-hidden border border-white/10">
            {[
              { value: '947+', label: 'Active content sets indexed' },
              { value: '4 Channels', label: 'YouTube, IG, Facebook, TikTok' },
              { value: '14 Days', label: 'Auto-filled rolling queue' },
              { value: '99.4%', label: 'On-time publish reliability' },
            ].map((stat) => (
              <div key={stat.label} className="bg-[#0D1631] px-6 py-6">
                <p className="font-display text-2xl lg:text-3xl font-bold text-white tabular-nums">
                  {stat.value}
                </p>
                <p className="text-xs lg:text-sm text-slate-400 mt-1.5">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Workflow Band (Light Contrast Surface) */}
        <section id="workflow" className="bg-[#F5F7FA] text-[#0A1128] py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight">
                Structured folders in. Reliable publishing out.
              </h2>
              <p className="mt-3 text-[#64748B] text-base leading-relaxed">
                Replace scattered spreadsheets, late-night uploads, and broken client handoffs with a
                deterministic content pipeline.
              </p>
            </div>

            <div className="mt-12 grid md:grid-cols-3 gap-6">
              {[
                {
                  num: '01.',
                  icon: FolderSync,
                  title: 'Drop numbered sets into Drive',
                  body: 'Editors upload 001.mp4, 001.jpg, and 001.txt into Videos/, Covers/, and Captions/. RELAYRA pairs every asset automatically.',
                },
                {
                  num: '02.',
                  icon: CalendarClock,
                  title: 'Fill slots across every brand',
                  body: 'Define posting times per project once. Your 14-day queue populates sequentially while flagging any missing covers or captions.',
                },
                {
                  num: '03.',
                  icon: Layers,
                  title: 'Approve, publish, and measure',
                  body: 'Manage permissions across editors and clients, retry failed jobs in one click, and track views across every connected network.',
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <div key={step.num} className="card-surface p-6 flex flex-col">
                    <div className="flex items-center justify-between mb-5">
                      <span className="font-mono text-xs font-semibold text-[#16C784]">
                        {step.num}
                      </span>
                      <Icon className="w-5 h-5 text-[#0A1128]" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#0A1128]">{step.title}</h3>
                    <p className="mt-2.5 text-sm text-[#64748B] leading-relaxed">{step.body}</p>
                  </div>
                );
              })}
            </div>

            {/* Pricing Preview Anchor */}
            <div id="automation" className="mt-16 grid lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 card-surface p-8 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#0A1128]">
                    Smart Content Inbox catches missing files before a slot fires.
                  </h3>
                  <p className="mt-3 text-sm text-[#64748B] leading-relaxed max-w-xl">
                    If an editor uploads a video without a matching cover frame or caption text, it
                    lands in Needs Attention instead of silently breaking a scheduled post.
                  </p>
                </div>
                <div className="mt-8 grid sm:grid-cols-3 gap-4 pt-6 border-t border-[#E6EBF1] text-sm">
                  <div className="flex items-center gap-2 text-[#0A1128] font-medium">
                    <CheckCircle2 className="w-4 h-4 text-[#16C784] shrink-0" />
                    Auto-detect changes
                  </div>
                  <div className="flex items-center gap-2 text-[#0A1128] font-medium">
                    <ShieldCheck className="w-4 h-4 text-[#16C784] shrink-0" />
                    Optional approval gate
                  </div>
                  <div className="flex items-center gap-2 text-[#0A1128] font-medium">
                    <CalendarClock className="w-4 h-4 text-[#16C784] shrink-0" />
                    Timezone-safe slots
                  </div>
                </div>
              </div>

              <div
                id="pricing"
                className="lg:col-span-5 rounded-xl bg-[#0A1128] text-white p-8 flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-[#16C784]">Free · Creator · Pro · Agency</p>
                  <div className="mt-2">
                    <span className="font-display text-2xl font-bold">Plans for every stage</span>
                  </div>
                  <p className="mt-2 inline-block text-xs font-medium text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2.5 py-1 rounded-md">
                    Pricing to be announced
                  </p>
                  <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                    Start free and scale allowances across posts, indexed Google Drive storage, and
                    team seats as your agency grows.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(startView)}
                  className="mt-6 w-full py-3 px-4 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] font-semibold text-sm transition-colors min-h-[44px]"
                >
                  Get Started
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#0A1128] border-t border-white/10 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <RelayraLogo tone="light" />
          <p>Prepare once. Manage centrally. Publish everywhere.</p>
          <nav className="flex items-center gap-5" aria-label="Legal">
            <a href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </a>
            <a href="/terms" className="hover:text-white transition-colors">
              Terms of Service
            </a>
            <a href="/data-deletion" className="hover:text-white transition-colors">
              Data Deletion
            </a>
          </nav>
          <p>© 2026 RELAYRA. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
