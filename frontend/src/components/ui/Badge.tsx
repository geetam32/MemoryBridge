import type { ReactNode } from 'react';

type BadgeTone = 'lavender' | 'cyan' | 'mint' | 'peach' | 'grey';
type BadgeVariant = 'approved' | 'pending' | 'rejected';

interface BadgeProps {
  tone?: BadgeTone;
  variant?: BadgeVariant;
  children: ReactNode;
}

const badgeTones: Record<BadgeTone, React.CSSProperties> = {
  lavender: { background: 'var(--color-soft-lavender)', color: 'var(--color-text-primary)' },
  cyan: { background: 'var(--color-pastel-cyan)', color: 'var(--color-info-text)' },
  mint: { background: 'var(--color-mint)', color: 'var(--color-success-text)' },
  peach: { background: 'var(--color-light-peach)', color: 'var(--color-warning-text)' },
  grey: { background: 'var(--color-light-grey)', color: 'var(--color-text-primary)' },
};

const variantMap: Record<BadgeVariant, BadgeTone> = {
  approved: 'mint',
  pending: 'peach',
  rejected: 'grey',
};

export function Badge({ tone, variant, children }: BadgeProps) {
  const resolvedTone: BadgeTone = tone ?? (variant ? variantMap[variant] : 'grey');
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
        ...badgeTones[resolvedTone],
      }}
    >
      {children}
    </span>
  );
}
