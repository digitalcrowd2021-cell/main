import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Download,
  Eye,
  Loader2,
  Printer,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { downloadBlobFile, printPdfBlob } from "@/lib/id-cards.functions";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  walletTransfersApi,
  type CashOrBankAccount,
  type WalletBankTransfer,
} from "@/lib/wallet.functions";

export function WalletTransferHistory({
  bankAccounts,
  canReverse,
}: {
  bankAccounts: CashOrBankAccount[];
  canReverse: boolean;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("all");
  const [status, setStatus] = useState("all");
  const [bankId, setBankId] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [detailRow, setDetailRow] = useState<WalletBankTransfer | null>(null);
  const [reverseTarget, setReverseTarget] = useState<WalletBankTransfer | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["wallet-transfers", { search, direction, status, bankId, from, to, page }],
    queryFn: () =>
      walletTransfersApi.list({
        search,
        transfer_type: direction,
        status,
        bank_account_id: bankId,
        from,
        to,
        page,
        pageSize,
      }),
  });

  const rows = data?.transfers ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  async function handleDownloadPdf(row: WalletBankTransfer) {
    setBusyId(row.id);
    try {
      const blob = await walletTransfersApi.fetchVoucherPdfBlob(row.id, "download");
      const safeNo = String(row.contra_voucher_number || "CV").replace(/[^a-zA-Z0-9._-]+/g, "-");
      downloadBlobFile(blob, `Contra_Voucher_${safeNo}.pdf`);
      toast.success(`Contra Voucher ${row.contra_voucher_number} downloaded.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download Contra Voucher");
    } finally {
      setBusyId(null);
    }
  }

  async function handlePrintPdf(row: WalletBankTransfer) {
    setBusyId(row.id);
    try {
      const blob = await walletTransfersApi.fetchVoucherPdfBlob(row.id, "print");
      printPdfBlob(blob);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to print Contra Voucher");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReverse() {
    if (!reverseTarget || reverseReason.trim().length < 3) return;
    setBusyId(reverseTarget.id);
    try {
      await walletTransfersApi.reverse(reverseTarget.id, reverseReason.trim());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["wallet-transfers"] }),
        queryClient.invalidateQueries({ queryKey: ["wallet-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["journal"] }),
        queryClient.invalidateQueries({ queryKey: ["trial-balance"] }),
        queryClient.invalidateQueries({ queryKey: ["balance-sheet"] }),
      ]);
      toast.success(`Contra transfer ${reverseTarget.contra_voucher_number} reversed.`);
      setReverseTarget(null);
      setReverseReason("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reversal failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowLeftRight className="size-4 text-primary" />
              Cash &amp; Bank Transfer History (Contra Vouchers)
            </CardTitle>
            <CardDescription>
              Internal society transfers between Cash in Hand and Bank Accounts.
            </CardDescription>
          </div>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {total} record(s)
          </span>
        </div>

        {/* Filters */}
        <div className="grid gap-2.5 pt-2 sm:grid-cols-2 lg:grid-cols-6">
          <Input
            placeholder="Search transfer / CV / ref…"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
          <select
            value={direction}
            onChange={(e) => {
              setPage(1);
              setDirection(e.target.value);
            }}
            className="h-9 rounded-md border bg-background px-2.5 text-sm"
          >
            <option value="all">All Directions</option>
            <option value="wallet_to_bank">Wallet to Bank</option>
            <option value="bank_to_wallet">Bank to Wallet</option>
          </select>
          <select
            value={bankId}
            onChange={(e) => {
              setPage(1);
              setBankId(e.target.value);
            }}
            className="h-9 rounded-md border bg-background px-2.5 text-sm"
          >
            <option value="all">All Bank Accounts</option>
            {bankAccounts.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            className="h-9 rounded-md border bg-background px-2.5 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="posted">Posted</option>
            <option value="reversed">Reversed</option>
          </select>
          <Input
            type="date"
            value={from}
            onChange={(e) => {
              setPage(1);
              setFrom(e.target.value);
            }}
            aria-label="From date"
          />
          <Input
            type="date"
            value={to}
            onChange={(e) => {
              setPage(1);
              setTo(e.target.value);
            }}
            aria-label="To date"
          />
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading transfer history…
          </div>
        ) : isError ? (
          <div className="flex items-center justify-between gap-2 p-4 text-sm text-destructive">
            <span>{error instanceof Error ? error.message : "Failed to load transfers."}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
              Retry
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No Cash &amp; Bank transfers found for the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Transfer / CV No.</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Direction</TableHead>
                  <TableHead>Source → Destination</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Created By</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, idx) => {
                  const isW2B = r.transfer_type === "wallet_to_bank";
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {(page - 1) * pageSize + idx + 1}
                      </TableCell>
                      <TableCell>
                        <p className="font-mono text-xs font-semibold text-primary">{r.contra_voucher_number}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{r.transfer_number}</p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDate(r.transaction_date)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            isW2B
                              ? "border-blue-200 bg-blue-50 text-blue-700"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700"
                          }
                        >
                          {isW2B ? "Wallet → Bank" : "Bank → Wallet"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-medium">{r.source_name}</span>
                        <span className="mx-1 text-muted-foreground">→</span>
                        <span className="font-medium">{r.destination_name}</span>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(r.amount)}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{r.bank_reference || "—"}</TableCell>
                      <TableCell className="text-xs">{r.created_by_name || "—"}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            r.status === "reversed"
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700"
                          }
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            title="View Details"
                            onClick={() => setDetailRow(r)}
                          >
                            <Eye className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            title="Print Contra Voucher"
                            disabled={busyId === r.id}
                            onClick={() => void handlePrintPdf(r)}
                          >
                            <Printer className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            title="Download Contra Voucher PDF"
                            disabled={busyId === r.id}
                            onClick={() => void handleDownloadPdf(r)}
                          >
                            <Download className="size-4" />
                          </Button>
                          {canReverse && r.status === "posted" && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              title="Reverse Transaction"
                              className="text-rose-600 hover:text-rose-700"
                              disabled={busyId === r.id}
                              onClick={() => setReverseTarget(r)}
                            >
                              <RotateCcw className="size-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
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
      </CardContent>

      {/* Details Dialog */}
      <Dialog open={!!detailRow} onOpenChange={(o) => { if (!o) setDetailRow(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Contra Transfer Details — {detailRow?.contra_voucher_number}</DialogTitle>
            <DialogDescription>
              Transfer {detailRow?.transfer_number} · Journal {detailRow?.journal_voucher_number || "—"}
            </DialogDescription>
          </DialogHeader>
          {detailRow && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/20 p-3">
                <div>
                  <p className="text-xs text-muted-foreground">Source</p>
                  <p className="font-semibold">{detailRow.source_code} · {detailRow.source_name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatCurrency(detailRow.source_balance_before)} → {formatCurrency(detailRow.source_balance_after)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Destination</p>
                  <p className="font-semibold">{detailRow.destination_code} · {detailRow.destination_name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatCurrency(detailRow.destination_balance_before)} → {formatCurrency(detailRow.destination_balance_after)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Amount</p>
                  <p className="font-bold text-primary tabular-nums">{formatCurrency(detailRow.amount)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Reference</p>
                  <p className="font-mono">{detailRow.bank_reference || "—"}</p>
                </div>
              </div>
              {detailRow.narration && (
                <div>
                  <p className="text-xs text-muted-foreground">Narration</p>
                  <p>{detailRow.narration}</p>
                </div>
              )}
              {detailRow.status === "reversed" && (
                <div className="rounded-md border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                  Reversed: {detailRow.reversal_reason}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reverse Dialog */}
      <Dialog open={!!reverseTarget} onOpenChange={(o) => { if (!o) { setReverseTarget(null); setReverseReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reverse Contra Transfer ({reverseTarget?.contra_voucher_number})</DialogTitle>
            <DialogDescription>
              This creates an opposite double-entry reversal journal for {formatCurrency(reverseTarget?.amount ?? 0)}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="reverse-reason">Reversal Reason *</Label>
            <Input
              id="reverse-reason"
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="e.g. Entered wrong bank reference or amount"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReverseTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busyId === reverseTarget?.id || reverseReason.trim().length < 3}
              onClick={() => void handleReverse()}
            >
              {busyId === reverseTarget?.id ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Confirm Reversal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
