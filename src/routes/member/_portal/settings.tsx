import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff, Fingerprint, KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { memberTransferApi } from "@/lib/fund-transfers.functions";
import { MpinDialog, type MpinDialogMode } from "@/components/member/mpin-dialog";
import {
  isAndroidNative,
  UnityAppLock,
  type AppLockStatus,
  type BiometricAvailability,
} from "@/lib/android-app-lock";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { memberChangePassword } from "@/lib/member-api";
import { useMemberSignOut } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/settings")({
  head: () => ({
    meta: [
      { title: "Settings | Member Portal" },
      { name: "description", content: "Change your member portal password and sign out securely." },
      { property: "og:title", content: "Settings | Member Portal" },
      { property: "og:description", content: "Manage your member portal password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberSettings,
});

function MemberSettings() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mpinOpen, setMpinOpen] = useState(false);
  const [mpinMode, setMpinMode] = useState<MpinDialogMode>("setup");
  const queryClient = useQueryClient();
  const mpinStatus = useQuery({ queryKey: ["member-mpin-status"], queryFn: memberTransferApi.mpinStatus });
  const signOut = useMemberSignOut();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await memberChangePassword(current, next);
      toast.success("Password updated");
      setCurrent("");
      setNext("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-[#0F2357]">Change password</CardTitle>
          <CardDescription className="text-xs text-[#64748B]">Choose a password of at least 8 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="max-w-sm space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cur" className="text-xs font-semibold text-[#0F2357]">Current password</Label>
              <Input
                id="cur"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                className="h-10 rounded-xl border-[#DCE4F2] bg-[#F8FAFF]"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new" className="text-xs font-semibold text-[#0F2357]">New password</Label>
              <div className="relative">
                <Input
                  id="new"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                  required
                  className="h-10 rounded-xl border-[#DCE4F2] bg-[#F8FAFF] pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 grid w-10 place-items-center text-[#64748B]"
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <Button
              type="submit"
              className="h-10 rounded-xl bg-gradient-to-r from-[#0F49C8] to-[#5B21B6] font-semibold text-white"
              disabled={busy || next.length < 8}
            >
              {busy ? "Saving…" : "Update password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-[#0F2357]">Fund Transfer 6-Digit MPIN</CardTitle>
          <CardDescription className="text-xs text-[#64748B]">
            Independent 6-digit MPIN used to authorize member-to-member fund transfers.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {mpinStatus.data?.is_set ? (
            <>
              <Button variant="outline" className="rounded-xl" onClick={() => { setMpinMode("change"); setMpinOpen(true); }}>
                <KeyRound className="mr-1.5 size-4" /> Change MPIN
              </Button>
              <Button variant="ghost" className="rounded-xl" onClick={() => { setMpinMode("reset"); setMpinOpen(true); }}>
                Forgot / Reset MPIN
              </Button>
            </>
          ) : (
            <Button className="rounded-xl bg-gradient-to-r from-[#0F49C8] to-[#5B21B6] text-white" onClick={() => { setMpinMode("setup"); setMpinOpen(true); }}>
              <KeyRound className="mr-1.5 size-4" /> Set Up 6-Digit MPIN
            </Button>
          )}
        </CardContent>
      </Card>

      <MpinDialog
        open={mpinOpen}
        onOpenChange={setMpinOpen}
        mode={mpinMode}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["member-mpin-status"] })}
      />

      {isAndroidNative() && <AndroidAppSecurityCard />}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Session</CardTitle>
          <CardDescription>Signing out clears your session on this device.</CardDescription>
        </CardHeader>
        <CardContent>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline">
                <LogOut className="mr-2 size-4" /> Sign out
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Sign out of the member portal?</AlertDialogTitle>
                <AlertDialogDescription>
                  You will need your mobile number and password to sign in again.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void signOut()}>Sign out</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}

