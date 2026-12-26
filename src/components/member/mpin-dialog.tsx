import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { memberTransferApi } from "@/lib/fund-transfers.functions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKeyboardViewport } from "@/hooks/use-keyboard-viewport";

export type MpinDialogMode = "setup" | "change" | "reset";

export function MpinDialog({
  open,
  onOpenChange,
  mode,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: MpinDialogMode;
  onSuccess?: () => void;
}) {
  const [currentMpin, setCurrentMpin] = useState("");
  const [newMpin, setNewMpin] = useState("");
  const [confirmMpin, setConfirmMpin] = useState("");
  const [portalPassword, setPortalPassword] = useState("");
  const [memberNumber, setMemberNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const { isKeyboardOpen } = useKeyboardViewport();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(newMpin)) {
      toast.error("MPIN must be exactly 6 digits");
      return;
    }
    if (newMpin !== confirmMpin) {
      toast.error("MPIN entries do not match");
      return;
    }
    setBusy(true);
    try {
      if (mode === "setup") {
        await memberTransferApi.setupMpin(newMpin, portalPassword);
        toast.success("6-digit MPIN created");
      } else if (mode === "change") {
        await memberTransferApi.changeMpin(currentMpin, newMpin);
        toast.success("MPIN updated");
      } else {
        await memberTransferApi.resetMpin(portalPassword, memberNumber, newMpin);
        toast.success("MPIN reset successfully");
      }
      setCurrentMpin("");
      setNewMpin("");
      setConfirmMpin("");
      setPortalPassword("");
      setMemberNumber("");
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "MPIN operation failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" />
            {mode === "setup" ? "Set Up 6-Digit MPIN" : mode === "change" ? "Change 6-Digit MPIN" : "Reset 6-Digit MPIN"}
          </DialogTitle>
          <DialogDescription>
            Your MPIN is separate from your login password and authorizes every fund transfer.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className={`${isKeyboardOpen ? "space-y-2" : "space-y-3"} text-sm`}>
          {mode === "change" && (
            <div className="space-y-1">
              <Label>Current 6-Digit MPIN</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                pattern="\d{6}"
                value={currentMpin}
                onChange={(e) => setCurrentMpin(e.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
          )}

          {(mode === "setup" || mode === "reset") && (
            <div className="space-y-1">
              <Label>Portal Login Password (Identity Verification)</Label>
              <Input
                type="password"
                value={portalPassword}
                onChange={(e) => setPortalPassword(e.target.value)}
                required
              />
            </div>
          )}

          {mode === "reset" && (
            <div className="space-y-1">
              <Label>Membership Number (e.g. MEM-000016)</Label>
              <Input
                value={memberNumber}
                onChange={(e) => setMemberNumber(e.target.value)}
                required
              />
            </div>
          )}

          <div className="space-y-1">
            <Label>New 6-Digit MPIN</Label>
            <Input
              type="password"
              inputMode="numeric"
              maxLength={6}
              pattern="\d{6}"
              placeholder="6 digits"
              value={newMpin}
              onChange={(e) => setNewMpin(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>

          <div className="space-y-1">
            <Label>Confirm 6-Digit MPIN</Label>
            <Input
              type="password"
              inputMode="numeric"
              maxLength={6}
              pattern="\d{6}"
              placeholder="Re-enter 6 digits"
              value={confirmMpin}
              onChange={(e) => setConfirmMpin(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving..." : mode === "setup" ? "Create MPIN" : mode === "change" ? "Update MPIN" : "Reset MPIN"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
