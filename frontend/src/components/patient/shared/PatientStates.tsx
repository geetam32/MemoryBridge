import { AlertCircle, Home, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { AccessibleButton } from '../accessibility/AccessibleButton';
import { usePatientContext } from '../PatientContext';

export function PatientLoadingState({ message }: { message?: string }) {
  const { t } = usePatientContext();
  return (
    <div
      role="status"
      aria-live="polite"
      className="memora-card"
      style={{
        textAlign: 'center',
        padding: '48px 24px',
        display: 'grid',
        gap: '16px',
        justifyItems: 'center',
      }}
    >
      <Loader2
        size={40}
        style={{ color: 'var(--memora-primary)', animation: 'spin 1.4s linear infinite' }}
        aria-hidden="true"
      />
      <p className="memora-body" style={{ margin: 0, fontWeight: 600 }}>
        {message || t.loadingMemories}
      </p>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export function PatientEmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      className="memora-card memora-card-warm"
      style={{
        textAlign: 'center',
        padding: '44px 28px',
        display: 'grid',
        gap: '14px',
        justifyItems: 'center',
      }}
    >
      {icon && (
        <div style={{ color: 'var(--memora-primary)' }} aria-hidden="true">
          {icon}
        </div>
      )}
      <h2 className="memora-h2">{title}</h2>
      {description && (
        <p className="memora-secondary-text" style={{ margin: 0, maxWidth: '520px' }}>
          {description}
        </p>
      )}
      {action && <div style={{ marginTop: '8px' }}>{action}</div>}
    </div>
  );
}

export function PatientErrorState({
  title,
  description,
  onRetry,
  onHome,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  onHome?: () => void;
}) {
  const { t } = usePatientContext();
  return (
    <div
      role="alert"
      className="memora-card"
      style={{
        textAlign: 'center',
        padding: '40px 24px',
        display: 'grid',
        gap: '16px',
        justifyItems: 'center',
        borderColor: '#E3B5B0',
        background: 'var(--memora-danger-surface)',
      }}
    >
      <AlertCircle size={40} style={{ color: 'var(--memora-danger)' }} aria-hidden="true" />
      <h2 className="memora-h2" style={{ color: 'var(--memora-danger)' }}>
        {title || t.connectionErrorTitle}
      </h2>
      <p className="memora-body" style={{ margin: 0, maxWidth: '520px' }}>
        {description || t.connectionErrorDesc}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center', marginTop: '6px' }}>
        {onRetry && (
          <AccessibleButton variant="primary" onClick={onRetry}>
            <RefreshCw size={20} aria-hidden="true" />
            {t.tryAgain}
          </AccessibleButton>
        )}
        {onHome && (
          <AccessibleButton variant="surface" onClick={onHome}>
            <Home size={20} aria-hidden="true" />
            {t.returnHome}
          </AccessibleButton>
        )}
      </div>
    </div>
  );
}
