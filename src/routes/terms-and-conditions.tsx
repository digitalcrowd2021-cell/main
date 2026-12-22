import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/public-layout";
import { PageBanner } from "@/components/public/public-sections";
import { OFFICIAL_SOCIETY } from "@/components/public/site-data";

export const Route = createFileRoute("/terms-and-conditions")({
  head: () => ({
    meta: [
      { title: "Terms & Conditions — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Terms and conditions governing the public website, member services, and enquiries for Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.",
      },
      { property: "og:title", content: "Terms & Conditions — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/terms-and-conditions" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Legal & Governance"
        title="Terms & Conditions"
        description={`Official terms governing website use and member services of ${OFFICIAL_SOCIETY.fullName}.`}
      />

      <section className="bg-[#F6F7FB] px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-4xl flex-col gap-6 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs sm:p-10">
          <div>
            <h2 className="mb-2 text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              1. Co-operative Society Status
            </h2>
            <p className="text-[15px] leading-[24px] text-[#464555]">
              {OFFICIAL_SOCIETY.fullName} (Registration No. {OFFICIAL_SOCIETY.registrationNumber}) is a mutually aided thrift and credit co-operative society registered under the {OFFICIAL_SOCIETY.governingAct}. Unity is a member-owned co-operative society and is not a commercial bank.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              2. Member-Exclusive Services
            </h2>
            <p className="text-[15px] leading-[24px] text-[#464555]">
              All thrift, deposit, and loan facilities described on this website are available exclusively to admitted, registered members of the society in accordance with approved society bye-laws and Board resolutions.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              3. Enquiries &amp; Scheme Approvals
            </h2>
            <p className="text-[15px] leading-[24px] text-[#464555]">
              Submitting a membership, deposit, or loan enquiry through this website does not constitute membership admission, deposit opening, or loan sanction. All facilities—including the zero-interest loan facility up to ₹1,00,000—are subject to confirmed scheme availability, member eligibility verification, documentation, applicable terms, and formal society approval.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              4. Member Portal &amp; Digital Access
            </h2>
            <p className="text-[15px] leading-[24px] text-[#464555]">
              Registered members accessing the Unity Member Portal or Android Mobile App must safeguard their login credentials, MPIN, and device security. Report any unauthorized activity immediately to {OFFICIAL_SOCIETY.mobile} or {OFFICIAL_SOCIETY.email}.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              5. Jurisdiction &amp; Contact
            </h2>
            <p className="text-[15px] leading-[24px] text-[#464555]">
              These terms are governed by the laws of India and the {OFFICIAL_SOCIETY.governingAct}, with jurisdiction at Adilabad, Telangana. Head Office: {OFFICIAL_SOCIETY.headOffice}
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
