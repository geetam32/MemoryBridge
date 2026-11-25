import { ArrowRight, CalendarClock, CheckSquare, Film, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../../../app/providers';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  AsyncStateBar,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SAMPLE_SESSIONS, SAMPLE_VIDEO_JOBS } from '../../../data/sampleData';
import { useAsyncState } from '../../../hooks/useAsyncDemo';

export function DashboardPage() {
  const { t, selectedPatient, memories } = useAppContext();
  const { status, errorMessage, simulateLoad } = useAsyncState('success');

  const pendingMemories = memories.filter(
    (m) => m.patientId === selectedPatient.id && m.approvalStatus === 'pending_review',
  );
  const recentSessions = SAMPLE_SESSIONS.filter((s) => s.patientId === selectedPatient.id);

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
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>
            {selectedPatient.displayName}&apos;s Overview
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-secondary)' }}>
            Caregiver summary for pending reviews, recent sessions, and memory video jobs.
          </p>
        </div>
        <AsyncStateBar status={status} onSimulate={simulateLoad} />
      </div>

      {status === 'loading' ? <AsyncLoadingBlock /> : null}
      {status === 'error' ? (
        <AsyncErrorBlock
          message={errorMessage || 'Could not load dashboard summary.'}
          onRetry={() => simulateLoad('success')}
        />
      ) : null}
      {status === 'empty' ? (
        <EmptyState
          icon={<Sparkles size={24} />}
          title="No caregiver tasks yet"
          description="Upload a family photo or story to start organising approved memories."
          action={
            <Link to="/caregiver/memories">
              <Button>Go to Memory Library</Button>
            </Link>
          }
        />
      ) : null}

      {status === 'success' ? (
        <div className="card-grid grid-3">
          {/* Pending Reviews Card */}
          <Card tone="peach">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Badge tone="peach">{t.aiUnverifiedBadge}</Badge>
              <CheckSquare size={20} color="var(--color-warning-text)" aria-hidden="true" />
            </div>
            <h2 style={{ fontSize: '1.25rem', margin: '14px 0 6px' }}>{t.pendingReviews}</h2>
            <p style={{ margin: '0 0 16px', color: 'var(--color-text-secondary)' }}>
              <strong>{pendingMemories.length}</strong> uploaded items have AI-suggested titles and
              captions waiting for your approval.
            </p>
            {pendingMemories[0] ? (
              <Link to={`/caregiver/memories/${pendingMemories[0].id}`}>
                <Button variant="primary" size="sm">
                  Review next item
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <Badge tone="mint">All items reviewed</Badge>
            )}
          </Card>

          {/* Recent Sessions Card */}
          <Card tone="cyan">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Badge tone="cyan">Activity Log</Badge>
              <CalendarClock size={20} color="var(--color-info-text)" aria-hidden="true" />
            </div>
            <h2 style={{ fontSize: '1.25rem', margin: '14px 0 6px' }}>{t.recentSessions}</h2>
            <ul style={{ margin: '0 0 16px', paddingLeft: '18px', color: 'var(--color-text-secondary)' }}>
              {recentSessions.slice(0, 2).map((session) => (
                <li key={session.id} style={{ marginBottom: '6px' }}>
                  {session.date} — {session.durationMinutes} min ({session.language})
                </li>
              ))}
            </ul>
            <Link to="/caregiver/sessions">
              <Button variant="secondary" size="sm">
                View all sessions
              </Button>
            </Link>
          </Card>

          {/* Video Job Status Card */}
          <Card tone="lavender">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Badge tone="lavender">AI Recreation</Badge>
              <Film size={20} color="var(--color-accent)" aria-hidden="true" />
            </div>
            <h2 style={{ fontSize: '1.25rem', margin: '14px 0 6px' }}>{t.videoJobStatus}</h2>
            <div style={{ display: 'grid', gap: '10px', marginBottom: '16px' }}>
              {SAMPLE_VIDEO_JOBS.map((job) => (
                <div
                  key={job.id}
                  style={{
                    background: 'rgba(255,255,255,0.75)',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.9rem',
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{job.title}</div>
                  <div style={{ color: 'var(--color-text-secondary)' }}>
                    Status: {job.status} ({job.progress}%)
                  </div>
                </div>
              ))}
            </div>
            <Link to="/caregiver/videos">
              <Button variant="secondary" size="sm">
                Manage videos
              </Button>
            </Link>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
