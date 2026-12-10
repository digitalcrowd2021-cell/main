import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { getStoredToken, isJwtExpired, refreshAccessToken, signOut } from "@/lib/api";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const token = getStoredToken();
    if (!token || isJwtExpired(token)) {
      const refreshed = await refreshAccessToken("staff");
      if (refreshed) return;

      const wasExpired = !!token;
      if (wasExpired) {
        signOut();
        try {
          window.sessionStorage.setItem("cs.session.expired", "staff");
        } catch {
          /* ignore */
        }
      }
      throw redirect({
        to: "/auth",
        search: { redirect: location.href, ...(wasExpired ? { expired: "1" } : {}) },
      });
    }
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
