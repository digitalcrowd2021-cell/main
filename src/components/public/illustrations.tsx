export function HeroIllustration() {
  return (
    <svg
      viewBox="0 0 560 400"
      role="img"
      aria-label="Illustration of Unity Co-operative thrift, savings, and local business growth"
      className="h-72 w-full rounded-2xl border border-[#DBE1FF]/20 bg-[#131F3F] sm:h-96"
    >
      <defs>
        <linearGradient id="unityHeroGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#19274E" />
          <stop offset="100%" stopColor="#263B73" />
        </linearGradient>
        <linearGradient id="unityAccentGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect width="560" height="400" fill="url(#unityHeroGrad)" />
      <circle cx="470" cy="70" r="110" fill="#4F46E5" opacity="0.16" />
      <circle cx="90" cy="340" r="130" fill="#059669" opacity="0.12" />

      {/* Main Co-operative Ledger Card */}
      <rect x="48" y="48" width="464" height="304" rx="20" fill="#FFFFFF" fillOpacity="0.06" stroke="#DBE1FF" strokeOpacity="0.2" />
      <rect x="72" y="76" width="220" height="120" rx="14" fill="#FFFFFF" />
      <rect x="92" y="96" width="44" height="44" rx="10" fill="#E2DFFF" />
      <path d="M104 118l8 8 14-16" stroke="#4F46E5" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <text x="150" y="114" fill="#19274E" fontSize="14" fontWeight="700" fontFamily="Mulish, sans-serif">Member Thrift</text>
      <text x="150" y="135" fill="#464555" fontSize="12" fontFamily="Instrument Sans, sans-serif">Savings • FD • RD • DD</text>
      <rect x="92" y="156" width="176" height="8" rx="4" fill="#EFF1F5" />
      <rect x="92" y="156" width="132" height="8" rx="4" fill="url(#unityAccentGrad)" />

      {/* Credit Support Card */}
      <rect x="312" y="76" width="176" height="120" rx="14" fill="#006C4A" />
      <text x="330" y="108" fill="#BEFFDC" fontSize="11" fontWeight="600" fontFamily="Instrument Sans, sans-serif">MEMBER CREDIT</text>
      <text x="330" y="136" fill="#FFFFFF" fontSize="20" fontWeight="800" fontFamily="Mulish, sans-serif">Up to ₹1,00,000</text>
      <text x="330" y="160" fill="#BEFFDC" fontSize="11" fontFamily="Instrument Sans, sans-serif">Zero-Interest Scheme*</text>
      <text x="330" y="177" fill="#BEFFDC" fontSize="10" opacity="0.85" fontFamily="Instrument Sans, sans-serif">Subject to eligibility &amp; approval</text>

      {/* Bottom Growth Bar Chart */}
      <rect x="72" y="216" width="416" height="114" rx="14" fill="#FFFFFF" fillOpacity="0.96" />
      <text x="94" y="244" fill="#19274E" fontSize="14" fontWeight="700" fontFamily="Mulish, sans-serif">Community Co-operative Growth</text>
      <text x="94" y="262" fill="#464555" fontSize="11.5" fontFamily="Instrument Sans, sans-serif">Telangana MACS Act, 1995 • Reg. TG/ADB/MACS/2026-10/CRDT</text>
      <rect x="94" y="298" width="48" height="18" rx="5" fill="#DBE1FF" />
      <rect x="154" y="292" width="48" height="24" rx="5" fill="#E2DFFF" />
      <rect x="214" y="286" width="48" height="30" rx="5" fill="#4F46E5" opacity="0.7" />
      <rect x="274" y="280" width="48" height="36" rx="5" fill="#4F46E5" />
      <rect x="334" y="275" width="48" height="41" rx="5" fill="#059669" />
      <rect x="394" y="270" width="68" height="46" rx="6" fill="#006C4A" />
    </svg>
  );
}

export function CommunityIllustration() {
  return (
    <svg
      viewBox="0 0 480 340"
      role="img"
      aria-label="Illustration of member-owned community governance and local enterprise support"
      className="h-72 w-full rounded-xl border border-[#E3E0F4] bg-[#F6F7FB] sm:h-80"
    >
      <rect width="480" height="340" fill="#F6F7FB" />
      <circle cx="240" cy="170" r="126" fill="#E2DFFF" opacity="0.65" />
      <circle cx="240" cy="170" r="88" fill="#FFFFFF" stroke="#C7C4D8" strokeWidth="1.5" />
      <circle cx="240" cy="148" r="24" fill="#4F46E5" />
      <path d="M196 206c0-22 20-34 44-34s44 12 44 34" fill="#19274E" />
      <rect x="52" y="54" width="136" height="54" rx="12" fill="#FFFFFF" stroke="#E3E0F4" />
      <circle cx="78" cy="81" r="12" fill="#BEFFDC" />
      <text x="98" y="78" fill="#19274E" fontSize="12" fontWeight="700" fontFamily="Mulish, sans-serif">Member Owned</text>
      <text x="98" y="94" fill="#464555" fontSize="11" fontFamily="Instrument Sans, sans-serif">Democratic Rules</text>
      <rect x="294" y="230" width="144" height="56" rx="12" fill="#FFFFFF" stroke="#E3E0F4" />
      <circle cx="320" cy="258" r="12" fill="#E2DFFF" />
      <text x="340" y="255" fill="#19274E" fontSize="12" fontWeight="700" fontFamily="Mulish, sans-serif">Adilabad Focus</text>
      <text x="340" y="271" fill="#464555" fontSize="11" fontFamily="Instrument Sans, sans-serif">Local Livelihoods</text>
    </svg>
  );
}

export function MobileAppIllustration() {
  return (
    <svg
      viewBox="0 0 260 220"
      role="img"
      aria-label="Unity Mobile App member passbook preview"
      className="h-44 w-full rounded-lg border border-[#DBE1FF]/20 bg-[#121D3B]"
    >
      <rect width="260" height="220" fill="#121D3B" />
      <rect x="65" y="18" width="130" height="184" rx="18" fill="#FFFFFF" stroke="#4F46E5" strokeWidth="2.5" />
      <rect x="108" y="26" width="44" height="5" rx="2.5" fill="#C7C4D8" />
      <rect x="77" y="42" width="106" height="44" rx="8" fill="#19274E" />
      <text x="87" y="61" fill="#BEFFDC" fontSize="9" fontWeight="600" fontFamily="Instrument Sans, sans-serif">UNITY MEMBER</text>
      <text x="87" y="76" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="Mulish, sans-serif">Passbook &amp; EMI</text>
      <rect x="77" y="96" width="106" height="24" rx="6" fill="#F6F7FB" />
      <rect x="85" y="104" width="60" height="7" rx="3.5" fill="#4F46E5" />
      <rect x="77" y="128" width="106" height="24" rx="6" fill="#F6F7FB" />
      <rect x="85" y="136" width="76" height="7" rx="3.5" fill="#059669" />
      <rect x="77" y="160" width="106" height="24" rx="6" fill="#E2DFFF" />
      <text x="102" y="176" fill="#4F46E5" fontSize="10" fontWeight="700" fontFamily="Mulish, sans-serif">Secure Access</text>
    </svg>
  );
}
