import React, { useEffect, useState } from 'react';
import { Package, AlertTriangle, CheckCircle2, HelpCircle, XCircle, Loader2, X } from 'lucide-react';
import type { CompatibilityStatus } from '../../packages/core/schemas.ts';
import { playSound } from '../lib/sound.ts';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
  silent?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  loading = false,
  silent = false,
  disabled,
  className = '',
  children,
  type = 'button',
  onClick,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-md transition-all duration-150 ease-out active:scale-[0.97] whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';
  const sizes = {
    sm: 'h-8 px-3 text-xs',
    md: 'h-9 px-4 text-sm',
  }[size];
  const variants = {
    primary:
      'bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] border border-transparent shadow-sm hover:shadow',
    secondary:
      'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] hover:bg-[var(--elevated)] hover:border-[var(--accent)]/45',
    ghost:
      'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)] border border-transparent',
    danger:
      'bg-[var(--error-soft)] text-[var(--error)] border border-[var(--error)]/40 hover:bg-[var(--error)] hover:text-white',
  }[variant];

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={(e) => {
        if (!silent && !disabled && !loading) playSound('tap');
        onClick?.(e);
      }}
      className={`${base} ${sizes} ${variants} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
};

export const ModIcon: React.FC<{
  src?: string | null;
  alt: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}> = ({ src, alt, size = 'md', className = '' }) => {
  const [failed, setFailed] = useState(false);
  const dims = {
    sm: 'w-8 h-8 rounded',
    md: 'w-11 h-11 rounded-md',
    lg: 'w-14 h-14 rounded-lg',
    xl: 'w-20 h-20 rounded-lg',
  }[size];

  if (!src || failed) {
    return (
      <div
        className={`${dims} shrink-0 flex items-center justify-center bg-[var(--elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] ${className}`}
        aria-label={alt}
      >
        <Package className={size === 'xl' ? 'w-8 h-8' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4'} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dims} shrink-0 object-cover bg-[var(--elevated)] border border-[var(--border-subtle)] ${className}`}
    />
  );
};

export const CompatibilityText: React.FC<{ status: CompatibilityStatus; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  if (status === 'metadata-compatible') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {compact ? 'Compatible' : 'Metadata-compatible'}
      </span>
    );
  }
  if (status === 'runtime-tested') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        Runtime-tested
      </span>
    );
  }
  if (status === 'known-conflict') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--error)] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        Known conflict
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--warning)] whitespace-nowrap">
      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
      Unresolved
    </span>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[var(--border)] rounded-lg bg-[var(--surface)]/50">
    <div className="w-11 h-11 rounded-lg bg-[var(--elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] mb-3.5">
      {icon}
    </div>
    <h3 className="text-base font-semibold text-[var(--text)]">{title}</h3>
    <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-md">{description}</p>
    {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}> = ({ title = 'Something went wrong', message, onRetry, className = '' }) => (
  <div
    role="alert"
    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-[var(--error)]/40 bg-[var(--error-soft)] ${className}`}
  >
    <div className="flex items-start gap-2.5 min-w-0">
      <AlertTriangle className="w-4 h-4 text-[var(--error)] shrink-0 mt-0.5" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5 break-words">{message}</p>
      </div>
    </div>
    {onRetry && (
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Retry
      </Button>
    )}
  </div>
);

export const SkeletonCard: React.FC = () => (
  <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] animate-pulse">
    <div className="flex items-start gap-3">
      <div className="w-11 h-11 rounded-md bg-[var(--elevated)] shrink-0" />
      <div className="flex-1 min-w-0 space-y-2">
        <div className="h-4 w-2/3 rounded bg-[var(--elevated)]" />
        <div className="h-3 w-1/3 rounded bg-[var(--elevated)]" />
      </div>
    </div>
    <div className="mt-3 space-y-1.5">
      <div className="h-3 w-full rounded bg-[var(--elevated)]" />
      <div className="h-3 w-4/5 rounded bg-[var(--elevated)]" />
    </div>
    <div className="mt-4 flex justify-between items-center">
      <div className="h-3 w-24 rounded bg-[var(--elevated)]" />
      <div className="h-7 w-16 rounded bg-[var(--elevated)]" />
    </div>
  </div>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modx-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl animate-[modx-modal-in_160ms_ease-out]">
        <div className="flex items-start justify-between gap-3">
          <h3 id="modx-confirm-title" className="text-base font-semibold text-[var(--text)]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="text-[var(--text-muted)] hover:text-[var(--text)] p-1 rounded cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">{description}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
    <div className="min-w-0">
      <h2 className="text-lg font-semibold tracking-tight text-[var(--text)]">{title}</h2>
      {subtitle && <p className="text-sm text-[var(--text-secondary)] mt-0.5">{subtitle}</p>}
    </div>
    {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
  </div>
);
