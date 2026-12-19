import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CheckCircle2, Lock, RotateCcw, Scale, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { getReconciliation, listReconciliations, saveReconciliation } from "@/lib/reconciliation.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { FadeIn, Stagger, StatCard } from "@/components/motion";
import { ExportActions } from "@/components/export-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { useSession } from "@/hooks/use-session";
import type { ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/collections/reconciliation")({
  head: () => ({
    meta: [
      { title: "Collection Reconciliation | Co-operative Society Management System" },
      { name: "description", content: "Match counted cash and bank collections against system totals before posting the day sheet." },
      { property: "og:title", content: "Daily Collection Reconciliation" },
      { property: "og:description", content: "Audit-friendly cash and bank matching for daily collections." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="collections" action="view">
      <ReconciliationPage />
    </PermissionGate>
  ),
});

type Batch = {
  id: string;
  collection_date: string;
  status: string;
  expected_cash: number;
  expected_bank: number;
  expected_transfer: number;
  expected_total: number;
  counted_cash: number;
  counted_bank: number;
  counted_transfer: number;
  counted_total: number;
  difference: number;
  remarks: string | null;
  reconciled_at: string | null;
  closed_at: string | null;
};

function ReconciliationPage() {
  const { can } = useSession();
  const qc = useQueryClient();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [cash, setCash] = useState("0");
  const [bank, setBank] = useState("0");
  const [transfer, setTransfer] = useState("0");
  const [remarks, setRemarks] = useState("");

  const fetchDay = useServerFn(getReconciliation);
  const fetchHistory = useServerFn(listReconciliations);
  const save = useServerFn(saveReconciliation);

  const { data } = useQuery({ queryKey: ["reconciliation", date], queryFn: () => fetchDay({ data: { collection_date: date } }) });
  const { data: history } = useQuery({ queryKey: ["reconciliation-history"], queryFn: () => fetchHistory({ data: {} }) });

  const batch = (data?.batch ?? null) as Batch | null;
  const expected = data?.expected ?? { cash: 0, bank: 0, transfer: 0, total: 0, adjustment: 0, count: 0 };
  const breakdown = data?.breakdown ?? [];
  const closed = batch?.status === "closed";

  useEffect(() => {
    setCash(String(batch?.counted_cash ?? expected.cash ?? 0));
    setBank(String(batch?.counted_bank ?? expected.bank ?? 0));
    setTransfer(String(batch?.counted_transfer ?? expected.transfer ?? 0));
    setRemarks(batch?.remarks ?? "");
  }, [batch?.id, date, expected.cash, expected.bank, expected.transfer, batch?.counted_bank, batch?.counted_cash, batch?.counted_transfer, batch?.remarks]);

  const counted = Number(cash || 0) + Number(bank || 0) + Number(transfer || 0);
  const difference = counted - Number(expected.total ?? 0);

  const mutation = useMutation({
    mutationFn: (action: "save" | "close" | "reopen") =>
      save({
        data: {
          collection_date: date,
          counted_cash: Number(cash || 0),
          counted_bank: Number(bank || 0),
          counted_transfer: Number(transfer || 0),
          remarks: remarks || undefined,
          action,
        },
      }),
    onSuccess: (_res, action) => {
      toast.success(action === "close" ? "Day sheet closed" : action === "reopen" ? "Day sheet reopened" : "Reconciliation saved");
      qc.invalidateQueries({ queryKey: ["reconciliation"] });
      qc.invalidateQueries({ queryKey: ["reconciliation-history"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (history?.rows ?? []) as unknown as Batch[];
  const columns: ExportColumn<Batch>[] = [
    { header: "Date", value: (r) => formatDate(r.collection_date) },
    { header: "Status", value: (r) => r.status },
    { header: "Expected cash", value: (r) => r.expected_cash },
    { header: "Counted cash", value: (r) => r.counted_cash },
    { header: "Expected bank", value: (r) => r.expected_bank },
    { header: "Counted bank", value: (r) => r.counted_bank },
    { header: "Expected total", value: (r) => r.expected_total },
    { header: "Counted total", value: (r) => r.counted_total },
    { header: "Difference", value: (r) => r.difference },
    { header: "Remarks", value: (r) => r.remarks },
  ];

  const lines = [
    { label: "Cash", expected: Number(expected.cash ?? 0), counted: Number(cash || 0), set: setCash },
    { label: "Bank", expected: Number(expected.bank ?? 0), counted: Number(bank || 0), set: setBank },
    { label: "Transfer", expected: Number(expected.transfer ?? 0), counted: Number(transfer || 0), set: setTransfer },
  ];

  return (
    <>
      <PageHeader
        title="Daily Collection Reconciliation"
        description="Match counted cash, bank and transfer collections against the system day sheet before closing the day."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/collections">
                <ArrowLeft className="mr-1.5 size-4" /> Register
              </Link>
            </Button>
            <ExportActions
              module="collections"
              reportTitle="Collection Reconciliation Register"
              fileName="collection-reconciliation"
              range={`Latest ${rows.length} day sheets`}
              columns={columns}
              rows={rows}
            />
          </>
        }
      />

      <FadeIn className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border bg-card/60 p-3">
        <Label className="text-xs uppercase tracking-wide text-muted-foreground">Collection date</Label>
        <Input type="date" className="w-40" value={date} onChange={(e) => setDate(e.target.value)} />
        <Badge variant={closed ? "secondary" : "outline"}>
          {closed ? "Closed" : batch ? "Open · saved" : "Not reconciled"}
        </Badge>
        {batch?.reconciled_at && (
          <span className="text-xs text-muted-foreground">Last saved {formatDate(batch.reconciled_at)}</span>
        )}
      </FadeIn>

      <Stagger className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="System expected" value={Number(expected.total ?? 0)} format={formatCurrency} tone="primary" icon={Scale} hint={`${formatNumber(Number(expected.count ?? 0))} entries`} />
        <StatCard label="Counted" value={counted} format={formatCurrency} />
        <StatCard
          label="Difference"
          value={difference}
          format={formatCurrency}
          tone={difference === 0 ? "success" : "danger"}
          hint={difference === 0 ? "Matched" : difference > 0 ? "Excess in hand" : "Short in hand"}
          icon={difference === 0 ? CheckCircle2 : TriangleAlert}
        />
        <StatCard label="Adjustments (not counted)" value={Number(expected.adjustment ?? 0)} format={formatCurrency} tone="warning" />
      </Stagger>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Match by payment mode</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="p-3 text-left">Mode</th>
                    <th className="p-3 text-right">System</th>
                    <th className="p-3 text-right">Counted</th>
                    <th className="p-3 text-right">Difference</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const diff = l.counted - l.expected;
                    return (
                      <tr key={l.label} className="border-t">
                        <td className="p-3 font-medium">{l.label}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(l.expected)}</td>
                        <td className="p-3 text-right">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={closed || !can("collections", "create")}
                            className="ml-auto w-36 text-right"
                            value={l.label === "Cash" ? cash : l.label === "Bank" ? bank : transfer}
                            onChange={(e) => l.set(e.target.value)}
                          />
                        </td>
                        <td className={`p-3 text-right font-medium tabular-nums ${diff === 0 ? "text-success" : "text-destructive"}`}>
                          {formatCurrency(diff)}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="border-t bg-muted/40 font-medium">
                    <td className="p-3">Total</td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(Number(expected.total ?? 0))}</td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(counted)}</td>
                    <td className={`p-3 text-right tabular-nums ${difference === 0 ? "text-success" : "text-destructive"}`}>
                      {formatCurrency(difference)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="space-y-3 border-t p-4">
              <Label htmlFor="recon-remarks">Reconciliation remarks {difference !== 0 && <span className="text-destructive">(required to close with a difference)</span>}</Label>
              <Textarea
                id="recon-remarks"
                rows={3}
                disabled={closed || !can("collections", "create")}
                placeholder="Explain shortages, excess, denominations handed over, deposit slip numbers…"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {!can("collections", "create") && (
                  <Badge variant="outline">
                    <Lock className="mr-1 size-3" /> View only — you cannot post reconciliations
                  </Badge>
                )}
                {can("collections", "create") && !closed && (
                  <>
                    <Button variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate("save")}>
                      Save progress
                    </Button>
                    <Button disabled={mutation.isPending} onClick={() => mutation.mutate("close")}>
                      <CheckCircle2 className="mr-1.5 size-4" /> Close day sheet
                    </Button>
                  </>
                )}
                {closed && can("collections", "approve") && (
                  <Button variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate("reopen")}>
                    <RotateCcw className="mr-1.5 size-4" /> Reopen for correction
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Day sheet composition</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {breakdown.map((b) => (
              <div key={b.module} className="border-b pb-2 text-sm last:border-0">
                <div className="flex justify-between font-medium">
                  <span>{b.module}</span>
                  <span className="tabular-nums">{formatCurrency(b.total)}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatNumber(b.count)} entries · Cash {formatCurrency(b.cash)} · Bank {formatCurrency(b.bank)} · Transfer{" "}
                  {formatCurrency(b.transfer)}
                </p>
              </div>
            ))}
            {breakdown.length === 0 && <p className="text-sm text-muted-foreground">No collections recorded for this date.</p>}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Reconciliation history</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-right">System</th>
                  <th className="p-3 text-right">Counted</th>
                  <th className="p-3 text-right">Difference</th>
                  <th className="p-3 text-left">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => setDate(r.collection_date)}>
                    <td className="p-3 font-medium">{formatDate(r.collection_date)}</td>
                    <td className="p-3">
                      <Badge variant={r.status === "closed" ? "secondary" : "outline"} className="capitalize">
                        {r.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(r.expected_total)}</td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(r.counted_total)}</td>
                    <td className={`p-3 text-right font-medium tabular-nums ${Number(r.difference) === 0 ? "text-success" : "text-destructive"}`}>
                      {formatCurrency(r.difference)}
                    </td>
                    <td className="p-3 text-muted-foreground">{r.remarks}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-muted-foreground">
                      No day sheets reconciled yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
