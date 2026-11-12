import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { MemberShell } from "@/components/member/member-shell";
import { isMemberSignedIn } from "@/lib/member-api";

export const Route = createFileRoute("/member/_portal")({
  ssr: false,
  beforeLoad: () => {
    if (!isMemberSignedIn()) throw redirect({ to: "/member/login" });
  },
  component: () => (
    <MemberShell>
      <Outlet />
    </MemberShell>
  ),
});
