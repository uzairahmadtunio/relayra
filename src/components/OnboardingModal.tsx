import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FolderPlus,
  Inbox,
  Link2,
  X,
} from 'lucide-react';
import { RelayraLogo } from './BrandIcons';

export function OnboardingModal({
  open,
  onSkip,
  onOpenCreateProject,
  onOpenIntegrations,
  onOpenAutomation,
}: {
  open: boolean;
  onSkip: () => void;
  onOpenCreateProject: () => void;
  onOpenIntegrations: () => void;
  onOpenAutomation: () => void;
}) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onSkip(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onSkip]);

  if (!open) return null;

  const steps = [
    {
      index: 0,
      label: 'Step 1 of 3',
      title: 'Create your first project',
      description:
        'Connect a numbered Google Drive folder (Videos, Covers, Captions), select target platforms, and configure daily posting slots.',
      highlights: [
        'Track stock remaining and days of runway automatically',
        'Advance or skip numbered sets with one click',
        'Customize subfolder names per project',
      ],
      ctaLabel: 'Open Project Wizard',
      icon: FolderPlus,
      action: onOpenCreateProject,
    },
    {
      index: 1,
      label: 'Step 2 of 3',
      title: 'Connect your accounts',
      description:
        'Check which channels are ready to publish and which ones still need setup. RELAYRA keeps every status honest so nothing silently fails.',
      highlights: [
        'YouTube and Google Drive ready to monitor',
        'Instagram and Facebook marked setup pending until linked',
        'TikTok marked Approval Pending — phase 2',
      ],
      ctaLabel: 'Go to Integrations',
      icon: Link2,
      action: onOpenIntegrations,
    },
    {
      index: 2,
      label: 'Step 3 of 3',
      title: 'Approve your first package',
      description:
        'Review matched Video + Cover + Caption sets inside Smart Content Inbox. Fix missing assets inline, reject unwanted items, or approve straight into your queue.',
      highlights: [
        'One queue entry generated per selected platform',
        'Missing assets clearly flagged with inline Fix action',
        'Scheduled posts sync directly to Calendar and Queue',
      ],
      ctaLabel: 'Open Smart Inbox',
      icon: Inbox,
      action: onOpenAutomation,
    },
  ];

  const current = steps[step];
  const Icon = current.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1128]/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-xl bg-white rounded-xl border border-[#E6EBF1] shadow-2xl overflow-hidden flex flex-col">
        {/* Top Navy Header */}
        <div className="bg-[#0A1128] text-white px-6 py-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <RelayraLogo tone="light" compact />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#16C784]">
                Welcome to RELAYRA
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Quick 3-step workspace setup — shown once
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip onboarding"
            className="p-2 -mr-2 -mt-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-3 border-b border-[#E6EBF1] bg-[#F8FAFC]">
          {steps.map((s, idx) => {
            const active = idx === step;
            const completed = idx < step;
            return (
              <button
                key={s.label}
                type="button"
                onClick={() => setStep(idx)}
                className={`px-3 py-3 text-left transition-colors border-b-2 min-h-[48px] ${
                  active
                    ? 'border-[#16C784] bg-white'
                    : completed
                    ? 'border-[#16C784]/40 hover:bg-white/70'
                    : 'border-transparent hover:bg-white/60'
                }`}
              >
                <span
                  className={`block text-[10px] font-semibold uppercase tracking-wider ${
                    active ? 'text-[#0F9D68]' : 'text-[#64748B]'
                  }`}
                >
                  0{idx + 1}
                </span>
                <span
                  className={`block text-xs font-semibold truncate mt-0.5 ${
                    active ? 'text-[#0A1128]' : 'text-[#64748B]'
                  }`}
                >
                  {idx === 0 ? 'Project' : idx === 1 ? 'Accounts' : 'Approve'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Step Content */}
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#0A1128] text-[#16C784] flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0F9D68]">{current.label}</p>
              <h2
                id="onboarding-title"
                className="font-display text-xl font-bold text-[#0A1128] mt-0.5"
              >
                {current.title}
              </h2>
              <p className="text-sm text-[#475569] mt-2 leading-relaxed">{current.description}</p>
            </div>
          </div>

          <ul className="space-y-2.5 bg-[#F5F7FA] border border-[#E6EBF1] rounded-xl p-4">
            {current.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-xs text-[#334155]">
                <CheckCircle2 className="w-4 h-4 text-[#16C784] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E6EBF1]">
            <button
              type="button"
              onClick={onSkip}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0A1128] px-2 py-2 min-h-[40px] self-start sm:self-auto"
            >
              Skip onboarding
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1128] min-h-[42px]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
              )}

              <button
                type="button"
                onClick={current.action}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#16C784] bg-[#E8F9F2] hover:bg-[#d5f4e7] text-xs font-semibold text-[#0A1128] min-h-[42px]"
              >
                {current.ctaLabel}
              </button>

              {step < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0A1128] hover:bg-[#121D3D] text-white text-xs font-semibold min-h-[42px]"
                >
                  Next
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSkip}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold min-h-[42px]"
                >
                  Get Started
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
