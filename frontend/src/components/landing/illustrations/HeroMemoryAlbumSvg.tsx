export interface HeroMemoryAlbumSvgProps {
  className?: string;
}

export function HeroMemoryAlbumSvg({ className }: HeroMemoryAlbumSvgProps) {
  return (
    <svg
      width={560}
      height={440}
      viewBox="0 0 560 440"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id="hero-album-sunlight" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#F3E5CC" stopOpacity="0.95" />
          <stop offset="58%" stopColor="#EAD2A8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#FFF9EF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hero-album-cover" x1="64" y1="92" x2="496" y2="372" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EAD2A8" />
          <stop offset="100%" stopColor="#D7B785" />
        </linearGradient>
        <linearGradient id="hero-album-sky" x1="112" y1="126" x2="256" y2="254" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF9EF" />
          <stop offset="100%" stopColor="#F3E5CC" />
        </linearGradient>
      </defs>

      {/* Sunlit ambient halo */}
      <circle cx="280" cy="216" r="204" fill="url(#hero-album-sunlight)" />

      {/* Subtle architectural arch motif behind album */}
      <path
        d="M116 340V204C116 113.4 189.4 40 280 40C370.6 40 444 113.4 444 204V340"
        stroke="#EAD2A8"
        strokeWidth="1.5"
        strokeDasharray="4 6"
      />
      <path
        d="M148 340V208C148 135.1 207.1 76 280 76C352.9 76 412 135.1 412 208V340"
        stroke="#F3E5CC"
        strokeWidth="1.5"
      />

      {/* Album soft resting shadow */}
      <ellipse cx="280" cy="368" rx="206" ry="18" fill="#382C20" fillOpacity="0.08" />

      {/* Outer linen-bound album cover */}
      <rect
        x="64"
        y="94"
        width="432"
        height="268"
        rx="18"
        fill="url(#hero-album-cover)"
        stroke="#855221"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />

      {/* Stacked paper page edges */}
      <rect x="76" y="102" width="408" height="250" rx="12" fill="#F3E5CC" stroke="#855221" strokeOpacity="0.2" />

      {/* Open left & right cream pages */}
      <rect x="82" y="106" width="196" height="240" rx="8" fill="#FFF9EF" stroke="#DDCBB1" strokeWidth="1" />
      <rect x="282" y="106" width="196" height="240" rx="8" fill="#FFF9EF" stroke="#DDCBB1" strokeWidth="1" />

      {/* Center stitched album spine */}
      <rect x="275" y="102" width="10" height="248" rx="4" fill="#EAD2A8" />
      <line x1="280" y1="114" x2="280" y2="338" stroke="#855221" strokeOpacity="0.35" strokeWidth="1.25" strokeDasharray="5 5" />

      {/* LEFT PAGE: Heirloom keepsake photo frame */}
      <rect x="104" y="126" width="152" height="148" rx="8" fill="#F3E5CC" stroke="#DDCBB1" strokeWidth="1.25" />
      <rect x="114" y="136" width="132" height="112" rx="4" fill="url(#hero-album-sky)" stroke="#EAD2A8" strokeWidth="1" />

      {/* Abstract sunlit landscape & Memora bridge arches inside frame (no faces) */}
      <circle cx="206" cy="164" r="14" fill="#EAD2A8" />
      <circle cx="206" cy="164" r="9" fill="#855221" fillOpacity="0.25" />
      <path
        d="M114 226C136 212 160 210 184 220C206 230 226 226 246 214V248H114V226Z"
        fill="#EAD2A8"
        fillOpacity="0.7"
      />
      <path
        d="M114 236C144 226 172 228 198 236C218 242 234 240 246 234V248H114V236Z"
        fill="#1F4E3D"
        fillOpacity="0.18"
      />
      {/* Interlocking warm arches motif */}
      <path
        d="M142 228C142 206 156 192 172 192C188 192 202 206 202 228"
        stroke="#855221"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M156 228C156 214 163 204 172 204C181 204 188 214 188 228"
        stroke="#855221"
        strokeOpacity="0.55"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Archival photo corner mounts */}
      <path d="M104 136V126H114" stroke="#855221" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M246 126H256V136" stroke="#855221" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M104 264V274H114" stroke="#855221" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M246 274H256V264" stroke="#855221" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      {/* Caption lines below photo */}
      <rect x="114" y="290" width="108" height="7" rx="3.5" fill="#382C20" fillOpacity="0.75" />
      <rect x="114" y="305" width="76" height="5" rx="2.5" fill="#855221" fillOpacity="0.45" />
      <rect x="114" y="317" width="92" height="5" rx="2.5" fill="#DDCBB1" />

      {/* RIGHT PAGE: Keepsake story card & gentle audio-wave motif */}
      <rect x="304" y="128" width="152" height="92" rx="10" fill="#F3E5CC" fillOpacity="0.55" stroke="#EAD2A8" strokeWidth="1.25" />

      {/* Voice story badge */}
      <circle cx="328" cy="154" r="13" fill="#855221" />
      <path d="M325 148.5L334 154L325 159.5V148.5Z" fill="#FFF9EF" />
      <rect x="349" y="146" width="76" height="6" rx="3" fill="#382C20" fillOpacity="0.8" />
      <rect x="349" y="157" width="52" height="4.5" rx="2.25" fill="#855221" fillOpacity="0.55" />

      {/* Gentle audio-wave bars */}
      <g>
        <rect x="318" y="189" width="4" height="12" rx="2" fill="#EAD2A8" />
        <rect x="327" y="183" width="4" height="24" rx="2" fill="#855221" fillOpacity="0.55" />
        <rect x="336" y="186" width="4" height="18" rx="2" fill="#EAD2A8" />
        <rect x="345" y="179" width="4" height="32" rx="2" fill="#855221" />
        <rect x="354" y="184" width="4" height="22" rx="2" fill="#855221" fillOpacity="0.75" />
        <rect x="363" y="188" width="4" height="14" rx="2" fill="#EAD2A8" />
        <rect x="372" y="181" width="4" height="28" rx="2" fill="#855221" />
        <rect x="381" y="185" width="4" height="20" rx="2" fill="#855221" fillOpacity="0.65" />
        <rect x="390" y="189" width="4" height="12" rx="2" fill="#EAD2A8" />
        <rect x="399" y="184" width="4" height="22" rx="2" fill="#855221" fillOpacity="0.8" />
        <rect x="408" y="187" width="4" height="16" rx="2" fill="#EAD2A8" />
        <rect x="417" y="182" width="4" height="26" rx="2" fill="#855221" fillOpacity="0.55" />
        <rect x="426" y="189" width="4" height="12" rx="2" fill="#EAD2A8" />
        <rect x="435" y="191" width="4" height="8" rx="2" fill="#EAD2A8" />
      </g>

      {/* Editorial story lines */}
      <rect x="304" y="238" width="136" height="6" rx="3" fill="#382C20" fillOpacity="0.7" />
      <rect x="304" y="252" width="148" height="5" rx="2.5" fill="#DDCBB1" />
      <rect x="304" y="264" width="124" height="5" rx="2.5" fill="#DDCBB1" />

      {/* Botanical sprig tucked into the right keepsake page */}
      <g>
        <path
          d="M362 326C374 308 394 292 426 278"
          stroke="#1F4E3D"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M382 306C374 294 377 281 388 278C392 290 389 301 382 306Z"
          fill="#1F4E3D"
          fillOpacity="0.85"
        />
        <path
          d="M398 294C393 281 399 269 411 268C413 280 407 290 398 294Z"
          fill="#1F4E3D"
          fillOpacity="0.7"
        />
        <path
          d="M402 293C414 290 426 296 428 307C416 308 406 302 402 293Z"
          fill="#1F4E3D"
          fillOpacity="0.88"
        />
        <path
          d="M422 280C424 270 434 265 442 269C440 278 431 283 422 280Z"
          fill="#1F4E3D"
          fillOpacity="0.78"
        />
        {/* Warm linen ribbon holding the sprig */}
        <path
          d="M360 315L388 331L394 322L366 306L360 315Z"
          fill="#EAD2A8"
          stroke="#855221"
          strokeOpacity="0.4"
          strokeWidth="1"
        />
      </g>

      {/* Caregiver-Approved Keepsake Seal (top-right floating pill) */}
      <g>
        <rect
          x="358"
          y="64"
          width="156"
          height="36"
          rx="18"
          fill="#FFF9EF"
          stroke="#1F4E3D"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        <circle cx="378" cy="82" r="10" fill="#1F4E3D" />
        <path
          d="M373.5 82L376.5 85L382.5 79"
          stroke="#FFF9EF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="396" y="76" width="76" height="5" rx="2.5" fill="#382C20" fillOpacity="0.85" />
        <rect x="396" y="85" width="96" height="4" rx="2" fill="#1F4E3D" fillOpacity="0.6" />
      </g>
    </svg>
  );
}
