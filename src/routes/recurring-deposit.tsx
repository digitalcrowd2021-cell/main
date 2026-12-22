import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/public-layout";
import { EnquiryForm, PageBanner, ProductDetailGrid } from "@/components/public/public-sections";

export const Route = createFileRoute("/recurring-deposit")({
  head: () => ({
    meta: [
      { title: "Recurring Deposit — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Member Recurring Deposit plans at Unity Co-operative Society, Adilabad. Build steady monthly savings through consistent instalments for registered members.",
      },
      { property: "og:title", content: "Recurring Deposit — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/recurring-deposit" }],
  }),
  component: RecurringDepositPage,
});

function RecurringDepositPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Monthly Thrift Plan"
        title="Recurring Deposit"
        description="Build steady monthly savings through small, consistent instalments tailored for salaried members, homemakers, and local traders."
        ctaLabel="Enquire About Recurring Deposit"
        ctaHref="#rd-enquiry"
      />

      <ProductDetailGrid
        benefits={[
          "Encourages disciplined monthly saving without straining household budgets.",
          "Ideal for education planning, festival expenses, and family milestones.",
          "Clear passbook tracking and receipt for every monthly instalment.",
          "Convenient instalment tracking via the Unity Member Portal and Mobile App.",
        ]}
        features={[
          "Fixed monthly instalment chosen by the member at account opening.",
          "Available exclusively to registered Unity members.",
          "Full scheme terms and tenure rules are shared in writing before enrolment.",
          "Transparent maturity and closure rules under society bye-laws.",
        ]}
        eligibility={[
          "Registered members of Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.",
          "Completed member KYC verification.",
        ]}
        documents={[
          "Active Unity Member ID",
          "Aadhaar Card & PAN Card copy",
          "Two recent passport-size photographs",
          "Signed Recurring Deposit application & nominee details",
        ]}
      />

      <EnquiryForm
        id="rd-enquiry"
        enquiryType="recurring_deposit"
        title="Recurring Deposit Enquiry"
        subtitle="Ask our team about monthly instalment options and current society rules."
        submitLabel="Submit Recurring Deposit Enquiry"
        noteText="Available exclusively to registered Unity members."
      />
    </PublicLayout>
  );
}
