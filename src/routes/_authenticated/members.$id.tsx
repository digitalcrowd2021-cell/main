import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { ArrowLeft, Banknote, ChevronDown, Download, FileText, Printer, Receipt } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MembershipApplicationDialog,
  downloadMembershipApplicationPdf,
  printMembershipApplicationPdf,
} from "@/components/membership-application-dialog";
import { MemberIdCardPanel } from "@/components/id-card/member-id-card-panel";
import {
  getMember,
  updateMember,
  setMemberStatus,
  setKycStatus,
  setMemberPortalPassword,
} from "@/lib/members.functions";
import {
  collectMembershipFee,
  getMemberFeeStatus,
  getMembershipFeeReceipt,
  type MembershipFeeReceiptPayload,
} from "@/lib/membership-fees.functions";
import { MembershipFeeReceiptDialog } from "@/components/membership-fee-receipt-dialog";
import { MemberForm } from "@/components/member-form";
import { MemberIdentityMediaPanels, MemberIdentityOverviewCard } from "@/components/member-photo-panel";
import { EditDateButton } from "@/components/edit-date-dialog";
import { SuperAdminCorrectButton } from "@/components/correction-centre-modal";

import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { MEMBER_STATUSES, KYC_STATUSES } from "@/lib/constants";
import { formatDate, formatDateTime } from "@/lib/format";
import type { MemberFormValues } from "@/lib/schemas";

export const Route = createFileRoute("/_authenticated/members/$id")({
  head: () => ({
    meta: [
      { title: "Member Profile | Co-operative Society Management System" },
      { name: "description", content: "Member profile, KYC status, nominees and account history." },
      { property: "og:title", content: "Member Profile" },
      { property: "og:description", content: "Member profile, KYC status and nominees." },
    ],
  }),
  component: () => (
    <PermissionGate module="members" action="view">
      <MemberDetail />
    </PermissionGate>
  ),
});

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value || "—"}</span>
    </div>
  );
}

