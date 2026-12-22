import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { listMembers, setKycStatus } from "@/lib/members.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { KYC_STATUSES } from "@/lib/constants";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/kyc")({
  head: () => ({
    meta: [
      { title: "KYC Verification | Co-operative Society Management System" },
      { name: "description", content: "Review and verify member KYC submissions." },
      { property: "og:title", content: "KYC Verification" },
      { property: "og:description", content: "Review and verify member KYC submissions." },
    ],
  }),
  component: () => (
    <PermissionGate module="kyc" action="view">
      <KycPage />
    </PermissionGate>
  ),
});

function KycPage() {
  const [filter, setFilter] = useState("pending");
  const queryClient = useQueryClient();
  const fetchMembers = useServerFn(listMembers);
  const changeKyc = useServerFn(setKycStatus);

  const { data, isLoading } = useQuery({
    queryKey: ["kyc-queue", filter],
    queryFn: () => {
      const payload = { kycStatus: filter, page: 1, pageSize: 100, sortBy: "created_at" as const, sortDir: "desc" as const, include_photos: false };
      return typeof window !== "undefined" ? api.post("/members/list", payload) : fetchMembers({ data: payload });
    },
  });

  const rows = (data?.items ?? []) as unknown as Array<{
    id: string;
    member_number: string;
    full_name: string;
    mobile: string;
    joined_date: string;
    kyc_status: string;
  }>;

  return (
    <>
      <PageHeader title="KYC verification" description="Approve, reject or re-open member KYC records." />

      <div className="mb-4 flex flex-wrap gap-2">
        {[{ value: "all", label: "All" }, ...KYC_STATUSES].map((s) => (
          <Button
            key={s.value}
            size="sm"
            variant={filter === s.value ? "default" : "outline"}
            onClick={() => setFilter(s.value)}
          >
            {s.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3">KYC state</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr>
                    <td colSpan={5} className="p-4">
                      <Skeleton className="h-20 w-full" />
                    </td>
                  </tr>
                )}
                {!isLoading && rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                      Nothing in this queue.
                    </td>
                  </tr>
                )}
                {rows.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="px-4 py-3">
                      <Link to="/members/$id" params={{ id: m.id }} className="font-medium text-accent hover:underline">
                        {m.full_name}
                      </Link>
                      <div className="tabular text-xs text-muted-foreground">{m.member_number}</div>
                    </td>
                    <td className="tabular px-4 py-3">{m.mobile}</td>
                    <td className="px-4 py-3">{formatDate(m.joined_date)}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className="capitalize">{m.kyc_status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          onClick={async () => {
                            try {
                              await changeKyc({ data: { memberId: m.id, kyc_status: "verified" } });
                              await queryClient.invalidateQueries({ queryKey: ["kyc-queue"] });
                              toast.success("KYC verified");
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Not permitted");
                            }
                          }}
                        >
                          Verify
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await changeKyc({ data: { memberId: m.id, kyc_status: "rejected" } });
                              await queryClient.invalidateQueries({ queryKey: ["kyc-queue"] });
                              toast.success("KYC rejected");
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Not permitted");
                            }
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
