import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeftRight, Download, FileText, WalletMinimal, Plus, Printer, Settings2 } from "lucide-react";
import { toast } from "sonner";
import {
  listDepositAccounts,
  listDepositProducts,
  openDepositAccount,
  postDepositTransaction,
  saveDepositProduct,
} from "@/lib/deposits.functions";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { MemberPicker } from "@/components/member-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  MonthlySavingsReportsTab,
  SavingsLedgerTab,
  SavingsOverviewSummaryStrip,
} from "@/components/deposits-ledger-tabs";

export const Route = createFileRoute("/_authenticated/deposits/")({
  head: () => ({
    meta: [
      { title: "Deposits | Co-operative Society Management System" },
      { name: "description", content: "Daily, fixed and recurring deposit accounts with receipts and passbook ledgers." },
      { property: "og:title", content: "Deposit Accounts" },
      { property: "og:description", content: "Daily, fixed and recurring deposits with automatic account numbers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="deposits" action="view">
      <DepositsPage />
    </PermissionGate>
  ),
});

type DepositProduct = {
  id: string;
  code: string;
  name: string;
  product_type: string;
  interest_rate: number;
  min_amount: number;
  max_amount: number | null;
  min_tenure_months: number | null;
  max_tenure_months: number | null;
  installment_frequency: string;
  premature_penalty_rate: number;
  is_active: boolean;
};

export type DepositAccountRow = {
  id: string;
  account_number: string;
  deposit_type: string;
  principal_amount: number;
  installment_amount: number | null;
  balance: number;
  interest_rate: number;
  tenure_months: number | null;
  maturity_amount: number | null;
  maturity_date: string | null;
  status: string;
  opened_date: string;
  members: { id: string; member_number: string; full_name: string; mobile: string; status: string } | null;
  deposit_products: { code: string; name: string; product_type: string } | null;
};

function DepositsPage() {
  const { session } = useSession();
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");

  const fetchAccounts = useServerFn(listDepositAccounts);
  const fetchProducts = useServerFn(listDepositProducts);
  const { data, isLoading } = useQuery({
    queryKey: ["deposit-accounts", type, status, search],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/deposits/accounts/list", { type: type as "all", status, search })
        : fetchAccounts({ data: { type: type as "all", status, search } }),
  });
  const { data: productsData } = useQuery({
    queryKey: ["deposit-products"],
    queryFn: () => (typeof window !== "undefined" ? api.post("/deposits/products/list", {}) : fetchProducts()),
  });

  const rows = (data?.items ?? []) as unknown as DepositAccountRow[];
  const products = (productsData ?? []) as unknown as DepositProduct[];
  const totals = data?.totals ?? { accounts: 0, active: 0, balance: 0, maturity: 0 };

  const columns: ExportColumn<DepositAccountRow>[] = [
    { header: "Account No.", value: (r) => r.account_number },
    { header: "Type", value: (r) => r.deposit_type },
    { header: "Member No.", value: (r) => r.members?.member_number },
    { header: "Member", value: (r) => r.members?.full_name },
    { header: "Balance", value: (r) => r.balance },
    { header: "Rate", value: (r) => r.interest_rate },
    { header: "Maturity", value: (r) => r.maturity_amount },
    { header: "Maturity date", value: (r) => formatDate(r.maturity_date) },
    { header: "Status", value: (r) => r.status },
  ];

  return (
    <>
      <PageHeader
        title="Deposit Accounts"
        description="Daily deposit, fixed deposit and recurring deposit workflows with receipt-numbered collections."
        actions={
          <>
            <Button variant="outline" onClick={() => exportToCsv("deposit-accounts", columns, rows)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Co-operative Society",
                    reportTitle: "Deposit Account Register",
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  columns,
                  rows,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print / PDF
            </Button>
            <DepositProductDialog />
            <DepositTransactionDialog accounts={rows} />
            <OpenDepositDialog products={products} />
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

          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Accounts" value={formatNumber(totals.accounts)} />
            <Stat label="Active" value={formatNumber(totals.active)} />
            <Stat label="Deposits held" value={formatCurrency(totals.balance)} accent />
            <Stat label="Maturity value" value={formatCurrency(totals.maturity)} />
          </div>

          <Card>
        <CardHeader className="flex flex-row flex-wrap gap-3 pb-3">
          <Input
            placeholder="Search member or deposit account"
            className="max-w-xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All deposits</SelectItem>
              <SelectItem value="daily">Daily deposit</SelectItem>
              <SelectItem value="fixed">Fixed deposit</SelectItem>
              <SelectItem value="recurring">Recurring deposit</SelectItem>
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
              <SelectItem value="matured">Matured</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11 w-full" />)}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="p-3 text-left">Account</th>
                    <th className="p-3 text-left">Member</th>
                    <th className="p-3 text-left">Product</th>
                    <th className="p-3 text-right">Balance</th>
                    <th className="p-3 text-left">Terms</th>
                    <th className="p-3 text-left">Maturity</th>
                    <th className="p-3 text-left">Status</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t hover:bg-muted/40">
                      <td className="p-3 font-medium">{r.account_number}</td>
                      <td className="p-3">
                        {r.members?.full_name ?? "—"}
                        <div className="text-xs text-muted-foreground">{r.members?.member_number}</div>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className="capitalize">{r.deposit_type}</Badge>
                        <div className="text-xs text-muted-foreground">{r.deposit_products?.name}</div>
                      </td>
                      <td className="p-3 text-right tabular-nums">{formatCurrency(r.balance)}</td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {r.interest_rate}% · {r.tenure_months ?? "—"} mo
                        {r.installment_amount ? <div>{formatCurrency(r.installment_amount)} installment</div> : null}
                      </td>
                      <td className="p-3 text-xs">
                        {r.maturity_amount ? formatCurrency(r.maturity_amount) : "—"}
                        <div className="text-muted-foreground">{formatDate(r.maturity_date)}</div>
                      </td>
                      <td className="p-3"><Badge variant="outline" className="capitalize">{r.status}</Badge></td>
                      <td className="p-3 text-right">
                        <Button size="sm" variant="ghost" asChild>
                          <Link to="/deposits/$id" params={{ id: r.id }}>Ledger</Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-10 text-center text-muted-foreground">
                        <WalletMinimal className="mx-auto mb-2 size-7" /> No deposit accounts found.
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

function OpenDepositDialog({ products }: { products: DepositProduct[] }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [productId, setProductId] = useState("");
  const [amount, setAmount] = useState("1000");
  const [installment, setInstallment] = useState("500");
  const [tenure, setTenure] = useState("12");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState("cash");
  const [nominee, setNominee] = useState("");
  const [remarks, setRemarks] = useState("");
  const openAccount = useServerFn(openDepositAccount);
  const selected = products.find((p) => p.id === productId);

  const mutation = useMutation({
    mutationFn: () => openAccount({ data: {
      member_id: memberId,
      product_id: productId,
      amount: Number(amount || 0),
      installment_amount: selected?.product_type === "recurring" ? Number(installment || 0) : undefined,
      tenure_months: Number(tenure || 12),
      opened_date: date,
      payment_mode: mode as "cash" | "bank",
      nominee_name: nominee,
      remarks,
    } }),
    onSuccess: (res) => {
      toast.success(`Opened ${res.account_number}`);
      queryClient.invalidateQueries({ queryKey: ["deposit-accounts"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="mr-1.5 size-4" /> Open deposit</Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Open DD / FD / RD account</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label className="mb-1.5 block">Member</Label><MemberPicker value={memberId} onChange={(id) => setMemberId(id)} /></div>
          <div>
            <Label className="mb-1.5 block">Product</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
              <SelectContent>{products.filter((p) => p.is_active).map((p) => <SelectItem key={p.id} value={p.id}>{p.code} — {p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label className="mb-1.5 block">Opening amount</Label><Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} /><AmountInWords value={amount} /></div>
          {selected?.product_type === "recurring" && <div><Label className="mb-1.5 block">Installment amount</Label><Input type="number" min={1} value={installment} onChange={(e) => setInstallment(e.target.value)} /></div>}
          <div><Label className="mb-1.5 block">Tenure months</Label><Input type="number" min={1} value={tenure} onChange={(e) => setTenure(e.target.value)} /></div>
          <div><Label className="mb-1.5 block">Opened date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div>
            <Label className="mb-1.5 block">Payment mode</Label>
            <Select value={mode} onValueChange={setMode}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cash">Cash</SelectItem><SelectItem value="bank">Bank</SelectItem></SelectContent></Select>
          </div>
          <div><Label className="mb-1.5 block">Nominee</Label><Input value={nominee} onChange={(e) => setNominee(e.target.value)} /></div>
          <div className="sm:col-span-2"><Label className="mb-1.5 block">Remarks</Label><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={!memberId || !productId || mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? "Opening…" : "Open account"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DepositTransactionDialog({ accounts, fixedAccountId }: { accounts: DepositAccountRow[]; fixedAccountId?: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState(fixedAccountId ?? "");
  const [txnType, setTxnType] = useState("collection");
  const [amount, setAmount] = useState("100");
  const [mode, setMode] = useState("cash");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState("");
  const postTxn = useServerFn(postDepositTransaction);

  const mutation = useMutation({
    mutationFn: () => postTxn({ data: {
      deposit_account_id: accountId,
      txn_type: txnType as "collection" | "installment" | "deposit" | "interest" | "maturity" | "closure" | "refund" | "penalty",
      amount: Number(amount),
      payment_mode: mode as "cash" | "bank" | "transfer" | "adjustment",
      collection_date: date,
      txn_date: date,
      narration,
    } }),
    onSuccess: (res) => {
      toast.success(`Posted — receipt ${res.receipt_number}. Balance ${formatCurrency(res.balance)}`);
      queryClient.invalidateQueries({ queryKey: ["deposit-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["deposit-statement"] });
      setOpen(false);
      setNarration("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><ArrowLeftRight className="mr-1.5 size-4" /> Deposit transaction</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Post deposit transaction</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {!fixedAccountId && <div><Label className="mb-1.5 block">Account</Label><Select value={accountId} onValueChange={setAccountId}><SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger><SelectContent>{accounts.filter((a) => a.status === "active").map((a) => <SelectItem key={a.id} value={a.id}>{a.account_number} — {a.members?.full_name} ({formatCurrency(a.balance)})</SelectItem>)}</SelectContent></Select></div>}
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="mb-1.5 block">Type</Label><Select value={txnType} onValueChange={setTxnType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="collection">Daily collection</SelectItem><SelectItem value="installment">RD installment</SelectItem><SelectItem value="deposit">Additional deposit</SelectItem><SelectItem value="interest">Interest credit</SelectItem><SelectItem value="maturity">Maturity payout</SelectItem><SelectItem value="closure">Closure payout</SelectItem><SelectItem value="refund">Refund</SelectItem><SelectItem value="penalty">Penalty</SelectItem></SelectContent></Select></div>
            <div><Label className="mb-1.5 block">Amount</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} /><AmountInWords value={amount} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="mb-1.5 block">Mode</Label><Select value={mode} onValueChange={setMode}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cash">Cash</SelectItem><SelectItem value="bank">Bank</SelectItem><SelectItem value="adjustment">Adjustment</SelectItem></SelectContent></Select></div>
            <div><Label className="mb-1.5 block">Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          </div>
          <div><Label className="mb-1.5 block">Narration</Label><Input value={narration} onChange={(e) => setNarration(e.target.value)} /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={!accountId || mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? "Posting…" : "Post transaction"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DepositProductDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(true);
  const [values, setValues] = useState({ product_type: "daily", code: "DD", name: "Daily Deposit", interest_rate: "5", min_amount: "10", max_amount: "", min_tenure_months: "12", max_tenure_months: "60", installment_frequency: "daily", premature_penalty_rate: "1" });
  const save = useServerFn(saveDepositProduct);
  const mutation = useMutation({
    mutationFn: () => save({ data: { values: {
      product_type: values.product_type as "daily" | "fixed" | "recurring",
      code: values.code,
      name: values.name,
      interest_rate: Number(values.interest_rate),
      min_amount: Number(values.min_amount),
      max_amount: values.max_amount ? Number(values.max_amount) : null,
      min_tenure_months: values.min_tenure_months ? Number(values.min_tenure_months) : null,
      max_tenure_months: values.max_tenure_months ? Number(values.max_tenure_months) : null,
      installment_frequency: values.installment_frequency as "daily" | "weekly" | "monthly" | "onetime",
      premature_penalty_rate: Number(values.premature_penalty_rate),
      is_active: active,
    } } }),
    onSuccess: () => { toast.success("Deposit product saved"); queryClient.invalidateQueries({ queryKey: ["deposit-products"] }); setOpen(false); },
    onError: (e: Error) => toast.error(e.message),
  });
  const set = (key: keyof typeof values, value: string) => setValues((v) => ({ ...v, [key]: value }));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><Settings2 className="mr-1.5 size-4" /> Products</Button></DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Deposit product configuration</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label className="mb-1.5 block">Type</Label><Select value={values.product_type} onValueChange={(v) => set("product_type", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="daily">Daily</SelectItem><SelectItem value="fixed">Fixed</SelectItem><SelectItem value="recurring">Recurring</SelectItem></SelectContent></Select></div>
          <div><Label className="mb-1.5 block">Installment frequency</Label><Select value={values.installment_frequency} onValueChange={(v) => set("installment_frequency", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="daily">Daily</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="monthly">Monthly</SelectItem><SelectItem value="onetime">One-time</SelectItem></SelectContent></Select></div>
          <div><Label className="mb-1.5 block">Code</Label><Input value={values.code} onChange={(e) => set("code", e.target.value)} /></div>
          <div><Label className="mb-1.5 block">Name</Label><Input value={values.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div><Label className="mb-1.5 block">Interest % p.a.</Label><Input type="number" value={values.interest_rate} onChange={(e) => set("interest_rate", e.target.value)} /></div>
          <div><Label className="mb-1.5 block">Minimum amount</Label><Input type="number" value={values.min_amount} onChange={(e) => set("min_amount", e.target.value)} /></div>
          <div><Label className="mb-1.5 block">Minimum tenure months</Label><Input type="number" value={values.min_tenure_months} onChange={(e) => set("min_tenure_months", e.target.value)} /></div>
          <div><Label className="mb-1.5 block">Maximum tenure months</Label><Input type="number" value={values.max_tenure_months} onChange={(e) => set("max_tenure_months", e.target.value)} /></div>
          <div><Label className="mb-1.5 block">Maximum amount</Label><Input type="number" value={values.max_amount} onChange={(e) => set("max_amount", e.target.value)} /></div>
          <div><Label className="mb-1.5 block">Premature penalty %</Label><Input type="number" value={values.premature_penalty_rate} onChange={(e) => set("premature_penalty_rate", e.target.value)} /></div>
          <label className="flex items-center gap-2 text-sm"><Switch checked={active} onCheckedChange={setActive} /> Active product</label>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={mutation.isPending} onClick={() => mutation.mutate()}><FileText className="mr-1.5 size-4" /> Save product</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
