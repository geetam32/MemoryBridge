import type { HTMLAttributes, ReactNode } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: 'white' | 'lavender' | 'cyan' | 'mint' | 'peach' | 'grey';
  padding?: 'md' | 'lg';
  children: ReactNode;
}

const toneMap: Record<NonNullable<CardProps['tone']>, string> = {
  white: 'var(--color-white)',
  lavender: 'linear-gradient(135deg, #f4efff 0%, #e9e0ff 100%)',
  cyan: 'linear-gradient(135deg, #eefafc 0%, #ddf4f8 100%)',
  mint: 'linear-gradient(135deg, #eef9f1 0%, #ddf1e2 100%)',
  peach: 'linear-gradient(135deg, #fff4eb 0%, #fce9d9 100%)',
  grey: 'var(--color-light-grey)',
};

export function Card({
  tone = 'white',
  padding = 'md',
  style,
  children,
  className = '',
  ...props
}: CardProps) {
  return (
    <div
      className={`animate-fade-in ${className}`}
      style={{
        background: toneMap[tone],
        borderRadius: 'var(--radius-lg)',
        border: '1px solid rgba(213, 216, 226, 0.7)',
        boxShadow: 'var(--shadow-md)',
        padding: padding === 'lg' ? 'var(--space-8)' : 'var(--space-6)',
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
}
