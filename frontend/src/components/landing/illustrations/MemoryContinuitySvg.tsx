export interface MemoryContinuitySvgProps {
  activeStage?: number;
  className?: string;
}

interface StageSpec {
  step: string;
  labelTop: string;
  labelBottom: string;
  x: number;
}

const STAGES: StageSpec[] = [
  { step: '01', labelTop: 'Caregiver', labelBottom: 'Capture', x: 24 },
  { step: '02', labelTop: 'AI', labelBottom: 'Suggestion', x: 196 },
  { step: '03', labelTop: 'Caregiver', labelBottom: 'Review', x: 368 },
  { step: '04', labelTop: 'Approved', labelBottom: 'Memory', x: 540 },
  { step: '05', labelTop: 'Patient', labelBottom: 'Presentation', x: 712 },
];

function StageIcon({ index, active }: { index: number; active: boolean }) {
  const stroke = active ? '#FFF9EF' : index === 3 ? '#1F4E3D' : '#855221';

  switch (index) {
    case 0:
      return (
        <g>
          <rect x="-13" y="-10" width="26" height="20" rx="4" stroke={stroke} strokeWidth="2" />
          <circle cx="0" cy="0" r="5" stroke={stroke} strokeWidth="2" />
          <path d="M-6 -10L-4 -13H4L6 -10" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 1:
      return (
        <g>
          <path
            d="M0 -13L2.8 -4.2L11.5 -1.5L2.8 1.2L0 10L-2.8 1.2L-11.5 -1.5L-2.8 -4.2L0 -13Z"
            stroke={stroke}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="10" cy="9" r="2.2" fill={stroke} />
        </g>
      );
    case 2:
      return (
        <g>
          <rect x="-11" y="-13" width="22" height="26" rx="4" stroke={stroke} strokeWidth="2" />
          <line x1="-6" y1="-5" x2="6" y2="-5" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <line x1="-6" y1="1" x2="6" y2="1" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <path d="M-5 7L-1 10L6 4" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case 3:
      return (
        <g>
          <path
            d="M0 -13L11 -8.5V0.5C11 7.2 6.2 12 0 14C-6.2 12 -11 7.2 -11 0.5V-8.5L0 -13Z"
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M-4.5 0.5L-1.2 3.8L5 -2.5"
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    default:
      return (
        <g>
          <path
            d="M-12 7C-12 -1.5 -6.6 -7 0 -7C6.6 -7 12 -1.5 12 7"
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="0" cy="7" r="3.5" fill={stroke} />
          <line x1="-13" y1="12" x2="13" y2="12" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
  }
}

export function MemoryContinuitySvg({ activeStage = 0, className }: MemoryContinuitySvgProps) {
  const clampedActive = Math.max(0, Math.min(4, Math.floor(activeStage)));

  return (
    <svg
      width={880}
      height={240}
      viewBox="0 0 880 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Warm archival backdrop */}
      <rect x="4" y="8" width="872" height="224" rx="20" fill="#FFF9EF" stroke="#EAD2A8" strokeWidth="1.5" />

      {/* Horizontal bridge track */}
      <line x1="96" y1="112" x2="784" y2="112" stroke="#EAD2A8" strokeWidth="3" strokeLinecap="round" />
      {clampedActive > 0 && (
        <line
          x1="96"
          y1="112"
          x2={STAGES[clampedActive].x + 72}
          y2="112"
          stroke={clampedActive >= 3 ? '#1F4E3D' : '#855221'}
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}

      {/* Stage cards */}
      {STAGES.map((stage, idx) => {
        const isActive = idx === clampedActive;
        const isCompleted = idx < clampedActive;
        const isApprovalStage = idx === 3;
        const accentColor = isApprovalStage ? '#1F4E3D' : '#855221';
        const cx = stage.x + 72;

        return (
          <g key={stage.step}>
            {/* Connector directional arrow between stages */}
            {idx < STAGES.length - 1 && (
              <path
                d={`M${stage.x + 152} 107L${stage.x + 160} 112L${stage.x + 152} 117`}
                stroke={idx < clampedActive ? accentColor : '#855221'}
                strokeOpacity={idx < clampedActive ? 0.9 : 0.45}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Soft active halo */}
            {isActive && (
              <rect
                x={stage.x - 4}
                y="32"
                width="152"
                height="168"
                rx="18"
                fill={isApprovalStage ? '#1F4E3D' : '#F3E5CC'}
                fillOpacity={isApprovalStage ? 0.08 : 0.75}
              />
            )}

            {/* Stage card */}
            <rect
              x={stage.x}
              y="36"
              width="144"
              height="160"
              rx="14"
              fill={isActive ? '#FFF9EF' : isCompleted ? '#F3E5CC' : '#FFF9EF'}
              stroke={isActive ? accentColor : isCompleted ? '#855221' : '#DDCBB1'}
              strokeOpacity={isActive ? 1 : isCompleted ? 0.45 : 1}
              strokeWidth={isActive ? 2.25 : 1.25}
            />

            {/* Step pill */}
            <rect
              x={cx - 20}
              y="48"
              width="40"
              height="20"
              rx="10"
              fill={isActive ? accentColor : '#F3E5CC'}
            />
            <text
              x={cx}
              y="62"
              textAnchor="middle"
              fill={isActive ? '#FFF9EF' : '#675747'}
              fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
              fontSize="11"
              fontWeight="700"
            >
              {stage.step}
            </text>

            {/* Icon badge */}
            <circle
              cx={cx}
              cy="108"
              r="24"
              fill={isActive ? accentColor : isApprovalStage ? '#E4EEE8' : '#F3E5CC'}
            />
            <g transform={`translate(${cx}, 108)`}>
              <StageIcon index={idx} active={isActive} />
            </g>

            {/* Two-line stage label */}
            <text
              x={cx}
              y="156"
              textAnchor="middle"
              fill="#382C20"
              fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
              fontSize="13"
              fontWeight={isActive ? '700' : '600'}
            >
              {stage.labelTop}
            </text>
            <text
              x={cx}
              y="174"
              textAnchor="middle"
              fill={isActive ? accentColor : '#675747'}
              fontFamily="var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)"
              fontSize="12.5"
              fontWeight={isActive ? '600' : '500'}
            >
              {stage.labelBottom}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
