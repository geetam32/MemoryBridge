import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import type { AsyncStatus } from '../../types';
import { Button } from './Button';
import { Card } from './Card';
import { Skeleton } from './Skeleton';

interface AsyncStateControlsProps {
  status: AsyncStatus;
  onSimulate: (status: AsyncStatus) => void;
  errorMessage?: string | null;
  successBanner?: string;
}

/**
 * Compact state-preview bar so reviewers can test loading, empty, error, and success states
 * on every async screen before backend APIs are wired.
 */
export function AsyncStateBar({ status, onSimulate }: AsyncStateControlsProps) {
  return (
    <div
      aria-label="Preview async states"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 12px',
        borderRadius: 'var(--radius-md)',
        background: 'var(--color-light-grey)',
        fontSize: '0.82rem',
      }}
    >
      <span style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>View state:</span>
      {(['success', 'loading', 'empty', 'error'] as AsyncStatus[]).map((stateOption) => (
        <Button
          key={stateOption}
          size="sm"
          variant={status === stateOption ? 'primary' : 'secondary'}
          onClick={() => onSimulate(stateOption)}
          style={{ padding: '4px 10px', fontSize: '0.78rem' }}
        >
          {stateOption}
        </Button>
      ))}
    </div>
  );
}

export function AsyncLoadingBlock({ label }: { label?: string } = {}) {
  return (
    <Card aria-busy="true" aria-label={label || 'Loading content'}>
      <div style={{ display: 'grid', gap: '14px' }}>
        {label && <span style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>{label}</span>}
        <Skeleton height="24px" width="42%" />
        <Skeleton height="16px" width="78%" />
        <Skeleton height="140px" borderRadius="var(--radius-md)" />
      </div>
    </Card>
  );
}

export function AsyncErrorBlock({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card
      role="alert"
      style={{
        background: 'var(--color-danger-bg)',
        borderColor: 'var(--color-danger-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--color-danger)' }}>
        <AlertCircle size={22} />
        <div>
          <strong style={{ display: 'block' }}>Something went wrong</strong>
          <span>{message}</span>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw size={16} />
          Retry
        </Button>
      )}
    </Card>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <div
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '12px 16px',
        borderRadius: 'var(--radius-md)',
        background: 'var(--color-mint)',
        color: 'var(--color-success-text)',
        fontWeight: 600,
      }}
    >
      <CheckCircle2 size={18} />
      <span>{message}</span>
    </div>
  );
}
