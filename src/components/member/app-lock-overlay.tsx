import { useEffect, useRef, useState } from "react";
import {
  Delete,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  LockKeyhole,
  LockOpen,
  ShieldCheck,
} from "lucide-react";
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
    // Android emits the lock while the activity is stopped. Wait for its
    // foreground event before opening BiometricPrompt.
    if (status.reason === "background") return;
    if (biometricEnabled && !autoPromptFired.current) {
      autoPromptFired.current = true;
      void triggerBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.reason]);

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
    if (candidate.length !== 4 && candidate.length !== 6) {
      setError("Please enter your 4 or 6 digit member PIN.");
      return;
    }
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

  /* ------------------------------------------------------------------ */
  /* Biometric Authentication v2                                        */
  /* ------------------------------------------------------------------ */
  if (mode === "biometric" && biometricEnabled) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Biometric Authentication"
        className="fixed inset-0 z-50 h-dvh overflow-x-hidden overflow-y-auto overscroll-none bg-[#001456] text-white antialiased"
      >
        <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col justify-between overflow-hidden bg-[#001456]">
          {/* Background Navy Hero */}
          <header className="relative flex flex-col gap-6 px-5 pb-12 pt-[calc(1.25rem+env(safe-area-inset-top))] opacity-95">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#1A2B6D] opacity-70"
            />

            {/* Brand Bar */}
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white p-1 shadow-sm">
                  <img
                    src="/Cslogo.webp"
                    alt="Unity Co-operative"
                    width={32}
                    height={32}
                    className="h-full w-full object-contain"
                  />
                </div>
                <span className="text-[13px] font-medium leading-tight text-white">
                  Unity Mutually Aided Thrift &amp; Credit
                </span>
              </div>

              <span
                role="status"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D6F5E8] px-3 py-1 text-[12px] font-medium leading-4 text-[#064E3B]"
              >
                <ShieldCheck className="h-[15px] w-[15px]" aria-hidden="true" />
                <span>Secure</span>
              </span>
            </div>

            <div className="relative z-10 flex flex-col items-center gap-1 pt-2 text-center">
              <span className="text-[12px] font-medium uppercase tracking-wider text-[#DCE2FF]">
                UNITY CO-OPERATIVE
              </span>
              <h1 className="text-[28px] font-semibold leading-[34px] tracking-[-0.3px] text-white">
                Welcome Back
              </h1>
              <p className="text-[14px] leading-[20px] text-[#DCE2FF]">
                Authenticate to access your account.
              </p>
            </div>
          </header>

          {/* Elevated Light Biometric Bottom Sheet */}
          <section
            aria-label="Biometric Authentication Prompt"
            className="relative z-20 flex w-full flex-col items-center gap-6 rounded-t-[20px] bg-white px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-3 text-center text-[#1B1B20] shadow-[0_-16px_40px_-8px_rgba(0,0,0,0.35)]"
          >
            {/* Sheet Handle */}
            <div aria-hidden="true" className="h-1 w-10 rounded-full bg-[#C6C5D2]" />

            {/* Top Action Row */}
            <div className="flex w-full items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-[12px] bg-[#D9DEFF] text-[#001456]">
                  <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <span className="text-[13px] font-medium leading-[18px] text-[#1B1B20]">
                  Unity Co-operative
                </span>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setMode("pin");
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#D9DEFF] px-3 py-1 text-[13px] font-medium leading-[18px] text-[#141A33] transition-colors duration-150 hover:bg-[#E2E1EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Enter PIN</span>
              </button>
            </div>

            {/* Prompt Copy */}
            <div className="flex max-w-xs flex-col items-center gap-1">
              <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.2px] text-[#1B1B20]">
                Confirm your identity
              </h2>
              <p className="text-[14px] leading-[20px] text-[#454650]">
                {busy
                  ? "Verifying your fingerprint…"
                  : "Touch the fingerprint sensor to unlock your member account."}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="w-full rounded-[6px] bg-[#FFDAD6] px-3 py-2 text-[13px] leading-[18px] text-[#93000A]"
              >
                {error}
              </div>
            )}

            {lockoutSec > 0 && (
              <div className="w-full rounded-[6px] bg-amber-100 px-3 py-2 text-[13px] leading-[18px] text-amber-900">
                PIN temporarily locked. Try again in {lockoutSec}s or use biometrics / password.
              </div>
            )}

            {/* Hero Fingerprint Halo */}
            <div className="flex items-center justify-center py-2">
              <div className="flex h-36 w-36 items-center justify-center rounded-full border border-[#C6C5D2]/50 bg-[#F5F2F9]">
                <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#D9DEFF]/70">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void triggerBiometric()}
                    aria-label="Touch fingerprint sensor to authenticate"
                    className="flex h-20 w-20 items-center justify-center rounded-full bg-[#001456] text-white shadow-[0_8px_24px_-4px_rgba(0,20,86,0.35)] transition-all duration-150 hover:bg-[#1A2B6D] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] focus-visible:ring-offset-2 disabled:opacity-70"
                  >
                    {busy ? (
                      <Loader2 className="h-9 w-9 animate-spin" aria-hidden="true" />
                    ) : (
                      <Fingerprint className="h-10 w-10" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Hardware Encryption & Password Fallback */}
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center justify-center gap-1.5 text-[#454650]">
                <LockKeyhole className="h-4 w-4 text-[#0D6E52]" aria-hidden="true" />
                <span className="text-[13px] leading-[18px] text-[#454650]">
                  Hardware-backed biometric verification
                </span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onPasswordLogin()}
                className="text-[13px] font-medium text-[#001456] hover:underline disabled:opacity-50"
              >
                Login with Password
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------ */
  /* Welcome Back (PIN Unlock v2)                                       */
  /* ------------------------------------------------------------------ */
  const slotCount = pin.length > 4 ? 6 : 4;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unity Co-operative App Lock"
      className="fixed inset-0 z-50 h-dvh overflow-x-hidden overflow-y-auto overscroll-none bg-white text-[#1B1B20] antialiased"
    >
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col bg-white">
        {/* Deep Navy Hero & PIN Display */}
        <header className="relative flex flex-col gap-6 overflow-hidden bg-[#001456] px-5 pb-10 pt-[calc(1.25rem+env(safe-area-inset-top))] text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#1A2B6D] opacity-70"
          />

          {/* Brand Bar */}
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white p-1 shadow-sm">
                <img
                  src="/Cslogo.webp"
                  alt="Unity Co-operative"
                  width={32}
                  height={32}
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="text-[13px] font-medium leading-tight text-white">
                Unity Mutually Aided Thrift &amp; Credit
              </span>
            </div>

            <span
              role="status"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D6F5E8] px-3 py-1 text-[12px] font-medium leading-4 text-[#064E3B]"
            >
              <ShieldCheck className="h-[15px] w-[15px]" aria-hidden="true" />
              <span>Secure</span>
            </span>
          </div>

          {/* Greeting */}
          <div className="relative z-10 flex flex-col items-center gap-1 text-center">
            <h1 className="text-[28px] font-semibold leading-[34px] tracking-[-0.3px] text-white">
              Welcome Back
            </h1>
            <p className="text-[14px] leading-[20px] text-[#DCE2FF]">
              Enter your member PIN to continue.
            </p>
          </div>

          {/* PIN Display Boxes + Eye Toggle */}
          <div className="relative z-10 flex items-center justify-center gap-3">
            <div aria-label="Member PIN entry" className="flex items-center gap-3">
              {Array.from({ length: slotCount }).map((_, i) => {
                const filled = i < pin.length;
                return (
                  <div
                    key={i}
                    className={`flex h-12 w-11 items-center justify-center rounded-[12px] border transition-colors duration-150 ${
                      filled
                        ? "border-white bg-white text-[#001456]"
                        : "border-[#DCE2FF]/30 bg-[#1A2B6D]"
                    }`}
                  >
                    {showPin && filled ? (
                      <span className="font-mono text-[16px] font-semibold text-[#001456] tabular-nums">
                        {pin[i]}
                      </span>
                    ) : (
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          filled ? "bg-[#001456]" : "bg-[#DCE2FF]/40"
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowPin((s) => !s)}
              aria-label={showPin ? "Hide PIN" : "Show PIN"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1A2B6D] text-[#DCE2FF] transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {showPin ? (
                <EyeOff className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Eye className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Bottom Floating Keypad Sheet */}
        <main className="relative z-20 -mt-5 flex flex-1 flex-col justify-between gap-4 rounded-t-[20px] bg-white px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
          {/* Quick-Switch Auth Row */}
          <div className="flex items-center justify-between gap-3 border-b border-[#C6C5D2]/50 pb-2.5">
            {biometricEnabled ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setMode("biometric");
                  void triggerBiometric();
                }}
                className="inline-flex items-center gap-1 rounded-[6px] text-[13px] font-medium leading-[18px] text-[#001456] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] disabled:opacity-50"
              >
                <Fingerprint className="h-[18px] w-[18px]" aria-hidden="true" />
                <span>Use Fingerprint</span>
              </button>
            ) : (
              <span className="text-[12px] font-medium text-[#454650]">App PIN Lock</span>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void onPasswordLogin()}
              className="rounded-[6px] text-[13px] font-medium leading-[18px] text-[#454650] hover:text-[#001456] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] disabled:opacity-50"
            >
              Login with Password
            </button>
          </div>

          {/* Lower Thumb-Zone Keypad + Primary CTA */}
          <div className="flex flex-col gap-5">
            {error && (
              <p
                role="alert"
                className="w-full rounded-[6px] bg-[#FFDAD6] px-3 py-2 text-center text-[13px] leading-[18px] text-[#93000A]"
              >
                {error}
              </p>
            )}

            {lockoutSec > 0 && (
              <p className="w-full rounded-[6px] bg-amber-100 px-3 py-2 text-center text-[13px] leading-[18px] text-amber-900">
                PIN temporarily locked. Try again in {lockoutSec}s or use biometrics / password.
              </p>
            )}

            {/* Circular Tactile Keypad */}
            <div
              className="mx-auto grid w-full max-w-[300px] grid-cols-3 justify-items-center gap-x-4 gap-y-3"
              role="group"
              aria-label="PIN keypad"
            >
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={busy || lockoutSec > 0}
                  onClick={() => appendDigit(d)}
                  className="h-16 w-16 rounded-full bg-[#F5F2F9] font-mono text-[20px] font-medium text-[#1B1B20] tabular-nums transition-colors duration-150 hover:bg-[#EFEDF3] active:bg-[#D9DEFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] disabled:opacity-50"
                >
                  {d}
                </button>
              ))}

              <button
                type="button"
                disabled={busy || pin.length === 0}
                onClick={() => {
                  setPin("");
                  setError(null);
                }}
                className="h-16 w-16 rounded-full text-[13px] font-medium text-[#454650] transition-colors duration-150 hover:bg-[#F5F2F9] hover:text-[#1B1B20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] disabled:opacity-40"
              >
                Clear
              </button>

              <button
                type="button"
                disabled={busy || lockoutSec > 0}
                onClick={() => appendDigit("0")}
                className="h-16 w-16 rounded-full bg-[#F5F2F9] font-mono text-[20px] font-medium text-[#1B1B20] tabular-nums transition-colors duration-150 hover:bg-[#EFEDF3] active:bg-[#D9DEFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] disabled:opacity-50"
              >
                0
              </button>

              <button
                type="button"
                disabled={busy || pin.length === 0}
                onClick={backspace}
                aria-label="Backspace"
                className="inline-flex h-16 w-16 items-center justify-center rounded-full text-[#454650] transition-colors duration-150 hover:bg-[#F5F2F9] hover:text-[#1B1B20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] disabled:opacity-40"
              >
                <Delete className="h-[22px] w-[22px]" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              disabled={busy || lockoutSec > 0 || (pin.length !== 4 && pin.length !== 6)}
              onClick={() => void submitPin(pin)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#001456] px-5 py-3 text-[15px] font-semibold leading-[20px] text-white transition-colors duration-150 hover:bg-[#1A2B6D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] focus-visible:ring-offset-2 active:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? (
                <>
                  <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                  <span>Verifying…</span>
                </>
              ) : (
                <>
                  <LockOpen className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span>Unlock with PIN</span>
                </>
              )}
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
