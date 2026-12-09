import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { MemberShell } from "@/components/member/member-shell";
import { isJwtExpired } from "@/lib/api";
import { getMemberToken, memberLogout } from "@/lib/member-api";

export const Route = createFileRoute("/member/_portal")({
  ssr: false,
  beforeLoad: () => {
    const token = getMemberToken();
    if (!token || isJwtExpired(token)) {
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
        ...(wasExpired ? { search: { expired: "1" } } : {}),
      });
    }
  },
  component: () => (
    <MemberShell>
      <Outlet />
    </MemberShell>
  ),
});
