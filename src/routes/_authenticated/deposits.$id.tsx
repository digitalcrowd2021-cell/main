import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, Download, Printer, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { getDepositStatement, reverseDepositTransaction } from "@/lib/deposits.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { SuperAdminCorrectButton } from "@/components/correction-centre-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/format";
import { downloadTablePdf, exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";
import { recentFinancialYears } from "@/lib/fy";
import { useSession } from "@/hooks/use-session";
import { EditDateButton } from "@/components/edit-date-dialog";

export const Route = createFileRoute("/_authenticated/deposits/$id")({
  head: () => ({
    meta: [
      { title: "Deposit Ledger | Co-operative Society Management System" },
      { name: "description", content: "Member deposit ledger with receipt numbers, passbook-style statement and reversals." },
      { property: "og:title", content: "Deposit Ledger" },
      { property: "og:description", content: "Printable deposit passbook and account statement." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="deposits" action="view">
      <DepositDetail />
    </PermissionGate>
  ),
});

type Txn = {
  id: string;
  txn_number: string;
  receipt_number: string;
  txn_type: string;
  amount: number;
  balance_after: number;
  payment_mode: string;
  txn_date: string;
  narration: string | null;
  is_reversed: boolean;
  reversal_of: string | null;
  is_revised?: boolean | number;
};

type Account = {
  id: string;
  account_number: string;
  deposit_type: string;
  balance: number;
  interest_rate: number;
  maturity_amount: number | null;
  maturity_date: string | null;
  status: string;
  members: { id: string; member_number: string; full_name: string; mobile: string; address: string | null } | null;
  deposit_products: { code: string; name: string; product_type: string; installment_frequency: string } | null;
};

const creditTypes = ["opening", "collection", "installment", "deposit", "interest", "reversal_credit", "adjustment_credit", "principal_correction_credit"];

const formatDepositTxnType = (t: string) => {
  if (t.startsWith("principal_correction")) return "Principal Correction";
  if (t.startsWith("adjustment_")) return "Accounting Adjustment";
  return t.replace(/_/g, " ");
};

function DepositDetail() {
  const { id } = Route.useParams();
  const { session } = useSession();
  const years = recentFinancialYears(5, session?.society?.financial_year_start ?? null);
  const fy = years[0];
  const fetchStatement = useServerFn(getDepositStatement);
  const { data, isLoading } = useQuery({
    queryKey: ["deposit-statement", id, fy?.start],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/deposits/accounts/statement", { accountId: id, from: fy?.start, to: fy?.end })
        : fetchStatement({ data: { accountId: id, from: fy?.start, to: fy?.end } }),
  });

  const account = data?.account as unknown as Account | undefined;
  const rows = (data?.transactions ?? []) as unknown as Txn[];
  const summary = data?.summary ?? { opening: 0, credits: 0, debits: 0, closing: 0 };

  const statementRows = useMemo(() => rows.map((r) => ({
    ...r,
    credit: creditTypes.includes(r.txn_type) ? r.amount : 0,
    debit: creditTypes.includes(r.txn_type) ? 0 : r.amount,
  })), [rows]);

  const columns: ExportColumn<(typeof statementRows)[number]>[] = [
    { header: "Date", value: (r) => formatDate(r.txn_date) },
    { header: "Receipt / Reference", value: (r) => r.receipt_number },
    { header: "Transaction", value: (r) => formatDepositTxnType(r.txn_type) },
    { header: "Narration", value: (r) => r.narration },
    { header: "Debit", value: (r) => r.debit },
    { header: "Credit", value: (r) => r.credit },
    { header: "Balance", value: (r) => r.balance_after },
  ];

  if (isLoading || !account) return <Skeleton className="h-72 w-full" />;

  return (
    <>
      <PageHeader
        title={account.account_number}
        description={`${account.members?.full_name ?? "Member"} · ${account.deposit_products?.name ?? account.deposit_type}`}
        actions={
          <>
            <Button variant="outline" asChild><Link to="/deposits"><ArrowLeft className="mr-1.5 size-4" /> Deposits</Link></Button>
            <SuperAdminCorrectButton
              target={{
                module: account.deposit_type === "fixed" ? "fixed_deposit" : account.deposit_type === "recurring" ? "recurring_deposit" : "daily_deposit",
                record_id: account.id,
                record_ref: account.account_number,
                title: account.account_number,
              }}
            />
            <Button variant="outline" onClick={() => exportToCsv(`Unity_Deposit_Statement_${account.account_number}`, columns, statementRows)}><Download className="mr-1.5 size-4" /> Excel/CSV</Button>
            <Button
              variant="outline"
              onClick={async () => {
                await downloadTablePdf(
                  `Unity_Deposit_Statement_${account.account_number}`,
                  {
                    societyName: session?.society?.name ?? "Unity Co-operative Society",
                    reportTitle: `Deposit Statement ${account.account_number}`,
                    range: fy ? `${formatDate(fy.start)} – ${formatDate(fy.end)}` : undefined,
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  columns,
                  statementRows,
                );
                toast.success("PDF downloaded");
              }}
            >
              <Download className="mr-1.5 size-4" /> Download PDF
            </Button>
            <Button variant="outline" onClick={() => exportToPdf({ societyName: session?.society?.name ?? "Co-operative Society", reportTitle: `Deposit Statement ${account.account_number}`, range: fy ? `${formatDate(fy.start)} – ${formatDate(fy.end)}` : undefined, generatedBy: session?.profile?.full_name ?? undefined }, columns, statementRows)}><Printer className="mr-1.5 size-4" /> Print</Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Opening" value={formatCurrency(summary.opening)} />
        <Stat label="Credits" value={formatCurrency(summary.credits)} />
        <Stat label="Debits" value={formatCurrency(summary.debits)} />
        <Stat label="Closing" value={formatCurrency(summary.closing)} accent />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Passbook ledger</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr><th className="p-3 text-left">Date</th><th className="p-3 text-left">Receipt / Reference</th><th className="p-3 text-left">Particulars</th><th className="p-3 text-right">Debit</th><th className="p-3 text-right">Credit</th><th className="p-3 text-right">Balance</th><th className="p-3" /></tr>
                </thead>
                <tbody>
                  {statementRows.map((r) => (
                    <tr key={r.id} className={r.is_reversed ? "border-t text-muted-foreground line-through" : "border-t hover:bg-muted/40"}>
                      <td className="p-3">{formatDate(r.txn_date)}</td>
                      <td className="p-3 font-medium">
                        {r.receipt_number}
                        {r.receipt_number?.startsWith("COR-") && (
                          <Badge variant="secondary" className="ml-2 text-[10px]">adjustment</Badge>
                        )}
                        {Boolean(r.is_revised) && (
                          <Badge variant="secondary" className="ml-2 text-[10px]">Revised Receipt</Badge>
                        )}
                      </td>
                      <td className="p-3 capitalize">{formatDepositTxnType(r.txn_type)}<div className="text-xs text-muted-foreground">{r.narration}</div></td>
                      <td className="p-3 text-right tabular-nums">{r.debit ? formatCurrency(r.debit) : ""}</td>
                      <td className="p-3 text-right tabular-nums">{r.credit ? formatCurrency(r.credit) : ""}</td>
                      <td className="p-3 text-right font-medium tabular-nums">{formatCurrency(r.balance_after)}</td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {!r.is_reversed && (
                            <SuperAdminCorrectButton
                              label="Edit"
                              target={{ module: "deposit_txn", record_id: r.id, record_ref: r.receipt_number, title: `${r.receipt_number} (${account.account_number})` }}
                            />
                          )}
                          <ReverseDepositButton transactionId={r.id} reference={r.receipt_number} disabled={r.is_reversed || Boolean(r.reversal_of)} />
                          <EditDateButton
                            size="icon"
                            target={{
                              recordType: "deposit_txn",
                              recordId: r.id,
                              recordLabel: "Deposit Transaction",
                              reference: r.receipt_number,
                              memberName: account.members?.full_name ?? "—",
                              accountNumber: account.account_number,
                              currentDate: r.txn_date,
                              invalidateKeys: [["deposit-statement"]],
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {statementRows.length === 0 && <tr><td colSpan={7} className="p-10 text-center text-muted-foreground">No transactions in this financial year.</td></tr>}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Account profile</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Field label="Member" value={`${account.members?.full_name ?? "—"} (${account.members?.member_number ?? "—"})`} />
            <Field label="Product" value={account.deposit_products?.name ?? account.deposit_type} />
            <Field label="Rate" value={`${account.interest_rate}% p.a.`} />
            <Field label="Maturity value" value={account.maturity_amount ? formatCurrency(account.maturity_amount) : "—"} />
            <Field label="Maturity date" value={formatDate(account.maturity_date)} />
            <div><span className="text-muted-foreground">Status</span><div><Badge variant="outline" className="capitalize">{account.status}</Badge></div></div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function ReverseDepositButton({ transactionId, reference, disabled }: { transactionId: string; reference: string; disabled?: boolean }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const reverseTxn = useServerFn(reverseDepositTransaction);
  const mutation = useMutation({
    mutationFn: () => reverseTxn({ data: { transaction_id: transactionId, reason, txn_date: date } }),
    onSuccess: (res) => { toast.success(`Reversal ${res.txn_number} posted`); queryClient.invalidateQueries({ queryKey: ["deposit-statement"] }); queryClient.invalidateQueries({ queryKey: ["deposit-accounts"] }); setOpen(false); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="ghost" disabled={disabled} title="Reverse transaction"><Undo2 className="size-4" /></Button></DialogTrigger>
      <DialogContent><DialogHeader><DialogTitle>Reverse {reference}</DialogTitle></DialogHeader><div className="space-y-3"><div><Label className="mb-1.5 block">Correction date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div><div><Label className="mb-1.5 block">Reason</Label><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div></div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button variant="destructive" disabled={reason.trim().length < 5 || mutation.isPending} onClick={() => mutation.mutate()}>Post reversal</Button></DialogFooter></DialogContent>
    </Dialog>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return <Card className={accent ? "border-primary/30 bg-primary/5" : undefined}><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p></CardContent></Card>;
}
function Field({ label, value }: { label: string; value: string }) {
  return <div><span className="text-muted-foreground">{label}</span><div className="font-medium">{value}</div></div>;
}
