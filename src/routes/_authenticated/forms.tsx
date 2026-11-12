import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { getMember, listMembers } from "@/lib/members.functions";
import {
  buildMembershipFormPreviewHtml,
  downloadMembershipFormPdf,
  printMembershipForm,
  type MembershipFormValues,
} from "@/lib/membership-form-print";

export const Route = createFileRoute("/_authenticated/forms")({
  head: () => ({
    meta: [
      { title: "Application Forms | Co-operative Society Management System" },
      {
        name: "description",
        content: "Print and download the official 2-page Membership Application Form.",
      },
    ],
  }),
  component: MembershipFormsPage,
});

function calculateAge(dob?: string | null): string {
  if (!dob) return "";
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return "";
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age >= 0 ? String(age) : "";
}

function MembershipFormsPage() {
  const [fillMode, setFillMode] = useState<"blank" | "member">("blank");
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [applicationNo, setApplicationNo] = useState("");
  const [shareAmount, setShareAmount] = useState("");
  const [sharesApplied, setSharesApplied] = useState("");
  const [introducedByName, setIntroducedByName] = useState("");
  const [introducedByMemberNo, setIntroducedByMemberNo] = useState("");
  const [downloading, setDownloading] = useState(false);

  const fetchMembers = useServerFn(listMembers);
  const fetchMemberDetail = useServerFn(getMember);

  const { data: membersResult } = useQuery({
    queryKey: ["forms-members", memberSearch],
    queryFn: () => fetchMembers({ data: { search: memberSearch.trim() || undefined, page: 1, pageSize: 50 } }),
    enabled: fillMode === "member",
  });

  const { data: memberDetail } = useQuery({
    queryKey: ["forms-member-detail", selectedMemberId],
    queryFn: () => fetchMemberDetail({ data: { id: selectedMemberId } }),
    enabled: fillMode === "member" && Boolean(selectedMemberId),
  });

  const membersList = (membersResult as { rows?: Array<any> } | undefined)?.rows ?? [];

  const formValues = useMemo<MembershipFormValues>(() => {
    const detail = memberDetail as
      | { member?: Record<string, any>; kyc?: Record<string, any>; nominees?: Array<Record<string, any>> }
      | undefined;

    if (fillMode !== "member" || !detail?.member) {
      return {
        applicationNo,
        shareAmount,
        sharesApplied,
        introducedByName,
        introducedByMemberNo,
      };
    }

    const m = detail.member;
    const k = detail.kyc ?? {};
    const n = detail.nominees?.[0] ?? {};
    const cityPin = [m.city, m.district, m.pincode].filter(Boolean).join(" / ");

    return {
      applicationNo: applicationNo || m.member_number || "",
      date: m.joined_date ? formatDate(m.joined_date) : "",
      fullName: m.full_name || "",
      dob: m.date_of_birth ? formatDate(m.date_of_birth) : "",
      guardianName: m.guardian_name || "",
      occupation: m.occupation || "",
      address: m.address || "",
      cityDistrictPin: cityPin,
      mobile: m.mobile || "",
      aadhaar: k.aadhaar_number || k.voter_id || k.passport_number || "",
      pan: k.pan_number || "",
      nomineeName: n.full_name || "",
      nomineeRelationship: n.relationship || "",
      nomineeAddress: n.address || "",
      nomineeAge: calculateAge(n.date_of_birth),
      nomineeMobile: n.mobile || "",
      shareAmount,
      sharesApplied,
      introducedByName,
      introducedByMemberNo,
    };
  }, [
    fillMode,
    memberDetail,
    applicationNo,
    shareAmount,
    sharesApplied,
    introducedByName,
    introducedByMemberNo,
  ]);

  const previewHtml = useMemo(() => buildMembershipFormPreviewHtml(formValues), [formValues]);

  async function handleDownloadPdf() {
    setDownloading(true);
    try {
      await downloadMembershipFormPdf(formValues);
      toast.success("Membership Application Form PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate PDF");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Membership Application Form"
        description="Official 2-page application form (Staff only). Download PDF and Print produce the exact same layout."
        actions={
          <>
            <Button variant="outline" onClick={() => printMembershipForm(formValues)}>
              <Printer className="mr-2 size-4" />
              Print Form
            </Button>
            <Button onClick={handleDownloadPdf} disabled={downloading}>
              <Download className="mr-2 size-4" />
              {downloading ? "Generating PDF..." : "Download PDF"}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Form Options</CardTitle>
            <CardDescription>Print blank or pre-fill from an existing member record.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Mode</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={fillMode === "blank" ? "default" : "outline"}
                  onClick={() => setFillMode("blank")}
                >
                  Blank Form
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={fillMode === "member" ? "default" : "outline"}
                  onClick={() => setFillMode("member")}
                >
                  Pre-fill Member
                </Button>
              </div>
            </div>

            {fillMode === "member" && (
              <div className="space-y-3 rounded-md border bg-muted/30 p-3">
                <div className="space-y-1.5">
                  <Label htmlFor="member-search">Search Member</Label>
                  <Input
                    id="member-search"
                    placeholder="Name, member no. or mobile..."
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Select Member</Label>
                  <Select value={selectedMemberId} onValueChange={setSelectedMemberId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a member" />
                    </SelectTrigger>
                    <SelectContent>
                      {membersList.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.member_number} — {m.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="space-y-3 border-t pt-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Optional Fields
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="app-no">Application No.</Label>
                <Input
                  id="app-no"
                  placeholder="Leave blank for manual fill"
                  value={applicationNo}
                  onChange={(e) => setApplicationNo(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="share-amt">Share Amount</Label>
                  <Input
                    id="share-amt"
                    placeholder="e.g. 1000/-"
                    value={shareAmount}
                    onChange={(e) => setShareAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="share-cnt">No. of Shares</Label>
                  <Input
                    id="share-cnt"
                    placeholder="e.g. 10"
                    value={sharesApplied}
                    onChange={(e) => setSharesApplied(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intro-name">Introduced by (Name)</Label>
                <Input
                  id="intro-name"
                  placeholder="Optional"
                  value={introducedByName}
                  onChange={(e) => setIntroducedByName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intro-no">Introduced by (Member No.)</Label>
                <Input
                  id="intro-no"
                  placeholder="Optional"
                  value={introducedByMemberNo}
                  onChange={(e) => setIntroducedByMemberNo(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base">2-Page A4 Preview</CardTitle>
              <CardDescription>Page 1: Membership Form · Page 2: General Terms &amp; Conditions</CardDescription>
            </div>
            <Badge variant="outline">2 Pages · A4</Badge>
          </CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-md border bg-muted/40">
              <iframe
                title="Membership Application Form Preview"
                srcDoc={previewHtml}
                className="h-[820px] w-full"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
