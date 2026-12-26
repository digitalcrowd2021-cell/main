import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, apiRequest } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings/verification")({
  head: () => ({
    meta: [{ title: "Verification Settings | Co-operative Society Management System" }],
  }),
  component: VerificationSettingsPage,
});

type WithdrawalVerificationSettings = {
  require_photo_verification: boolean;
  require_signature_verification: boolean;
  updated_at: string | null;
  updated_by_name: string | null;
};

function VerificationSettingsPage() {
  const { session } = useSession();
  const isSuperAdmin = Boolean(session?.roles?.includes("super_admin"));
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ["withdrawal-verification-settings"],
    queryFn: () => api.get<WithdrawalVerificationSettings>("/society/withdrawal-verification"),
    enabled: isSuperAdmin,
  });

  const [requirePhoto, setRequirePhoto] = useState(true);
  const [requireSig, setRequireSig] = useState(true);
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setRequirePhoto(settingsQuery.data.require_photo_verification);
    setRequireSig(settingsQuery.data.require_signature_verification);
  }, [settingsQuery.data]);

  const saveMut = useMutation({
    mutationFn: (payload: {
      require_photo_verification: boolean;
      require_signature_verification: boolean;
      reason: string;
    }) =>
      apiRequest<WithdrawalVerificationSettings>("/society/withdrawal-verification", {
        method: "PUT",
        body: payload,
      }),
    onSuccess: () => {
      toast.success("Cash withdrawal verification settings saved");
      setReason("");
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["withdrawal-verification-settings"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to save verification settings");
    },
  });

  if (!isSuperAdmin) {
    return (
      <>
        <PageHeader title="Verification Settings" description="Restricted to Super Admin" />
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Only the Super Admin is authorized to view or modify Cash Withdrawal Verification settings.
          </CardContent>
        </Card>
      </>
    );
  }

  const disablingAny = !requirePhoto || !requireSig;
  const dirty =
    settingsQuery.data &&
    (requirePhoto !== settingsQuery.data.require_photo_verification ||
      requireSig !== settingsQuery.data.require_signature_verification);

  function handleSaveClick() {
    if (!dirty) {
      toast.info("No changes to save.");
      return;
    }
    if (reason.trim().length < 3) {
      toast.error("Please enter a reason (minimum 3 characters) for audit logging.");
      return;
    }
    if (disablingAny) {
      setConfirmOpen(true);
      return;
    }
    saveMut.mutate({
      require_photo_verification: requirePhoto,
      require_signature_verification: requireSig,
      reason: reason.trim(),
    });
  }

  return (
    <>
      <PageHeader
        title="Verification Settings"
        description="Configure mandatory identity checks enforced during cash & savings withdrawals."
      />

      {settingsQuery.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-5 text-primary" />
              Cash Withdrawal Verification
            </CardTitle>
            <CardDescription>
              Staff can always view member photographs and specimen signatures according to their permissions. These
              controls determine which checks are mandatory before posting a withdrawal.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
              <div className="space-y-0.5">
                <Label htmlFor="req-photo" className="text-sm font-semibold">
                  Require Member Photo Verification
                </Label>
                <p className="text-xs text-muted-foreground">
                  Staff must confirm the member’s registered photograph before submitting a withdrawal.
                </p>
              </div>
              <Switch id="req-photo" checked={requirePhoto} onCheckedChange={setRequirePhoto} />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
              <div className="space-y-0.5">
                <Label htmlFor="req-sig" className="text-sm font-semibold">
                  Require Member Signature Verification
                </Label>
                <p className="text-xs text-muted-foreground">
                  Staff must confirm the physical voucher signature against the registered specimen signature.
                </p>
              </div>
              <Switch id="req-sig" checked={requireSig} onCheckedChange={setRequireSig} />
            </div>

            {disablingAny && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">Reduced Withdrawal Verification Protection</p>
                  <p className="mt-0.5">
                    Disabling photo or signature verification allows authorized staff to post withdrawals without
                    completing that check. Available balance and authorization controls remain enforced.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="verify-reason">Reason for Change (recorded in Audit Log) *</Label>
              <Input
                id="verify-reason"
                placeholder="e.g. Standard society verification policy update"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-muted-foreground">
                {settingsQuery.data?.updated_at
                  ? `Last updated ${formatDateTime(settingsQuery.data.updated_at)}${
                      settingsQuery.data.updated_by_name ? ` by ${settingsQuery.data.updated_by_name}` : ""
                    }`
                  : "Default strict dual-verification active"}
              </div>
              <Button type="button" disabled={saveMut.isPending || !dirty} onClick={handleSaveClick}>
                {saveMut.isPending ? "Saving…" : "Save Verification Settings"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={confirmOpen} onOpenChange={(o) => !saveMut.isPending && setConfirmOpen(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-800">
              <AlertTriangle className="size-5 text-amber-600" />
              Confirm Reduced Verification Protection
            </DialogTitle>
            <DialogDescription>
              You are about to disable {!requirePhoto && !requireSig ? "both Photo and Signature" : !requirePhoto ? "Photo" : "Signature"} verification for cash/savings withdrawals. This change will be recorded in the security audit log.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saveMut.isPending} onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={saveMut.isPending}
              onClick={() =>
                saveMut.mutate({
                  require_photo_verification: requirePhoto,
                  require_signature_verification: requireSig,
                  reason: reason.trim(),
                })
              }
            >
              {saveMut.isPending ? "Saving…" : "Confirm & Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
