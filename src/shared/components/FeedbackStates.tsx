import { AlertCircle, AlertTriangle, CheckCircle2, Info, RefreshCw, Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { FeatureHealth } from '../types';

export function HealthStatusLabel({
  label,
  health,
  loading,
}: {
  label: string;
  health?: FeatureHealth | null;
  loading?: boolean;
}) {
  if (loading && !health) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
        <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        <span>{label}: checking</span>
      </span>
    );
  }

  if (!health || health.status === 'unconfigured') {
    return (
      <Link
        to="/setup"
        title={health?.message ?? 'Not configured'}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
      >
        <Settings className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
        <span>{label}: not set</span>
      </Link>
    );
  }

  if (health.status === 'healthy') {
    return (
      <Link
        to="/setup"
        title={health.message}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:opacity-80 whitespace-nowrap shrink-0"
      >
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{label}: ready</span>
      </Link>
    );
  }

  if (health.status === 'warning') {
    return (
      <Link
        to="/setup"
        title={health.message}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:opacity-80 whitespace-nowrap shrink-0"
      >
        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{label}: attention</span>
      </Link>
    );
  }

  return (
    <Link
      to="/setup"
      title={health.message}
      className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:opacity-80 whitespace-nowrap shrink-0"
    >
      <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{label}: offline</span>
    </Link>
  );
}

export function ErrorBanner({
  title = 'Something went wrong',
  message,
  code,
  onRetry,
  retrying,
  showSetupLink,
}: {
  title?: string;
  message: string;
  code?: string;
  onRetry?: () => void;
  retrying?: boolean;
  showSetupLink?: boolean;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
        <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-200">{title}</h3>
          <p className="mt-1 text-sm text-rose-800 dark:text-rose-300 break-words">{message}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                disabled={retrying}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
                {retrying ? 'Retrying...' : 'Retry'}
              </button>
            )}
            {(showSetupLink || code === 'CONFIG_MISSING' || code === 'NOT_FOUND') && (
              <Link
                to="/setup"
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-800 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-slate-800 px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                Open Setup
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center">
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center justify-center rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function InfoNote({ children }: { children: string }) {
  return (
    <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
      <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
      <p className="leading-relaxed">{children}</p>
    </div>
  );
}
