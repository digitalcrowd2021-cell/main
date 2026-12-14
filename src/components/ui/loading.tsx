import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Top slim progress bar shown during TanStack Router page transitions.
 * Lightweight CSS animation, zero layout shift.
 */
export function NavigationProgressBar() {
  const [mounted, setMounted] = useState(false);
  const isNavigating = useRouterState({
    select: (s) => s.isLoading || s.status === "pending",
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !isNavigating) return null;

  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      aria-busy="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary/15"
    >
      <div className="h-full w-1/3 animate-[pulse_1s_ease-in-out_infinite] rounded-r-full bg-primary transition-transform duration-300" />
    </div>
  );
}

/**
 * Branded full-screen loader for initial portal/session bootstrap.
 */
export function FullPageLoader({ message = "Loading Unity Credit…" }: { message?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[70vh] w-full flex-col items-center justify-center gap-4 px-4 text-center"
    >
      <div className="relative flex size-14 items-center justify-center rounded-xl border bg-card p-2 shadow-sm">
        <img
          src="/Cslogo.webp"
          alt="Unity Credit"
          width={36}
          height={36}
          decoding="async"
          className="size-9 object-contain"
        />
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" />
        <span>{message}</span>
      </div>
    </div>
  );
}

/**
 * Default route-transition skeleton used by TanStack Router when a lazy route
 * chunk or loader takes longer than defaultPendingMs.
 */
export function RoutePendingSkeleton() {
  return (
    <div role="status" aria-label="Loading content" className="space-y-5 py-2">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

/**
 * Reusable error state for failed API queries so we never display fake zero balances.
 */
export function QueryErrorBanner({
  title = "Unable to load data",
  message,
  onRetry,
  isRetrying = false,
}: {
  title?: string | undefined;
  message?: string | undefined;
  onRetry?: (() => void) | undefined;
  isRetrying?: boolean | undefined;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
        <div>
          <p className="font-medium text-foreground">{title}</p>
          <p className="text-xs text-muted-foreground">
            {message || "Please check your connection and try again."}
          </p>
        </div>
      </div>
      {onRetry && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={isRetrying}
          className="shrink-0"
        >
          <RefreshCw className={cn("mr-1.5 size-3.5", isRetrying && "animate-spin")} />
          {isRetrying ? "Retrying…" : "Retry"}
        </Button>
      )}
    </div>
  );
}

/**
 * Lightweight mobile pull-to-refresh wrapper for Member Portal pages.
 * Only activates when scrolled to the top of the viewport.
 */
export function PullToRefresh({
  onRefresh,
  children,
}: {
  onRefresh: () => Promise<void> | void;
  children: ReactNode;
}) {
  const startY = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const THRESHOLD = 64;

  function onTouchStart(e: React.TouchEvent) {
    if (refreshing || window.scrollY > 2) return;
    startY.current = e.touches[0]?.clientY ?? null;
  }

  function onTouchMove(e: React.TouchEvent) {
    if (startY.current === null || refreshing) return;
    if (window.scrollY > 2) {
      startY.current = null;
      setPullDistance(0);
      return;
    }
    const delta = (e.touches[0]?.clientY ?? 0) - startY.current;
    if (delta > 0) {
      setPullDistance(Math.min(delta * 0.5, 84));
    }
  }

  async function onTouchEnd() {
    if (startY.current === null) return;
    startY.current = null;
    if (pullDistance >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPullDistance(44);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  }

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {(pullDistance > 8 || refreshing) && (
        <div
          className="flex items-center justify-center gap-2 overflow-hidden text-xs text-muted-foreground transition-all duration-150 md:hidden"
          style={{ height: `${Math.max(pullDistance, refreshing ? 40 : 0)}px` }}
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin text-primary")} />
          <span>
            {refreshing ? "Refreshing…" : pullDistance >= THRESHOLD ? "Release to refresh" : "Pull to refresh"}
          </span>
        </div>
      )}
      {children}
    </div>
  );
}
