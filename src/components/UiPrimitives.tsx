import React, { useEffect } from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import type { PostStatus, ToastMessage } from '../types';

export function SwitchToggle({
  checked,
  onChange,
  label,
  disabled = false,
  title,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? 'bg-[#16C784] border-[#16C784]' : 'bg-slate-200 border-slate-300'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export function StatusIndicator({ status }: { status: PostStatus }) {
  const styles: Record<PostStatus, { label: string; cls: string }> = {
    scheduled: {
      label: 'Scheduled',
      cls: 'text-slate-700 bg-slate-100 border border-slate-200/80',
    },
    publishing: {
      label: 'Publishing',
      cls: 'text-amber-800 bg-amber-50 border border-amber-200/80',
    },
    published: {
      label: 'Published',
      cls: 'text-emerald-800 bg-emerald-50 border border-emerald-200/80',
    },
    failed: {
      label: 'Failed',
      cls: 'text-red-700 bg-red-50 border border-red-200/80',
    },
    draft: {
      label: 'Draft',
      cls: 'text-slate-600 bg-slate-50 border border-slate-200/70',
    },
    paused: {
      label: 'Paused',
      cls: 'text-amber-800 bg-amber-50 border border-amber-200/80',
    },
    skipped: {
      label: 'Skipped',
      cls: 'text-slate-500 bg-slate-100 border border-slate-200/80 line-through',
    },
  };
  const cfg = styles[status];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  // Escape closes every modal (audit: Escape did nothing).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1128]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="relayra-modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-xl border border-[#E6EBF1] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#E6EBF1]">
          <div>
            <h2 id="relayra-modal-title" className="text-lg font-bold text-[#0A1128]">
              {title}
            </h2>
            {subtitle && <p className="text-sm text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-2 -mt-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'error'
            ? XCircle
            : toast.variant === 'warning'
            ? AlertTriangle
            : toast.variant === 'info'
            ? Info
            : CheckCircle2;
        const iconColor =
          toast.variant === 'error'
            ? 'text-red-500'
            : toast.variant === 'warning'
            ? 'text-amber-500'
            : toast.variant === 'info'
            ? 'text-sky-500'
            : 'text-[#16C784]';
        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-3 bg-[#0A1128] text-white border border-[#1C2B52] rounded-xl px-4 py-3.5 shadow-xl"
          >
            <Icon className={`w-4.5 h-4.5 mt-0.5 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{toast.description}</p>
              )}
              {toast.actionLabel && toast.onAction && (
                <button type="button" onClick={toast.onAction} className="mt-2 px-3 py-1.5 rounded-lg bg-[#16C784] text-[#101828] text-xs font-bold min-h-[32px]">{toast.actionLabel}</button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-white p-1 -mr-1 -mt-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function MediaThumbnail({
  src,
  alt,
  className = 'w-14 h-9 rounded-lg object-cover',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  if (failed || !src) {
    return (
      <div
        className={`bg-gradient-to-br from-[#0A1128] to-[#1C2B52] flex items-center justify-center text-[10px] font-semibold text-white/80 uppercase tracking-wider shrink-0 ${className}`}
      >
        Media
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`bg-slate-200 shrink-0 ${className}`}
    />
  );
}

export function ViewSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading view">
      <div className="space-y-2">
        <div className="h-8 w-56 rounded-lg bg-slate-200/80" />
        <div className="h-4 w-80 max-w-full rounded-md bg-slate-200/60" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card-surface p-5 space-y-3">
            <div className="h-3.5 w-24 rounded bg-slate-200/70" />
            <div className="h-8 w-20 rounded-md bg-slate-200/80" />
            <div className="h-3 w-32 rounded bg-slate-200/60" />
          </div>
        ))}
      </div>
      <div className="card-surface p-6 space-y-4">
        <div className="h-5 w-40 rounded bg-slate-200/80" />
        <div className="h-48 w-full rounded-lg bg-slate-100" />
      </div>
    </div>
  );
}
