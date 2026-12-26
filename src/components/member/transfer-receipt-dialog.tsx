import {
  MemberTransactionReceiptDialog,
  type MemberTransactionReceipt,
} from "@/components/member/member-transaction-receipt-dialog";
import type { TransferReceiptPayload } from "@/lib/fund-transfers.functions";

export function TransferReceiptDialog({
  receipt,
  open,
  onOpenChange,
}: {
  receipt: TransferReceiptPayload | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mapped: MemberTransactionReceipt | null = receipt
    ? {
        status: receipt.status || "Completed",
        amount: Number(receipt.total_debit ?? receipt.amount ?? 0),
        txnTypeLabel: "Internal Fund Transfer",
        referenceNumber: receipt.reference_number,
        accountNumber: receipt.sender_masked_account,
        txnDate: receipt.transaction_at,
        societyName: receipt.society?.name ?? null,
        narration: `To ${receipt.receiver_name} (${receipt.receiver_masked_account})${
          receipt.description ? ` · ${receipt.description}` : ""
        }`,
        isReversed: receipt.status?.toLowerCase() === "reversed",
      }
    : null;

  return <MemberTransactionReceiptDialog open={open} onOpenChange={onOpenChange} receipt={mapped} />;
}
