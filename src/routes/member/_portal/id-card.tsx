import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, IdCard, Loader2, Printer, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import {
  IdCardPreviewDialog,
  CardSideSelect,
  IdCardQrDialog,
  MembershipIdCardView,
} from "@/components/id-card/membership-id-card-view";
import { outputMemberCard, memberIdCardApi, type CardSides } from "@/lib/id-cards.functions";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/member/_portal/id-card")({
  head: () => ({
    meta: [
      { title: "My ID Card | Member Portal" },
      { name: "description", content: "View, download and print your official Unity Credit Membership ID Card." },
    ],
  }),
  component: MemberIdCardPage,
});

function MemberIdCardPage() {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [sides, setSides] = useState<CardSides>("both");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["member-id-card"],
    queryFn: memberIdCardApi.get,
  });

  async function handleDownloadPdf() {
    if (!data?.member) return;
    setBusyAction("download");
    try {
      const blob = await memberIdCardApi.fetchPdfBlob("download", sides);
      const safeNo = String(data.member.member_number || "MEMBER").replace(/[^a-zA-Z0-9._-]+/g, "-");
      await outputMemberCard(blob, `Unity_ID_Card_${safeNo}.pdf`);
      toast.success("ID Card PDF downloaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not download ID Card PDF");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePrintPdf() {
    setBusyAction("print");
    try {
      const blob = await memberIdCardApi.fetchPdfBlob("print", sides);
      await outputMemberCard(blob);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not print ID Card");
    } finally {
      setBusyAction(null);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <QueryErrorBanner
        title="Could not load your Membership ID Card"
        message={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );
  }

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border border-[#D5DCE8] bg-white shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base text-[#0F1E4A] lg:text-lg">
              <IdCard className="size-5 text-[#0039A8]" />
              My Membership ID Card
            </CardTitle>
            <CardDescription>
              Official digital &amp; printable CR80 membership card for {data?.member.full_name}.
            </CardDescription>
          </div>
          {data?.generated && data.card ? (
            <Badge className="bg-[#D1FAE5] text-[#065F46] hover:bg-[#D1FAE5]">
              Active · v{data.card.card_version}
            </Badge>
          ) : (
            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
              Not Generated
            </Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-5">
          {!data?.generated || !data.card ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E8] bg-[#F4F7FC] p-6 text-center">
              <IdCard className="mx-auto mb-2 size-8 text-[#0039A8]" />
              <p className="text-sm font-semibold text-[#0F1E4A]">
                Your Membership ID Card has not been generated yet.
              </p>
              <p className="mt-1 text-xs text-[#434655]">
                Please contact your Unity Co-operative Society branch office to generate your ID card.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#D5DCE8] bg-[#F3F5FB] p-3.5 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#434655]">Membership ID</p>
                  <p className="font-mono font-bold text-[#0039A8] tabular-nums">{data.member.member_number}</p>
                </div>
                <div>
                  <p className="text-xs text-[#434655]">Generated Date</p>
                  <p className="font-semibold text-[#191B23]">{formatDate(data.card.generated_at)}</p>
                </div>
                <div>
                  <p className="text-xs text-[#434655]">Last Updated</p>
                  <p className="font-semibold text-[#191B23]">{formatDate(data.card.updated_at)}</p>
                </div>
              </div>

              <MembershipIdCardView payload={data} />
              <CardSideSelect sides={sides} onChange={setSides} />

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)}>
                  <Eye className="mr-1.5 size-4" /> View Digital ID Card
                </Button>
                <Button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleDownloadPdf()}
                  className="bg-[#0039A8] text-white hover:bg-[#0B4ED9]"
                >
                  {busyAction === "download" ? (
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                  ) : (
                    <Download className="mr-1.5 size-4" />
                  )}
                  Download ID Card as PDF
                </Button>
                <Button type="button" variant="outline" onClick={() => setQrOpen(true)}>
                  <QrCode className="mr-1.5 size-4" /> View QR Code
                </Button>
                <Button
                  type="button"
                  variant="outline"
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
              </div>
            </>
          )}
        </CardContent>
      </Card>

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
    </div>
  );
}
