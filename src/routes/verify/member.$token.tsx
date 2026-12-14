import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  LockKeyhole,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { verifyQrApi } from "@/lib/id-cards.functions";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/verify/member/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Member Verification | Unity Credit Co-operative Society" },
      { name: "description", content: "Official QR-based membership verification for Unity Credit." },
    ],
  }),
  component: VerifyMemberPage,
});

function VerifyMemberPage() {
  const { token } = Route.useParams();
  const [revealKyc, setRevealKyc] = useState(false);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["verify-member-qr", token, revealKyc],
    queryFn: () => verifyQrApi.verify(token, { revealKyc }),
    retry: false,
  });

  const redirectPath = `/verify/member/${encodeURIComponent(token)}`;
  const errStatus = (error as (Error & { status?: number }) | null)?.status;

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#191B23]">
      {/* Top Brand Header */}
      <header className="border-b border-[#D5DCE8] bg-[#0F1E4A] px-4 py-4 text-white sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs">
              <img src="/Cslogo.webp" alt="Unity Credit" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#B5C4FF]">
                UNITY MUTUALLY AIDED THRIFT &amp; CREDIT CO-OPERATIVE SOCIETY LTD.
              </p>
              <h1 className="truncate text-base font-bold text-white sm:text-lg">
                Official Membership Verification
              </h1>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1 text-xs font-semibold text-[#065F46]">
            <ShieldCheck className="size-3.5" /> Verified Portal
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
        {isLoading ? (
          <Card className="rounded-2xl border-[#D5DCE8] bg-white">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <Loader2 className="size-8 animate-spin text-[#0039A8]" />
              <p className="text-sm font-medium text-[#434655]">Verifying membership QR token…</p>
            </CardContent>
          </Card>
        ) : isError ? (
          <Card className="rounded-2xl border-rose-200 bg-white">
            <CardContent className="space-y-4 py-10 text-center">
              <ShieldAlert className="mx-auto size-10 text-rose-600" />
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#191B23]">
                  {errStatus === 403
                    ? "Access Restricted"
                    : errStatus === 401
                      ? "Session Expired"
                      : "Verification Error"}
                </h2>
                <p className="mx-auto max-w-md text-sm text-[#434655]">
                  {error instanceof Error ? error.message : "Could not verify this QR code."}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <Button asChild className="bg-[#0039A8] text-white hover:bg-[#0B4ED9]">
                  <Link to="/auth" search={{ redirect: redirectPath }}>
                    <LockKeyhole className="mr-1.5 size-4" /> Authorized Staff Login
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/">
                    <ArrowLeft className="mr-1.5 size-4" /> Back to Home
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : !data?.valid ? (
          <Card className="rounded-2xl border-amber-200 bg-white">
            <CardContent className="space-y-4 py-10 text-center">
              <AlertTriangle className="mx-auto size-10 text-amber-600" />
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#191B23]">
                  {data?.status === "revoked"
                    ? "ID Card QR Code Revoked"
                    : "Invalid QR Verification Code"}
                </h2>
                <p className="mx-auto max-w-md text-sm text-[#434655]">
                  {data?.message || "This QR code could not be verified."}
                </p>
                {data?.revoked_at && (
                  <p className="text-xs text-muted-foreground">
                    Revoked on {formatDate(data.revoked_at)}
                  </p>
                )}
              </div>
              <Button variant="outline" asChild>
                <Link to="/auth" search={{ redirect: redirectPath }}>
                  Authorized Staff Login
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : data.access_level === "public" ? (
          /* ---------------- PUBLIC VERIFICATION VIEW (ZERO PII) ---------------- */
          <Card className="mx-auto max-w-lg rounded-2xl border-[#D5DCE8] bg-white shadow-sm">
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D5DCE8] bg-[#F4F7FC] p-2">
                <img src="/Cslogo.webp" alt="Unity Credit" className="h-full w-full object-contain" />
              </div>
              <div className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1 text-xs font-semibold text-[#065F46]">
                <BadgeCheck className="size-4" /> Verified Unity Credit Member
              </div>
              <CardTitle className="pt-2 text-lg text-[#0F1E4A]">Membership Status Active</CardTitle>
              <CardDescription>{data.society_name}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#D5DCE8] bg-[#F3F5FB] p-4 text-sm">
                <div>
                  <p className="text-xs text-[#434655]">Masked Member ID</p>
                  <p className="font-mono text-base font-bold text-[#0039A8] tabular-nums">
                    {data.masked_member_id}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#434655]">Membership Status</p>
                  <Badge className="mt-0.5 bg-[#D1FAE5] capitalize text-[#065F46] hover:bg-[#D1FAE5]">
                    {data.membership_status}
                  </Badge>
                </div>
              </div>

              <div className="rounded-xl border border-[#D5DCE8] bg-[#FBF8FF] p-3 text-xs text-[#434655]">
                For member privacy, personal details, photographs, contact information, and KYC status are only visible to authorized Unity Credit staff.
              </div>

              <Button asChild className="w-full bg-[#0039A8] text-white hover:bg-[#0B4ED9]">
                <Link to="/auth" search={{ redirect: redirectPath }}>
                  <LockKeyhole className="mr-1.5 size-4" /> Authorized Staff Login
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          /* ---------------- AUTHORIZED STAFF / SELF MEMBER VIEW ---------------- */
          <div className="space-y-5">
            {/* Verification Status Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-[#D1FAE5] text-[#065F46]">
                  <BadgeCheck className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0F1E4A]">
                    Verified Membership — {data.identity?.member_number}
                  </p>
                  <p className="text-xs text-[#434655]">
                    Live database verification · Card v{data.card?.card_version} · {data.access_level === "staff" ? "Staff Access" : "Member Self View"}
                  </p>
                </div>
              </div>
              {data.access_level === "staff" && data.identity?.id && (
                <Button asChild size="sm" className="bg-[#0039A8] text-white hover:bg-[#0B4ED9]">
                  <Link to="/members/$id" params={{ id: data.identity.id }}>
                    Open Member Details <ExternalLink className="ml-1.5 size-3.5" />
                  </Link>
                </Button>
              )}
            </div>

            {/* A. Member Identity */}
            <Card className="rounded-2xl border-[#D5DCE8] bg-white shadow-xs">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-[#0F1E4A]">
                  <UserCheck className="size-4 text-[#0039A8]" /> A. Member Identity
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-5 md:grid-cols-[auto_1fr]">
                <div className="flex flex-col items-center gap-2">
                  <div className="flex h-36 w-28 items-center justify-center overflow-hidden rounded-xl border border-[#CBD5E8] bg-[#F4F7FC]">
                    {data.identity?.photo_data_url ? (
                      <img
                        src={data.identity.photo_data_url}
                        alt={data.identity.full_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-2xl font-bold text-[#0039A8]">
                        {data.identity?.full_name?.[0]?.toUpperCase() || "M"}
                      </span>
                    )}
                  </div>
                  <div className="w-28 rounded-lg border border-[#CBD5E8] bg-[#FBF8FF] p-1.5 text-center">
                    {data.identity?.signature_data_url ? (
                      <img
                        src={data.identity.signature_data_url}
                        alt="Member signature"
                        className="mx-auto h-8 w-auto object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-[#64748B]">No signature</span>
                    )}
                    <p className="mt-0.5 border-t border-[#CBD5E8] pt-0.5 text-[9px] text-[#64748B]">
                      Signature
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <InfoItem label="Membership ID" value={data.identity?.member_number} mono />
                  <InfoItem label="Full Name" value={data.identity?.full_name} />
                  <InfoItem label="Father's / Husband's Name" value={data.identity?.guardian_name} />
                  <InfoItem
                    label="Date of Birth & Age"
                    value={
                      data.identity?.date_of_birth
                        ? `${formatDate(data.identity.date_of_birth)}${data.identity.age != null ? ` (${data.identity.age} yrs)` : ""}`
                        : "—"
                    }
                  />
                  <InfoItem label="Gender" value={data.identity?.gender} capitalize />
                  <InfoItem label="Occupation" value={data.kyc?.occupation} />
                </div>
              </CardContent>
            </Card>

            {/* B. Contact Information & D. Membership Information */}
            <div className="grid gap-5 md:grid-cols-2">
              <Card className="rounded-2xl border-[#D5DCE8] bg-white shadow-xs">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base text-[#0F1E4A]">
                    <Phone className="size-4 text-[#0039A8]" /> B. Contact Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <InfoItem label="Registered Mobile Number" value={data.contact?.mobile} mono />
                  <InfoItem label="Email Address" value={data.contact?.email} />
                  <InfoItem label="Residential / Permanent Address" value={data.contact?.residential_address} />
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-[#D5DCE8] bg-white shadow-xs">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base text-[#0F1E4A]">
                    <Building2 className="size-4 text-[#0039A8]" /> D. Membership Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-3 text-sm">
                  <InfoItem label="Membership Number" value={data.membership?.member_number} mono />
                  <div>
                    <p className="text-xs text-[#64748B]">Membership Status</p>
                    <Badge className="mt-0.5 bg-[#D1FAE5] capitalize text-[#065F46] hover:bg-[#D1FAE5]">
                      {data.membership?.status}
                    </Badge>
                  </div>
                  <InfoItem label="Registration Date" value={formatDate(data.membership?.registration_date)} />
                  <InfoItem label="Joining Date" value={formatDate(data.membership?.joined_date)} />
                  <InfoItem label="Registered Branch" value={data.membership?.branch_name} />
                </CardContent>
              </Card>
            </div>

            {/* C. Personal & KYC Information */}
            <Card className="rounded-2xl border-[#D5DCE8] bg-white shadow-xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base text-[#0F1E4A]">
                  <ShieldCheck className="size-4 text-[#0039A8]" /> C. Personal &amp; KYC Information
                </CardTitle>
                {data.kyc?.can_reveal_kyc && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setRevealKyc((v) => !v)}
                  >
                    {revealKyc ? <EyeOff className="mr-1.5 size-3.5" /> : <Eye className="mr-1.5 size-3.5" />}
                    {revealKyc ? "Mask KYC Numbers" : "Reveal KYC Numbers"}
                  </Button>
                )}
              </CardHeader>
              <CardContent className="grid gap-3 text-sm sm:grid-cols-4">
                <InfoItem label="Aadhaar Number" value={data.kyc?.aadhaar_number} mono />
                <InfoItem label="PAN Number" value={data.kyc?.pan_number} mono />
                <InfoItem label="KYC Status" value={data.kyc?.kyc_status} capitalize />
                <InfoItem
                  label="KYC Verified Date"
                  value={data.kyc?.verified_at ? formatDate(data.kyc.verified_at) : "—"}
                />
              </CardContent>
            </Card>

            {/* E. Nominee Information */}
            <Card className="rounded-2xl border-[#D5DCE8] bg-white shadow-xs">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-[#0F1E4A]">
                  <Users className="size-4 text-[#0039A8]" /> E. Nominee Information
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!data.nominees || data.nominees.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No nominee registered.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {data.nominees.map((n) => (
                      <div key={n.id} className="rounded-xl border border-[#D5DCE8] bg-[#F3F5FB] p-3.5 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-[#0F1E4A]">{n.full_name}</p>
                          <Badge variant="outline" className="capitalize">
                            {n.relationship}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-[#434655]">
                          Contact: <span className="font-mono">{n.mobile || "—"}</span>
                          {n.share_percent != null ? ` · Share: ${n.share_percent}%` : ""}
                        </p>
                        {n.address && <p className="mt-1 text-xs text-[#64748B]">{n.address}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}

function InfoItem({
  label,
  value,
  mono,
  capitalize,
}: {
  label: string;
  value?: string | null | undefined;
  mono?: boolean;
  capitalize?: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-[#64748B]">{label}</p>
      <p
        className={`mt-0.5 font-semibold text-[#191B23] ${mono ? "font-mono tabular-nums" : ""} ${
          capitalize ? "capitalize" : ""
        }`}
      >
        {value || "—"}
      </p>
    </div>
  );
}
