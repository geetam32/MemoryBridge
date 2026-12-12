import type { CSSProperties } from 'react';

export type MemoraLogoVariant = 'light' | 'dark' | 'icon-only';
export type MemoraLogoSize = 'sm' | 'md' | 'lg';

export interface MemoraLogoProps {
  variant?: MemoraLogoVariant;
  size?: MemoraLogoSize;
  showTagline?: boolean;
  tagline?: string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

const SIZE_MAP: Record<
  MemoraLogoSize,
  { mark: number; wordmark: string; tagline: string; gap: string }
> = {
  sm: { mark: 30, wordmark: '1.05rem', tagline: '0.72rem', gap: '8px' },
  md: { mark: 38, wordmark: '1.28rem', tagline: '0.78rem', gap: '10px' },
  lg: { mark: 48, wordmark: '1.6rem', tagline: '0.88rem', gap: '12px' },
};

export function MemoraLogo({
  variant = 'light',
  size = 'md',
  showTagline = false,
  tagline = 'Every Memory Matters',
  className,
  style,
  title = 'Memora',
}: MemoraLogoProps) {
  const dims = SIZE_MAP[size];
  const isDarkSurface = variant === 'dark';
  const wordmarkColor = isDarkSurface ? '#FFF9EF' : 'var(--color-text-primary, #382C20)';
  const taglineColor = isDarkSurface
    ? 'rgba(255, 249, 239, 0.78)'
    : 'var(--color-text-secondary, #675747)';

  const markSvg = (
    <svg
      width={dims.mark}
      height={dims.mark}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden={variant === 'icon-only' ? undefined : true}
      role={variant === 'icon-only' ? 'img' : undefined}
      aria-label={variant === 'icon-only' ? title : undefined}
      style={{ flexShrink: 0, display: 'block' }}
    >
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#855221" />
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="15"
        stroke="#EAD2A8"
        strokeOpacity={isDarkSurface ? 0.45 : 0.3}
        strokeWidth="1.5"
      />
      <path
        d="M15 41C15 28.5 22.8 20 32 20C41.2 20 49 28.5 49 41"
        stroke="#FFF9EF"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M22 44C22 35.5 26.5 30 32 30C37.5 30 42 35.5 42 44"
        stroke="#EAD2A8"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="43" r="4.5" fill="#FFF9EF" />
      <path
        d="M16 49H48"
        stroke="#EAD2A8"
        strokeOpacity="0.7"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );

  if (variant === 'icon-only') {
    return (
      <span
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...style,
        }}
      >
        {markSvg}
      </span>
    );
  }

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: dims.gap,
        lineHeight: 1.1,
        ...style,
      }}
    >
      {markSvg}
      <span style={{ display: 'inline-flex', flexDirection: 'column', gap: '2px' }}>
        <span
          style={{
            fontFamily: "var(--font-display, 'Fraunces', Georgia, serif)",
            fontSize: dims.wordmark,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: wordmarkColor,
          }}
        >
          {title}
        </span>
        {showTagline && (
          <span
            style={{
              fontFamily: "var(--font-sans, 'Plus Jakarta Sans', 'Noto Sans', sans-serif)",
              fontSize: dims.tagline,
              fontWeight: 500,
              color: taglineColor,
            }}
          >
            {tagline}
          </span>
        )}
      </span>
    </span>
  );
}
