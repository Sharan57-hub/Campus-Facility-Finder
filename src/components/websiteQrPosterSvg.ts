const FONT_STACK =
  "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

function serializeQrInnerMarkup(qrSvg: SVGSVGElement): { viewBox: string; markup: string } {
  const viewBox = qrSvg.getAttribute("viewBox")?.trim() || "0 0 208 208";
  const serializer = new XMLSerializer();
  const markup = Array.from(qrSvg.children)
    .filter((child) => child.tagName.toLowerCase() !== "title")
    .map((child) =>
      serializer
        .serializeToString(child)
        .replace(/\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, ""),
    )
    .join("");

  return { viewBox, markup };
}

function buildDotPattern(): string {
  const dots: string[] = [];
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const cx = 22 + col * 13;
      const cy = 576 + row * 13;
      dots.push(`<circle cx="${cx}" cy="${cy}" r="2" fill="#93B4DC" opacity="0.55" />`);
    }
  }
  return dots.join("");
}

export function buildWebsiteQrPosterSvg(qrSvg: SVGSVGElement): string {
  const { viewBox: qrViewBox, markup: qrMarkup } = serializeQrInnerMarkup(qrSvg);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="760" viewBox="0 0 1080 760" fill="none" role="img" aria-label="REVA University Campus Facility Finder QR poster">
  <defs>
    <linearGradient id="poster-bg" x1="0" y1="0" x2="860" y2="760" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F6FAFF" />
      <stop offset="48%" stop-color="#E7F1FC" />
      <stop offset="100%" stop-color="#F8FBFF" />
    </linearGradient>
    <linearGradient id="rule-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#9BB8DC" stop-opacity="0" />
      <stop offset="35%" stop-color="#9BB8DC" stop-opacity="1" />
      <stop offset="65%" stop-color="#9BB8DC" stop-opacity="1" />
      <stop offset="100%" stop-color="#9BB8DC" stop-opacity="0" />
    </linearGradient>
    <radialGradient id="phone-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#F58220" stop-opacity="0.18" />
      <stop offset="55%" stop-color="#0B2D52" stop-opacity="0.12" />
      <stop offset="100%" stop-color="#0B2D52" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="phone-chassis" x1="0" y1="0" x2="268" y2="418" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#2B2E36" />
      <stop offset="100%" stop-color="#14161B" />
    </linearGradient>
    <clipPath id="poster-clip">
      <rect x="0" y="0" width="1080" height="760" rx="22" />
    </clipPath>
    <clipPath id="phone-screen-clip">
      <rect x="10" y="10" width="248" height="398" rx="29" />
    </clipPath>
    <clipPath id="mini-map-clip">
      <rect x="0" y="0" width="60" height="52" rx="8" />
    </clipPath>
    <filter id="card-shadow" x="-12%" y="-12%" width="124%" height="128%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#0B2D52" flood-opacity="0.14" />
    </filter>
    <filter id="phone-shadow" x="-16%" y="-10%" width="132%" height="126%">
      <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#0B2D52" flood-opacity="0.24" />
    </filter>
  </defs>

  <g clip-path="url(#poster-clip)" font-family="${FONT_STACK}">
    <!-- Poster Background -->
    <rect x="0" y="0" width="1080" height="760" rx="22" fill="url(#poster-bg)" />

    <!-- Top-Left Corner Accent -->
    <path d="M0 0H154V10.2A146.3 91.8 0 0 1 7.7 102H0Z" fill="#F58220" />
    <path d="M0 0H132V8.2A125.4 73.8 0 0 1 6.6 82H0Z" fill="#0B2D52" />

    <!-- Bottom-Left Dot Grid -->
    ${buildDotPattern()}

    <!-- Campus Skyline Background -->
    <g transform="translate(650, 22) scale(1.024)">
      <path d="M40 245V120L150 96V245M150 245V62L285 38V245M285 245V82L395 66V245" stroke="#9BB8DC" stroke-width="2" opacity="0.34" />
      <g fill="#B6CEE9" opacity="0.24">
        <rect x="172" y="82" width="18" height="22" rx="2" />
        <rect x="202" y="77" width="18" height="22" rx="2" />
        <rect x="232" y="72" width="18" height="22" rx="2" />
        <rect x="172" y="118" width="18" height="22" rx="2" />
        <rect x="202" y="113" width="18" height="22" rx="2" />
        <rect x="232" y="108" width="18" height="22" rx="2" />
        <rect x="305" y="100" width="18" height="22" rx="2" />
        <rect x="335" y="96" width="18" height="22" rx="2" />
        <rect x="365" y="92" width="18" height="22" rx="2" />
      </g>
    </g>

    <!-- Header: REVA University Brand -->
    <g transform="translate(112, 34)">
      <g transform="scale(0.75)" stroke="#F58220" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M32 6L58 32L32 58L6 32Z" />
        <path d="M19 19L45 45" />
        <path d="M45 19L19 45" />
        <path d="M25.5 12.5L51.5 38.5" />
        <path d="M12.5 25.5L38.5 51.5" />
        <path d="M38.5 12.5L12.5 38.5" />
        <path d="M51.5 25.5L25.5 51.5" />
      </g>
      <line x1="60" y1="2" x2="60" y2="46" stroke="#94A3B8" stroke-width="1.5" />
      <text x="72" y="21" fill="#F58220" font-size="23" font-weight="800" letter-spacing="0.9">REVA</text>
      <text x="72" y="36" fill="#374151" font-size="14" font-weight="600" letter-spacing="2.2">UNIVERSITY</text>
      <text x="72" y="49" fill="#4B5563" font-size="11" font-weight="500">Bengaluru, India</text>
    </g>

    <!-- Header: Tagline & Pin -->
    <g transform="translate(768, 36)">
      <text x="108" y="21" text-anchor="middle" fill="#0B2D52" font-size="23" font-weight="700" font-style="italic" letter-spacing="-0.2">Find • Explore • Access</text>
      <svg x="0" y="26" width="215" height="12" viewBox="0 0 230 16" fill="none">
        <path d="M4 12C68 3 158 2 226 10" stroke="#F58220" stroke-linecap="round" stroke-width="3.5" />
      </svg>
      <g transform="translate(236, 4)" stroke="#9BB8DC" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
        <circle cx="12" cy="10" r="3" />
      </g>
    </g>

    <!-- Main Title & Subtitle -->
    <text x="540" y="142" text-anchor="middle" font-size="48" font-weight="800" letter-spacing="-1.4">
      <tspan fill="#0B2D52">Campus </tspan><tspan fill="#F58220">Facility </tspan><tspan fill="#0B2D52">Finder</tspan>
    </text>
    <g transform="translate(0, 174)">
      <rect x="242" y="-5" width="140" height="1.5" fill="url(#rule-grad)" />
      <text x="540" y="0" text-anchor="middle" fill="#0B2D52" font-size="19" font-weight="600" font-style="italic">Your Campus. Just a Scan Away!</text>
      <rect x="698" y="-5" width="140" height="1.5" fill="url(#rule-grad)" />
    </g>

    <!-- Phone Mockup Stage -->
    <ellipse cx="276" cy="418" rx="145" ry="200" fill="url(#phone-glow)" />
    <g transform="translate(142, 208)">
      <!-- Hardware Buttons -->
      <rect x="-3" y="82" width="3" height="28" rx="1.5" fill="#2C303A" />
      <rect x="-3" y="120" width="3" height="42" rx="1.5" fill="#2C303A" />
      <rect x="268" y="104" width="3" height="52" rx="1.5" fill="#2C303A" />

      <!-- Phone Chassis -->
      <g filter="url(#phone-shadow)">
        <rect x="0" y="0" width="268" height="418" rx="38" fill="url(#phone-chassis)" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" />
      </g>

      <!-- Phone Screen -->
      <g clip-path="url(#phone-screen-clip)">
        <rect x="10" y="10" width="248" height="398" fill="#F5F6F8" />

        <!-- Status Bar -->
        <rect x="10" y="10" width="248" height="28" fill="#FFFFFF" />
        <text x="24" y="27" fill="#191A1E" font-size="10" font-weight="700">9:41</text>
        <rect x="102" y="16" width="64" height="16" rx="8" fill="#14161B" />
        <circle cx="158" cy="24" r="3" fill="#293855" />
        <rect x="231" y="23" width="2.5" height="4" rx="1" fill="#191A1E" />
        <rect x="235.5" y="21" width="2.5" height="6" rx="1" fill="#191A1E" />
        <rect x="240" y="19" width="2.5" height="8" rx="1" fill="#191A1E" />

        <!-- App Bar -->
        <rect x="10" y="38" width="248" height="38" fill="#FFFFFF" />
        <line x1="10" y1="76" x2="258" y2="76" stroke="#E5E7EB" stroke-width="1" />
        <rect x="22" y="45" width="24" height="24" rx="7" fill="#E87922" />
        <g transform="translate(27, 50) scale(0.7)" fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M6.66667 15C6.66667 15.9205 5.92047 16.6667 5 16.6667C4.07953 16.6667 3.33333 15.9205 3.33333 15C3.33333 14.0795 4.07953 13.3333 5 13.3333C5.92047 13.3333 6.66667 14.0795 6.66667 15Z" />
          <path d="M16.6667 5C16.6667 5.92047 15.9205 6.66667 15 6.66667C14.0795 6.66667 13.3333 5.92047 13.3333 5C13.3333 4.07953 14.0795 3.33333 15 3.33333C15.9205 3.33333 16.6667 4.07953 16.6667 5Z" />
          <path d="M6.66667 15H14.1667C14.8297 15 15.4656 14.7366 15.9344 14.2678C16.4033 13.7989 16.6667 13.163 16.6667 12.5C16.6667 11.837 16.4033 11.2011 15.9344 10.7322C15.4656 10.2634 14.8297 10 14.1667 10H5.83333C5.17029 10 4.53441 9.73661 4.06557 9.26777C3.59673 8.79893 3.33333 8.16304 3.33333 7.5C3.33333 6.83696 3.59673 6.20107 4.06557 5.73223C4.53441 5.26339 5.17029 5 5.83333 5H13.3333" />
        </g>
        <text x="53" y="55" fill="#191A1E" font-size="10.5" font-weight="700">Campus Facility Finder</text>
        <text x="53" y="66" fill="#E87922" font-size="8" font-weight="700" letter-spacing="0.4">REVA UNIVERSITY</text>
        <rect x="200" y="48" width="46" height="18" rx="9" fill="#FFF4EB" stroke="#FCD9BD" stroke-width="1" />
        <text x="223" y="60" text-anchor="middle" fill="#D96B16" font-size="8.6" font-weight="700">Mobile</text>

        <!-- Phone Hero -->
        <rect x="10" y="76" width="248" height="82" fill="#0B2D52" />
        <text x="22" y="94" fill="#FDBA74" font-size="8.3" font-weight="700" letter-spacing="0.5">SMART CAMPUS PORTAL</text>
        <text x="22" y="112" fill="#FFFFFF" font-size="13.8" font-weight="700">Find Anything on Campus</text>
        <rect x="22" y="122" width="224" height="25" rx="8" fill="#FFFFFF" />
        <g transform="translate(30, 128.5) scale(0.5)" fill="none" stroke="#6B7280" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </g>
        <text x="48" y="138" fill="#6B7280" font-size="9.2">Search buildings, labs, library…</text>

        <!-- Phone Body -->
        <text x="22" y="177" fill="#191A1E" font-size="10.8" font-weight="700">Campus overview</text>
        <rect x="215" y="165" width="31" height="16" rx="8" fill="#DCFCE7" />
        <text x="230.5" y="176" text-anchor="middle" fill="#15803D" font-size="8.6" font-weight="700">Live</text>

        <!-- Metric Grid -->
        <rect x="22" y="187" width="109" height="40" rx="9" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />
        <text x="30" y="201" fill="#6B7280" font-size="8.6">Buildings</text>
        <text x="30" y="218" fill="#0B2D52" font-size="14" font-weight="700">6</text>

        <rect x="137" y="187" width="109" height="40" rx="9" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />
        <text x="145" y="201" fill="#6B7280" font-size="8.6">Floors</text>
        <text x="145" y="218" fill="#0B2D52" font-size="14" font-weight="700">10</text>

        <rect x="22" y="233" width="109" height="40" rx="9" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />
        <text x="30" y="247" fill="#6B7280" font-size="8.6">Facilities</text>
        <text x="30" y="264" fill="#0B2D52" font-size="14" font-weight="700">13</text>

        <rect x="137" y="233" width="109" height="40" rx="9" fill="#FFF4EB" stroke="#FCD9BD" stroke-width="1" />
        <text x="145" y="247" fill="#6B7280" font-size="8.6">Active Map</text>
        <text x="145" y="264" fill="#E87922" font-size="14" font-weight="700">24/7</text>

        <!-- Interactive Map Card -->
        <rect x="22" y="281" width="224" height="68" rx="10" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />
        <g transform="translate(30, 289)">
          <g clip-path="url(#mini-map-clip)">
            <rect x="0" y="0" width="60" height="52" rx="8" fill="#E9F2FB" />
            <rect x="-2" y="23" width="64" height="6" fill="#FFFFFF" transform="rotate(-10 30 26)" />
            <rect x="26" y="-2" width="6" height="56" fill="#FFFFFF" transform="rotate(12 29 26)" />
            <rect x="6" y="7" width="15" height="12" rx="3" fill="#B8D2EC" />
            <rect x="36" y="33" width="18" height="12" rx="3" fill="#B8D2EC" />
            <circle cx="30" cy="26" r="11" fill="#E87922" />
            <g transform="translate(24, 20) scale(0.5)" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
              <circle cx="12" cy="10" r="3" />
            </g>
          </g>
          <rect x="0" y="0" width="60" height="52" rx="8" fill="none" stroke="#D3E3F5" stroke-width="1" />
        </g>
        <text x="99" y="303" fill="#191A1E" font-size="10.2" font-weight="700">Interactive Campus Map</text>
        <text x="99" y="317" fill="#6B7280" font-size="8.4">Turn-by-turn walking routes</text>
        <rect x="99" y="324" width="56" height="17" rx="6" fill="#E87922" />
        <text x="127" y="335.5" text-anchor="middle" fill="#FFFFFF" font-size="8.5" font-weight="700">Open map</text>

        <!-- Bottom Tab Bar -->
        <rect x="10" y="362" width="248" height="46" fill="#FFFFFF" />
        <line x1="10" y1="362" x2="258" y2="362" stroke="#E5E7EB" stroke-width="1" />
        <g transform="translate(38, 368) scale(0.5)" fill="none" stroke="#E87922" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
          <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        </g>
        <text x="44" y="391" text-anchor="middle" fill="#E87922" font-size="8" font-weight="600">Home</text>

        <g transform="translate(98, 368) scale(0.5)" fill="none" stroke="#6B7280" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z" />
          <path d="M15 5.764v15" />
          <path d="M9 3.236v15" />
        </g>
        <text x="104" y="391" text-anchor="middle" fill="#6B7280" font-size="8" font-weight="600">Map</text>

        <g transform="translate(158, 368) scale(0.5)" fill="none" stroke="#6B7280" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10" />
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
        </g>
        <text x="164" y="391" text-anchor="middle" fill="#6B7280" font-size="8" font-weight="600">Explore</text>

        <g transform="translate(218, 368) scale(0.5)" fill="none" stroke="#6B7280" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </g>
        <text x="224" y="391" text-anchor="middle" fill="#6B7280" font-size="8" font-weight="600">Saved</text>

        <rect x="95" y="399" width="78" height="4" rx="2" fill="rgba(25,26,30,0.24)" />
      </g>
    </g>

    <!-- Curved Arrow -->
    <svg x="488" y="392" width="92" height="47" viewBox="0 0 110 56" fill="none">
      <path d="M8 42C34 22 66 20 96 31" stroke="#0B2D52" stroke-linecap="round" stroke-width="4.2" />
      <path d="M84 19L99 32L81 39" stroke="#0B2D52" stroke-linecap="round" stroke-linejoin="round" stroke-width="4.2" />
    </svg>

    <!-- Scan Me Badge & Sparks -->
    <g transform="translate(790, 232)">
      <rect x="-78" y="0" width="156" height="45" rx="22.5" fill="#0B2D52" />
      <polygon points="-9,44 9,44 0,53" fill="#0B2D52" />
      <g transform="translate(-54, 13.5) scale(0.75)" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
        <path d="M12 18h.01" />
      </g>
      <text x="11" y="29" text-anchor="middle" fill="#FFFFFF" font-size="20" font-weight="700">Scan Me</text>
      <svg x="74" y="-12" width="26" height="26" viewBox="0 0 28 28" fill="none">
        <path d="M5 12L15 4" stroke="#F58220" stroke-linecap="round" stroke-width="3" />
        <path d="M11 18L24 14" stroke="#F58220" stroke-linecap="round" stroke-width="3" />
        <path d="M10 24L21 25" stroke="#F58220" stroke-linecap="round" stroke-width="3" />
      </svg>
    </g>

    <!-- QR Code Frame & Brackets -->
    <g transform="translate(652, 298)">
      <g filter="url(#card-shadow)">
        <rect x="0" y="0" width="276" height="276" rx="22" fill="#FFFFFF" stroke="#F58220" stroke-width="4.5" />
      </g>
      <!-- Navy Corner Brackets -->
      <path d="M13 41V21A8 8 0 0 1 21 13H41" stroke="#0B2D52" stroke-width="4.5" stroke-linecap="round" fill="none" />
      <path d="M235 13H255A8 8 0 0 1 263 21V41" stroke="#0B2D52" stroke-width="4.5" stroke-linecap="round" fill="none" />
      <path d="M13 235V255A8 8 0 0 0 21 263H41" stroke="#0B2D52" stroke-width="4.5" stroke-linecap="round" fill="none" />
      <path d="M235 263H255A8 8 0 0 0 263 255V235" stroke="#0B2D52" stroke-width="4.5" stroke-linecap="round" fill="none" />

      <!-- Embedded Live QR SVG -->
      <svg x="34" y="34" width="208" height="208" viewBox="${qrViewBox}">
        ${qrMarkup}
      </svg>
    </g>

    <!-- Footer Feature Highlights -->
    <g transform="translate(46, 652)">
      <!-- Feature 1: Explore Buildings & Floors -->
      <g transform="translate(88, 0)">
        <g transform="translate(-12, 0)" fill="none" stroke="#0B2D52" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
          <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
          <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
          <path d="M10 6h4" />
          <path d="M10 10h4" />
          <path d="M10 14h4" />
          <path d="M10 18h4" />
        </g>
        <text x="0" y="45" text-anchor="middle" fill="#0B2D52" font-size="13.8" font-weight="700">Explore</text>
        <text x="0" y="62" text-anchor="middle" fill="#0B2D52" font-size="13.8" font-weight="700">Buildings &amp; Floors</text>
      </g>

      <line x1="186" y1="6" x2="186" y2="66" stroke="#CBD5E1" stroke-width="1" />

      <!-- Feature 2: Find Facilities on Map -->
      <g transform="translate(278, 0)">
        <g transform="translate(-12, 0)" fill="none" stroke="#0B2D52" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
          <circle cx="12" cy="10" r="3" />
        </g>
        <text x="0" y="45" text-anchor="middle" fill="#0B2D52" font-size="13.8" font-weight="700">Find Facilities</text>
        <text x="0" y="62" text-anchor="middle" fill="#0B2D52" font-size="13.8" font-weight="700">on Map</text>
      </g>

      <line x1="376" y1="6" x2="376" y2="66" stroke="#CBD5E1" stroke-width="1" />

      <!-- Feature 3: Share Feedback -->
      <g transform="translate(470, 0)">
        <g transform="translate(-12, 0)" fill="none" stroke="#0B2D52" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </g>
        <polygon points="8,14 9.6,17.2 13,17.7 10.5,20.1 11.1,23.5 8,21.9 4.9,23.5 5.5,20.1 3,17.7 6.4,17.2" transform="translate(4, 5)" fill="#F58220" stroke="#F58220" stroke-width="1" stroke-linejoin="round" />
        <text x="0" y="45" text-anchor="middle" fill="#0B2D52" font-size="13.8" font-weight="700">Share Feedback</text>
      </g>

      <line x1="566" y1="6" x2="566" y2="66" stroke="#CBD5E1" stroke-width="1" />

      <!-- Feature 4: Manage Campus with Ease -->
      <g transform="translate(662, 0)">
        <g transform="translate(-12, 0)" fill="none" stroke="#0B2D52" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </g>
        <text x="0" y="45" text-anchor="middle" fill="#0B2D52" font-size="13.8" font-weight="700">Manage Campus</text>
        <text x="0" y="62" text-anchor="middle" fill="#0B2D52" font-size="13.8" font-weight="700">with Ease</text>
      </g>
    </g>

    <!-- Bottom-Right Corner Banner -->
    <path d="M845 760V745A120 86 0 0 1 965 659H1080V760Z" fill="#0B2D52" />
    <path d="M845 745A120 86 0 0 1 965 659H1080" stroke="#F58220" stroke-width="7" fill="none" />
    <text x="1046" y="707" text-anchor="end" fill="#FFFFFF" font-size="17" font-weight="700" font-style="italic">Smart Campus.</text>
    <text x="1046" y="728" text-anchor="end" fill="#FFFFFF" font-size="17" font-weight="700" font-style="italic">Better Experience.</text>

    <!-- Outer Border -->
    <rect x="0.75" y="0.75" width="1078.5" height="758.5" rx="22" fill="none" stroke="#D7E5F5" stroke-width="1.5" />
  </g>
</svg>
`;
}

export async function renderPosterSvgToPngBlob(posterSvgMarkup: string): Promise<Blob> {
  const svgBlob = new Blob([posterSvgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not render QR poster image."));
      img.src = svgUrl;
    });

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = 1080 * scale;
    canvas.height = 760 * scale;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context is unavailable.");
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to export QR poster PNG."));
      }, "image/png");
    });

    return pngBlob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
