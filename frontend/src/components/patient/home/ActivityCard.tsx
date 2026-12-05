import type { ReactNode } from 'react';

interface ActivityCardProps {
  title: string;
  description: string;
  ctaLabel: string;
  icon: ReactNode;
  tone?: 'surface' | 'secondary' | 'warm';
  disabled?: boolean;
  onActivate: () => void;
}

export function ActivityCard({
  title,
  description,
  ctaLabel,
  icon,
  tone = 'surface',
  disabled = false,
  onActivate,
}: ActivityCardProps) {
  const bg =
    tone === 'secondary'
      ? 'var(--memora-secondary)'
      : tone === 'warm'
        ? 'var(--memora-warm-accent)'
        : 'var(--memora-surface)';

  return (
    <button
      type="button"
      onClick={onActivate}
      disabled={disabled}
      className="memora-card"
      style={{
        background: bg,
        textAlign: 'center',
        display: 'grid',
        gap: '16px',
        justifyItems: 'center',
        alignContent: 'space-between',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.65 : 1,
        width: '100%',
        transition: 'transform 140ms ease, box-shadow 140ms ease',
      }}
    >
      <div
        style={{
          width: '72px',
          height: '72px',
          borderRadius: '20px',
          background: tone === 'surface' ? 'var(--memora-secondary)' : 'var(--memora-surface)',
          color: 'var(--memora-primary)',
          display: 'grid',
          placeItems: 'center',
          border: '1px solid var(--memora-border)',
        }}
        aria-hidden="true"
      >
        {icon}
      </div>

      <div style={{ display: 'grid', gap: '8px' }}>
        <h2 className="memora-h2">{title}</h2>
        <p className="memora-secondary-text" style={{ margin: 0 }}>
          {description}
        </p>
      </div>

      <span
        className="memora-btn memora-btn-primary"
        style={{ width: '100%', pointerEvents: 'none' }}
      >
        {ctaLabel}
      </span>
    </button>
  );
}
