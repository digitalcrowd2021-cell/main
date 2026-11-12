import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { reverseSavingsTransaction, reverseShareTransaction } from "@/lib/reversals.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Authorized reversal / correction of a posted transaction. History is never
 * mutated — a contra entry with its own receipt number is posted instead.
 */
export function ReversalDialog({
  kind,
  transactionId,
  reference,
  disabled,
  onDone,
}: {
  kind: "savings" | "share";
  transactionId: string;
  reference: string;
  disabled?: boolean | undefined;
  onDone?: (() => void) | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const reverseSavings = useServerFn(reverseSavingsTransaction);
  const reverseShare = useServerFn(reverseShareTransaction);

  const mutation = useMutation<{ id: string; txn_number: string; receipt_number?: string }>({
    mutationFn: () =>
      kind === "savings"
        ? reverseSavings({ data: { transaction_id: transactionId, reason, txn_date: date } })
        : reverseShare({ data: { transaction_id: transactionId, reason, txn_date: date } }),
    onSuccess: (res) => {
      toast.success(`Reversal ${res.txn_number} posted`, {
        description: "receipt_number" in res ? `Receipt ${res.receipt_number}` : undefined,
      });
      setOpen(false);
      setReason("");
      onDone?.();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        title={disabled ? "Already reversed" : "Reverse / correct"}
        onClick={() => setOpen(true)}
      >
        <Undo2 className="size-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reverse {reference}</DialogTitle>
            <DialogDescription>
              A contra entry with a fresh receipt number and a matching contra voucher is posted. The original entry is
              retained and marked reversed, and the adjustment is written to the audit trail.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="mb-1.5 block">Correction date (may be backdated)</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <Label className="mb-1.5 block">Reason</Label>
              <Textarea
                rows={3}
                placeholder="e.g. Wrong amount keyed in at the counter — re-posted correctly"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reason.trim().length < 5 || mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Posting…" : "Post reversal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
