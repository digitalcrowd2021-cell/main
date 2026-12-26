import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Suspense, lazy, useEffect, type ReactNode } from "react";
import { handleSessionExpired, onAuthTokenChange, refreshAccessToken, registerAuthQueryClient } from "@/lib/api";
import { MemberSessionGate } from "@/components/member/member-session-gate";
import { NavigationProgressBar } from "@/components/ui/loading";
import { Button } from "@/components/ui/button";
import { useKeyboardFocusScroll } from "@/hooks/use-keyboard-viewport";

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
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" },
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
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=Mulish:wght@700;800&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap",
      },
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
  useKeyboardFocusScroll();
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const member = useRouterState({ select: s => s.location.pathname.startsWith("/member/") });

  useEffect(() => {
    registerAuthQueryClient(queryClient);
    const unsubscribe = onAuthTokenChange((token) => {
      router.invalidate();
      if (token) queryClient.invalidateQueries();
      else queryClient.clear();
    });

    const is401Error = (err: unknown) => {
      if (!err || typeof err !== "object") return false;
      if ((err as { details?: { code?: string } }).details?.code === "STAFF_RENEW") return true;
      const msg = String((err as { message?: unknown }).message ?? "");
      return /session expired|unauthorized/i.test(msg);
    };

    const onAuthFailure = async () => {
      const p = typeof window !== "undefined" ? window.location.pathname : "";
      if (p === "/member" || p.startsWith("/member/")) return;
      const portal = "staff";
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


  return (
    <QueryClientProvider client={queryClient}>
      <NavigationProgressBar />
      {member ? <MemberSessionGate><Outlet /></MemberSessionGate> : <Outlet />}
      <Suspense fallback={null}>
        <Toaster richColors position="top-right" />
      </Suspense>
      {/* <DiagnosticsPanel /> */}
    </QueryClientProvider>
  );
}
