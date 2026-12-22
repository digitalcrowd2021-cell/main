import { createFileRoute } from "@tanstack/react-router";
import { Mail, MapPin, Phone } from "lucide-react";
import { PublicLayout } from "@/components/public/public-layout";
import { PageBanner } from "@/components/public/public-sections";
import { OFFICIAL_SOCIETY } from "@/components/public/site-data";

export const Route = createFileRoute("/grievance-redressal")({
  head: () => ({
    meta: [
      { title: "Grievance Redressal — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Member Grievance Redressal procedure and Head Office contact details for Unity Mutually Aided Thrift & Credit Co-operative Society Ltd., Adilabad.",
      },
      { property: "og:title", content: "Grievance Redressal — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/grievance-redressal" }],
  }),
  component: GrievanceRedressalPage,
});

function GrievanceRedressalPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Member Support & Redressal"
        title="Grievance Redressal"
        description="Structured, transparent resolution for member service queries, passbook discrepancies, and feedback."
      />

      <section className="bg-[#F6F7FB] px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-4xl flex-col gap-6 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs sm:p-10">
          <div>
            <h2 className="mb-2 text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Step 1: Head Office Counter &amp; Member Desk
            </h2>
            <p className="text-[15px] leading-[24px] text-[#464555]">
              Members experiencing any issue with deposits, loan schedules, receipts, or digital portal access may first contact our Head Office desk during working hours ({OFFICIAL_SOCIETY.officeHours}).
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Step 2: Written Representation to the Secretary / Board
            </h2>
            <p className="text-[15px] leading-[24px] text-[#464555]">
              If a concern is not resolved at the counter, members may submit a written representation citing their Membership ID and receipt/account number to the Society Secretary at our Head Office or via official email.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E3E0F4] bg-[#F6F7FB] p-5 sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 size-4.5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
              <div className="text-[13px] text-[#464555]">
                <span className="block font-semibold text-[#19274E]">Head Office</span>
                {OFFICIAL_SOCIETY.headOffice}
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="mt-0.5 size-4.5 shrink-0 text-[#006C4A]" aria-hidden="true" />
              <div className="text-[13px] text-[#464555]">
                <span className="block font-semibold text-[#19274E]">Phone</span>
                <a href={OFFICIAL_SOCIETY.mobileHref} className="text-[#4F46E5] hover:underline">
                  {OFFICIAL_SOCIETY.mobile}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Mail className="mt-0.5 size-4.5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
              <div className="text-[13px] text-[#464555]">
                <span className="block font-semibold text-[#19274E]">Email</span>
                <a href={OFFICIAL_SOCIETY.emailHref} className="text-[#4F46E5] hover:underline">
                  {OFFICIAL_SOCIETY.email}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