function MemberDetail() {
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const fetchMember = useServerFn(getMember);
  const saveMember = useServerFn(updateMember);
  const changeStatus = useServerFn(setMemberStatus);
  const changeKyc = useServerFn(setKycStatus);
  const setPortalPassword = useServerFn(setMemberPortalPassword);
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [collectingFee, setCollectingFee] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
  const [feeMode, setFeeMode] = useState<"cash" | "upi" | "bank">("cash");
  const [feeDate, setFeeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [feeRef, setFeeRef] = useState("");
  const [feeRemarks, setFeeRemarks] = useState("");
  const [receipt, setReceipt] = useState<MembershipFeeReceiptPayload | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [appPreviewOpen, setAppPreviewOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab");
      if (tab === "edit" || tab === "kyc" || tab === "overview") return tab;
    }
    return "overview";
  });
  const { can } = useSession();

  const { data, isLoading } = useQuery({
    queryKey: ["member", id],
    queryFn: () => (typeof window !== "undefined" ? api.post("/members/get", { id }) : fetchMember({ data: { id } })),
  });

  const feeQuery = useQuery({
    queryKey: ["member-fee", id],
    queryFn: () => getMemberFeeStatus(id),
  });

  if (isLoading || !data) return <Skeleton className="h-96 w-full" />;
  const { member, kyc, nominees, kycRevealed } = data;

  const formValues: MemberFormValues = {
    introducer_id: member.introducer_id ?? null,
    full_name: member.full_name,
    guardian_name: member.guardian_name ?? "",
    date_of_birth: member.date_of_birth ?? "",
    gender: member.gender as "male",
    mobile: member.mobile,
    email: member.email ?? "",
    address: member.address ?? "",
    city: member.city ?? "",
    district: member.district ?? "",
    state: member.state ?? "",
    pincode: member.pincode ?? "",
    occupation: member.occupation ?? "",
    status: member.status as "active",
    joined_date: member.joined_date ?? "",
    remarks: member.remarks ?? "",
    kyc: {
      aadhaar_number: kycRevealed ? kyc?.aadhaar_number ?? "" : "",
      pan_number: kycRevealed ? kyc?.pan_number ?? "" : "",
      voter_id: kycRevealed ? kyc?.voter_id ?? "" : "",
      other_id_type: kyc?.other_id_type ?? "",
      other_id_number: kycRevealed ? kyc?.other_id_number ?? "" : "",
      kyc_status: (kyc?.kyc_status ?? "pending") as "pending",
      remarks: kyc?.remarks ?? "",
    },
    nominees: nominees.map((n: any) => ({
      full_name: n.full_name,
      relationship: n.relationship,
      date_of_birth: n.date_of_birth ?? "",
      address: n.address ?? "",
      mobile: n.mobile ?? "",
      share_percent: Number(n.share_percent),
    })),
  };

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["member", id] });
    await queryClient.invalidateQueries({ queryKey: ["members"] });
    await queryClient.invalidateQueries({ queryKey: ["member-fee", id] });
    await queryClient.invalidateQueries({ queryKey: ["membership-fees"] });
  }

  const feeRecord = feeQuery.data?.current ?? null;

  async function handleCollectFee() {
    if (collectingFee) return;
    if ((feeMode === "upi" || feeMode === "bank") && !feeRef.trim()) {
      toast.error("Please enter a transaction reference for UPI / Bank Transfer");
      return;
    }
    setCollectingFee(true);
    try {
      const res = await collectMembershipFee({
        member_id: id,
        amount: 100,
        payment_mode: feeMode,
        payment_reference: feeRef.trim() || undefined,
        collection_date: feeDate || undefined,
        remarks: feeRemarks.trim() || undefined,
        idempotency_key: `mf_profile_${id}_${Date.now()}`,
      });
      setCollectOpen(false);
      await refresh();
      toast.success(`₹100 membership fee recorded! Receipt ${res.fee.receipt_number}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record fee collection");
    } finally {
      setCollectingFee(false);
    }
  }

  async function handleViewReceipt() {
    if (!feeRecord?.id) return;
    try {
      const r = await getMembershipFeeReceipt(feeRecord.id);
      setReceipt(r);
      setReceiptOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load receipt");
    }
  }

  return (
    <>
      <PageHeader
        title={member.full_name}
        description={`${member.member_number} · joined ${formatDate(member.joined_date)}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/members">
                <ArrowLeft className="mr-1.5 size-4" /> Back
              </Link>
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-1.5 size-4" /> Print profile
            </Button>
            <SuperAdminCorrectButton target={{ module: "members", record_id: member.id, record_ref: member.member_number, title: member.full_name }} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <FileText className="mr-1.5 size-4" /> Membership Application <ChevronDown className="ml-1.5 size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setAppPreviewOpen(true)}>
                  <FileText className="mr-2 size-4" /> Preview Membership Application
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    try {
                      await printMembershipApplicationPdf(member.id);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Failed to print Membership Application");
                    }
                  }}
                >
                  <Printer className="mr-2 size-4" /> Print Membership Application Form
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    try {
                      await downloadMembershipApplicationPdf(member.id, member.member_number);
                      toast.success("Membership Application PDF downloaded");
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Failed to download Membership Application PDF");
                    }
                  }}
                >
                  <Download className="mr-2 size-4" /> Download Membership Application PDF
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <EditDateButton
              variant="outline"
              label="Edit Joined Date"
              target={{
                recordType: "member_joined",
                recordId: member.id,
                recordLabel: "Member Registration",
                reference: member.member_number,
                memberName: member.full_name,
                accountNumber: member.member_number,
                currentDate: member.joined_date,
                invalidateKeys: [["member", id]],
              }}
            />
          </>
        }
      />

      <Tabs value={activeTab === "edit" && !can("members", "edit") ? "overview" : activeTab} onValueChange={setActiveTab}>
        <TabsList className="no-print">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="kyc">KYC &amp; nominees</TabsTrigger>
          {can("members", "edit") && <TabsTrigger value="edit">Edit Member</TabsTrigger>}
        </TabsList>

        <TabsContent value="overview" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Personal</CardTitle>
            </CardHeader>
            <CardContent>
              <Row label="Member number" value={member.member_number} />
              <Row label="Father / Husband" value={member.guardian_name} />
              <Row label="Date of birth" value={formatDate(member.date_of_birth)} />
              <Row label="Gender" value={<span className="capitalize">{member.gender}</span>} />
              <Row label="Occupation" value={member.occupation} />
              <Row label="Mobile" value={member.mobile} />
              <Row label="Email" value={member.email} />
              <Row
                label="Introducer"
                value={
                  member.introducer
                    ? `${member.introducer.full_name} (${member.introducer.member_number})`
                    : member.introducer_id
                      ? "Unavailable"
                      : "No Introducer"
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Address &amp; status</CardTitle>
            </CardHeader>
            <CardContent>
              <Row label="Address" value={member.address} />
              <Row label="City" value={member.city} />
              <Row label="District" value={member.district} />
              <Row label="State" value={member.state} />
              <Row label="PIN code" value={member.pincode} />
              <Row
                label="Status"
                value={
                  <select
                    className="h-8 rounded-md border bg-background px-2 text-sm capitalize"
                    value={member.status}
                    onChange={async (e) => {
                      try {
                        await changeStatus({ data: { id, status: e.target.value as "active" } });
                        await refresh();
                        toast.success("Status updated");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Update failed");
                      }
                    }}
                  >
                    {MEMBER_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                }
              />
              <Row label="Last updated" value={formatDateTime(member.updated_at)} />
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>Membership Fee (₹100)</CardTitle>
              {feeRecord ? (
                <Badge
                  variant={feeRecord.payment_status === "paid" ? "default" : "outline"}
                  className={
                    feeRecord.payment_status === "paid"
                      ? "bg-success text-success-foreground capitalize"
                      : feeRecord.payment_status === "pending"
                        ? "border-warning/40 bg-warning/10 text-warning capitalize"
                        : "capitalize"
                  }
                >
                  {feeRecord.payment_status}
                </Badge>
              ) : (
                <Badge variant="secondary">Historical / No Fee</Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {feeRecord ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-5 text-sm">
                    <div>
                      <span className="text-muted-foreground">Amount</span>
                      <p className="font-semibold">₹{Number(feeRecord.fee_amount).toFixed(2)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Payment Mode</span>
                      <p className="font-semibold uppercase">
                        {feeRecord.payment_mode === "bank" ? "Bank Transfer" : feeRecord.payment_mode}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Receipt Number</span>
                      <p className="font-mono font-medium">{feeRecord.receipt_number || "—"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Transaction Ref.</span>
                      <p className="font-mono font-medium">{feeRecord.payment_reference || "—"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Collected By</span>
                      <p className="font-medium">
                        {feeRecord.collected_by_name || (feeRecord.payment_status === "paid" ? "Staff" : "—")}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {feeRecord.payment_status === "pending" && (
                      <Button type="button" size="sm" onClick={() => setCollectOpen(true)}>
                        <Banknote className="mr-1.5 size-4" />
                        Collect Membership Fee (₹100)
                      </Button>
                    )}
                    {feeRecord.payment_status === "paid" && (
                      <Button type="button" size="sm" variant="outline" onClick={handleViewReceipt}>
                        <Receipt className="mr-1.5 size-4" /> View / Print Receipt
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Historical member record — no automatic membership fee generated.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Member portal access</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Row label="Login ID (registered mobile)" value={member.mobile} />
              <Row
                label="Portal password"
                value={
                  (member as { has_portal_password?: boolean }).has_portal_password ? "Set" : "Not set"
                }
              />
              <PermissionGate module="members" action="reset_password" fallback={null}>
                <div className="flex flex-wrap items-end gap-3 pt-2">
                  <div className="min-w-56 flex-1 space-y-1.5">
                    <label className="text-sm text-muted-foreground" htmlFor="portal-pw">
                      Issue a new portal password
                    </label>
                    <input
                      id="portal-pw"
                      type="text"
                      className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                      placeholder="At least 8 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <Button
                    disabled={busy || newPassword.length < 8}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await setPortalPassword({
                          data: { id, password: newPassword, must_change_password: true },
                        });
                        setNewPassword("");
                        await refresh();
                        toast.success("Password issued — share it with the member");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Could not set the password");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Set password
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Members sign in at /member/login with their mobile number and this password. No OTP is used.
                </p>
              </PermissionGate>
            </CardContent>
          </Card>

          <MemberIdentityOverviewCard memberId={id} memberName={member.full_name} />
        </TabsContent>

        <TabsContent value="kyc" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>KYC</CardTitle>
              <Badge variant="outline" className="capitalize">
                {kyc?.kyc_status ?? "pending"}
              </Badge>
            </CardHeader>
            <CardContent>
              <Row label="Aadhaar" value={kyc?.aadhaar_number} />
              <Row label="PAN" value={kyc?.pan_number} />
              <Row label="Voter ID" value={kyc?.voter_id} />
              <Row label="Other ID" value={kyc?.other_id_number ? `${kyc.other_id_type ?? "ID"} · ${kyc.other_id_number}` : null} />
              <Row label="Verified at" value={formatDateTime(kyc?.verified_at)} />
              {!kycRevealed && (
                <p className="mt-3 rounded-md bg-muted p-2 text-xs text-muted-foreground">
                  Identifiers are masked. The <code>kyc:manage</code> permission is required to view them in full.
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {KYC_STATUSES.map((s) => (
                  <Button
                    key={s.value}
                    size="sm"
                    variant={kyc?.kyc_status === s.value ? "default" : "outline"}
                    onClick={async () => {
                      try {
                        await changeKyc({ data: { memberId: id, kyc_status: s.value } });
                        await refresh();
                        toast.success(`KYC marked ${s.label.toLowerCase()}`);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Update failed");
                      }
                    }}
                  >
                    {s.label}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Nominees</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {nominees.length === 0 && <p className="text-sm text-muted-foreground">No nominees recorded.</p>}
              {nominees.map((n: any) => (
                <div key={n.id} className="rounded-md border p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="font-medium">{n.full_name}</span>
                    <span className="tabular">{Number(n.share_percent)}%</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {n.relationship}
                    {n.mobile ? ` · ${n.mobile}` : ""}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>


        </TabsContent>


        <TabsContent value="edit" className="mt-4 space-y-6">
          <MemberIdCardPanel memberId={id} canEdit={can("members", "edit")} />
          <MemberIdentityMediaPanels key={id}
            memberId={id}
            memberName={member.full_name}
            canEdit={can("members", "edit")}
          />
          <MemberForm
            key={member.id}
            memberId={member.id}
            mode="edit"
            initial={formValues}
            submitLabel="Save changes"
            busy={busy}
            onSubmit={async (values) => {
              setBusy(true);
              try {
                await saveMember({ data: { id, values } });
                await refresh();
                toast.success("Member updated");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Update failed");
              } finally {
                setBusy(false);
              }
            }}
          />
        </TabsContent>
      </Tabs>
      <MembershipFeeReceiptDialog open={receiptOpen} onOpenChange={setReceiptOpen} receipt={receipt} />
      <Dialog open={collectOpen} onOpenChange={setCollectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Collect Membership Fee (₹100)</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 text-sm">
            <div className="space-y-1">
              <Label>Payment Mode *</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={feeMode}
                onChange={(e) => setFeeMode(e.target.value as "cash" | "upi" | "bank")}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Payment Date *</Label>
              <Input type="date" value={feeDate} onChange={(e) => setFeeDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>{feeMode === "cash" ? "Transaction Reference (optional)" : "Transaction Reference *"}</Label>
              <Input
                placeholder={feeMode === "cash" ? "Optional slip ref" : "UTR / UPI Transaction ID"}
                value={feeRef}
                onChange={(e) => setFeeRef(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Collection Notes</Label>
              <Input
                placeholder="Optional collection details"
                value={feeRemarks}
                onChange={(e) => setFeeRemarks(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCollectOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCollectFee} disabled={collectingFee}>
              {collectingFee ? "Recording..." : "Confirm Payment (₹100)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MembershipApplicationDialog
        open={appPreviewOpen}
        onOpenChange={setAppPreviewOpen}
        memberId={member.id}
        memberNumber={member.member_number}
        memberName={member.full_name}
        canEdit={can("members", "edit")}
        onEditMember={() => setActiveTab("edit")}
      />
    </>
  );
}
