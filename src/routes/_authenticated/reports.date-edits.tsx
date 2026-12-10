import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert, Search } from "lucide-react";
import { api } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { formatDate, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { ExportActions } from "@/components/export-actions";
import { QueryErrorBanner } from "@/components/ui/loading";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/reports/date-edits")({
  head: () => ({
    meta: [{ title: "Date Modification Report | Super Admin" }],
  }),
  component: DateModificationReport,
});

interface DateEditItem {
  id: string;
  record_id: string;
  reference: string;
  record_label: string;
  module: string;
  member_name: string;
  account_number: string;
  old_date: string;
  new_date: string;
  reason: string;
  modified_by_name: string;
  ip_address: string;
  modified_at: string;
}

interface ReportResponse {
  items: DateEditItem[];
  total: number;
  page: number;
  pageSize: number;
  superAdmins: Array<{ id: string; full_name: string; email: string }>;
}

function DateModificationReport() {
  const { roles } = useSession();
  const isSuperAdmin = Array.isArray(roles) && roles.includes("super_admin");

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [module, setModule] = useState("all");
  const [adminId, setAdminId] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const report = useQuery({
    queryKey: ["date-edit-report", { from, to, module, adminId, search, page }],
    enabled: isSuperAdmin,
    queryFn: () =>
      api.post<ReportResponse>("/date-edit/report", {
        from: from || undefined,
        to: to || undefined,
        module,
        adminId,
        search: search || undefined,
        page,
        pageSize: 25,
      }),
  });

  if (!isSuperAdmin) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <ShieldAlert className="size-10 text-destructive" />
        <h1 className="text-xl font-semibold">Super Admin Access Required</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Only Super Admin accounts are authorized to view the business date modification audit report.
        </p>
      </div>
    );
  }

  const items = report.data?.items ?? [];
  const total = report.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Date Modification Report"
        description="Immutable audit trail of all Super Admin business date corrections."
        actions={
          <ExportActions
            module="reports"
            reportTitle="Super Admin Date Modification Report"
            fileName="unity-credit-date-modifications"
            range={from || to ? `${from || "Start"} to ${to || "Today"}` : "All dates"}
            rows={items}
            disabled={items.length === 0}
            columns={[
              { header: "Record ID", value: (r) => r.reference || r.record_id },
              { header: "Module", value: (r) => r.record_label },
              { header: "Member / Party", value: (r) => r.member_name },
              { header: "Account", value: (r) => r.account_number },
              { header: "Old Date", value: (r) => formatDate(r.old_date) },
              { header: "New Date", value: (r) => formatDate(r.new_date) },
              { header: "Reason", value: (r) => r.reason },
              { header: "Modified By", value: (r) => r.modified_by_name },
              { header: "IP Address", value: (r) => r.ip_address },
              { header: "Modified At", value: (r) => formatDateTime(r.modified_at) },
            ]}
          />
        }
      />

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label className="text-xs">From (Audit Date)</Label>
            <Input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">To (Audit Date)</Label>
            <Input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Module</Label>
            <Select
              value={module}
              onValueChange={(v) => {
                setModule(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All modules</SelectItem>
                <SelectItem value="members">Members</SelectItem>
                <SelectItem value="savings">Savings</SelectItem>
                <SelectItem value="deposits">Deposits (FD/RD/DD)</SelectItem>
                <SelectItem value="share_capital">Share Capital</SelectItem>
                <SelectItem value="loans">Loans</SelectItem>
                <SelectItem value="membership_fee">Membership Fees</SelectItem>
                <SelectItem value="expenses">Expenses</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Super Admin</Label>
            <Select
              value={adminId}
              onValueChange={(v) => {
                setAdminId(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Super Admins</SelectItem>
                {(report.data?.superAdmins ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Search Record / Member</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="ID, member, account…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-8"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {report.isError && (
        <QueryErrorBanner
          title="Could not load date modification report"
          message={report.error instanceof Error ? report.error.message : undefined}
          onRetry={() => void report.refetch()}
          isRetrying={report.isFetching}
        />
      )}

      <Card>
        <CardContent className="p-0">
          {report.isLoading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Record / Ref</TableHead>
                    <TableHead>Module</TableHead>
                    <TableHead>Member / Account</TableHead>
                    <TableHead>Old Date</TableHead>
                    <TableHead>New Date</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Modified By</TableHead>
                    <TableHead>Modified At</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-10 text-center text-sm text-muted-foreground">
                        No date modifications recorded for the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="font-mono text-xs font-medium">{row.reference}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {row.record_label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium">{row.member_name}</div>
                          <div className="text-muted-foreground">{row.account_number}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatDate(row.old_date)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-semibold text-primary">
                          {formatDate(row.new_date)}
                        </TableCell>
                        <TableCell className="max-w-xs text-xs">{row.reason}</TableCell>
                        <TableCell className="text-xs">
                          <div>{row.modified_by_name}</div>
                          <div className="text-[11px] text-muted-foreground">{row.ip_address}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatDateTime(row.modified_at)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {total > 25 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages} ({total} records)
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
