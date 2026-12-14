import { createFileRoute, Outlet } from "@tanstack/react-router";
import { MemberShell } from "@/components/member/member-shell";
export const Route = createFileRoute("/member/_portal")({
  ssr: false,
  component: () => (
    <MemberShell>
      <Outlet />
    </MemberShell>
  ),
});
