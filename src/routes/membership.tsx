import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, FileText, ShieldCheck, Users } from "lucide-react";
import { PublicLayout } from "@/components/public/public-layout";
import { EnquiryForm, PageBanner } from "@/components/public/public-sections";

export const Route = createFileRoute("/membership")({
  head: () => ({
    meta: [
      { title: "Membership — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Become a member of Unity Mutually Aided Thrift & Credit Co-operative Society Ltd., Adilabad. Learn eligibility, required KYC documents, and submit a membership enquiry.",
      },
      { property: "og:title", content: "Membership — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/membership" }],
  }),
  component: MembershipPage,
});

function MembershipPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Join Our Co-operative"
        title="Membership"
        description="Unity is a member-owned co-operative society registered under the Telangana MACS Act, 1995. All savings, deposit, and loan services are available exclusively to registered members."
        ctaLabel="Submit Membership Enquiry"
        ctaHref="#apply"
      />

      <section className="bg-[#F6F7FB] px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 md:grid-cols-3">
          <article className="flex flex-col gap-3 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#E2DFFF] text-[#0F0069]">
              <Users className="size-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Who Can Become a Member
            </h2>
            <ul className="flex flex-col gap-2 text-[14px] leading-6 text-[#464555]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-1 size-4 shrink-0 text-[#006C4A]" aria-hidden="true" />
                <span>Individuals aged 18 years or above residing or working in our area of operation.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-1 size-4 shrink-0 text-[#006C4A]" aria-hidden="true" />
                <span>Small business owners, traders, artisans, and salaried residents in Adilabad.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-1 size-4 shrink-0 text-[#006C4A]" aria-hidden="true" />
                <span>Applicants subscribing to the society bye-laws and minimum share capital.</span>
              </li>
            </ul>
          </article>

          <article className="flex flex-col gap-3 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#BEFFDC] text-[#002114]">
              <FileText className="size-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              In-Office KYC Documents
            </h2>
            <p className="text-[13px] text-[#464555]">
              Do not upload KYC documents online. Bring originals &amp; copies to our Adilabad Head Office:
            </p>
            <ul className="flex flex-col gap-2 text-[14px] leading-6 text-[#464555]">
              <li>• Aadhaar Card &amp; PAN Card</li>
              <li>• Two recent passport-size photographs</li>
              <li>• Address proof &amp; nominee details</li>
              <li>• Introducer / existing member reference (if applicable)</li>
            </ul>
          </article>

          <article className="flex flex-col gap-3 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#DBE1FF] text-[#091940]">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Approval Process
            </h2>
            <p className="text-[14px] leading-6 text-[#464555]">
              Submitting an enquiry online does not automatically create a membership account. Our staff verifies your KYC documents at #2-3-99, Bokkalguda, Adilabad (Office Timings: 10:30 AM – 5:00 PM), and membership is admitted upon formal society approval.
            </p>
          </article>
        </div>
      </section>

      <EnquiryForm
        id="apply"
        enquiryType="membership"
        title="Membership Enquiry Form"
        subtitle="Share your contact details below and our Adilabad team will guide you through membership registration."
        submitLabel="Submit Membership Enquiry"
        showExtendedFields
        serviceOptions={[
          "New Membership",
          "Savings Account",
          "Fixed Deposit",
          "Recurring Deposit",
          "Daily Deposit",
        ]}
        noteText="Enquiries are reviewed by our office; no Aadhaar/PAN is collected online."
      />
    </PublicLayout>
  );
}
