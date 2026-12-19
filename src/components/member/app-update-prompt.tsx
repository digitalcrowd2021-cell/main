import { useEffect, useRef, useState } from "react";
import { registerPlugin } from "@capacitor/core";
import { ArrowDownToLine, RefreshCw, ShieldAlert } from "lucide-react";
import { isAndroidNative } from "@/lib/android-app-lock";
import { API_BASE_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface InstalledVersionInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
}

interface PlayUpdateInfo {
  playStoreAvailable: boolean;
  updateAvailable: boolean;
  inProgress?: boolean;
  availableVersionCode: number;
  immediateAllowed?: boolean;
  flexibleAllowed?: boolean;
  flexibleActive?: boolean;
}

interface UnityAppUpdatePlugin {
  getInstalledVersion(): Promise<InstalledVersionInfo>;
  checkPlayUpdate(): Promise<PlayUpdateInfo>;
  startPlayUpdate(opts: { mandatory: boolean }): Promise<{ started: boolean; fallbackToStore?: boolean }>;
  openPlayStore(opts?: { url?: string }): Promise<void>;
}

export const UnityAppUpdate = registerPlugin<UnityAppUpdatePlugin>("UnityAppUpdate");

interface RemoteVersionConfig {
  is_enabled: number | boolean;
  latest_version_name?: string;
  latest_version_code?: number;
  min_supported_version_code?: number;
  update_mode?: "optional" | "mandatory";
  update_title?: string;
  update_message?: string;
  release_notes?: string | null;
  play_store_url?: string;
  reminder_interval_hours?: number;
  activation_date?: string | null;
}

const DISMISS_KEY = "uc.appUpdate.dismissedAt";

export function AppUpdatePrompt() {
  const [open, setOpen] = useState(false);
  const [mandatory, setMandatory] = useState(false);
  const [installed, setInstalled] = useState<InstalledVersionInfo | null>(null);
  const [playInfo, setPlayInfo] = useState<PlayUpdateInfo | null>(null);
  const [policy, setPolicy] = useState<RemoteVersionConfig | null>(null);
  const [updating, setUpdating] = useState(false);
  const checkingRef = useRef(false);

  async function checkForUpdate() {
    if (!isAndroidNative() || checkingRef.current) return;
    checkingRef.current = true;
    try {
      const [inst, play, cfg] = await Promise.all([
        UnityAppUpdate.getInstalledVersion().catch(() => null),
        UnityAppUpdate.checkPlayUpdate().catch(() => null),
        fetch(`${API_BASE_URL}/app-version/public`)
          .then((r) => (r.ok ? (r.json() as Promise<RemoteVersionConfig>) : null))
          .catch(() => null),
      ]);

      if (!inst || !play) return;
      setInstalled(inst);
      setPlayInfo(play);
      setPolicy(cfg);

      // Do not treat backend config alone as proof that a Play Store update is available.
      if (!play.playStoreAvailable) return;
      if (!play.updateAvailable || (play.flexibleActive && !play.inProgress)) {
        setOpen(false);
        return;
      }
      if (play.availableVersionCode > 0 && play.availableVersionCode <= inst.versionCode && !play.inProgress) return;

      if (cfg && !cfg.is_enabled) return;
      if (cfg?.activation_date) {
        const todayStr = new Date().toISOString().slice(0, 10);
        if (todayStr < String(cfg.activation_date).slice(0, 10)) return;
      }

      const minCode = Number(cfg?.min_supported_version_code ?? 0);
      const isMandatoryByMin = minCode > 0 && inst.versionCode < minCode && play.availableVersionCode >= minCode;
      const isMandatoryByMode = cfg?.update_mode === "mandatory" && play.updateAvailable;
      const isMand = Boolean(isMandatoryByMin || isMandatoryByMode);

      if (!isMand) {
        const intervalHours = Number(cfg?.reminder_interval_hours ?? 24);
        const lastDismiss = Number(window.localStorage.getItem(DISMISS_KEY) || "0");
        if (lastDismiss > 0 && Date.now() - lastDismiss < intervalHours * 3600 * 1000) {
          return;
        }
      }

      setMandatory(isMand);
      setOpen(true);
    } finally {
      checkingRef.current = false;
    }
  }

  useEffect(() => {
    if (!isAndroidNative()) return;
    void checkForUpdate();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void checkForUpdate();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  async function handleUpdateNow() {
    setUpdating(true);
    try {
      const res = await UnityAppUpdate.startPlayUpdate({ mandatory });
      if (res.started && !mandatory) setOpen(false);
      if (!res.started || res.fallbackToStore) {
        await UnityAppUpdate.openPlayStore(policy?.play_store_url ? { url: policy.play_store_url } : undefined);
      }
    } catch {
      await UnityAppUpdate.openPlayStore(policy?.play_store_url ? { url: policy.play_store_url } : undefined);
    } finally {
      setUpdating(false);
    }
  }

  function handleLater() {
    if (mandatory) return;
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setOpen(false);
  }

  if (!open) return null;

  const title = mandatory
    ? "Update Required"
    : policy?.update_title || "New Update Available";
  const message = mandatory
    ? "This version of Unity Credit is no longer supported. Kindly update your application to continue using our services."
    : policy?.update_message ||
      "A new version of Unity Credit is available. Kindly update your application to enjoy the latest features, improvements and enhanced security.";

  return (
    <Dialog open={open} onOpenChange={(next) => !mandatory && setOpen(next)}>
      <DialogContent
        className="max-w-sm"
        onEscapeKeyDown={(e) => mandatory && e.preventDefault()}
        onPointerDownOutside={(e) => mandatory && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {mandatory ? (
              <ShieldAlert className="size-5 text-destructive" />
            ) : (
              <ArrowDownToLine className="size-5 text-primary" />
            )}
            {title}
          </DialogTitle>
          <DialogDescription className="pt-1 text-sm text-foreground/90">
            {message}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Installed Version</span>
            <Badge variant="outline">
              v{installed?.versionName ?? "—"} ({installed?.versionCode ?? "—"})
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Latest Version</span>
            <Badge variant="secondary">
              v{policy?.latest_version_name ?? "New"} ({playInfo?.availableVersionCode || policy?.latest_version_code || "—"})
            </Badge>
          </div>
          {policy?.release_notes && (
            <div className="border-t pt-2">
              <p className="font-medium text-muted-foreground">Release Notes:</p>
              <p className="mt-0.5 whitespace-pre-wrap text-foreground/80">{policy.release_notes}</p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          {!mandatory && (
            <Button variant="outline" onClick={handleLater}>
              Later
            </Button>
          )}
          <Button onClick={() => void handleUpdateNow()} disabled={updating}>
            {updating ? <RefreshCw className="mr-1.5 size-4 animate-spin" /> : <ArrowDownToLine className="mr-1.5 size-4" />}
            Update Now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
