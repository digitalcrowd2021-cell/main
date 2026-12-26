import { useEffect, useState } from "react";
import { Fingerprint, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { UnityAppLock, type AppLockStatus, type BiometricAvailability } from "@/lib/android-app-lock";
import { useKeyboardViewport } from "@/hooks/use-keyboard-viewport";

export function AppLockSetupDialog({
  open,
  userId,
  onComplete,
}: {
  open: boolean;
  userId?: string;
  onComplete: (nextStatus: AppLockStatus) => void;
}) {
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [biometric, setBiometric] = useState<BiometricAvailability | null>(null);
  const [enableFingerprint, setEnableFingerprint] = useState(false);
  const [enableFace, setEnableFace] = useState(false);
  const [busy, setBusy] = useState(false);
  const { isKeyboardOpen } = useKeyboardViewport();

  useEffect(() => {
    if (!open) return;
    UnityAppLock.checkBiometricAvailability()
      .then((avail) => {
        setBiometric(avail);
        if (avail.strongBiometricAvailable) {
          setEnableFingerprint(avail.fingerprintHardware);
          setEnableFace(avail.faceHardware && !avail.fingerprintHardware);
        }
      })
      .catch(() => {});
  }, [open]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!/^(\d{4}|\d{6})$/.test(pin)) {
      toast.error("Please enter a 4-digit or 6-digit App PIN.");
      return;
    }
    if (pin !== confirmPin) {
      toast.error("PIN and confirmation PIN do not match.");
      return;
    }
    setBusy(true);
    try {
      const next = await UnityAppLock.configureLock({
        enabled: true,
        pin,
        fingerprintEnabled: enableFingerprint,
        faceEnabled: enableFace,
        lockOnBackground: true,
        inactivityTimeoutSeconds: 300,
        ...(userId ? { userId } : {}),
      });
      toast.success("Unity App Lock enabled securely.");
      onComplete(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not enable App Lock.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSkip() {
    setBusy(true);
    try {
      const next = await UnityAppLock.dismissSetup(userId ? { userId } : undefined);
      onComplete(next);
    } catch {
      onComplete({
        configured: false,
        enabled: false,
        hasPin: false,
        fingerprintEnabled: false,
        faceEnabled: false,
        lockOnBackground: true,
        inactivityTimeoutSeconds: 300,
        setupDismissed: true,
        boundUserId: "",
        isLocked: false,
        failedAttempts: 0,
        lockoutRemainingSeconds: 0,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) void handleSkip(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" /> Secure Your Unity Account
          </DialogTitle>
          <DialogDescription>
            Set up an App PIN and optional biometric unlock to protect your account when returning to the app.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className={isKeyboardOpen ? "space-y-2.5" : "space-y-4"}>
          <div className="space-y-1.5">
            <Label htmlFor="setup-pin">Create App PIN (4 or 6 digits)</Label>
            <Input
              id="setup-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="setup-pin-confirm">Confirm App PIN</Label>
            <Input
              id="setup-pin-confirm"
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>

          <div className="rounded-md border bg-muted/30 p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Fingerprint className="size-4 text-primary" />
                <div>
                  <p className="text-sm font-medium">Biometric Unlock</p>
                  <p className="text-xs text-muted-foreground">
                    {biometric?.statusMessage || "Checking device biometric support…"}
                  </p>
                </div>
              </div>
              <Switch
                disabled={!biometric?.strongBiometricAvailable}
                checked={enableFingerprint || enableFace}
                onCheckedChange={(v) => {
                  setEnableFingerprint(v && Boolean(biometric?.fingerprintHardware || !biometric?.faceHardware));
                  setEnableFace(v && Boolean(biometric?.faceHardware));
                }}
              />
            </div>
          </div>

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void handleSkip()}>
              Skip for now
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" /> Saving…
                </>
              ) : (
                "Enable App Lock"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
