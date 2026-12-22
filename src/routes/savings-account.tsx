import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/public-layout";
import { EnquiryForm, PageBanner, ProductDetailGrid } from "@/components/public/public-sections";

export const Route = createFileRoute("/savings-account")({
  head: () => ({
    meta: [
      { title: "Savings Account — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Member Savings Account at Unity Co-operative Society, Adilabad. Transparent passbook records, nomination facility, and personal counter support exclusively for registered members.",
      },
      { property: "og:title", content: "Savings Account — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/savings-account" }],
  }),
  component: SavingsAccountPage,
});

function SavingsAccountPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Member Thrift Service"
        title="Savings Account"
        description="A straightforward, accessible thrift account designed exclusively for registered members of Unity Mutually Aided Thrift & Credit Co-operative Society Ltd."
        ctaLabel="Enquire About Savings Account"
        ctaHref="#savings-enquiry"
      />

      <ProductDetailGrid
        benefits={[
          "Encourages regular household and personal thrift within a trusted member-owned co-operative.",
          "Transparent passbook records and clear transaction receipts.",
          "Friendly counter support at our Bokkalguda, Adilabad office.",
          "Convenient access to member updates via the Unity mobile app and portal.",
        ]}
        features={[
          "Available exclusively to registered society members (Unity is a co-operative society, not a bank).",
          "Nomination facility available as per co-operative bye-laws.",
          "Simple deposits and withdrawals during society office hours.",
          "Applicable terms and society rules are shared transparently at account opening.",
        ]}
        eligibility={[
          "Must be an admitted member of Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.",
          "Resident or business operator within the society's area of operation.",
          "Completed KYC verification as per society guidelines.",
        ]}
        documents={[
          "Membership Application / Active Member ID",
          "Aadhaar Card & PAN Card copy",
          "Two recent passport-size photographs",
          "Nominee details and signature",
        ]}
      />

      <EnquiryForm
        id="savings-enquiry"
        enquiryType="savings"
        title="Savings Account Enquiry"
        subtitle="Request current account opening guidelines and society terms from our Adilabad office."
        submitLabel="Submit Savings Enquiry"
        noteText="Available exclusively to registered Unity members."
      />
    </PublicLayout>
  );
}