function AndroidAppSecurityCard() {
  const [status, setStatus] = useState<AppLockStatus | null>(null);
  const [biometric, setBiometric] = useState<BiometricAvailability | null>(null);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [fingerprintEnabled, setFingerprintEnabled] = useState(false);
  const [faceEnabled, setFaceEnabled] = useState(false);
  const [lockOnBackground, setLockOnBackground] = useState(true);
  const [timeoutSec, setTimeoutSec] = useState("60");
  const [busy, setBusy] = useState(false);

  async function loadSecurityState() {
    try {
      const [s, b] = await Promise.all([
        UnityAppLock.getStatus(),
        UnityAppLock.checkBiometricAvailability(),
      ]);
      setStatus(s);
      setBiometric(b);
      setFingerprintEnabled(s.fingerprintEnabled);
      setFaceEnabled(s.faceEnabled);
      setLockOnBackground(s.lockOnBackground);
      setTimeoutSec(String(s.inactivityTimeoutSeconds ?? 60));
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    void loadSecurityState();
  }, []);

  async function requireAuthorizationIfEnabled(): Promise<boolean> {
    if (!status?.enabled) return true;

    if (status.fingerprintEnabled || status.faceEnabled) {
      const bio = await UnityAppLock.authenticateBiometric({
        title: "Verify Identity",
        subtitle: "Authenticate to update App Security settings",
        negativeButtonText: "Use Current PIN",
      });
      if (bio.authenticated) return true;
    }

    if (!/^(\d{4}|\d{6})$/.test(currentPin)) {
      toast.error("Enter your current App PIN (or authenticate with biometrics) to modify App Security settings.");
      return false;
    }
    const pinCheck = await UnityAppLock.verifyPin({ pin: currentPin });
    if (!pinCheck.authenticated) {
      toast.error(pinCheck.message || "Current App PIN is incorrect.");
      return false;
    }
    return true;
  }

  async function handleSaveSecurity(e: React.FormEvent) {
    e.preventDefault();
    if (newPin || !status?.hasPin) {
      if (!/^(\d{4}|\d{6})$/.test(newPin)) {
        toast.error("App PIN must be 4 or 6 digits.");
        return;
      }
      if (newPin !== confirmPin) {
        toast.error("New App PIN and confirmation PIN do not match.");
        return;
      }
    }

    setBusy(true);
    try {
      const authorized = await requireAuthorizationIfEnabled();
      if (!authorized) return;

      const updated = await UnityAppLock.configureLock({
        enabled: true,
        ...(newPin ? { pin: newPin } : {}),
        fingerprintEnabled,
        faceEnabled,
        lockOnBackground,
        inactivityTimeoutSeconds: Number(timeoutSec),
      });
      setStatus(updated);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      toast.success("App Security settings updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update App Security settings.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisableAppLock() {
    setBusy(true);
    try {
      const authorized = await requireAuthorizationIfEnabled();
      if (!authorized) return;
      const updated = await UnityAppLock.disableAppLock();
      setStatus(updated);
      setCurrentPin("");
      toast.success("App Lock disabled.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not disable App Lock.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="size-4 text-primary" /> App Security (Android App Lock)
        </CardTitle>
        <CardDescription>
          Protect your Unity Co-operative app with a native Android Keystore App PIN and strong biometrics.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSaveSecurity} className="max-w-md space-y-4">
          {status?.enabled && (
            <div className="space-y-1.5">
              <Label htmlFor="app-cur-pin">Current App PIN (or verify with biometrics on save)</Label>
              <Input
                id="app-cur-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="••••"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-new-pin">{status?.hasPin ? "Change App PIN (optional)" : "Create App PIN (4 or 6 digits)"}</Label>
              <Input
                id="app-new-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="••••"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-confirm-pin">Confirm App PIN</Label>
              <Input
                id="app-confirm-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="••••"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          </div>

          <div className="space-y-2.5 rounded-md border p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Fingerprint className="size-4 text-primary" />
                <div>
                  <p className="font-medium">Fingerprint Authentication</p>
                  <p className="text-xs text-muted-foreground">
                    {biometric?.fingerprintHardware
                      ? biometric.strongBiometricAvailable
                        ? "Available on this device"
                        : biometric.statusMessage
                      : "Fingerprint sensor not detected"}
                  </p>
                </div>
              </div>
              <Switch
                disabled={!biometric?.strongBiometricAvailable || !biometric?.fingerprintHardware}
                checked={fingerprintEnabled}
                onCheckedChange={setFingerprintEnabled}
              />
            </div>

            {biometric?.faceHardware && (
              <div className="flex items-center justify-between gap-2 border-t pt-2.5">
                <div>
                  <p className="font-medium">Face Authentication</p>
                  <p className="text-xs text-muted-foreground">Use Android Class-3 strong face unlock where supported</p>
                </div>
                <Switch
                  disabled={!biometric?.strongBiometricAvailable}
                  checked={faceEnabled}
                  onCheckedChange={setFaceEnabled}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t pt-2.5">
              <div>
                <p className="font-medium">Lock Immediately on Background</p>
                <p className="text-xs text-muted-foreground">Require unlock whenever leaving or minimizing the app</p>
              </div>
              <Switch checked={lockOnBackground} onCheckedChange={setLockOnBackground} />
            </div>

            <div className="space-y-1 border-t pt-2.5">
              <Label className="text-xs">Automatic Lock (Inactivity Timeout)</Label>
              <Select value={timeoutSec} onValueChange={setTimeoutSec}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">After 30 seconds</SelectItem>
                  <SelectItem value="60">After 1 minute</SelectItem>
                  <SelectItem value="300">After 5 minutes</SelectItem>
                  <SelectItem value="0">Disabled (background lock only)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? <><Loader2 className="mr-2 size-4 animate-spin" /> Saving…</> : status?.enabled ? "Save App Security" : "Enable App Lock"}
            </Button>
            {status?.enabled && (
              <Button type="button" variant="outline" className="text-destructive" disabled={busy} onClick={() => void handleDisableAppLock()}>
                Disable App Lock
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
