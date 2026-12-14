import { useSession } from "@/hooks/use-session";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageCropUpload } from "@/components/image-crop-upload";
import {
  getMemberPhoto,
  getMemberSignature,
  removeMemberPhoto,
  removeMemberSignature,
  uploadMemberPhoto,
  uploadMemberSignature,
} from "@/lib/members.functions";

type PendingMediaAction = {
  kind: "photo" | "signature";
  dataUrl: string | null;
};

/** Staff-side Photograph & Specimen Signature management for an existing member. */
export function MemberIdentityMediaPanels({
  memberId,
  memberName,
  canEdit = false,
}: {
  memberId: string;
  memberName: string;
  canEdit?: boolean;
}) {
  const fetchPhoto = useServerFn(getMemberPhoto);
  const uploadPhoto = useServerFn(uploadMemberPhoto);
  const removePhoto = useServerFn(removeMemberPhoto);
  const fetchSig = useServerFn(getMemberSignature);
  const uploadSig = useServerFn(uploadMemberSignature);
  const removeSig = useServerFn(removeMemberSignature);

  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingMediaAction | null>(null);
  const [reason, setReason] = useState("");

  const photo = useQuery({
    gcTime: 0,
    queryKey: ["member-photo", memberId],
    queryFn: () => fetchPhoto({ data: { id: memberId } }),
  });
  const signature = useQuery({
    gcTime: 0,
    queryKey: ["member-signature", memberId],
    queryFn: () => fetchSig({ data: { id: memberId } }),
  });

  const executeMediaChange = async (
    kind: "photo" | "signature",
    dataUrl: string | null,
    changeReason?: string,
  ) => {
    setBusy(true);
    try {
      if (kind === "photo") {
        if (dataUrl) {
          await uploadPhoto({ data: { id: memberId, data_url: dataUrl, reason: changeReason } });
          toast.success("Member photograph saved");
        } else {
          await removePhoto({ data: { id: memberId, reason: changeReason } });
          toast.success("Member photograph removed");
        }
        await photo.refetch();
      } else {
        if (dataUrl) {
          await uploadSig({ data: { id: memberId, data_url: dataUrl, reason: changeReason } });
          toast.success("Specimen signature saved");
        } else {
          await removeSig({ data: { id: memberId, reason: changeReason } });
          toast.success("Specimen signature removed");
        }
        await signature.refetch();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update member media");
    } finally {
      setBusy(false);
    }
  };

  const handleRequestChange = async (kind: "photo" | "signature", dataUrl: string | null) => {
    const existing = kind === "photo" ? photo.data?.registered : signature.data?.registered;
    if (existing) {
      setReason("");
      setPendingAction({ kind, dataUrl });
      return;
    }
    await executeMediaChange(kind, dataUrl);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Photograph &amp; Specimen Signature</CardTitle>
        <CardDescription>
          Changes for {memberName} save immediately. Only the photograph appears on the membership application. JPG
          or PNG up to 2 MB.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <ImageCropUpload
          label="Member Photograph"
          description="Passport-size portrait photo (JPG/PNG)"
          value={photo.data?.data_url ?? null}
          onChange={(dataUrl) => handleRequestChange("photo", dataUrl)}
          aspectRatio={3.5 / 4.5}
          outputWidth={350}
          preservePng={false}
          disabled={!canEdit || busy || !photo.data || !signature.data}
          variant="photo"
        />
        <ImageCropUpload
          label="Member Specimen Signature"
          description="Clear handwritten signature on white/transparent background"
          value={signature.data?.data_url ?? null}
          onChange={(dataUrl) => handleRequestChange("signature", dataUrl)}
          aspectRatio={3}
          outputWidth={540}
          preservePng={true}
          disabled={!canEdit || busy || !photo.data || !signature.data}
          variant="signature"
        />
      </CardContent>

      <Dialog open={!!pendingAction} onOpenChange={(o) => !o && setPendingAction(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{pendingAction?.dataUrl ? "Confirm Replacement" : "Confirm Removal"}</DialogTitle>
            <DialogDescription>
              Provide an audit reason for {pendingAction?.dataUrl ? "replacing" : "removing"} this member&apos;s{" "}
              {pendingAction?.kind === "photo" ? "photograph" : "specimen signature"}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="media-reason">Reason for change *</Label>
            <Input
              id="media-reason"
              placeholder="e.g. Clearer passport photo / Updated signature"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingAction(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy || reason.trim().length < 3}
              onClick={async () => {
                if (!pendingAction) return;
                const action = pendingAction;
                setPendingAction(null);
                await executeMediaChange(action.kind, action.dataUrl, reason.trim());
              }}
            >
              {busy ? "Saving…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** Read-only display of saved photograph & specimen signature on Member Overview. */
export function MemberIdentityOverviewCard({ memberId, memberName }: { memberId: string; memberName: string }) {
  const { can } = useSession();
  const viewSignature = can("members", "edit") || can("savings", "create");
  const fetchPhoto = useServerFn(getMemberPhoto);
  const fetchSig = useServerFn(getMemberSignature);

  const photo = useQuery({
    gcTime: 0,
    queryKey: ["member-photo", memberId],
    queryFn: () => fetchPhoto({ data: { id: memberId } }),
  });
  const signature = useQuery({
    enabled: viewSignature,
    gcTime: 0,
    queryKey: ["member-signature", memberId],
    queryFn: () => fetchSig({ data: { id: memberId } }),
  });

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Photograph &amp; Specimen Signature</CardTitle>
        <CardDescription>Registered identity verification media for {memberName}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border p-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Member Photograph
          </p>
          <div className="flex h-36 items-center justify-center overflow-hidden rounded border bg-white">
            {photo.data?.data_url ? (
              <img
                src={photo.data.data_url}
                alt={`${memberName} photo`}
                className="h-full w-auto object-contain"
              />
            ) : (
              <span className="text-xs text-muted-foreground">Photograph not uploaded</span>
            )}
          </div>
        </div>
        <div className="rounded-lg border p-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Specimen Signature
          </p>
          <div className="flex h-36 items-center justify-center overflow-hidden rounded border bg-white p-2">
            {viewSignature && signature.data?.data_url ? (
              <img
                src={signature.data.data_url}
                alt={`${memberName} signature`}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="text-xs text-muted-foreground">
                {viewSignature ? "Specimen signature not uploaded" : "Access restricted"}
              </span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
