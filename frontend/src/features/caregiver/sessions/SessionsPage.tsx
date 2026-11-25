import { CalendarClock } from 'lucide-react';
import { useAppContext } from '../../../app/providers';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  AsyncStateBar,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SAMPLE_SESSIONS } from '../../../data/sampleData';
import { useAsyncState } from '../../../hooks/useAsyncDemo';

export function SessionsPage() {
  const { t, selectedPatient } = useAppContext();
  const { status, errorMessage, simulateLoad } = useAsyncState('success');
  const sessions = SAMPLE_SESSIONS.filter((s) => s.patientId === selectedPatient.id);

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>{t.navSessions}</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-secondary)' }}>
            Factual session log and caregiver-entered observations for {selectedPatient.displayName}.
          </p>
        </div>
        <AsyncStateBar status={status} onSimulate={simulateLoad} />
      </div>

      {status === 'loading' ? <AsyncLoadingBlock /> : null}
      {status === 'error' ? (
        <AsyncErrorBlock
          message={errorMessage || 'Could not load sessions.'}
          onRetry={() => simulateLoad('success')}
        />
      ) : null}
      {status === 'empty' || (status === 'success' && sessions.length === 0) ? (
        <EmptyState
          icon={<CalendarClock size={24} />}
          title="No sessions recorded yet"
          description="Completed reminiscence sessions and caregiver notes will appear here."
        />
      ) : null}

      {status === 'success' && sessions.length > 0 ? (
        <div style={{ display: 'grid', gap: 'var(--space-4)' }}>
          {sessions.map((session) => (
            <Card key={session.id}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: '12px',
                  marginBottom: '8px',
                }}
              >
                <strong>{session.date}</strong>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <Badge tone="cyan">{session.durationMinutes} min</Badge>
                  <Badge tone="lavender">{session.language}</Badge>
                  <Badge tone="mint">{session.memoriesViewed} memories viewed</Badge>
                </div>
              </div>
              <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
                <strong>Caregiver observation:</strong> {session.caregiverObservation}
              </p>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}
