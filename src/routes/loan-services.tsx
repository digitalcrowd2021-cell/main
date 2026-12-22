import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Phone,
  Rocket,
  Store,
} from "lucide-react";
import { PublicLayout } from "@/components/public/public-layout";
import { PageBanner, Reveal } from "@/components/public/public-sections";
import { OFFICIAL_SOCIETY } from "@/components/public/site-data";

export const Route = createFileRoute("/loan-services")({
  head: () => ({
    meta: [
      { title: "Loan Facilities — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Informational guide to member loan facilities at Unity Co-operative Society, Adilabad: Small Business Loans, Startup Support, and Zero-Interest Loan Facility up to ₹1,00,000 subject to eligibility and approval.",
      },
      { property: "og:title", content: "Loan Facilities — Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/loan-services" }],
  }),
  component: LoanServicesPage,
});

function LoanServicesPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Member Credit Facilities • Informational Guide"
        title="Your Business Idea. Our Support."
        description="Responsible loan facilities exclusively for eligible registered members of Unity Mutually Aided Thrift & Credit Co-operative Society Ltd."
        ctaLabel="Visit Our Office"
        ctaHref="#visit-office"
      />

      {/* Loan Categories */}
      <section className="bg-[#F6F7FB] px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 items-stretch gap-6 md:grid-cols-3">
          <Reveal delayMs={0}>
            <article className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-[#4F46E5]/50 hover:shadow-md">
              <div className="flex flex-col gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#E2DFFF] text-[#0F0069]">
                  <Store className="size-5" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
                  Small Business Loans
                </h2>
                <p className="text-[15px] leading-[23px] text-[#464555]">
                  Working capital, inventory restocking, and equipment support for retail shops, traders, and service providers in Adilabad.
                </p>
              </div>
              <footer className="border-t border-[#E3E0F4] pt-4">
                <a
                  href="#loan-eligibility-docs"
                  className="group inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-[#4F46E5] hover:text-[#19274E]"
                >
                  <span>View Eligibility &amp; Documents</span>
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </a>
              </footer>
            </article>
          </Reveal>

          <Reveal delayMs={70}>
            <article className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-[#4F46E5]/50 hover:shadow-md">
              <div className="flex flex-col gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#E2DFFF] text-[#0F0069]">
                  <Rocket className="size-5" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
                  Startup Business Support
                </h2>
                <p className="text-[15px] leading-[23px] text-[#464555]">
                  Structured credit assistance for eligible members launching new micro-enterprises, workshops, or self-employment ventures.
                </p>
              </div>
              <footer className="border-t border-[#E3E0F4] pt-4">
                <a
                  href="#loan-eligibility-docs"
                  className="group inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-[#4F46E5] hover:text-[#19274E]"
                >
                  <span>View Eligibility &amp; Documents</span>
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </a>
              </footer>
            </article>
          </Reveal>

          <Reveal delayMs={140}>
            <article className="flex h-full flex-col justify-between gap-4 rounded-2xl border-2 border-[#006C4A] bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-md">
              <div className="flex flex-col gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#BEFFDC] text-[#002114]">
                  <Award className="size-5" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
                  Zero-Interest Loan Facility
                </h2>
                <p className="text-[15px] leading-[23px] text-[#464555]">
                  Up to <strong className="font-semibold text-[#19274E]">₹1,00,000</strong> for eligible members, strictly subject to confirmed scheme availability, member eligibility, applicable terms, and society approval.
                </p>
              </div>
              <footer className="border-t border-[#E3E0F4] pt-4">
                <a
                  href="#visit-office"
                  className="group inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-[#006C4A] hover:text-[#19274E]"
                >
                  <span>Visit Office for Details</span>
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </a>
              </footer>
            </article>
          </Reveal>
        </div>
      </section>

      {/* Required Documents & Application Process */}
      <section id="loan-eligibility-docs" className="scroll-mt-24 border-y border-[#E3E0F4] bg-white px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 items-start gap-8 lg:grid-cols-2">
          <Reveal>
            <div className="flex flex-col gap-4 rounded-2xl border border-[#E3E0F4] bg-[#F6F7FB] p-6 sm:p-8">
              <h2 className="text-2xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
                Eligibility &amp; Required Documents
              </h2>
              <p className="text-[13px] text-[#464555]">
                Applicants must be active registered members of Unity Co-operative Society and submit documents in person at our Head Office.
              </p>
              <ul className="flex flex-col gap-3 text-[15px] leading-[23px] text-[#19274E]">
                {[
                  "Active Unity Membership ID & Passbook",
                  "Aadhaar Card & PAN Card (Self-attested copies)",
                  "Recent Passport-size Photographs (2 copies)",
                  "Address Proof & Business / Income Particulars",
                  "Member Guarantor Details (as per society norms)",
                ].map((doc) => (
                  <li key={doc} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                    <span>{doc}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <Reveal delayMs={80}>
            <div className="flex flex-col gap-4 rounded-2xl border border-[#E3E0F4] bg-[#F6F7FB] p-6 sm:p-8">
              <h2 className="text-2xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
                In-Office Application Process
              </h2>
              <ol className="flex flex-col gap-4">
                {[
                  { step: "1", title: "Visit Head Office & Verify Eligibility", desc: "Speak with our Adilabad staff to confirm active membership status and current scheme availability.", bg: "bg-[#4F46E5]" },
                  { step: "2", title: "Submit Loan Application & KYC", desc: "Complete the prescribed physical form with required identity, business, and guarantor documents.", bg: "bg-[#4F46E5]" },
                  { step: "3", title: "Verification & Committee Review", desc: "Our credit committee reviews the application and confirms terms transparently.", bg: "bg-[#4F46E5]" },
                  { step: "4", title: "Sanction & Disbursement", desc: "Upon approval, funds are disbursed as per society bye-laws and repayment schedule.", bg: "bg-[#006C4A]" },
                ].map((s) => (
                  <li key={s.step} className="flex items-start gap-3">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${s.bg} text-xs font-semibold text-white`}>
                      {s.step}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-[#19274E]">{s.title}</h3>
                      <p className="text-[13px] leading-5 text-[#464555]">{s.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Visit Our Office Section (Replaces Online Loan Enquiry) */}
      <section id="visit-office" className="scroll-mt-24 bg-[#F6F7FB] px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-[1360px]">
          <Reveal>
            <div className="overflow-hidden rounded-2xl border border-[#E3E0F4] bg-white shadow-sm">
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="flex flex-col justify-between gap-6 p-6 sm:p-10 lg:col-span-7">
                  <div className="flex flex-col gap-3">
                    <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#E2DFFF] px-3 py-1 text-xs font-semibold text-[#0F0069]">
                      <MapPin className="size-3.5" aria-hidden="true" />
                      In-Person Guidance Only
                    </span>
                    <h2
                      className="text-2xl font-bold text-[#19274E] sm:text-3xl"
                      style={{ fontFamily: "'Mulish', sans-serif" }}
                    >
                      Visit Our Office
                    </h2>
                    <p className="max-w-2xl text-[16px] leading-[26px] text-[#464555]">
                      To enquire about loan facilities, eligibility, documentation and the application process, please visit our head office. Our team will guide you personally.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1">
                    <a
                      href="#visit-office"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#4F46E5] px-5 py-2.5 text-[14px] font-semibold text-white transition-all hover:bg-[#19274E] active:scale-[0.98]"
                    >
                      <MapPin className="size-4" aria-hidden="true" />
                      <span>Visit Our Office</span>
                    </a>
                    <a
                      href={OFFICIAL_SOCIETY.directionsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#C7C4D8] bg-white px-5 py-2.5 text-[14px] font-semibold text-[#19274E] transition-colors hover:bg-[#EFF1F5] active:scale-[0.98]"
                    >
                      <Navigation className="size-4 text-[#006C4A]" aria-hidden="true" />
                      <span>Get Directions</span>
                    </a>
                    <a
                      href={OFFICIAL_SOCIETY.mobileHref}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#C7C4D8] bg-white px-5 py-2.5 text-[14px] font-semibold text-[#19274E] transition-colors hover:bg-[#EFF1F5] active:scale-[0.98]"
                    >
                      <Phone className="size-4 text-[#4F46E5]" aria-hidden="true" />
                      <span>Call Our Office</span>
                    </a>
                    <a
                      href="#loan-eligibility-docs"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#F6F7FB] px-5 py-2.5 text-[14px] font-semibold text-[#19274E] transition-colors hover:bg-[#E2DFFF] active:scale-[0.98]"
                    >
                      <span>View Eligibility</span>
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <div className="flex flex-col justify-center gap-5 border-t border-[#E3E0F4] bg-[#19274E] p-6 text-white sm:p-10 lg:col-span-5 lg:border-l lg:border-t-0">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-1 size-5 shrink-0 text-[#BEFFDC]" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#BEFFDC]">Office Address</p>
                      <p className="mt-1 text-[15px] leading-6 text-white">{OFFICIAL_SOCIETY.headOffice}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Phone className="mt-1 size-5 shrink-0 text-[#BEFFDC]" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#BEFFDC]">Contact</p>
                      <a href={OFFICIAL_SOCIETY.mobileHref} className="mt-1 block text-[16px] font-semibold text-white hover:text-[#BEFFDC]">
                        {OFFICIAL_SOCIETY.mobile}
                      </a>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock className="mt-1 size-5 shrink-0 text-[#BEFFDC]" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#BEFFDC]">Office Hours</p>
                      <p className="mt-1 text-[14px] text-[#DBE1FF]">{OFFICIAL_SOCIETY.officeHours}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicLayout>
  );
}
