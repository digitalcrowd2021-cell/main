import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { MemberShell } from "@/components/member/member-shell";
import { isJwtExpired, refreshAccessToken } from "@/lib/api";
import { getMemberToken, memberLogout } from "@/lib/member-api";

export const Route = createFileRoute("/member/_portal")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const token = getMemberToken();
    if (!token || isJwtExpired(token)) {
      const refreshed = await refreshAccessToken("member");
      if (refreshed) return;

      const wasExpired = !!token;
      if (wasExpired) {
        memberLogout();
        try {
          window.sessionStorage.setItem("cs.session.expired", "member");
        } catch {
          /* ignore */
        }
      }
      throw redirect({
        to: "/member/login",
        search: {
          redirect: location.href,
          ...(wasExpired ? { expired: "1" } : {}),
        },
      });
    }
  },
  component: () => (
    <MemberShell>
      <Outlet />
    </MemberShell>
  ),
});
