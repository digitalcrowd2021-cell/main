import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { handleSessionExpired, onAuthTokenChange, refreshAccessToken, registerAuthQueryClient } from "@/lib/api";
import { isAndroidNative, UnityAppLock, type AppLockStatus } from "@/lib/android-app-lock";
import { isMemberSignedIn, memberLogout } from "@/lib/member-api";
import { AppLockOverlay } from "@/components/member/app-lock-overlay";
import { FullPageLoader, NavigationProgressBar } from "@/components/ui/loading";
import { Button } from "@/components/ui/button";

const Toaster = lazy(() => import("@/components/ui/sonner").then((m) => ({ default: m.Toaster })));

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  const errObj = error instanceof Error ? error : new Error(String(error ?? "Unknown error"));
  useEffect(() => {
    reportLovableError(errObj, { boundary: "tanstack_root_error_component" });
  }, [errObj]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {errObj.message || "Something went wrong. You can try refreshing or head back home."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            Try again
          </Button>
          <Button asChild variant="outline">
            <a href="/">Go home</a>
          </Button>
        </div>
        {import.meta.env.DEV && errObj.stack && (
          <pre className="mt-6 max-h-72 overflow-auto rounded-lg border bg-muted p-3 text-left text-xs text-muted-foreground">
            {errObj.stack}
          </pre>
        )}
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Cooperative Society Management System" },
      {
        name: "description",
        content:
          "Secure management software for Indian mutually aided thrift and credit co-operative societies.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [androidGateReady, setAndroidGateReady] = useState(() => !isAndroidNative());
  const [appLockStatus, setAppLockStatus] = useState<AppLockStatus | null>(null);

  useEffect(() => {
    if (!isAndroidNative()) return;
    let active = true;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    UnityAppLock.getStatus()
      .then((s) => {
        if (!active) return;
        setAppLockStatus(s);
        if (s.isLocked) {
          queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "member-me" });
        }
        setAndroidGateReady(true);
        requestAnimationFrame(() => {
          void UnityAppLock.notifyScreenReady().catch(() => {});
        });
      })
      .catch(() => {
        if (!active) return;
        setAndroidGateReady(true);
        void UnityAppLock.notifyScreenReady().catch(() => {});
      });

    UnityAppLock.addListener("lockStateChanged", (s) => {
      if (!active) return;
      setAppLockStatus(s);
      if (s.isLocked) {
        queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "member-me" });
      } else {
        void queryClient.invalidateQueries();
      }
    })
      .then((h) => {
        listenerHandle = h;
      })
      .catch(() => {});

    return () => {
      active = false;
      void listenerHandle?.remove();
    };
  }, [queryClient]);

  useEffect(() => {
    registerAuthQueryClient(queryClient);
    const unsubscribe = onAuthTokenChange((token) => {
      router.invalidate();
      if (token) queryClient.invalidateQueries();
      else queryClient.clear();
    });

    const is401Error = (err: unknown) => {
      if (!err || typeof err !== "object") return false;
      const status = (err as { status?: number }).status;
      if (status === 401) return true;
      const msg = String((err as { message?: unknown }).message ?? "");
      return /session expired|unauthorized/i.test(msg);
    };

    const onAuthFailure = async () => {
      const p = typeof window !== "undefined" ? window.location.pathname : "";
      const portal = p === "/member" || p.startsWith("/member/") ? "member" : "staff";
      const refreshed = await refreshAccessToken(portal);
      if (refreshed) {
        void queryClient.invalidateQueries();
        return;
      }
      handleSessionExpired(portal);
    };

    const unsubCache = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error" && is401Error(event.action.error)) {
        void onAuthFailure();
      }
    });

    const unsubMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.mutation.state.status === "error" && is401Error(event.mutation.state.error)) {
        void onAuthFailure();
      }
    });

    return () => {
      unsubscribe();
      unsubCache();
      unsubMutations();
    };
  }, [router, queryClient]);


  async function handleRootPasswordFallback() {
    await queryClient.cancelQueries();
    queryClient.clear();
    if (isAndroidNative()) {
      await UnityAppLock.clearOnLogout().catch(() => {});
    }
    memberLogout();
    setAppLockStatus((prev) => (prev ? { ...prev, isLocked: false } : prev));
    void router.navigate({ to: "/member/login", replace: true });
  }

  return (
    <QueryClientProvider client={queryClient}>
      <NavigationProgressBar />
      {!androidGateReady ? (
        <FullPageLoader message="Securing your session…" />
      ) : isAndroidNative() && appLockStatus?.isLocked ? (
        <AppLockOverlay
          status={appLockStatus}
          onUnlocked={(next) => {
            setAppLockStatus(next);
            void queryClient.invalidateQueries();
            if (typeof window !== "undefined" && window.location.pathname === "/member/login" && isMemberSignedIn()) {
              void router.navigate({ to: "/member/dashboard", replace: true });
            }
          }}
          onPasswordLogin={handleRootPasswordFallback}
        />
      ) : (
        <Outlet />
      )}
      <Suspense fallback={null}>
        <Toaster richColors position="top-right" />
      </Suspense>
      {/* <DiagnosticsPanel /> */}
    </QueryClientProvider>
  );
}
