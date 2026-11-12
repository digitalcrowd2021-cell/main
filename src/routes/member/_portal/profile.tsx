import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
      <h1 className="text-xl font-semibold sm:text-2xl">My profile</h1>

      <FadeIn>
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:text-left">
            <MemberAvatar name={member?.full_name} photo={member?.photo_data_url} className="size-20 text-lg" />
            <div>
              <p className="text-lg font-semibold">{member?.full_name}</p>
              <p className="text-sm text-muted-foreground">Member No: {member?.member_number}</p>
              <Badge variant="secondary" className="mt-2 capitalize">
                {member?.status}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </FadeIn>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Personal information</CardTitle>
          <CardDescription>Contact the society office to update these details.</CardDescription>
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">KYC information</CardTitle>
          <CardDescription>Identity numbers are masked for your safety.</CardDescription>
        </CardHeader>
        <CardContent>
          <Row label="Aadhaar" value={kyc?.aadhaar_number} />
          <Row label="PAN" value={kyc?.pan_number} />
          <Row label="KYC status" value={kyc?.kyc_status} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Nominees</CardTitle>
        </CardHeader>
        <CardContent>
          {nominees.length === 0 && <p className="py-2 text-sm text-muted-foreground">No nominees registered.</p>}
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
