import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarClock, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { formatDate } from "@/lib/format";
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

export type EditDateRecordType =
  | "member_joined"
  | "savings_txn"
  | "deposit_account_opened"
  | "deposit_txn"
  | "share_txn"
  | "share_certificate"
  | "loan_application"
  | "loan_disbursement"
  | "loan_repayment"
  | "membership_fee"
  | "expense";

export interface EditDateTarget {
  recordType: EditDateRecordType;
  recordId: string;
  recordLabel: string;
  reference: string;
  memberName: string;
  accountNumber: string;
  currentDate: string;
  invalidateKeys?: unknown[][];
}

export function EditDateButton({
  target,
  size = "sm",
  variant = "ghost",
  label = "Edit Date",
  onSuccess,
}: {
  target: EditDateTarget;
  size?: "sm" | "default" | "icon";
  variant?: "ghost" | "outline" | "secondary";
  label?: string;
  onSuccess?: () => void;
}) {
  const { roles } = useSession();
  const [open, setOpen] = useState(false);

  if (!Array.isArray(roles) || !roles.includes("super_admin")) {
    return null;
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={() => setOpen(true)}
        title="Super Admin: Edit business date"
      >
        <CalendarClock className="size-3.5" />
        {size !== "icon" && <span>{label}</span>}
      </Button>
      {open && <EditDateDialog open={open} onOpenChange={setOpen} target={target} onSuccess={onSuccess} />}
    </>
  );
}

function EditDateDialog({
  open,
  onOpenChange,
  target,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: EditDateTarget;
  onSuccess?: (() => void) | undefined;
}) {
  const queryClient = useQueryClient();
  const initialDate = target.currentDate ? String(target.currentDate).slice(0, 10) : "";
  const [newDate, setNewDate] = useState(initialDate);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const canProceed =
    /^\d{4}-\d{2}-\d{2}$/.test(newDate) && newDate !== initialDate && reason.trim().length >= 5;

  async function handleSave() {
    if (!canProceed || busy) return;
    setBusy(true);
    try {
      await api.post("/date-edit/update", {
        recordType: target.recordType,
        recordId: target.recordId,
        newDate,
        reason: reason.trim(),
      });
      toast.success(`Date updated from ${formatDate(initialDate)} to ${formatDate(newDate)}`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["date-edit-report"] }),
        ...(target.invalidateKeys ?? []).map((k) => queryClient.invalidateQueries({ queryKey: k })),
      ]);
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update date");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="size-5 text-primary" />
            Edit Business Date (Super Admin)
          </DialogTitle>
          <DialogDescription>
            Updates only the business record date. Amounts, balances, journal entries, and system timestamps remain immutable.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-sm">
          <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/40 p-3 text-xs">
            <div>
              <p className="text-muted-foreground">Record Type</p>
              <p className="font-medium text-foreground">{target.recordLabel}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Reference / ID</p>
              <p className="truncate font-mono font-medium text-foreground" title={target.recordId}>
                {target.reference || target.recordId}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Member / Party</p>
              <p className="truncate font-medium text-foreground">{target.memberName || "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Account / Ref</p>
              <p className="truncate font-medium text-foreground">{target.accountNumber || "—"}</p>
            </div>
            <div className="col-span-2 border-t pt-2">
              <p className="text-muted-foreground">Existing Date</p>
              <p className="font-semibold text-foreground">{formatDate(initialDate)}</p>
            </div>
          </div>

          {!confirming ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="edit-new-date">New Date</Label>
                <Input
                  id="edit-new-date"
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-date-reason">Mandatory Reason for Modification</Label>
                <Textarea
                  id="edit-date-reason"
                  rows={3}
                  placeholder="Explain why this business date is being corrected (min 5 characters)…"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </div>
            </>
          ) : (
            <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="size-4 text-amber-700" />
                Confirm Date Modification
              </div>
              <p>
                Change <b>{target.recordLabel}</b> ({target.reference}) from{" "}
                <b>{formatDate(initialDate)}</b> to <b>{formatDate(newDate)}</b>?
              </p>
              <p className="text-amber-900">
                <b>Reason:</b> {reason.trim()}
              </p>
              <p className="text-[11px] text-amber-800">
                This action will be permanently recorded in the immutable audit trail.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          {!confirming ? (
            <>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={!canProceed} onClick={() => setConfirming(true)}>
                Review &amp; Confirm
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
                Back
              </Button>
              <Button type="button" loading={busy} loadingText="Saving…" onClick={handleSave}>
                Confirm Date Change
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
