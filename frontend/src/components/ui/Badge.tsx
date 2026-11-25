import type { ReactNode } from 'react';

interface BadgeProps {
  tone?: 'lavender' | 'cyan' | 'mint' | 'peach' | 'grey';
  children: ReactNode;
}

const badgeTones: Record<NonNullable<BadgeProps['tone']>, React.CSSProperties> = {
  lavender: { background: 'var(--color-soft-lavender)', color: '#322673' },
  cyan: { background: 'var(--color-pastel-cyan)', color: 'var(--color-info-text)' },
  mint: { background: 'var(--color-mint)', color: 'var(--color-success-text)' },
  peach: { background: 'var(--color-light-peach)', color: 'var(--color-warning-text)' },
  grey: { background: 'var(--color-light-grey)', color: 'var(--color-text-primary)' },
};

export function Badge({ tone = 'grey', children }: BadgeProps) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 12px',
        borderRadius: 'var(--radius-pill)',
        fontSize: '0.8rem',
        fontWeight: 600,
        lineHeight: 1.4,
        ...badgeTones[tone],
      }}
    >
      {children}
    </span>
  );
}
