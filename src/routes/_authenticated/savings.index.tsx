import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeftRight, Download, WalletMinimal, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { listSavingsAccounts, openSavingsAccount, postSavingsTransaction } from "@/lib/savings.functions";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { SavingsActions } from "@/components/savings-actions";
import { MemberPicker } from "@/components/member-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";
import type { ThermalReceiptData } from "@/lib/thermal-print";
import { ThermalReceiptDialog } from "@/components/thermal-receipt-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  MonthlySavingsReportsTab,
  SavingsLedgerTab,
  SavingsOverviewSummaryStrip,
} from "@/components/deposits-ledger-tabs";

export const Route = createFileRoute("/_authenticated/savings/")({
  head: () => ({
    meta: [
      { title: "Savings Accounts | Co-operative Society Management System" },
      { name: "description", content: "Open savings accounts, post deposits, withdrawals and transfers with receipts." },
      { property: "og:title", content: "Savings Accounts" },
      { property: "og:description", content: "Member savings with auto account numbers and receipt-numbered transactions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="savings" action="view">
      <SavingsPage />
    </PermissionGate>
  ),
});

export type SavingsAccountRow = {
  id: string;
  account_number: string;
  balance: number;
  interest_rate: number;
  status: string;
  opened_date: string;
  members: { id: string; member_number: string; full_name: string; mobile: string; status: string };
};

function SavingsPage() {
  const { session, can } = useSession();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const fetchAccounts = useServerFn(listSavingsAccounts);
  const { data, isLoading } = useQuery({
    queryKey: ["savings-accounts", search, status],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/savings/list", { search, status })
        : fetchAccounts({ data: { search, status } }),
  });

  const rows = (data?.items ?? []) as unknown as SavingsAccountRow[];
  const columns: ExportColumn<SavingsAccountRow>[] = [
    { header: "Account No.", value: (r) => r.account_number },
    { header: "Member No.", value: (r) => r.members.member_number },
    { header: "Member", value: (r) => r.members.full_name },
    { header: "Balance", value: (r) => r.balance },
    { header: "Interest %", value: (r) => r.interest_rate },
    { header: "Opened", value: (r) => formatDate(r.opened_date) },
    { header: "Status", value: (r) => r.status },
  ];

  return (
    <>
      <PageHeader
        title="Savings"
        description="Member savings accounts with automatic numbering, receipts and journal postings."
        actions={
          <>
            <Button variant="outline" onClick={() => exportToCsv("savings-accounts", columns, rows)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Co-operative Society",
                    reportTitle: "Savings Account Register",
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  columns,
                  rows,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print / PDF
            </Button>
            <SavingsActions />
            {can("savings", "create") && <OpenAccountDialog />}
          </>
        }
      />

      <Tabs defaultValue="overview" className="space-y-5">
        <TabsList className="grid w-full max-w-2xl grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="deposits">Deposit History</TabsTrigger>
          <TabsTrigger value="withdrawals">Withdrawal History</TabsTrigger>
          <TabsTrigger value="monthly">Monthly Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <SavingsOverviewSummaryStrip />

          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Stat label="Accounts" value={formatNumber(rows.length)} />
            <Stat label="Active accounts" value={formatNumber(rows.filter((r) => r.status === "active").length)} />
            <Stat label="Total deposits held" value={formatCurrency(data?.totalBalance ?? 0)} accent />
          </div>

          <Card>
        <CardHeader className="flex flex-row flex-wrap gap-3 pb-3">
          <Input
            placeholder="Search member or account number"
            className="max-w-xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {can("savings", "create") && <TransactionDialog accounts={rows} />}
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="dormant">Dormant</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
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
                    <th className="p-3 text-left">Account No.</th>
                    <th className="p-3 text-left">Member</th>
                    <th className="p-3 text-right">Balance</th>
                    <th className="p-3 text-right">Interest</th>
                    <th className="p-3 text-left">Opened</th>
                    <th className="p-3 text-left">Status</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t hover:bg-muted/40">
                      <td className="p-3 font-medium">{r.account_number}</td>
                      <td className="p-3">
                        <Link to="/members/$id" params={{ id: r.members.id }} className="hover:underline">
                          {r.members.full_name}
                        </Link>
                        <div className="text-xs text-muted-foreground">{r.members.member_number}</div>
                      </td>
                      <td className="p-3 text-right font-medium tabular-nums">{formatCurrency(r.balance)}</td>
                      <td className="p-3 text-right tabular-nums">{r.interest_rate}%</td>
                      <td className="p-3">{formatDate(r.opened_date)}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="capitalize">
                          {r.status}
                        </Badge>
                      </td>
                      <td className="p-3 text-right">
                        <Button size="sm" variant="ghost" asChild>
                          <Link to="/savings/$id" params={{ id: r.id }}>
                            Passbook
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-muted-foreground">
                        No savings accounts yet — open one for a member.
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

        <TabsContent value="deposits">
          <SavingsLedgerTab tabScope="deposits" />
        </TabsContent>

        <TabsContent value="withdrawals">
          <SavingsLedgerTab tabScope="withdrawals" />
        </TabsContent>

        <TabsContent value="monthly">
          <MonthlySavingsReportsTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : undefined}>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function OpenAccountDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [rate, setRate] = useState("4");
  const [openedDate, setOpenedDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("500");
  const [mode, setMode] = useState("cash");

  const openAccount = useServerFn(openSavingsAccount);
  const mutation = useMutation({
    mutationFn: () =>
      openAccount({
        data: {
          member_id: memberId,
          interest_rate: Number(rate),
          opened_date: openedDate,
          opening_amount: Number(amount || 0),
          payment_mode: mode as "cash",
        },
      }),
    onSuccess: (res) => {
      toast.success(`Savings account ${res.account_number} opened`);
      queryClient.invalidateQueries({ queryKey: ["savings-accounts"] });
      setOpen(false);
      setMemberId("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-1.5 size-4" /> Open Account
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <WalletMinimal className="size-4 text-primary" /> Open savings account
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="mb-1.5 block">Member</Label>
            <MemberPicker value={memberId} onChange={(id) => setMemberId(id)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Interest rate (% p.a.)</Label>
              <Input type="number" step="0.25" value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1.5 block">Opened on</Label>
              <Input type="date" value={openedDate} onChange={(e) => setOpenedDate(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1.5 block">Opening deposit</Label>
              <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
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
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button disabled={!memberId || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? "Opening…" : "Open account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TransactionDialog({
  accounts,
  fixedAccountId,
  trigger,
}: {
  accounts: SavingsAccountRow[];
  fixedAccountId?: string;
  trigger?: React.ReactNode;
}) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [accountId, setAccountId] = useState(fixedAccountId ?? "");
  const [counterparty, setCounterparty] = useState("");
  const [txnType, setTxnType] = useState("transfer_out");
  const [amount, setAmount] = useState("1000");
  const [mode, setMode] = useState("cash");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState("");
  const [receiptData, setReceiptData] = useState<ThermalReceiptData | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const fetchMemberSavings = useServerFn(listSavingsAccounts);
  const memberAccountsQuery = useQuery({
    queryKey: ["member-savings-accounts", selectedMemberId],
    queryFn: () => fetchMemberSavings({ data: { member_id: selectedMemberId } }),
    enabled: Boolean(selectedMemberId && !fixedAccountId),
  });
  const memberAccounts = ((memberAccountsQuery.data as { items?: SavingsAccountRow[] } | undefined)?.items ?? []);

  useEffect(() => {
    if (!fixedAccountId && selectedMemberId && memberAccounts.length > 0) {
      const active = memberAccounts.find((a) => a.status === "active") ?? memberAccounts[0];
      if (active && !memberAccounts.some((a) => a.id === accountId)) {
        setAccountId(active.id);
      }
    }
  }, [fixedAccountId, selectedMemberId, memberAccounts, accountId]);

  const activeAccountList = !fixedAccountId && selectedMemberId ? memberAccounts : accounts;
  const selectedAcc =
    activeAccountList.find((a) => a.id === accountId) ??
    accounts.find((a) => a.id === accountId) ??
    null;

  const post = useServerFn(postSavingsTransaction);
  const mutation = useMutation({
    mutationFn: () =>
      post({
        data: {
          savings_account_id: accountId,
          txn_type: txnType as "transfer_out" | "charge" | "interest",
          amount: Number(amount),
          payment_mode: (txnType === "transfer_out" ? "transfer" : mode) as "cash",
          counterparty_account_id: counterparty,
          txn_date: date,
          narration,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Posted — receipt ${res.receipt_number}. New balance ${formatCurrency(res.balance)}`);
      const acc = selectedAcc;
      if (acc) {
        setReceiptData({
          receiptNumber: res.receipt_number,
          txnNumber: res.txn_number,
          txnDate: new Date(),
          txnType,
          paymentMode: txnType === "transfer_out" ? "transfer" : mode,
          amount: Number(amount),
          previousBalance: Number(acc.balance),
          newBalance: Number(res.balance),
          accountNumber: acc.account_number,
          memberNumber: acc.members.member_number,
          memberName: acc.members.full_name,
          narration: narration.trim() || null,
        });
        setReceiptOpen(true);
      }
      queryClient.invalidateQueries({ queryKey: ["savings-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["savings-statement"] });
      setOpen(false);
      setNarration("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline">
            <ArrowLeftRight className="mr-1.5 size-4" /> Other transactions
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Post savings transaction</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {!fixedAccountId && (
            <>
              <div>
                <Label className="mb-1.5 block">Search Member / Savings Account #</Label>
                <MemberPicker
                  value={selectedMemberId}
                  placeholder="Search by member name, ID, mobile or savings A/c #"
                  onChange={(id) => {
                    setSelectedMemberId(id);
                    setAccountId("");
                  }}
                />
              </div>
              <div>
                <Label className="mb-1.5 block">Savings Account</Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        selectedMemberId && memberAccountsQuery.isLoading
                          ? "Loading member savings accounts…"
                          : "Select savings account"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {activeAccountList.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.account_number} — {a.members.full_name} ({formatCurrency(a.balance)} · {a.status})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          {selectedAcc && (
            <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/40 p-2.5 text-xs">
              <div>
                <span className="text-muted-foreground">Member:</span>{" "}
                <strong>{selectedAcc.members.full_name} ({selectedAcc.members.member_number})</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Account #:</span>{" "}
                <strong>{selectedAcc.account_number}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Available Balance:</span>{" "}
                <strong className="text-primary tabular-nums">{formatCurrency(selectedAcc.balance)}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Status / Rate:</span>{" "}
                <strong className="capitalize">{selectedAcc.status}</strong> ({selectedAcc.interest_rate}% p.a.)
              </div>
              {selectedAcc.opened_date && (
                <div className="col-span-2">
                  <span className="text-muted-foreground">Opened:</span>{" "}
                  <strong>{formatDate(selectedAcc.opened_date)}</strong>
                </div>
              )}
              {selectedAcc.status !== "active" && (
                <p className="col-span-2 font-medium text-destructive">
                  This account is {selectedAcc.status} and cannot accept transactions.
                </p>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Type</Label>
              <Select value={txnType} onValueChange={setTxnType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="transfer_out">Transfer to account</SelectItem>
                  <SelectItem value="interest">Interest credit</SelectItem>
                  <SelectItem value="charge">Service charge</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block">Amount</Label>
              <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
              <AmountInWords value={amount} />
            </div>
          </div>
          {txnType === "transfer_out" && (
            <div>
              <Label className="mb-1.5 block">Beneficiary account</Label>
              <Select value={counterparty} onValueChange={setCounterparty}>
                <SelectTrigger>
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.account_number} — {a.members.full_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Mode</Label>
              <Select value={mode} onValueChange={setMode} disabled={txnType === "transfer_out"}>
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
            <div>
              <Label className="mb-1.5 block">Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block">Narration</Label>
            <Input value={narration} onChange={(e) => setNarration(e.target.value)} placeholder="Optional" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            disabled={
              !accountId ||
              !amount ||
              Number(amount) <= 0 ||
              selectedAcc?.status !== "active" ||
              ((txnType === "withdrawal" || txnType === "transfer_out" || txnType === "charge") &&
                selectedAcc != null &&
                Number(amount) > Number(selectedAcc.balance)) ||
              mutation.isPending
            }
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Posting…" : "Post transaction"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <ThermalReceiptDialog
      open={receiptOpen}
      onOpenChange={setReceiptOpen}
      society={session?.society ?? null}
      receipt={receiptData}
    />
    </>
  );
}
