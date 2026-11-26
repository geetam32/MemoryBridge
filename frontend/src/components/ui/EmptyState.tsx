import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from './Card';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <Card
      tone="white"
      style={{
        textAlign: 'center',
        padding: 'var(--space-10) var(--space-6)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--space-3)',
      }}
    >
      <div
        style={{
          width: '56px',
          height: '56px',
          borderRadius: 'var(--radius-pill)',
          background: 'var(--color-soft-lavender)',
          color: 'var(--color-accent)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {icon ?? <Inbox size={24} aria-hidden="true" />}
      </div>
      <h3 style={{ margin: 0, fontSize: '1.125rem' }}>{title}</h3>
      <p style={{ margin: 0, color: 'var(--color-text-secondary)', maxWidth: '420px' }}>
        {description}
      </p>
      {action ? <div style={{ marginTop: 'var(--space-2)' }}>{action}</div> : null}
    </Card>
  );
}
