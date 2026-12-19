import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Download,
  Eye,
  IdCard,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import {
  IdCardPreviewDialog,
  CardSideSelect,
  IdCardQrDialog,
  MembershipIdCardView,
} from "@/components/id-card/membership-id-card-view";
import {
  downloadBlobFile,
  type CardSides,
  printPdfBlob,
  staffIdCardApi,
} from "@/lib/id-cards.functions";
import { formatDate } from "@/lib/format";

export function MemberIdCardPanel({
  memberId,
  canEdit,
}: {
  memberId: string;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [sides, setSides] = useState<CardSides>("both");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [rotateReason, setRotateReason] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["member-id-card", memberId],
    queryFn: () => staffIdCardApi.get(memberId),
  });

  async function handleGenerate() {
    setBusyAction("generate");
    try {
      await staffIdCardApi.generate(memberId);
      await queryClient.invalidateQueries({ queryKey: ["member-id-card", memberId] });
      toast.success("Membership ID Card generated successfully.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate ID card");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRegenerate(rotateQr = false, reason?: string) {
    setBusyAction(rotateQr ? "rotate" : "regenerate");
    try {
      await staffIdCardApi.regenerate(memberId, { rotate_qr: rotateQr, reason });
      await queryClient.invalidateQueries({ queryKey: ["member-id-card", memberId] });
      setRotateOpen(false);
      setRotateReason("");
      toast.success(
        rotateQr
          ? "Old QR code revoked and new ID Card generated."
          : "Membership ID Card regenerated with latest member details.",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not regenerate ID card");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadPdf() {
    if (!data?.member) return;
    setBusyAction("download");
    try {
      const blob = await staffIdCardApi.fetchPdfBlob(memberId, "download", sides);
      const safeNo = String(data.member.member_number || "MEMBER").replace(/[^a-zA-Z0-9._-]+/g, "-");
      downloadBlobFile(blob, `Unity_ID_Card_${safeNo}.pdf`);
      toast.success("Membership ID Card PDF downloaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download ID Card PDF");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePrintPdf() {
    setBusyAction("print");
    try {
      const blob = await staffIdCardApi.fetchPdfBlob(memberId, "print", sides);
      printPdfBlob(blob, "card");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to print ID Card");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <IdCard className="size-4 text-primary" />
            Membership ID Card
          </CardTitle>
          <CardDescription>
            CR80 official society ID card and live QR verification status.
          </CardDescription>
        </div>
        {data?.generated && data.card ? (
          <Badge className="bg-emerald-100 text-emerald-900 hover:bg-emerald-100">
            <CheckCircle2 className="mr-1 size-3.5" /> Active (v{data.card.card_version})
          </Badge>
        ) : (
          <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
            Not Generated
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading Membership ID Card…
          </div>
        ) : isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <span>{error instanceof Error ? error.message : "Unable to load ID card status."}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
              Retry
            </Button>
          </div>
        ) : !data?.generated || !data.card ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed bg-muted/20 p-4">
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-foreground">ID Card Status: Not Generated</p>
              <p className="text-xs text-muted-foreground">
                {data?.last_revoked
                  ? `Previous QR was revoked (${data.last_revoked.revoked_reason || "Replaced"}). Generate a new ID card from the existing member record.`
                  : "Generate an official Membership ID Card using this member's existing registration details, photograph, and signature."}
              </p>
            </div>
            {canEdit && (
              <Button type="button" disabled={Boolean(busyAction)} onClick={() => void handleGenerate()}>
                {busyAction === "generate" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <IdCard className="mr-1.5 size-4" />
                )}
                Generate ID Card
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 rounded-lg border bg-muted/20 p-3.5 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">ID Card Status</p>
                <p className="font-semibold capitalize text-emerald-700">{data.card.status}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Generated Date</p>
                <p className="font-medium">{formatDate(data.card.generated_at)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Last Updated Date</p>
                <p className="font-medium">{formatDate(data.card.updated_at)}</p>
              </div>
            </div>

            <MembershipIdCardView payload={data} />
            <CardSideSelect sides={sides} onChange={setSides} />

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setPreviewOpen(true)}>
                <Eye className="mr-1.5 size-4" /> View ID Card
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() => void handleDownloadPdf()}
              >
                {busyAction === "download" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Download className="mr-1.5 size-4" />
                )}
                Download PDF
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() => void handlePrintPdf()}
              >
                {busyAction === "print" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Printer className="mr-1.5 size-4" />
                )}
                Print ID Card
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setQrOpen(true)}>
                <QrCode className="mr-1.5 size-4" /> View QR
              </Button>
              <Button type="button" variant="outline" size="sm" asChild>
                <Link to="/verify/member/$token" params={{ token: data.card.qr_token }}>
                  <QrCode className="mr-1.5 size-4 text-primary" /> Verify QR Code
                </Link>
              </Button>
              {canEdit && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={Boolean(busyAction)}
                    onClick={() => void handleRegenerate(false)}
                  >
                    {busyAction === "regenerate" ? (
                      <Loader2 className="mr-1.5 size-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1.5 size-4" />
                    )}
                    Regenerate ID Card
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={Boolean(busyAction)}
                    onClick={() => setRotateOpen(true)}
                  >
                    <ShieldAlert className="mr-1.5 size-4" /> Revoke &amp; Replace QR
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <IdCardPreviewDialog
        sides={sides}
        onSidesChange={setSides}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        payload={data ?? null}
        onDownloadPdf={handleDownloadPdf}
        onPrintPdf={handlePrintPdf}
        busyAction={busyAction}
      />

      <IdCardQrDialog open={qrOpen} onOpenChange={setQrOpen} payload={data ?? null} />

      <Dialog open={rotateOpen} onOpenChange={setRotateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke &amp; Replace QR Code</DialogTitle>
            <DialogDescription>
              Use this only if the physical ID card was lost or compromised. The old QR code will stop working immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="revoke-reason">Reason *</Label>
            <Input
              id="revoke-reason"
              value={rotateReason}
              onChange={(e) => setRotateReason(e.target.value)}
              placeholder="e.g. Member reported physical ID card lost"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRotateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busyAction === "rotate" || rotateReason.trim().length < 3}
              onClick={() => void handleRegenerate(true, rotateReason.trim())}
            >
              {busyAction === "rotate" ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              Revoke &amp; Issue New QR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
