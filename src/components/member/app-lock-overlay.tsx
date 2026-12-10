import { useEffect, useRef, useState } from "react";
import { Delete, Eye, EyeOff, Fingerprint, KeyRound, Loader2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UnityAppLock, type AppLockStatus } from "@/lib/android-app-lock";

export function AppLockOverlay({
  status,
  onUnlocked,
  onPasswordLogin,
}: {
  status: AppLockStatus;
  onUnlocked: (nextStatus: AppLockStatus) => void;
  onPasswordLogin: () => Promise<void>;
}) {
  const [mode, setMode] = useState<"biometric" | "pin">(
    status.fingerprintEnabled || status.faceEnabled ? "biometric" : "pin",
  );
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockoutSec, setLockoutSec] = useState(status.lockoutRemainingSeconds || 0);
  const autoPromptFired = useRef(false);

  const biometricEnabled = status.fingerprintEnabled || status.faceEnabled;

  useEffect(() => {
    setLockoutSec(status.lockoutRemainingSeconds || 0);
  }, [status.lockoutRemainingSeconds]);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const t = setInterval(() => setLockoutSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [lockoutSec]);

  useEffect(() => {
    if (biometricEnabled && !autoPromptFired.current) {
      autoPromptFired.current = true;
      void triggerBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function triggerBiometric() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await UnityAppLock.authenticateBiometric({
        title: "UNITY CO-OPERATIVE",
        subtitle: "Authenticate to access your account",
        negativeButtonText: "Enter PIN",
      });
      if (res.authenticated && res.status) {
        onUnlocked(res.status);
        return;
      }
      if (res.keyInvalidated) {
        setMode("pin");
        setError(res.message || "Device biometrics changed. Please unlock with your App PIN.");
      } else if (res.cancelled) {
        setMode("pin");
      } else if (res.message) {
        setError(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Biometric authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPin(candidate: string) {
    if (busy || lockoutSec > 0) return;
    if (candidate.length !== 4 && candidate.length !== 6) return;
    setError(null);
    setBusy(true);
    try {
      const res = await UnityAppLock.verifyPin({ pin: candidate });
      if (res.authenticated && res.status) {
        setPin("");
        onUnlocked(res.status);
        return;
      }
      setPin("");
      if (res.lockoutRemainingSeconds && res.lockoutRemainingSeconds > 0) {
        setLockoutSec(res.lockoutRemainingSeconds);
      }
      setError(res.message || "Incorrect App PIN.");
    } catch (err) {
      setPin("");
      setError(err instanceof Error ? err.message : "Could not verify PIN.");
    } finally {
      setBusy(false);
    }
  }

  function appendDigit(d: string) {
    if (busy || lockoutSec > 0 || pin.length >= 6) return;
    setError(null);
    setPin((prev) => prev + d);
  }

  function backspace() {
    if (busy) return;
    setPin((prev) => prev.slice(0, -1));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unity Co-operative App Lock"
      className="fixed inset-0 z-50 flex min-h-screen flex-col items-center justify-center bg-background px-4 py-6"
    >
      <Card className="w-full max-w-sm border shadow-lg">
        <CardContent className="space-y-5 p-6 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-xl border bg-card p-2 shadow-sm">
            <img
              src="/Cslogo.webp"
              alt="Unity Co-operative"
              width={40}
              height={40}
              className="size-10 object-contain"
            />
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              UNITY CO-OPERATIVE
            </p>
            <h1 className="text-xl font-semibold text-foreground">Welcome Back</h1>
            <p className="text-xs text-muted-foreground">
              Authenticate to access your account.
            </p>
          </div>

          {error && (
            <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {lockoutSec > 0 && (
            <div className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              PIN temporarily locked. Try again in {lockoutSec}s or use biometrics / password.
            </div>
          )}

          {mode === "biometric" && biometricEnabled ? (
            <div className="space-y-4">
              <div className="mx-auto flex size-20 items-center justify-center rounded-full bg-primary/10 text-primary">
                {busy ? (
                  <Loader2 className="size-9 animate-spin" />
                ) : (
                  <Fingerprint className="size-10" />
                )}
              </div>

              <div className="space-y-2.5">
                <Button className="w-full" onClick={() => void triggerBiometric()} disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" /> Authenticating…
                    </>
                  ) : (
                    <>
                      <Fingerprint className="mr-2 size-4" /> Unlock with Fingerprint
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => { setError(null); setMode("pin"); }}
                  disabled={busy}
                >
                  <KeyRound className="mr-2 size-4" /> Enter PIN
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2">
                <div className="flex items-center justify-center gap-2.5 rounded-md border bg-muted/40 px-4 py-2.5 min-w-[160px]">
                  {showPin ? (
                    <span className="font-mono text-lg tracking-widest">
                      {pin || "••••"}
                    </span>
                  ) : (
                    Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                      <span
                        key={i}
                        className={`size-2.5 rounded-full transition-colors ${
                          i < pin.length ? "bg-primary" : "bg-muted-foreground/30"
                        }`}
                      />
                    ))
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowPin((s) => !s)}
                  aria-label={showPin ? "Hide PIN" : "Show PIN"}
                >
                  {showPin ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                  <Button
                    key={d}
                    type="button"
                    variant="outline"
                    className="h-12 text-lg font-medium"
                    disabled={busy || lockoutSec > 0}
                    onClick={() => appendDigit(d)}
                  >
                    {d}
                  </Button>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12 text-xs"
                  disabled={busy || pin.length === 0}
                  onClick={() => setPin("")}
                >
                  Clear
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 text-lg font-medium"
                  disabled={busy || lockoutSec > 0}
                  onClick={() => appendDigit("0")}
                >
                  0
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12"
                  disabled={busy || pin.length === 0}
                  onClick={backspace}
                  aria-label="Backspace"
                >
                  <Delete className="size-5" />
                </Button>
              </div>

              <Button
                type="button"
                className="w-full"
                disabled={busy || lockoutSec > 0 || (pin.length !== 4 && pin.length !== 6)}
                onClick={() => void submitPin(pin)}
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" /> Verifying…
                  </>
                ) : (
                  <>
                    <LockKeyhole className="mr-2 size-4" /> Unlock with PIN
                  </>
                )}
              </Button>

              {biometricEnabled && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={() => { setMode("biometric"); void triggerBiometric(); }}
                >
                  <Fingerprint className="mr-2 size-4" /> Unlock with Fingerprint
                </Button>
              )}
            </div>
          )}

          <div className="border-t pt-3">
            <Button
              type="button"
              variant="link"
              className="text-xs text-muted-foreground"
              disabled={busy}
              onClick={() => void onPasswordLogin()}
            >
              Login with Password
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
