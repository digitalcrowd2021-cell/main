import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/public-layout";
import { EnquiryForm, PageBanner, ProductDetailGrid } from "@/components/public/public-sections";

export const Route = createFileRoute("/daily-deposit")({
  head: () => ({
    meta: [
      { title: "Daily Deposit — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Member Daily Deposit collection at Unity Co-operative Society, Adilabad. Convenient daily thrift collection for shopkeepers, vendors, and self-employed members.",
      },
      { property: "og:title", content: "Daily Deposit — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/daily-deposit" }],
  }),
  component: DailyDepositPage,
});

function DailyDepositPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Daily Collection Thrift"
        title="Daily Deposit"
        description="Convenient daily collection designed for shopkeepers, small traders, and self-employed members in Adilabad to build steady savings from daily earnings."
        ctaLabel="Enquire About Daily Deposit"
        ctaHref="#dd-enquiry"
      />

      <ProductDetailGrid
        benefits={[
          "Turns small daily business surpluses into meaningful accumulated savings.",
          "Authorized doorstep collection between 9:30 AM and 5:30 PM.",
          "Instant official receipt verification for every daily collection.",
          "Passbook and mobile portal visibility for complete peace of mind.",
        ]}
        features={[
          "Available exclusively to registered Unity members.",
          "Flexible daily deposit amounts suited to local traders and artisans.",
          "Transparent collection schedule and written terms provided at enrolment.",
          "Managed directly under Telangana MACS Act, 1995 co-operative governance.",
        ]}
        eligibility={[
          "Active registered members of Unity Co-operative Society.",
          "Operating a shop, trade, or household within the collection area in Adilabad.",
          "Completed member KYC verification.",
        ]}
        documents={[
          "Active Unity Member ID",
          "Aadhaar Card & PAN Card copy",
          "Two recent passport-size photographs",
          "Signed Daily Deposit enrolment & nominee form",
        ]}
      />

      <EnquiryForm
        id="dd-enquiry"
        enquiryType="daily_deposit"
        title="Daily Deposit Enquiry"
        subtitle="Request doorstep daily collection coverage and scheme terms for your shop or locality."
        submitLabel="Submit Daily Deposit Enquiry"
        noteText="Doorstep collection is available within approved Adilabad service areas."
      />
    </PublicLayout>
  );
}
