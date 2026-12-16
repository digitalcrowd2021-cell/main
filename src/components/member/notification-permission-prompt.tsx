import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Bell, CheckCircle2, Settings, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { checkPushPermission, requestPushPermissionAndRegister } from "@/lib/push-notifications";

const DISMISSED_KEY = "cs.member.notif_prompt_dismissed";

export function NotificationPermissionPrompt() {
  const [open, setOpen] = useState(false);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      if (window.localStorage.getItem(DISMISSED_KEY) === "1") return;
    } catch {
      /* ignore */
    }
    checkPushPermission().then((status) => {
      if (status === "granted") return;
      setDenied(status === "denied");
      setOpen(true);
    });
  }, []);

  async function handleEnable() {
    setBusy(true);
    try {
      const result = await requestPushPermissionAndRegister();
      if (result === "granted") {
        toast.success("Notifications enabled! You will receive real-time alerts.");
        setOpen(false);
      } else {
        setDenied(true);
        toast.error("Notification permission was not granted. You can enable it in Android Settings.");
      }
    } catch {
      toast.error("Could not request notification permission");
    } finally {
      setBusy(false);
    }
  }

  function handleLater() {
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
    setOpen(false);
  }

  function handleOpenSettings() {
    toast.info("Open Android Settings → Apps → Unity Credit → Notifications → Allow notifications");
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Bell className="size-6" />
          </div>
          <DialogTitle className="text-center">Stay Updated with Real-Time Alerts</DialogTitle>
          <DialogDescription className="text-center">
            Enable notifications on your device to receive instant Unity Credit updates:
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2 rounded-lg border bg-muted/40 p-3 text-xs">
          {[
            "Cash deposit & withdrawal alerts",
            "Instant QR & internal fund transfer alerts",
            "EMI due date reminders & payment confirmations",
            "FD maturity & RD instalment reminders",
            "Important society account notifications",
          ].map((item) => (
            <li key={item} className="flex items-center gap-2 text-foreground">
              <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3.5" />
          We never include MPIN, passwords, or full account numbers in alerts.
        </p>

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          {!denied ? (
            <Button type="button" className="w-full" loading={busy} loadingText="Requesting…" onClick={handleEnable}>
              Enable Notifications
            </Button>
          ) : (
            <Button type="button" className="w-full" onClick={handleOpenSettings}>
              <Settings className="mr-1.5 size-4" /> Open Android Settings
            </Button>
          )}
          <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={handleLater}>
            Maybe Later
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
