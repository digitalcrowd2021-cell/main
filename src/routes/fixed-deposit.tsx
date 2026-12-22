import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/public-layout";
import { EnquiryForm, PageBanner, ProductDetailGrid } from "@/components/public/public-sections";

export const Route = createFileRoute("/fixed-deposit")({
  head: () => ({
    meta: [
      { title: "Fixed Deposit — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Member Fixed Deposit schemes at Unity Co-operative Society, Adilabad. Structured lump-sum deposits with official receipts and transparent terms for registered members.",
      },
      { property: "og:title", content: "Fixed Deposit — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/fixed-deposit" }],
  }),
  component: FixedDepositPage,
});

function FixedDepositPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Member Term Deposit"
        title="Fixed Deposit"
        description="Structured lump-sum deposit schemes for registered Unity members looking to set aside funds for planned family or business milestones."
        ctaLabel="Enquire About Fixed Deposit"
        ctaHref="#fd-enquiry"
      />

      <ProductDetailGrid
        benefits={[
          "Helps members ring-fence lump-sum savings for future goals.",
          "Official Fixed Deposit receipt issued for every placement.",
          "Nomination facility and transparent society bye-law terms.",
          "Personalised guidance on available tenures at our Adilabad office.",
        ]}
        features={[
          "Exclusively for registered members of the society.",
          "Multiple tenure options communicated at the time of enquiry.",
          "All applicable terms, rules, and schedules are provided in writing before deposit placement.",
          "Renewal and closure handled directly at our Bokkalguda office.",
        ]}
        eligibility={[
          "Registered individual or joint members of Unity Co-operative Society.",
          "Active KYC compliance as per Telangana MACS Act norms.",
        ]}
        documents={[
          "Active Unity Member ID",
          "Aadhaar Card & PAN Card copy",
          "Two recent passport-size photographs",
          "Signed Fixed Deposit application & nominee form",
        ]}
      />

      <EnquiryForm
        id="fd-enquiry"
        enquiryType="fixed_deposit"
        title="Fixed Deposit Enquiry"
        subtitle="Speak with our team to learn about current Fixed Deposit tenures and society terms."
        submitLabel="Submit Fixed Deposit Enquiry"
        noteText="Schemes and terms are subject to approved society policies."
      />
    </PublicLayout>
  );
}
