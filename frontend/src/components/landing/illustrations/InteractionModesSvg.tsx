export type InteractionMode = 'independent' | 'ai_guided' | 'together' | 'caregiver_operated';

export interface InteractionModesSvgProps {
  mode: InteractionMode;
  className?: string;
}

export function InteractionModesSvg({ mode, className }: InteractionModesSvgProps) {
  return (
    <svg
      width={400}
      height={260}
      viewBox="0 0 400 260"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Outer tablet / patient shell frame */}
      <rect x="4" y="4" width="392" height="252" rx="20" fill="#F3E5CC" stroke="#DDCBB1" strokeWidth="1.5" />
      <rect x="14" y="14" width="372" height="232" rx="14" fill="#FFF9EF" stroke="#EAD2A8" strokeWidth="1" />

      {/* Shared calm patient top header */}
      <rect x="26" y="24" width="348" height="26" rx="8" fill="#F3E5CC" fillOpacity="0.65" />
      <rect x="34" y="29" width="16" height="16" rx="5" fill="#855221" />
      <path d="M38 39C38 35.8 39.8 34 42 34C44.2 34 46 35.8 46 39" stroke="#FFF9EF" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="58" y="34" width="64" height="6" rx="3" fill="#382C20" fillOpacity="0.75" />
      <rect x="316" y="30" width="50" height="14" rx="7" fill="#FFF9EF" stroke="#DDCBB1" />
      <rect x="326" y="35" width="30" height="4" rx="2" fill="#855221" fillOpacity="0.7" />

      {/* Mode-specific schematic body */}
      {mode === 'independent' && (
        <g>
          {/* 2x2 responsive activity grid */}
          <rect x="28" y="62" width="166" height="64" rx="12" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="52" cy="86" r="12" fill="#F3E5CC" />
          <rect x="46" y="81" width="12" height="10" rx="2" stroke="#855221" strokeWidth="1.6" />
          <rect x="72" y="79" width="72" height="6" rx="3" fill="#382C20" fillOpacity="0.85" />
          <rect x="72" y="90" width="96" height="4.5" rx="2.25" fill="#675747" fillOpacity="0.5" />

          <rect x="206" y="62" width="166" height="64" rx="12" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="230" cy="86" r="12" fill="#F3E5CC" />
          <path d="M225 86C225 83 227.2 81 230 81C232.8 81 235 83 235 86" stroke="#855221" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="250" y="79" width="68" height="6" rx="3" fill="#382C20" fillOpacity="0.85" />
          <rect x="250" y="90" width="94" height="4.5" rx="2.25" fill="#675747" fillOpacity="0.5" />

          <rect x="28" y="136" width="166" height="64" rx="12" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="52" cy="160" r="12" fill="#E4EEE8" />
          <circle cx="49" cy="159" r="3" fill="#1F4E3D" />
          <circle cx="56" cy="161" r="2.5" fill="#1F4E3D" fillOpacity="0.7" />
          <rect x="72" y="153" width="64" height="6" rx="3" fill="#382C20" fillOpacity="0.85" />
          <rect x="72" y="164" width="90" height="4.5" rx="2.25" fill="#675747" fillOpacity="0.5" />

          <rect x="206" y="136" width="166" height="64" rx="12" fill="#FFF9EF" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="230" cy="160" r="12" fill="#F3E5CC" />
          <path d="M225 162L230 155L235 162" stroke="#855221" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="250" y="153" width="78" height="6" rx="3" fill="#382C20" fillOpacity="0.85" />
          <rect x="250" y="164" width="88" height="4.5" rx="2.25" fill="#675747" fillOpacity="0.5" />
        </g>
      )}

      {mode === 'ai_guided' && (
        <g>
          {/* Reduced-density calm VoiceOrb + 2 gentle prompt cards */}
          <rect x="28" y="64" width="142" height="134" rx="14" fill="#F3E5CC" fillOpacity="0.5" stroke="#EAD2A8" strokeWidth="1.25" />
          <circle cx="99" cy="116" r="34" fill="#EAD2A8" fillOpacity="0.55" />
          <circle cx="99" cy="116" r="24" fill="#855221" fillOpacity="0.22" />
          <circle cx="99" cy="116" r="15" fill="#855221" />
          {/* Gentle audio wave bars */}
          <rect x="75" y="166" width="4" height="10" rx="2" fill="#EAD2A8" />
          <rect x="83" y="161" width="4" height="20" rx="2" fill="#855221" />
          <rect x="91" y="164" width="4" height="14" rx="2" fill="#855221" fillOpacity="0.65" />
          <rect x="99" y="159" width="4" height="24" rx="2" fill="#855221" />
          <rect x="107" y="164" width="4" height="14" rx="2" fill="#855221" fillOpacity="0.65" />
          <rect x="115" y="162" width="4" height="18" rx="2" fill="#855221" />
          <rect x="123" y="166" width="4" height="10" rx="2" fill="#EAD2A8" />

          {/* Two large simplified choice cards */}
          <rect x="184" y="68" width="188" height="58" rx="12" fill="#FFF9EF" stroke="#855221" strokeWidth="1.5" />
          <circle cx="210" cy="97" r="12" fill="#F3E5CC" />
          <path d="M206 97L209.5 100.5L215 94" stroke="#855221" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="232" y="88" width="108" height="7" rx="3.5" fill="#382C20" fillOpacity="0.85" />
          <rect x="232" y="100" width="80" height="5" rx="2.5" fill="#855221" fillOpacity="0.55" />

          <rect x="184" y="136" width="188" height="58" rx="12" fill="#FFF9EF" stroke="#DDCBB1" strokeWidth="1.5" />
          <circle cx="210" cy="165" r="12" fill="#E4EEE8" />
          <circle cx="210" cy="165" r="4" fill="#1F4E3D" />
          <rect x="232" y="156" width="96" height="7" rx="3.5" fill="#382C20" fillOpacity="0.75" />
          <rect x="232" y="168" width="112" height="5" rx="2.5" fill="#675747" fillOpacity="0.45" />
        </g>
      )}

      {mode === 'together' && (
        <g>
          {/* Shared side-by-side memory player stage */}
          <rect x="28" y="64" width="218" height="134" rx="12" fill="#F3E5CC" stroke="#855221" strokeOpacity="0.45" strokeWidth="1.5" />
          <rect x="38" y="74" width="198" height="88" rx="8" fill="#FFF9EF" stroke="#EAD2A8" />
          {/* Sunlit arch inside shared viewer */}
          <circle cx="198" cy="96" r="10" fill="#EAD2A8" />
          <path d="M38 148C78 134 114 136 154 146C184 152 212 146 236 138V162H38V148Z" fill="#EAD2A8" fillOpacity="0.65" />
          <path d="M112 146C112 128 123 116 137 116C151 116 162 128 162 146" stroke="#855221" strokeWidth="2.5" strokeLinecap="round" />

          {/* Simple pause / skip media controls */}
          <circle cx="137" cy="179" r="11" fill="#855221" />
          <rect x="133" y="174" width="2.8" height="10" rx="1" fill="#FFF9EF" />
          <rect x="138.2" y="174" width="2.8" height="10" rx="1" fill="#FFF9EF" />
          <path d="M108 179L116 174V184L108 179Z" fill="#855221" fillOpacity="0.6" />
          <path d="M166 179L158 174V184L166 179Z" fill="#855221" fillOpacity="0.6" />

          {/* Companion story & two-person presence card */}
          <rect x="256" y="64" width="116" height="134" rx="12" fill="#FFF9EF" stroke="#DDCBB1" strokeWidth="1.5" />
          <circle cx="282" cy="88" r="10" fill="#855221" />
          <circle cx="300" cy="88" r="10" fill="#1F4E3D" stroke="#FFF9EF" strokeWidth="2" />
          <rect x="270" y="110" width="84" height="6" rx="3" fill="#382C20" fillOpacity="0.8" />
          <rect x="270" y="124" width="88" height="4.5" rx="2.25" fill="#DDCBB1" />
          <rect x="270" y="135" width="76" height="4.5" rx="2.25" fill="#DDCBB1" />
          <rect x="270" y="146" width="82" height="4.5" rx="2.25" fill="#DDCBB1" />
          <rect x="270" y="166" width="88" height="20" rx="10" fill="#E4EEE8" />
          <rect x="286" y="174" width="56" height="4" rx="2" fill="#1F4E3D" fillOpacity="0.7" />
        </g>
      )}

      {mode === 'caregiver_operated' && (
        <g>
          {/* Single-focus calm display with zero navigation clutter */}
          <rect x="52" y="64" width="296" height="132" rx="16" fill="#FFF9EF" stroke="#1F4E3D" strokeOpacity="0.55" strokeWidth="1.75" />
          <rect x="72" y="80" width="108" height="98" rx="10" fill="#F3E5CC" stroke="#EAD2A8" />
          <circle cx="146" cy="104" r="11" fill="#EAD2A8" />
          <path d="M72 158C96 146 122 146 148 156C160 160 170 158 180 152V178H72V158Z" fill="#1F4E3D" fillOpacity="0.22" />
          <path d="M104 156C104 141 114 132 126 132C138 132 148 141 148 156" stroke="#855221" strokeWidth="2.4" strokeLinecap="round" />

          {/* Calm single-focus story lines */}
          <rect x="196" y="88" width="116" height="8" rx="4" fill="#382C20" fillOpacity="0.85" />
          <rect x="196" y="106" width="128" height="5" rx="2.5" fill="#675747" fillOpacity="0.5" />
          <rect x="196" y="118" width="114" height="5" rx="2.5" fill="#675747" fillOpacity="0.5" />
          <rect x="196" y="130" width="96" height="5" rx="2.5" fill="#675747" fillOpacity="0.5" />

          {/* Caregiver-selected lock indicator */}
          <rect x="196" y="150" width="118" height="24" rx="12" fill="#E4EEE8" />
          <circle cx="212" cy="162" r="6" fill="#1F4E3D" />
          <path d="M209.5 162L211.2 163.7L214.5 160.3" stroke="#FFF9EF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="224" y="160" width="76" height="4" rx="2" fill="#1F4E3D" fillOpacity="0.75" />
        </g>
      )}

      {/* Persistent bottom safety bar (Home, Take a Break, I Need Help) */}
      <rect x="26" y="210" width="348" height="26" rx="9" fill="#F3E5CC" fillOpacity="0.85" />
      <rect x="34" y="215" width="76" height="16" rx="8" fill="#FFF9EF" stroke="#DDCBB1" />
      <rect x="48" y="221" width="48" height="4" rx="2" fill="#382C20" fillOpacity="0.7" />

      <rect x="162" y="215" width="96" height="16" rx="8" fill="#FFF9EF" stroke="#1F4E3D" strokeOpacity="0.4" />
      <rect x="176" y="221" width="68" height="4" rx="2" fill="#1F4E3D" fillOpacity="0.75" />

      <rect x="268" y="215" width="98" height="16" rx="8" fill="#855221" />
      <rect x="284" y="221" width="66" height="4" rx="2" fill="#FFF9EF" />
    </svg>
  );
}
