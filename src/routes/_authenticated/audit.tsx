import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Printer } from "lucide-react";
import { listAuditLogs } from "@/lib/audit.functions";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PERMISSION_ACTIONS, PERMISSION_MODULES } from "@/lib/constants";
import { formatDateTime, formatNumber } from "@/lib/format";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/audit")({
  head: () => ({
    meta: [
      { title: "Audit Log | Co-operative Society Management System" },
      { name: "description", content: "Immutable record of every sensitive action performed in the system." },
      { property: "og:title", content: "Audit Log" },
      { property: "og:description", content: "Immutable record of every sensitive action in the system." },
    ],
  }),
  component: () => (
    <PermissionGate module="audit" action="view">
      <AuditPage />
    </PermissionGate>
  ),
});

type Log = {
  id: string;
  created_at: string;
  user_name: string | null;
  action: string;
  module: string;
  description: string | null;
  record_id: string | null;
};

function AuditPage() {
  const { session } = useSession();
  const [search, setSearch] = useState("");
  const [module, setModule] = useState("all");
  const [action, setAction] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const fetchLogs = useServerFn(listAuditLogs);
  const { data, isLoading } = useQuery({
    queryKey: ["audit", search, module, action, page],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/audit/list", { search, module, action, page, pageSize })
        : fetchLogs({ data: { search, module, action, page, pageSize } }),
  });

  const rows = (data?.items ?? []) as unknown as Log[];
  const columns: ExportColumn<Log>[] = [
    { header: "Timestamp", value: (r) => formatDateTime(r.created_at) },
    { header: "User", value: (r) => r.user_name ?? "System" },
    { header: "Module", value: (r) => r.module },
    { header: "Action", value: (r) => r.action },
    { header: "Description", value: (r) => r.description },
    { header: "Record", value: (r) => r.record_id },
  ];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));

  return (
    <>
      <PageHeader
        title="Audit log"
        description={`${formatNumber(data?.total ?? 0)} recorded actions — entries can never be edited or deleted`}
        actions={
          <>
            <Button variant="outline" onClick={() => exportToCsv("audit-log", columns, rows)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Co-operative Society",
                    reportTitle: "Audit Trail Report",
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  columns,
                  rows,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print / PDF
            </Button>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="grid gap-3 p-4 md:grid-cols-3">
          <Input
            placeholder="Search description"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={module}
            onChange={(e) => {
              setPage(1);
              setModule(e.target.value);
            }}
          >
            <option value="all">All modules</option>
            {PERMISSION_MODULES.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={action}
            onChange={(e) => {
              setPage(1);
              setAction(e.target.value);
            }}
          >
            <option value="all">All actions</option>
            {PERMISSION_ACTIONS.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Description</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr>
                    <td colSpan={5} className="p-4">
                      <Skeleton className="h-24 w-full" />
                    </td>
                  </tr>
                )}
                {!isLoading && rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                      No audit entries match these filters.
                    </td>
                  </tr>
                )}
                {rows.map((log) => (
                  <tr key={log.id} className="border-t">
                    <td className="whitespace-nowrap px-4 py-2 text-muted-foreground">{formatDateTime(log.created_at)}</td>
                    <td className="px-4 py-2">{log.user_name ?? "System"}</td>
                    <td className="px-4 py-2 capitalize">{log.module}</td>
                    <td className="px-4 py-2">
                      <Badge variant="outline" className="capitalize">{log.action}</Badge>
                    </td>
                    <td className="px-4 py-2">{log.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>
    </>
  );
}
