import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Eye, Flag, ListChecks } from "lucide-react";
import { PublicLayout } from "@/components/public/public-layout";
import { PageBanner } from "@/components/public/public-sections";
import { AboutPhotoGallery } from "@/components/public/photo-gallery";
import { CommunityIllustration } from "@/components/public/illustrations";
import { OFFICIAL_SOCIETY } from "@/components/public/site-data";

export const Route = createFileRoute("/about-us")({
  head: () => ({
    meta: [
      { title: "About Us — Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Learn about Unity Mutually Aided Thrift & Credit Co-operative Society Ltd., registered under Telangana MACS Act, 1995 (Reg. No. TG/ADB/MACS/2026-10/CRDT) in Adilabad.",
      },
      { property: "og:title", content: "About Unity Co-operative Society" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/about-us" }],
  }),
  component: AboutUsPage,
});

function AboutUsPage() {
  return (
    <PublicLayout>
      <PageBanner
        badge="Institutional Profile"
        title="About Unity"
        description={`${OFFICIAL_SOCIETY.fullName} is a member-owned financial co-operative serving Adilabad and surrounding communities in Telangana.`}
      />

      {/* Registration Details */}
      <section className="border-b border-[#E3E0F4] bg-white px-4 py-10 sm:px-6">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            <h2
              className="text-2xl font-bold text-[#19274E]"
              style={{ fontFamily: "'Mulish', sans-serif" }}
            >
              Registration Details
            </h2>
            <p className="max-w-prose text-[15px] leading-[23px] text-[#464555]">
              We operate with full transparency under the statutory framework of the Telangana Mutually Aided Co-operative Societies (MACS) Act, 1995. Unity is a member-owned co-operative society and not a bank.
            </p>
            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E3E0F4] bg-[#F6F7FB] p-4">
                <span className="block text-xs font-medium text-[#464555]">Registered Name</span>
                <span className="text-base font-semibold text-[#19274E]">{OFFICIAL_SOCIETY.fullName}</span>
              </div>
              <div className="rounded-xl border border-[#E3E0F4] bg-[#F6F7FB] p-4">
                <span className="block text-xs font-medium text-[#464555]">Registration Number</span>
                <span className="text-base font-semibold text-[#4F46E5]">{OFFICIAL_SOCIETY.registrationNumber}</span>
              </div>
              <div className="rounded-xl border border-[#E3E0F4] bg-[#F6F7FB] p-4">
                <span className="block text-xs font-medium text-[#464555]">Governing Act</span>
                <span className="text-base font-semibold text-[#19274E]">{OFFICIAL_SOCIETY.governingAct}</span>
              </div>
              <div className="rounded-xl border border-[#E3E0F4] bg-[#F6F7FB] p-4">
                <span className="block text-xs font-medium text-[#464555]">Head Office &amp; Timings</span>
                <span className="text-base font-semibold text-[#19274E]">
                  {OFFICIAL_SOCIETY.headOffice} ({OFFICIAL_SOCIETY.officeHours})
                </span>
              </div>
            </div>
          </div>
          <div className="lg:col-span-5">
            <CommunityIllustration />
          </div>
        </div>
      </section>

      {/* Vision, Mission, Objectives */}
      <section className="bg-[#F6F7FB] px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-6 md:grid-cols-3">
          <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#E2DFFF] text-[#0F0069]">
              <Eye className="size-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Our Vision
            </h2>
            <p className="text-[15px] leading-[23px] text-[#464555]">
              To build a self-reliant, financially resilient community in Adilabad where every household and small enterprise has access to safe thrift and fair credit.
            </p>
          </article>

          <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#BEFFDC] text-[#002114]">
              <Flag className="size-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Our Mission
            </h2>
            <p className="text-[15px] leading-[23px] text-[#464555]">
              To encourage regular saving habits, deliver transparent member services, and support local livelihoods through responsible co-operative lending.
            </p>
          </article>

          <article className="flex h-full flex-col gap-3 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#DBE1FF] text-[#091940]">
              <ListChecks className="size-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Our Objectives
            </h2>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px] leading-[23px] text-[#464555]">
              <li>Promote thrift and disciplined savings among members.</li>
              <li>Provide accessible credit for small businesses and families.</li>
              <li>Uphold democratic, member-owned governance.</li>
            </ul>
          </article>
        </div>
      </section>

      {/* Management & Board of Directors */}
      <section className="border-y border-[#E3E0F4] bg-white px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h2
              className="text-[26px] font-bold text-[#19274E] md:text-4xl"
              style={{ fontFamily: "'Mulish', sans-serif" }}
            >
              Our Management &amp; Board of Directors
            </h2>
            <p className="max-w-prose text-[15px] leading-[23px] text-[#464555]">
              Unity is guided by an elected Board of Directors and dedicated local management committed to prudent stewardship and member accountability.
            </p>
          </div>
          <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { role: "President", color: "text-[#4F46E5]", title: "Board Chairperson", desc: "Oversees co-operative governance, annual general meetings, and policy compliance." },
              { role: "Vice President", color: "text-[#4F46E5]", title: "Member Relations Lead", desc: "Supports member outreach, local business awareness, and grievance redressal." },
              { role: "Secretary", color: "text-[#006C4A]", title: "Operations & Records", desc: "Maintains statutory registers under the Telangana MACS Act and Board resolutions." },
              { role: "Treasurer & Directors", color: "text-[#006C4A]", title: "Credit & Audit Committee", desc: "Reviews member credit applications, internal audits, and financial stewardship." },
            ].map((item) => (
              <article key={item.role} className="flex flex-col gap-2 rounded-2xl border border-[#E3E0F4] bg-[#F6F7FB] p-5">
                <span className={`text-xs font-semibold ${item.color}`}>{item.role}</span>
                <h3 className="text-base font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
                  {item.title}
                </h3>
                <p className="text-[13px] leading-5 text-[#464555]">{item.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Society Values & Community Development */}
      <section className="bg-[#F6F7FB] px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-8 lg:grid-cols-2">
          <div className="flex flex-col gap-4 rounded-2xl border border-[#E3E0F4] bg-white p-6 sm:p-8">
            <h2 className="text-2xl font-bold text-[#19274E]" style={{ fontFamily: "'Mulish', sans-serif" }}>
              Society Values
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                { title: "Integrity", desc: "Honest records and clear communication on every scheme.", accent: "text-[#4F46E5]" },
                { title: "Mutual Aid", desc: "Members supporting members for shared progress.", accent: "text-[#4F46E5]" },
                { title: "Accessibility", desc: "Simple processes welcoming first-time savers.", accent: "text-[#006C4A]" },
                { title: "Accountability", desc: "Regular member reporting and statutory compliance.", accent: "text-[#006C4A]" },
              ].map((val) => (
                <div key={val.title} className="flex items-start gap-2.5">
                  <CheckCircle2 className={`mt-0.5 size-4.5 shrink-0 ${val.accent}`} aria-hidden="true" />
                  <div>
                    <h3 className="text-base font-semibold text-[#19274E]">{val.title}</h3>
                    <p className="text-[13px] leading-5 text-[#464555]">{val.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-5 rounded-2xl bg-[#19274E] p-6 text-white sm:p-8">
            <div className="flex flex-col gap-3">
              <span className="text-xs font-semibold text-[#BEFFDC]">Local Impact</span>
              <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'Mulish', sans-serif" }}>
                Community Development
              </h2>
              <p className="text-[15px] leading-[23px] text-[#DBE1FF]">
                We actively conduct financial literacy sessions for families, support small shopkeepers in Adilabad, and encourage youth self-employment through responsible thrift and credit guidance.
              </p>
            </div>
            <div>
              <Link
                to="/membership"
                className="inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#006C4A]"
              >
                <span>Join Unity Society</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <AboutPhotoGallery />
    </PublicLayout>
  );
}
