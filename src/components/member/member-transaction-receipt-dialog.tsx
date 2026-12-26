import { CheckCircle2, Copy, ShieldCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";

export type MemberTransactionReceipt = {
  status: string;
  amount: number;
  txnTypeLabel: string;
  referenceNumber: string;
  accountNumber: string;
  txnDate: string | Date;
  societyName?: string | null;
  paymentMode?: string | null;
  narration?: string | null;
  isReversed?: boolean;
};

function maskAccountNumber(raw: string | null | undefined): string {
  const value = String(raw ?? "").trim();
  if (!value || value === "—") return "—";
  if (value.includes("•") || value.includes("*")) return value;
  if (value.length <= 4) return `•••• ${value}`;
  return `•••• ${value.slice(-4)}`;
}

function formatTxnTimestamp(value: string | Date): string {
  const raw = String(value ?? "");
  if (value instanceof Date || raw.includes("T") || raw.includes(" ")) {
    return formatDateTime(value);
  }
  return formatDate(value);
}

export function MemberTransactionReceiptDialog({
  open,
  onOpenChange,
  receipt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receipt: MemberTransactionReceipt | null;
}) {
  if (!receipt) return null;

  const isReversed = Boolean(receipt.isReversed) || receipt.status.toLowerCase() === "reversed";
  const societyName =
    receipt.societyName?.trim() || "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";
  const maskedAccount = maskAccountNumber(receipt.accountNumber);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md overflow-hidden rounded-3xl border-0 bg-[#F4F7FC] p-0 shadow-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>Transaction Receipt</DialogTitle>
        </DialogHeader>

        {/* PhonePe-inspired Status Hero */}
        <div
          className={
            isReversed
              ? "bg-gradient-to-br from-rose-600 via-rose-700 to-slate-900 px-6 pb-7 pt-8 text-center text-white"
              : "bg-gradient-to-br from-[#1D4ED8] via-[#2563EB] to-[#4338CA] px-6 pb-7 pt-8 text-center text-white"
          }
        >
          <div className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-white shadow-md">
            {isReversed ? (
              <XCircle className="size-8 text-rose-600" />
            ) : (
              <CheckCircle2 className="size-8 text-[#1D4ED8]" />
            )}
          </div>
          <p className="text-sm font-semibold tracking-wide text-blue-100">
            {isReversed ? "Transaction Reversed" : receipt.status || "Transaction Successful"}
          </p>
          <p className="mt-1.5 text-4xl font-extrabold tracking-tight tabular-nums">
            {formatCurrency(receipt.amount)}
          </p>
          <p className="mt-2 text-xs text-blue-100">{formatTxnTimestamp(receipt.txnDate)}</p>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium text-white">
            <ShieldCheck className="size-3.5" />
            {societyName}
          </p>
        </div>

        {/* Read-only Transaction Details Card */}
        <div className="space-y-4 p-5">
          <div className="rounded-2xl border border-[#E5ECF6] bg-white p-4 shadow-xs">
            <div className="divide-y divide-[#F1F5F9] text-sm">
              <div className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                <span className="text-xs font-medium text-[#64748B]">Transaction Type</span>
                <span className="text-right font-semibold text-[#0F2357]">{receipt.txnTypeLabel}</span>
              </div>

              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-xs font-medium text-[#64748B]">Status</span>
                <span
                  className={
                    isReversed
                      ? "rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-rose-700"
                      : "rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-emerald-700"
                  }
                >
                  {receipt.status}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-xs font-medium text-[#64748B]">Account Number</span>
                <span className="font-mono font-semibold text-[#0F2357] tabular-nums">{maskedAccount}</span>
              </div>

              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-xs font-medium text-[#64748B]">Reference Number</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(receipt.referenceNumber);
                    toast.success("Reference number copied");
                  }}
                  className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  <span>{receipt.referenceNumber}</span>
                  <Copy className="size-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-xs font-medium text-[#64748B]">Date &amp; Time</span>
                <span className="text-right text-xs font-semibold text-[#0F2357]">
                  {formatTxnTimestamp(receipt.txnDate)}
                </span>
              </div>

              {receipt.paymentMode && (
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-xs font-medium text-[#64748B]">Payment Mode</span>
                  <span className="font-semibold uppercase text-[#0F2357]">{receipt.paymentMode}</span>
                </div>
              )}

              {receipt.narration && (
                <div className="flex items-start justify-between gap-3 py-2.5">
                  <span className="shrink-0 text-xs font-medium text-[#64748B]">Remarks</span>
                  <span className="text-right text-xs font-medium text-[#475569]">{receipt.narration}</span>
                </div>
              )}

              <div className="flex items-start justify-between gap-3 py-2.5 last:pb-0">
                <span className="shrink-0 text-xs font-medium text-[#64748B]">Society</span>
                <span className="text-right text-xs font-semibold text-[#0F2357]">{societyName}</span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-11 w-full rounded-xl bg-[#1D4ED8] font-semibold text-white hover:bg-[#1E40AF]"
          >
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
