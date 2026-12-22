import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { Award, Download, PieChart, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { listShareAccounts, listShareTransactions, recordShareTransaction } from "@/lib/shares.functions";
import { useSession } from "@/hooks/use-session";
import { ReversalDialog } from "@/components/reversal-dialog";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { MemberPicker } from "@/components/member-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/shares/")({
  head: () => ({
    meta: [
      { title: "Share Capital | Co-operative Society Management System" },
      { name: "description", content: "Record share purchases, transfers and refunds with an auditable share ledger." },
      { property: "og:title", content: "Share Capital Ledger" },
      { property: "og:description", content: "Share accounts, transactions and certificates for society members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="share_capital" action="view">
      <SharesPage />
    </PermissionGate>
  ),
});

type AccountRow = {
  id: string;
  account_number: string;
  shares_count: number;
  share_value: number;
  total_amount: number;
  status: string;
  members: { id: string; member_number: string; full_name: string; mobile: string; status: string };
};

type TxnRow = {
  id: string;
  txn_number: string;
  txn_date: string;
  txn_type: string;
  shares_count: number;
  share_value: number;
  amount: number;
  balance_shares: number;
  payment_mode: string;
  remarks: string | null;
  members: { member_number: string; full_name: string } | null;
  is_reversed?: boolean;
  is_adjustment?: boolean;
  reversal_of?: string | null;
};

const typeTone: Record<string, string> = {
  purchase: "bg-success/10 text-success border-success/30",
  transfer_out: "bg-accent/10 text-accent border-accent/30",
  refund: "bg-warning/10 text-warning border-warning/30",
  cancellation: "bg-destructive/10 text-destructive border-destructive/30",
};

function SharesPage() {
  const { session, can } = useSession();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");

  const fetchAccounts = useServerFn(listShareAccounts);
  const fetchTxns = useServerFn(listShareTransactions);

  const accountsQuery = useQuery({
    queryKey: ["share-accounts", search],
    queryFn: () => (typeof window !== "undefined" ? api.post("/shares/list", { search }) : fetchAccounts({ data: { search } })),
  });
  const txnQuery = useQuery({
    queryKey: ["share-txns"],
    queryFn: () => (typeof window !== "undefined" ? api.post("/shares/transactions", {}) : fetchTxns({ data: {} })),
  });

  const accounts = (accountsQuery.data?.items ?? []) as unknown as AccountRow[];
  const txns = (txnQuery.data ?? []) as unknown as TxnRow[];

  const accountColumns: ExportColumn<AccountRow>[] = [
    { header: "Share A/c", value: (r) => r.account_number },
    { header: "Member No.", value: (r) => r.members.member_number },
    { header: "Member", value: (r) => r.members.full_name },
    { header: "Shares", value: (r) => r.shares_count },
    { header: "Face value", value: (r) => r.share_value },
    { header: "Total", value: (r) => r.total_amount },
    { header: "Status", value: (r) => r.status },
  ];

  return (
    <>
      <PageHeader
        title="Share Capital"
        description="Share accounts, purchases, transfers and refunds — every entry posts to the journal."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/shares/certificates">
                <Award className="mr-1.5 size-4" /> Certificates
              </Link>
            </Button>
            <Button variant="outline" onClick={() => exportToCsv("share-accounts", accountColumns, accounts)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Co-operative Society",
                    reportTitle: "Share Capital Register",
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  accountColumns,
                  accounts,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print / PDF
            </Button>
            <ShareTransactionDialog />
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Share accounts" value={formatNumber(accounts.length)} />
        <StatCard label="Total shares held" value={formatNumber(accountsQuery.data?.totals.shares ?? 0)} />
        <StatCard label="Paid-up share capital" value={formatCurrency(accountsQuery.data?.totals.amount ?? 0)} accent />
      </div>

      <Tabs defaultValue="accounts">
        <TabsList>
          <TabsTrigger value="accounts">Share accounts</TabsTrigger>
          <TabsTrigger value="ledger">Share ledger</TabsTrigger>
        </TabsList>

        <TabsContent value="accounts" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <Input
                placeholder="Search by member, number or share account"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="max-w-sm"
              />
            </CardHeader>
            <CardContent className="p-0">
              {accountsQuery.isLoading ? (
                <div className="space-y-2 p-4">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="p-3 text-left">Share A/c</th>
                        <th className="p-3 text-left">Member</th>
                        <th className="p-3 text-right">Shares</th>
                        <th className="p-3 text-right">Face value</th>
                        <th className="p-3 text-right">Paid-up</th>
                        <th className="p-3 text-left">Status</th>
                        <th className="p-3" />
                      </tr>
                    </thead>
                    <tbody>
                      {accounts.map((r) => (
                        <tr key={r.id} className="border-t hover:bg-muted/40">
                          <td className="p-3 font-medium">{r.account_number}</td>
                          <td className="p-3">
                            <Link to="/members/$id" params={{ id: r.members.id }} className="hover:underline">
                              {r.members.full_name}
                            </Link>
                            <div className="text-xs text-muted-foreground">{r.members.member_number}</div>
                          </td>
                          <td className="p-3 text-right tabular-nums">{formatNumber(r.shares_count)}</td>
                          <td className="p-3 text-right tabular-nums">{formatCurrency(r.share_value)}</td>
                          <td className="p-3 text-right font-medium tabular-nums">{formatCurrency(r.total_amount)}</td>
                          <td className="p-3">
                            <Badge variant="outline" className="capitalize">
                              {r.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-right">
                            <Button variant="ghost" size="sm" asChild>
                              <Link to="/ledger/$memberId" params={{ memberId: r.members.id }}>
                                Ledger
                              </Link>
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {accounts.length === 0 && (
                        <tr>
                          <td colSpan={7} className="p-10 text-center text-muted-foreground">
                            No share accounts yet — record a share purchase to get started.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger" className="mt-4">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="p-3 text-left">Txn no.</th>
                      <th className="p-3 text-left">Date</th>
                      <th className="p-3 text-left">Member</th>
                      <th className="p-3 text-left">Type</th>
                      <th className="p-3 text-right">Shares</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3 text-right">Balance shares</th>
                      <th className="p-3 text-left">Mode</th>
                      <th className="p-3 text-right">Correct</th>
                    </tr>
                  </thead>
                  <tbody>
                    {txns.map((t) => (
                      <tr key={t.id} className="border-t hover:bg-muted/40">
                        <td className="p-3 font-medium">
                          {t.txn_number}
                          {Boolean(t.is_reversed) && (
                            <Badge variant="destructive" className="ml-2 text-[10px]">
                              reversed
                            </Badge>
                          )}
                        </td>
                        <td className="p-3">{formatDate(t.txn_date)}</td>
                        <td className="p-3">
                          {t.members?.full_name}
                          <div className="text-xs text-muted-foreground">{t.members?.member_number}</div>
                        </td>
                        <td className="p-3">
                          <Badge variant="outline" className={`capitalize ${typeTone[t.txn_type] ?? ""}`}>
                            {t.txn_type.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className={`p-3 text-right tabular-nums ${t.is_reversed ? "line-through opacity-60" : ""}`}>
                          {formatNumber(t.shares_count)}
                        </td>
                        <td className={`p-3 text-right tabular-nums ${t.is_reversed ? "line-through opacity-60" : ""}`}>
                          {formatCurrency(t.amount)}
                        </td>
                        <td className="p-3 text-right tabular-nums">{formatNumber(t.balance_shares)}</td>
                        <td className="p-3 capitalize">{t.payment_mode}</td>
                        <td className="p-3 text-right">
                          {can("share_capital", "approve") && !t.is_adjustment && !t.reversal_of && (
                            <ReversalDialog
                              kind="share"
                              transactionId={t.id}
                              reference={t.txn_number}
                              disabled={t.is_reversed}
                              onDone={() => {
                                void queryClient.invalidateQueries({ queryKey: ["share-transactions"] });
                                void queryClient.invalidateQueries({ queryKey: ["share-accounts"] });
                              }}
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                    {txns.length === 0 && (
                      <tr>
                        <td colSpan={9} className="p-10 text-center text-muted-foreground">
                          No share transactions recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}

function StatCard({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : undefined}>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function ShareTransactionDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [txnType, setTxnType] = useState("purchase");
  const [shares, setShares] = useState("10");
  const [shareValue, setShareValue] = useState("100");
  const [mode, setMode] = useState("cash");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState("");

  const record = useServerFn(recordShareTransaction);
  const mutation = useMutation({
    mutationFn: () =>
      record({
        data: {
          member_id: memberId,
          txn_type: txnType as "purchase",
          shares_count: Number(shares),
          share_value: Number(shareValue),
          payment_mode: mode as "cash",
          counterparty_member_id: counterparty,
          txn_date: date,
          remarks,
        },
      }),
    onSuccess: (res) => {
      toast.success(
        `${txnType === "purchase" ? "Shares issued" : "Transaction recorded"} — ${res.txn_number}${
          res.certificate_number ? ` · Certificate ${res.certificate_number}` : ""
        }`,
      );
      queryClient.invalidateQueries({ queryKey: ["share-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["share-txns"] });
      queryClient.invalidateQueries({ queryKey: ["share-certificates"] });
      setOpen(false);
      setMemberId("");
      setRemarks("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const amount = Number(shares || 0) * Number(shareValue || 0);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-1.5 size-4" /> Share transaction
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PieChart className="size-4 text-primary" /> Record share transaction
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="mb-1.5 block">Member</Label>
            <MemberPicker value={memberId} onChange={(id) => setMemberId(id)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Transaction type</Label>
              <Select value={txnType} onValueChange={setTxnType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="purchase">Purchase</SelectItem>
                  <SelectItem value="transfer_out">Transfer to member</SelectItem>
                  <SelectItem value="refund">Refund</SelectItem>
                  <SelectItem value="cancellation">Cancellation</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block">Payment mode</Label>
              <Select value={mode} onValueChange={setMode}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank</SelectItem>
                  <SelectItem value="adjustment">Adjustment</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {txnType === "transfer_out" && (
            <div>
              <Label className="mb-1.5 block">Transfer to member</Label>
              <MemberPicker value={counterparty} onChange={(id) => setCounterparty(id)} />
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="mb-1.5 block">Shares</Label>
              <Input type="number" min={1} value={shares} onChange={(e) => setShares(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1.5 block">Face value</Label>
              <Input type="number" min={1} value={shareValue} onChange={(e) => setShareValue(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1.5 block">Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block">Remarks</Label>
            <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional note" />
          </div>
          <div className="rounded-md bg-muted/60 px-3 py-2 text-sm">
            Transaction amount <span className="font-semibold">{formatCurrency(amount)}</span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button disabled={!memberId || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? "Posting…" : "Post transaction"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
