import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface AccessibleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'warm' | 'surface' | 'danger';
  compact?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}

const variantClassMap: Record<NonNullable<AccessibleButtonProps['variant']>, string> = {
  primary: 'memora-btn-primary',
  secondary: 'memora-btn-secondary',
  warm: 'memora-btn-warm',
  surface: 'memora-btn-surface',
  danger: 'memora-btn-danger',
};

export function AccessibleButton({
  variant = 'primary',
  compact = false,
  fullWidth = false,
  className = '',
  style,
  type = 'button',
  children,
  ...props
}: AccessibleButtonProps) {
  return (
    <button
      type={type}
      className={`memora-btn ${variantClassMap[variant]} ${compact ? 'memora-btn-compact' : ''} ${className}`.trim()}
      style={{
        width: fullWidth ? '100%' : undefined,
        ...style,
      }}
      {...props}
    >
      {children}
    </button>
  );
}
