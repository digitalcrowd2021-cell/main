import { createFileRoute, Link } from "@tanstack/react-router";
import { Clock, Mail, MapPin, Phone, ShieldAlert } from "lucide-react";
import { PublicLayout } from "@/components/public/public-layout";
import { EnquiryForm, PageBanner } from "@/components/public/public-sections";
import { OFFICIAL_SOCIETY } from "@/components/public/site-data";

export const Route = createFileRoute("/contact-us")({
  head: () => ({
    meta: [
      { title: "Contact Us — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Contact Unity Co-operative Society at #2-3-99, Bokkalguda, Adilabad – 504001, Telangana. Call +91 94407 77484 or email unitycredit2026@gmail.com.",
      },
      { property: "og:title", content: "Contact Us — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/contact-us" }],
  }),
  component: ContactUsPage,
});

function ContactUsPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Head Office • Adilabad"
        title="Contact Us"
        description="Reach out to our team for membership guidance, deposit enquiries, loan information, or member support."
      />

      <section className="bg-[#F6F7FB] px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-2 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <MapPin className="size-5 text-[#4F46E5]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Head Office Address
            </h2>
            <p className="text-[14px] leading-6 text-[#464555]">{OFFICIAL_SOCIETY.headOffice}</p>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <Phone className="size-5 text-[#006C4A]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Phone &amp; Helpline
            </h2>
            <a href={OFFICIAL_SOCIETY.mobileHref} className="text-[15px] font-semibold text-[#4F46E5] hover:underline">
              {OFFICIAL_SOCIETY.mobile}
            </a>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <Mail className="size-5 text-[#4F46E5]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Official Email
            </h2>
            <a href={OFFICIAL_SOCIETY.emailHref} className="text-[15px] font-semibold text-[#4F46E5] hover:underline">
              {OFFICIAL_SOCIETY.email}
            </a>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <Clock className="size-5 text-[#006C4A]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Office Timings
            </h2>
            <p className="text-[14px] leading-6 text-[#464555]">{OFFICIAL_SOCIETY.officeHours}</p>
          </div>
        </div>
      </section>

      <EnquiryForm
        id="enquiry"
        enquiryType="contact"
        title="Send Us a Message"
        subtitle="Have a question about membership or society services? Send us an enquiry and our team will respond."
        submitLabel="Send Enquiry"
        showExtendedFields
        serviceOptions={[
          "General Enquiry",
          "Membership Information",
          "Savings & Deposits",
          "Member Portal Support",
        ]}
      />

      <section id="policies" className="border-t border-[#E3E0F4] bg-[#F6F7FB] px-4 py-10 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 rounded-2xl border border-[#E3E0F4] bg-white p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
                Policies &amp; Member Grievance Redressal
              </h2>
              <p className="text-[14px] text-[#464555]">
                Review our Privacy Policy, Terms &amp; Conditions, or escalate a member grievance directly to our Head Office.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/privacy-policy" className="rounded-lg border border-[#C7C4D8] px-4 py-2 text-[13px] font-semibold text-[#19274E] hover:bg-[#EFF1F5]">
              Privacy Policy
            </Link>
            <Link to="/terms-and-conditions" className="rounded-lg border border-[#C7C4D8] px-4 py-2 text-[13px] font-semibold text-[#19274E] hover:bg-[#EFF1F5]">
              Terms &amp; Conditions
            </Link>
            <Link to="/grievance-redressal" className="rounded-lg bg-[#4F46E5] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#19274E]">
              Grievance Redressal
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
