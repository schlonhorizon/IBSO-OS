import { AlertTriangle, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";
import { cn } from "./cn";

export interface LoadingStateProps {
  label?: string;
  detail?: string;
  className?: string;
}

export function LoadingState({
  label = "Daten werden geladen …",
  detail,
  className,
}: LoadingStateProps) {
  return (
    <output
      aria-live="polite"
      className={cn(
        "block min-w-0 border-[length:var(--border)] border-line bg-surface p-6",
        className,
      )}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-xs font-bold uppercase tracking-[0.08em] text-accent">
        <span className="min-w-0 wrap-anywhere">{label}</span>
        <span className="shrink-0 text-fg-faint">IBSO-OS</span>
      </div>
      <div className="relative h-2 w-full overflow-hidden border border-line bg-surface-2">
        <div className="h-full w-2/5 bg-orange fx-load" />
      </div>
      {detail && (
        <p className="mt-3 wrap-anywhere text-sm text-fg-dim">{detail}</p>
      )}
    </output>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  className?: string;
}

export function ErrorState({
  title = "Systemstörung",
  message,
  onRetry,
  retryLabel = "Erneut versuchen",
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "min-w-0 border-[length:var(--border)] border-danger bg-surface text-fg",
        className,
      )}
    >
      <div className="h-2.5 w-full fx-hazard" aria-hidden="true" />
      <div className="p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-6 w-6 shrink-0 text-danger"
            strokeWidth={2.5}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <h2 className="wrap-anywhere text-xl font-black font-wider uppercase leading-tight text-danger">
              {title}
            </h2>
            <p className="mt-2 wrap-anywhere text-base text-fg-dim">
              {message}
            </p>
            {(onRetry || action) && (
              <div className="mt-5 flex flex-wrap gap-3">
                {onRetry && (
                  <Button variant="default" onClick={onRetry}>
                    {retryLabel}
                  </Button>
                )}
                {action}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center justify-center border-[length:var(--border)] border-dashed border-line bg-surface px-6 py-12 text-center",
        className,
      )}
    >
      <Inbox
        className="mb-3 h-8 w-8 text-fg-faint"
        strokeWidth={2}
        aria-hidden="true"
      />
      <strong className="max-w-full wrap-anywhere text-xl font-black font-wider uppercase text-fg">
        {title}
      </strong>
      {description && (
        <p className="mt-1.5 max-w-md wrap-anywhere text-sm text-fg-dim">
          {description}
        </p>
      )}
      {action && <div className="mt-5 max-w-full">{action}</div>}
    </div>
  );
}
