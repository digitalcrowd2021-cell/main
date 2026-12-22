import { CalendarClock, CheckCircle2, LockKeyhole, PiggyBank, ShieldCheck, TrendingUp, Wallet } from "lucide-react";

const GROWTH_BARS = [
  { label: "Q1", height: "34%", tone: "bg-[#DBE1FF]" },
  { label: "Q2", height: "46%", tone: "bg-[#C7C4D8]" },
  { label: "Q3", height: "58%", tone: "bg-[#4F46E5]/75" },
  { label: "Q4", height: "72%", tone: "bg-[#4F46E5]" },
  { label: "Q5", height: "86%", tone: "bg-[#059669]" },
  { label: "Q6", height: "100%", tone: "bg-[#006C4A]" },
] as const;

export function HeroShowcase() {
  return (
    <div
      aria-label="Unity Member Thrift, Credit and Illustrative Community Growth Overview"
      className="relative rounded-2xl border border-[#DBE1FF]/20 bg-white/[0.06] p-4 shadow-xl backdrop-blur-sm sm:p-5"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
        {/* Member Thrift Card */}
        <div className="uc-public-hero-fade uc-public-hero-delay-1 flex flex-col justify-between gap-3 rounded-2xl bg-white p-4 text-[#19274E] shadow-md transition-transform duration-200 hover:-translate-y-0.5 sm:col-span-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4F46E5]">
                Member Thrift
              </span>
              <h2
                className="text-base font-extrabold text-[#19274E]"
                style={{ fontFamily: "'Mulish', sans-serif" }}
              >
                Deposit Accounts
              </h2>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E2DFFF] text-[#4F46E5]">
              <CheckCircle2 className="size-4.5" aria-hidden="true" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 xs:grid-cols-2 sm:grid-cols-2">
            {[
              { label: "Savings Account", icon: PiggyBank },
              { label: "Fixed Deposit", icon: LockKeyhole },
              { label: "Recurring Deposit", icon: CalendarClock },
              { label: "Daily Deposit", icon: Wallet },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-1.5 rounded-lg border border-[#E3E0F4] bg-[#F6F7FB] px-2.5 py-2 text-[11.5px] font-semibold leading-tight text-[#19274E]"
              >
                <item.icon className="size-3.5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Member Credit Card */}
        <div className="uc-public-hero-fade uc-public-hero-delay-2 flex flex-col justify-between gap-3 rounded-2xl bg-gradient-to-br from-[#006C4A] to-[#059669] p-4 text-white shadow-md transition-transform duration-200 hover:-translate-y-0.5 sm:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#BEFFDC]">
              Member Credit
            </span>
            <ShieldCheck className="size-4 text-[#BEFFDC]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#BEFFDC]">Zero-Interest Loan Facility</p>
            <p
              className="mt-1 text-2xl font-extrabold tracking-tight text-white"
              style={{ fontFamily: "'Mulish', sans-serif" }}
            >
              Up to ₹1,00,000
            </p>
          </div>
          <p className="text-[11px] leading-4 text-[#BEFFDC]/95">
            Subject to scheme availability, eligibility and society approval.
          </p>
        </div>

        {/* Community Growth Card */}
        <div className="uc-public-hero-fade uc-public-hero-delay-3 flex flex-col gap-3 rounded-2xl bg-white p-4 text-[#19274E] shadow-md sm:col-span-12">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="size-4 text-[#059669]" aria-hidden="true" />
                <h2
                  className="text-sm font-bold text-[#19274E] sm:text-base"
                  style={{ fontFamily: "'Mulish', sans-serif" }}
                >
                  Community Co-operative Growth
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#464555]">
                Telangana MACS Act, 1995 • Reg. No. TG/ADB/MACS/2026-10/CRDT
              </p>
            </div>
            <span className="rounded-full bg-[#F6F7FB] px-2.5 py-1 text-[11px] font-medium text-[#464555]">
              Illustrative Visual
            </span>
          </div>

          <div
            aria-label="Illustrative community growth chart"
            className="grid h-20 grid-cols-6 items-end gap-2.5 rounded-xl bg-[#F6F7FB] px-3 pb-2.5 pt-3 sm:h-24 sm:gap-3"
          >
            {GROWTH_BARS.map((bar, idx) => (
              <div key={bar.label} className="flex h-full flex-col justify-end">
                <div
                  className={`uc-public-bar-grow w-full rounded-md ${bar.tone}`}
                  style={{
                    height: bar.height,
                    animationDelay: `${180 + idx * 70}ms`,
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
