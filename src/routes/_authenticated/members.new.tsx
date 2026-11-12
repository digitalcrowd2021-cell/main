import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createMember } from "@/lib/members.functions";
import { MemberForm, emptyMember } from "@/components/member-form";
import { PageHeader, PermissionGate } from "@/components/app-shell";

export const Route = createFileRoute("/_authenticated/members/new")({
  head: () => ({
    meta: [
      { title: "Register Member | Co-operative Society Management System" },
      { name: "description", content: "Register a new member with KYC details and nominees." },
      { property: "og:title", content: "Register Member" },
      { property: "og:description", content: "Register a new member with KYC details and nominees." },
    ],
  }),
  component: () => (
    <PermissionGate module="members" action="create">
      <NewMember />
    </PermissionGate>
  ),
});

function NewMember() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const submit = useServerFn(createMember);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <PageHeader
        title="Register member"
        description="Member number is generated automatically from the society numbering series."
      />
      <MemberForm
        initial={emptyMember}
        submitLabel="Register member"
        busy={busy}
        onSubmit={async (values) => {
          setBusy(true);
          try {
            const res = await submit({ data: values });
            await queryClient.invalidateQueries({ queryKey: ["members"] });
            toast.success(`Member ${res.member_number} registered`);
            navigate({ to: "/members/$id", params: { id: res.id } });
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Could not register member");
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
