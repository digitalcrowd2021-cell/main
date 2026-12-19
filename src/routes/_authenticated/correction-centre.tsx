import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { History, Search, ShieldAlert, ShieldCheck, SlidersHorizontal, Wrench } from "lucide-react";
import { api } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { ExportActions } from "@/components/export-actions";
import { CorrectionModal, type CorrectionTarget } from "@/components/correction-centre-modal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/correction-centre")({
  head: () => ({
    meta: [{ title: "Correction Centre | Super Admin" }],
  }),
  component: CorrectionCentrePage,
});

const MODULES = [
  { value: "all", label: "All Modules" },
  { value: "members", label: "Member Corrections" },
  { value: "membership_fee", label: "Membership Corrections" },
  { value: "share_capital", label: "Share Capital Corrections" },
  { value: "savings", label: "Savings Corrections" },
  { value: "fixed_deposit", label: "Fixed Deposit Corrections" },
  { value: "recurring_deposit", label: "Recurring Deposit Corrections" },
  { value: "daily_deposit", label: "Daily Deposit Corrections" },
  { value: "loans", label: "Loan Corrections" },
  { value: "fund_transfer", label: "Fund Transfer Corrections" },
  { value: "accounting", label: "Accounting Corrections" },
  { value: "cash_bank", label: "Cash & Bank Corrections" },
  { value: "products", label: "Product & Config Changes" },
  { value: "settings", label: "Account Heads & Period Locks" },
];

function CorrectionCentrePage() {
  const { session } = useSession();
  const isSuperAdmin = Boolean(session?.roles?.includes("super_admin"));

  const [tab, setTab] = useState<"search" | "history" | "versions">("search");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [activeTarget, setActiveTarget] = useState<CorrectionTarget | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const searchQ = useQuery({
    queryKey: ["correction-centre-search", moduleFilter, submittedSearch],
    enabled: isSuperAdmin && tab === "search",
    queryFn: () =>
      api.post<{ items: any[] }>("/correction-centre/search", {
        query: submittedSearch,
        module: moduleFilter,
      }),
  });

  const historyQ = useQuery({
    queryKey: ["correction-centre-history", moduleFilter, submittedSearch],
    enabled: isSuperAdmin && tab === "history",
    queryFn: () =>
      api.post<{ items: any[] }>("/correction-centre/history", {
        module: moduleFilter,
        search: submittedSearch,
      }),
  });

  const versionsQ = useQuery({
    queryKey: ["correction-centre-versions"],
    enabled: isSuperAdmin && tab === "versions",
    queryFn: () => api.post<{ items: any[] }>("/correction-centre/config-versions", {}),
  });

  if (!isSuperAdmin) {
    return (
      <div className="p-6">
        <Card className="border-destructive/40">
          <CardContent className="flex items-center gap-3 py-8 text-destructive">
            <ShieldAlert className="size-6" />
            <div>
              <p className="font-semibold">Access Restricted</p>
              <p className="text-sm text-muted-foreground">
                Only Super Admin accounts are authorized to access the Correction Centre.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const items: any[] = searchQ.data?.items ?? [];
  const history: any[] = historyQ.data?.items ?? [];
  const versions: any[] = versionsQ.data?.items ?? [];

  const openCorrection = (item: any) => {
    setActiveTarget({
      module: item.module,
      record_id: item.record_id,
      record_ref: item.record_ref,
      title: item.title,
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Correction Centre"
        description="Super Admin-only centralized edit, financial adjustment, reversal, and configuration versioning hub."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={tab === "search" ? "default" : "outline"}
              size="sm"
              onClick={() => setTab("search")}
            >
              <Wrench className="mr-1.5 size-4" /> Find & Correct
            </Button>
            <Button
              variant={tab === "history" ? "default" : "outline"}
              size="sm"
              onClick={() => setTab("history")}
            >
              <History className="mr-1.5 size-4" /> Correction History
            </Button>
            <Button
              variant={tab === "versions" ? "default" : "outline"}
              size="sm"
              onClick={() => setTab("versions")}
            >
              <SlidersHorizontal className="mr-1.5 size-4" /> Config Versions
            </Button>
          </div>
        }
      />

      {/* Search & Filter Bar */}
      <Card>
        <CardContent className="pt-6">
          <form
            className="flex flex-col gap-3 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              setSubmittedSearch(searchQuery);
            }}
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by member name, MEM ID, mobile, account number, receipt or voucher…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger className="w-full sm:w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODULES.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="submit">Search</Button>
          </form>
        </CardContent>
      </Card>

      {tab === "search" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-primary" /> Eligible Records ({items.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Module</TableHead>
                  <TableHead>Record / Account</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead className="text-right">Amount / Rate</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      {searchQ.isLoading ? "Searching records…" : "No matching records found."}
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((it) => (
                    <TableRow key={`${it.module}-${it.record_id}`}>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize">
                          {it.module.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">{it.title}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{it.subtitle}</TableCell>
                      <TableCell className="text-right font-mono">
                        {it.amount !== null && it.amount !== undefined
                          ? it.module === "products"
                            ? `${it.amount}%`
                            : formatCurrency(Number(it.amount))
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => openCorrection(it)}>
                          Correct / Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "history" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Immutable Correction Audit Trail ({history.length})</CardTitle>
            <ExportActions<any>
              fileName="correction-history"
              reportTitle="Super Admin Correction History"
              rows={history}
              columns={[
                { header: "Correction #", value: (r) => r.correction_number },
                { header: "Date", value: (r) => formatDateTime(r.created_at) },
                { header: "Module", value: (r) => r.module },
                { header: "Action", value: (r) => r.action_type },
                { header: "Ref", value: (r) => r.record_ref },
                { header: "Diff", value: (r) => r.difference_amount },
                { header: "Reason", value: (r) => r.reason },
                { header: "Super Admin", value: (r) => r.super_admin_name },
              ]}
            />
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Correction #</TableHead>
                  <TableHead>Module & Action</TableHead>
                  <TableHead>Record Ref</TableHead>
                  <TableHead className="text-right">Diff Amount</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Super Admin</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      {historyQ.isLoading ? "Loading correction history…" : "No corrections recorded yet."}
                    </TableCell>
                  </TableRow>
                ) : (
                  history.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="font-mono text-xs">{h.correction_number}</TableCell>
                      <TableCell>
                        <div className="text-xs font-medium capitalize">{h.module.replace(/_/g, " ")}</div>
                        <div className="text-[11px] text-muted-foreground">{h.action_type}</div>
                      </TableCell>
                      <TableCell className="text-xs">{h.record_ref || h.account_number || h.record_id}</TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatCurrency(Number(h.difference_amount ?? 0))}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs" title={h.reason}>
                        {h.reason}
                      </TableCell>
                      <TableCell className="text-xs">{h.super_admin_name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{formatDateTime(h.created_at)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "versions" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Product & Configuration Version History ({versions.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entity</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Effective Date</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Changed By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      No configuration versions recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  versions.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-medium">{v.entity_code}</TableCell>
                      <TableCell><Badge variant="outline">v{v.version_number}</Badge></TableCell>
                      <TableCell className="text-xs">{v.effective_date}</TableCell>
                      <TableCell className="text-xs">{v.reason}</TableCell>
                      <TableCell className="text-xs">{v.changed_by_name || v.changed_by}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <CorrectionModal target={activeTarget} open={modalOpen} onOpenChange={setModalOpen} />
    </div>
  );
}
