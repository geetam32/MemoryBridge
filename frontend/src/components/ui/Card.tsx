import type { HTMLAttributes, ReactNode } from 'react';

type CardTone = 'white' | 'lavender' | 'cyan' | 'mint' | 'peach' | 'grey';

interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: CardTone;
  tint?: CardTone | 'pastel-cyan';
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  padding?: 'md' | 'lg';
  children: ReactNode;
}

const toneMap: Record<CardTone, string> = {
  white: 'var(--color-surface)',
  lavender: 'linear-gradient(135deg, var(--color-surface) 0%, var(--color-soft-lavender) 100%)',
  cyan: 'linear-gradient(135deg, var(--color-surface) 0%, var(--color-pastel-cyan) 100%)',
  mint: 'linear-gradient(135deg, var(--color-surface) 0%, var(--color-mint) 100%)',
  peach: 'linear-gradient(135deg, var(--color-surface) 0%, var(--color-light-peach) 100%)',
  grey: 'var(--color-light-grey)',
};

export function Card({
  tone,
  tint,
  title,
  subtitle,
  actions,
  padding = 'md',
  style,
  children,
  className = '',
  ...props
}: CardProps) {
  const resolvedTone: CardTone =
    tone ?? (tint === 'pastel-cyan' ? 'cyan' : tint) ?? 'white';

  return (
    <div
      className={`animate-fade-in ${className}`}
      style={{
        background: toneMap[resolvedTone],
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--color-border)',
        boxShadow: 'var(--shadow-md)',
        padding: padding === 'lg' ? 'var(--space-8)' : 'var(--space-6)',
        ...style,
      }}
      {...props}
    >
      {(title || subtitle || actions) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: 'var(--space-4)',
          }}
        >
          <div>
            {title && <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{title}</h2>}
            {subtitle && (
              <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div>{actions}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
