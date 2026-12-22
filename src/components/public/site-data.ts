import { useQuery } from "@tanstack/react-query";
import { API_BASE_URL } from "@/lib/api-transport";

export const OFFICIAL_SOCIETY = {
  fullName: "UNITY MUTUALLY AIDED THRIFT & CREDIT CO-OPERATIVE SOCIETY LTD.",
  shortName: "UNITY MATCCS LTD.",
  registrationNumber: "TG/ADB/MACS/2026-10/CRDT",
  governingAct: "Telangana MACS Act, 1995",
  headOffice: "#2-3-99, Bokkalguda, Adilabad – 504001, Telangana.",
  directionsHref: "https://www.google.com/maps/search/?api=1&query=Bokkalguda+Adilabad+504001+Telangana",
  mobile: "+91 94407 77484",
  mobileHref: "tel:+919440777484",
  email: "unitycredit2026@gmail.com",
  emailHref: "mailto:unitycredit2026@gmail.com",
  website: "https://unitycredit.in/",
  officeHours: "10:30 AM – 5:00 PM",
  logoSrc: "/Cslogo.webp",
} as const;

export type PublicAnnouncement = {
  id: string;
  tag: string;
  tone: "primary" | "tertiary" | "muted";
  title: string;
  body: string;
};

export type PublicSiteInfo = {
  society: {
    fullName: string;
    shortName: string;
    registrationNumber: string;
    governingAct: string;
    headOffice: string;
    mobile: string;
    email: string;
    website: string;
    officeHours: string;
  };
  androidDownloadUrl: string | null;
  announcements: PublicAnnouncement[];
};

const FALLBACK_ANNOUNCEMENTS: PublicAnnouncement[] = [
  {
    id: "membership-drive-2026",
    tag: "Membership Drive • Adilabad",
    tone: "primary",
    title: "New Member Registrations Open at Head Office",
    body: "Visit #2-3-99, Bokkalguda with Aadhaar, PAN, and passport photographs to complete your membership KYC.",
  },
  {
    id: "zero-interest-scheme-2026",
    tag: "Credit Scheme Notice",
    tone: "tertiary",
    title: "Zero-Interest Small Business Support Enquiries",
    body: "Up to ₹1,00,000 facility for eligible members, subject to confirmed scheme availability and Board approval.",
  },
  {
    id: "daily-deposit-timings-2026",
    tag: "Member Advisory",
    tone: "muted",
    title: "Daily Deposit Doorstep Collection Timings",
    body: "Authorized Unity representatives collect daily deposits between 9:30 AM and 5:30 PM with instant receipt verification.",
  },
];

export function usePublicSiteInfo() {
  return useQuery<PublicSiteInfo>({
    queryKey: ["public-site-info"],
    staleTime: 5 * 60_000,
    retry: 0,
    enabled: typeof window !== "undefined",
    placeholderData: {
      society: {
        fullName: OFFICIAL_SOCIETY.fullName,
        shortName: OFFICIAL_SOCIETY.shortName,
        registrationNumber: OFFICIAL_SOCIETY.registrationNumber,
        governingAct: OFFICIAL_SOCIETY.governingAct,
        headOffice: OFFICIAL_SOCIETY.headOffice,
        mobile: OFFICIAL_SOCIETY.mobile,
        email: OFFICIAL_SOCIETY.email,
        website: OFFICIAL_SOCIETY.website,
        officeHours: OFFICIAL_SOCIETY.officeHours,
      },
      androidDownloadUrl: null,
      announcements: FALLBACK_ANNOUNCEMENTS,
    },
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/public/site-info`, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error("Failed to load public site info");
      return res.json();
    },
  });
}

export const HOME_FAQS = [
  {
    question: "What is Unity Credit Co-operative Society?",
    answer:
      "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd. (Regd. No. TG/ADB/MACS/2026-10/CRDT) is a member-owned co-operative society registered under the Telangana MACS Act, 1995. Unity is a co-operative society and not a bank.",
    defaultOpen: true,
  },
  {
    question: "Who can become a member?",
    answer:
      "Eligible individuals within our area of operation who agree to the society's bye-laws may apply for membership in person at our office, subject to document verification and society approval.",
  },
  {
    question: "What services are available?",
    answer:
      "Registered members can access Savings Accounts, Fixed Deposits, Recurring Deposits, Daily Deposits, and eligible Loan Facilities including small business and startup support.",
  },
  {
    question: "How can I enquire about loan facilities?",
    answer:
      "All loan enquiries and applications are handled in person at our Head Office (#2-3-99, Bokkalguda, Adilabad). We do not accept online loan applications.",
  },
  {
    question: "Where is the Unity office located?",
    answer:
      "Our Head Office is located at #2-3-99, Bokkalguda, Adilabad – 504001, Telangana.",
  },
  {
    question: "What are the office timings?",
    answer:
      "Office Hours are 10:30 AM – 5:00 PM.",
  },
];
