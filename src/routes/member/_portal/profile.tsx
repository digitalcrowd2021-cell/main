import { createFileRoute, Link } from "@tanstack/react-router";
import { IdCard } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MemberAvatar } from "@/components/member/member-avatar";
import { FadeIn } from "@/components/motion";
import { formatDate } from "@/lib/format";
import { useMemberProfile } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/profile")({
  head: () => ({
    meta: [
      { title: "My Profile | Member Portal" },
      { name: "description", content: "Your personal details, masked KYC identifiers and registered nominees." },
      { property: "og:title", content: "My Profile | Member Portal" },
      { property: "og:description", content: "Personal and KYC details for society members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberProfile,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberProfile() {
  const profile = useMemberProfile();
  if (profile.isLoading) return <Skeleton className="h-96 w-full" />;

  const member = profile.data?.member;
  const kyc = profile.data?.kyc;
  const nominees = profile.data?.nominees ?? [];

  return (
    <div className="space-y-5">
      <FadeIn>
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F3CC9] via-[#2738D6] to-[#5B21B6] p-5 text-white shadow-[0_12px_30px_-10px_rgba(37,56,214,0.45)]">
          <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <MemberAvatar name={member?.full_name} photo={member?.photo_data_url} className="size-20 border-2 border-white/80 text-lg shadow-md" />
              <div>
                <p className="text-xl font-bold">{member?.full_name}</p>
                <p className="text-xs text-blue-100">Member No: {member?.member_number}</p>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-100/95 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-900">
                  <span className="size-1.5 rounded-full bg-emerald-600" />
                  {member?.status}
                </span>
              </div>
            </div>
            <Button asChild variant="secondary" size="sm" className="shrink-0 bg-white text-[#0F1E4A] hover:bg-blue-50">
              <Link to="/member/id-card">
                <IdCard className="mr-1.5 size-4" /> My ID Card
              </Link>
            </Button>
          </div>
        </div>
      </FadeIn>

      <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold text-[#0F2357]">Personal information</CardTitle>
          <CardDescription className="text-xs text-[#64748B]">Contact the society office to update these details.</CardDescription>
        </CardHeader>
        <CardContent>
          <Row label="Mobile (login ID)" value={member?.mobile} />
          <Row label="Email" value={member?.email} />
          <Row label="Date of birth" value={member?.date_of_birth ? formatDate(member.date_of_birth) : null} />
          <Row
            label="Address"
            value={[member?.address, member?.city, member?.district, member?.state, member?.pincode]
              .filter(Boolean)
              .join(", ")}
          />
          <Row label="Joined" value={member?.joined_date ? formatDate(member.joined_date) : null} />
          <Row label="Introducer" value={member?.introducer_name || "No Introducer"} />
        </CardContent>
      </Card>

      <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold text-[#0F2357]">KYC information</CardTitle>
          <CardDescription className="text-xs text-[#64748B]">Identity numbers are masked for your safety.</CardDescription>
        </CardHeader>
        <CardContent>
          <Row label="Aadhaar" value={kyc?.aadhaar_number} />
          <Row label="PAN" value={kyc?.pan_number} />
          <Row label="KYC status" value={kyc?.kyc_status} />
        </CardContent>
      </Card>

      <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold text-[#0F2357]">Nominees</CardTitle>
        </CardHeader>
        <CardContent>
          {nominees.length === 0 && <p className="py-2 text-sm text-[#64748B]">No nominees registered.</p>}
          {nominees.map((n: any, i: number) => (
            <Row key={i} label={`${n.full_name} (${n.relationship})`} value={`${n.share_percent ?? 0}%`} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b py-2.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium capitalize">{value || "—"}</span>
    </div>
  );
}
