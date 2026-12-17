export interface ArchitectureDiagramSvgProps {
  className?: string;
}

export function ArchitectureDiagramSvg({ className }: ArchitectureDiagramSvgProps) {
  return (
    <svg
      width={840}
      height={480}
      viewBox="0 0 840 480"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="arch-diag-ico-fill" x1="300" y1="126" x2="540" y2="278" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF9EF" />
          <stop offset="100%" stopColor="#F3E5CC" />
        </linearGradient>
        <marker
          id="arch-diag-arrow-amber"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M1 1.5L8.5 5L1 8.5V1.5Z" fill="#855221" />
        </marker>
        <marker
          id="arch-diag-arrow-green"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M1 1.5L8.5 5L1 8.5V1.5Z" fill="#1F4E3D" />
        </marker>
      </defs>

      {/* Outer archival canvas */}
      <rect x="4" y="4" width="832" height="472" rx="22" fill="#FFF9EF" stroke="#DDCBB1" strokeWidth="1.5" />

      {/* Subtle top-to-bottom zone dividers */}
      <rect x="24" y="24" width="792" height="44" rx="12" fill="#F3E5CC" fillOpacity="0.6" stroke="#EAD2A8" strokeWidth="1" />
      <circle cx="48" cy="46" r="8" fill="#1F4E3D" />
      <path d="M44.5 46L47 48.5L51.5 43.5" stroke="#FFF9EF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <text
        x="66"
        y="50"
        fill="#382C20"
        fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
        fontSize="12.5"
        fontWeight="600"
      >
        Caregiver-Anchored Architecture — Planned Intelligence &amp; Memory Continuity Layer
      </text>
      <rect x="668" y="34" width="132" height="24" rx="12" fill="#FFF9EF" stroke="#1F4E3D" strokeOpacity="0.4" />
      <text
        x="734"
        y="50"
        textAnchor="middle"
        fill="#1F4E3D"
        fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
        fontSize="11"
        fontWeight="700"
      >
        Approval-Gated
      </text>

      {/* Connector lines: Left Memory Column -> Central ICO */}
      <path
        d="M258 142H298"
        stroke="#855221"
        strokeWidth="2"
        markerEnd="url(#arch-diag-arrow-amber)"
      />
      <path
        d="M258 266H280V226H298"
        stroke="#855221"
        strokeWidth="2"
        strokeLinejoin="round"
        markerEnd="url(#arch-diag-arrow-amber)"
      />

      {/* Connector lines: Central ICO <-> Right Intelligence Column */}
      <path
        d="M542 152H582"
        stroke="#855221"
        strokeWidth="2"
        markerStart="url(#arch-diag-arrow-amber)"
        markerEnd="url(#arch-diag-arrow-amber)"
      />
      <path
        d="M542 232H564V266H582"
        stroke="#855221"
        strokeWidth="2"
        strokeLinejoin="round"
        markerEnd="url(#arch-diag-arrow-amber)"
      />

      {/* Connector line: Central ICO -> Patient Companion */}
      <path
        d="M420 282V338"
        stroke="#1F4E3D"
        strokeWidth="2.25"
        markerEnd="url(#arch-diag-arrow-green)"
      />
      {/* Subtle feedback line from Personalization Engine -> Patient Companion */}
      <path
        d="M698 314V386H612"
        stroke="#855221"
        strokeOpacity="0.55"
        strokeWidth="1.75"
        strokeDasharray="4 4"
        strokeLinejoin="round"
        markerEnd="url(#arch-diag-arrow-amber)"
      />

      {/* LEFT COLUMN: Personal Memory System */}
      <g>
        <rect x="34" y="96" width="224" height="96" rx="14" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
        <rect x="48" y="110" width="32" height="32" rx="9" fill="#F3E5CC" />
        <rect x="56" y="118" width="16" height="16" rx="3" stroke="#855221" strokeWidth="1.8" />
        <circle cx="64" cy="126" r="3" fill="#855221" />
        <text
          x="90"
          y="124"
          fill="#382C20"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="13.5"
          fontWeight="700"
        >
          Personal Memory
        </text>
        <text
          x="90"
          y="140"
          fill="#382C20"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="13.5"
          fontWeight="700"
        >
          System
        </text>
        <text
          x="48"
          y="164"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11.5"
        >
          Approved photos, voice notes,
        </text>
        <text
          x="48"
          y="179"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11.5"
        >
          &amp; family story records
        </text>
      </g>

      {/* LEFT COLUMN: Memory Knowledge Graph */}
      <g>
        <rect x="34" y="218" width="224" height="96" rx="14" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
        <rect x="48" y="232" width="32" height="32" rx="9" fill="#F3E5CC" />
        <circle cx="58" cy="244" r="2.8" fill="#855221" />
        <circle cx="70" cy="242" r="2.8" fill="#855221" />
        <circle cx="64" cy="254" r="2.8" fill="#855221" />
        <path d="M58 244L70 242L64 254L58 244Z" stroke="#855221" strokeWidth="1.5" />
        <text
          x="90"
          y="246"
          fill="#382C20"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="13.5"
          fontWeight="700"
        >
          Memory Knowledge
        </text>
        <text
          x="90"
          y="262"
          fill="#382C20"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="13.5"
          fontWeight="700"
        >
          Graph
        </text>
        <text
          x="48"
          y="286"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11.5"
        >
          Verified people, places,
        </text>
        <text
          x="48"
          y="301"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11.5"
        >
          timelines &amp; life relationships
        </text>
      </g>

      {/* CENTER HUB: Central Intelligence Orchestrator (ICO) */}
      <g>
        <rect x="298" y="114" width="244" height="168" rx="18" fill="#EAD2A8" fillOpacity="0.35" />
        <rect x="304" y="120" width="232" height="156" rx="15" fill="url(#arch-diag-ico-fill)" stroke="#855221" strokeWidth="2.25" />

        {/* Memora Arch Emblem inside ICO */}
        <circle cx="420" cy="156" r="20" fill="#855221" />
        <path d="M409 162C409 154.5 413.8 149 420 149C426.2 149 431 154.5 431 162" stroke="#FFF9EF" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="420" cy="162" r="2.6" fill="#EAD2A8" />

        <text
          x="420"
          y="196"
          textAnchor="middle"
          fill="#382C20"
          fontFamily="var(--font-display, 'Fraunces', Georgia, serif)"
          fontSize="15"
          fontWeight="700"
        >
          Central Intelligence
        </text>
        <text
          x="420"
          y="214"
          textAnchor="middle"
          fill="#382C20"
          fontFamily="var(--font-display, 'Fraunces', Georgia, serif)"
          fontSize="15"
          fontWeight="700"
        >
          Orchestrator (ICO)
        </text>
        <rect x="336" y="226" width="168" height="22" rx="11" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.35" />
        <text
          x="420"
          y="241"
          textAnchor="middle"
          fill="#855221"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11"
          fontWeight="700"
        >
          Grounded Routing &amp; Guardrails
        </text>
        <text
          x="420"
          y="264"
          textAnchor="middle"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11"
        >
          Zero unapproved facts
        </text>
      </g>

      {/* RIGHT COLUMN: MAIE */}
      <g>
        <rect x="582" y="96" width="224" height="96" rx="14" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
        <rect x="596" y="110" width="32" height="32" rx="9" fill="#F3E5CC" />
        <path
          d="M612 117L614 123L620 125L614 127L612 133L610 127L604 125L610 123L612 117Z"
          stroke="#855221"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <text
          x="638"
          y="125"
          fill="#382C20"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="13.5"
          fontWeight="700"
        >
          MAIE
        </text>
        <text
          x="638"
          y="140"
          fill="#855221"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11"
          fontWeight="600"
        >
          Memory &amp; Adaptation Engine
        </text>
        <text
          x="596"
          y="164"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11.5"
        >
          Caregiver-reviewed proposals
        </text>
        <text
          x="596"
          y="179"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11.5"
        >
          &amp; gentle recall cues
        </text>
      </g>

      {/* RIGHT COLUMN: Personalization Engine */}
      <g>
        <rect x="582" y="218" width="224" height="96" rx="14" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
        <rect x="596" y="232" width="32" height="32" rx="9" fill="#F3E5CC" />
        <line x1="604" y1="242" x2="620" y2="242" stroke="#855221" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="609" cy="242" r="2.5" fill="#FFF9EF" stroke="#855221" strokeWidth="1.6" />
        <line x1="604" y1="252" x2="620" y2="252" stroke="#855221" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="615" cy="252" r="2.5" fill="#FFF9EF" stroke="#855221" strokeWidth="1.6" />
        <text
          x="638"
          y="246"
          fill="#382C20"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="13.5"
          fontWeight="700"
        >
          Personalization
        </text>
        <text
          x="638"
          y="262"
          fill="#382C20"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="13.5"
          fontWeight="700"
        >
          Engine
        </text>
        <text
          x="596"
          y="286"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11.5"
        >
          EN / TE / Tenglish, text scale,
        </text>
        <text
          x="596"
          y="301"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="11.5"
        >
          contrast &amp; interaction pacing
        </text>
      </g>

      {/* BOTTOM LAYER: Patient Companion */}
      <g>
        <rect x="234" y="344" width="372" height="106" rx="16" fill="#FFF9EF" stroke="#1F4E3D" strokeWidth="2" />
        <rect x="252" y="362" width="40" height="40" rx="12" fill="#E4EEE8" />
        <path
          d="M261 388C261 379.5 265.9 374 272 374C278.1 374 283 379.5 283 388"
          stroke="#1F4E3D"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="272" cy="388" r="3" fill="#1F4E3D" />

        <text
          x="306"
          y="379"
          fill="#382C20"
          fontFamily="var(--font-display, 'Fraunces', Georgia, serif)"
          fontSize="16"
          fontWeight="700"
        >
          Patient Companion
        </text>
        <text
          x="306"
          y="398"
          fill="#675747"
          fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
          fontSize="12"
        >
          Unified Adaptive UI with persistent Home, Take a Break &amp; Help controls
        </text>

        {/* 4 mode pills inside Patient Companion */}
        <rect x="252" y="414" width="80" height="22" rx="11" fill="#F3E5CC" />
        <text x="292" y="429" textAnchor="middle" fill="#382C20" fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)" fontSize="10.5" fontWeight="600">
          Independent
        </text>
        <rect x="340" y="414" width="76" height="22" rx="11" fill="#F3E5CC" />
        <text x="378" y="429" textAnchor="middle" fill="#382C20" fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)" fontSize="10.5" fontWeight="600">
          AI-Guided
        </text>
        <rect x="424" y="414" width="72" height="22" rx="11" fill="#F3E5CC" />
        <text x="460" y="429" textAnchor="middle" fill="#382C20" fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)" fontSize="10.5" fontWeight="600">
          Together
        </text>
        <rect x="504" y="414" width="84" height="22" rx="11" fill="#E4EEE8" />
        <text x="546" y="429" textAnchor="middle" fill="#1F4E3D" fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)" fontSize="10.5" fontWeight="600">
          Caregiver-Led
        </text>
      </g>
    </svg>
  );
}
