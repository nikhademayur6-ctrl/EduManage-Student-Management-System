import React from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { cn } from '../../lib/utils';

export function EduManageLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 p-[1px] shadow-lg shadow-indigo-500/20">
        <div className="w-full h-full bg-[#090F1D] rounded-[7px] flex items-center justify-center">
          <svg className="w-4 h-4 text-cyan-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M12 3L2 8l10 5 10-5-10-5z" strokeLinejoin="round" />
            <path d="M6 10.5V16c0 1.8 2.7 3.5 6 3.5s6-1.7 6-3.5v-5.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      {!compact && (
        <span className="font-display font-bold text-lg tracking-tight text-white whitespace-nowrap">
          Edu<span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-300">Manage</span>
        </span>
      )}
    </div>
  );
}

export function GlassCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl bg-slate-900/70 backdrop-blur-xl border border-white/10 p-5',
        className
      )}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400';
  const variants = {
    primary:
      'bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-500 text-white hover:brightness-110 shadow-lg shadow-indigo-500/20',
    secondary:
      'bg-slate-800/90 text-slate-100 border border-white/10 hover:bg-slate-800 hover:border-white/20',
    ghost: 'text-slate-300 hover:text-white hover:bg-white/5',
    danger: 'bg-rose-600/90 text-white hover:bg-rose-500',
  };
  const sizes = {
    sm: 'text-xs px-3 py-1.5 min-h-[34px]',
    md: 'text-sm px-4 py-2 min-h-[40px]',
    lg: 'text-sm px-5 py-2.5 min-h-[44px]',
  };
  return (
    <button className={cn(base, variants[variant], sizes[size], className)} {...props}>
      {children}
    </button>
  );
}

export function Input({
  label,
  error,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-medium text-slate-300">{label}</span>}
      <input
        className={cn(
          'w-full rounded-xl bg-slate-950/70 border border-white/10 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 transition-colors',
          className
        )}
        {...props}
      />
      {error && <span className="block text-xs text-rose-400">{error}</span>}
    </label>
  );
}

export function Select({
  label,
  children,
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-medium text-slate-300">{label}</span>}
      <select
        className={cn(
          'w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 transition-colors',
          className
        )}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function Textarea({
  label,
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-medium text-slate-300">{label}</span>}
      <textarea
        className={cn(
          'w-full rounded-xl bg-slate-950/70 border border-white/10 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 transition-colors',
          className
        )}
        {...props}
      />
    </label>
  );
}

export function StatusText({ status }: { status: string }) {
  const norm = status.toUpperCase();
  const tone =
    norm === 'ACTIVE' || norm === 'PAID' || norm === 'PRESENT' || norm === 'PUBLISHED' || norm === 'GRADED' || norm === 'PASS'
      ? 'text-emerald-400'
      : norm === 'PARTIALLY_PAID' || norm === 'LATE' || norm === 'ON_LEAVE' || norm === 'ONGOING' || norm === 'UPCOMING' || norm === 'IMPORTANT'
      ? 'text-amber-400'
      : norm === 'ABSENT' || norm === 'OVERDUE' || norm === 'SUSPENDED' || norm === 'RESIGNED' || norm === 'URGENT' || norm === 'FAIL'
      ? 'text-rose-400'
      : 'text-cyan-400';

  return (
    <span className={cn('text-xs font-medium tracking-wide whitespace-nowrap', tone)}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  icon,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
}) {
  return (
    <GlassCard className="flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-cyan-300 shrink-0">
          {icon}
        </div>
      </div>
      <div>
        <div className="font-display text-2xl font-bold text-white tabular-nums tracking-tight">{value}</div>
        {subtext && <p className="text-xs text-slate-400 mt-1">{subtext}</p>}
      </div>
    </GlassCard>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div
        className={cn(
          'w-full rounded-2xl bg-[#0C1324] border border-white/15 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden',
          maxWidth
        )}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="space-y-5">
        <div className="flex items-start gap-3 text-sm text-slate-300">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <p>{message}</p>
        </div>
        <div className="flex items-center justify-end gap-3">
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-12 rounded-xl bg-white/5 border border-white/5 animate-pulse" />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/40 px-6 py-12 text-center space-y-3">
      <h4 className="font-display text-base font-semibold text-white">{title}</h4>
      <p className="text-sm text-slate-400 max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
