import { ArrowRight, Bell, CalendarClock, CheckCircle2, Film, Images, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AsyncErrorBlock, AsyncLoadingBlock } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useInsightsQuery,
  useMarkNotificationReadMutation,
  useMemoriesQuery,
  useNotificationsQuery,
  useRecommendationsQuery,
  useSessionsQuery,
  useVideoJobsQuery,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

export function DashboardPage() {
  const { activePatientId, activePatient, status } = useActivePatient();
  const memoriesQuery = useMemoriesQuery(activePatientId);
  const sessionsQuery = useSessionsQuery(activePatientId);
  const videosQuery = useVideoJobsQuery(activePatientId);
  const insightsQuery = useInsightsQuery(activePatientId);
  const recsQuery = useRecommendationsQuery(activePatientId);
  const notificationsQuery = useNotificationsQuery(Boolean(activePatientId));
  const markRead = useMarkNotificationReadMutation();

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading caregiver dashboard..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient profile selected"
        description="Create a patient profile first so you can manage memories, guided sessions, and memory videos."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Create Patient Profile</Button>
          </Link>
        }
      />
    );
  }

  const memories = memoriesQuery.data ?? [];
  const pendingMemories = memories.filter((m) => m.approval_status === 'pending_review');
  const approvedMemories = memories.filter((m) => m.approval_status === 'approved');
  const sessions = sessionsQuery.data ?? [];
  const videos = videosQuery.data ?? [];
  const recommendations = (recsQuery.data ?? []).filter((r) => r.status === 'pending');
  const notifications = (notificationsQuery.data ?? []).filter((n) => !n.is_read);
  const anyError = memoriesQuery.error || sessionsQuery.error || videosQuery.error || insightsQuery.error;

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-4)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>Caregiver Dashboard</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)' }}>
            Overview for <strong>{activePatient.display_name}</strong> ({activePatient.preferred_language.toUpperCase()})
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Link to="/caregiver/memories">
            <Button variant="primary">Upload Memory</Button>
          </Link>
          <Link to="/caregiver/sessions">
            <Button variant="soft">Start Patient Session</Button>
          </Link>
        </div>
      </div>

      {anyError && (
        <AsyncErrorBlock
          message={(anyError as Error).message || 'Some dashboard records could not be loaded.'}
          onRetry={() => {
            memoriesQuery.refetch();
            sessionsQuery.refetch();
            videosQuery.refetch();
          }}
        />
      )}

      {/* Summary Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
        <Card tint="lavender">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>Approved Memories</span>
            <Images size={18} aria-hidden="true" />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: '8px' }}>{approvedMemories.length}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>{memories.length} total in library</div>
        </Card>

        <Card tint="peach">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>Pending Reviews</span>
            <CheckCircle2 size={18} aria-hidden="true" />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: '8px' }}>{pendingMemories.length}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>Awaiting caregiver approval</div>
        </Card>

        <Card tint="cyan">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>Guided Sessions</span>
            <CalendarClock size={18} aria-hidden="true" />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: '8px' }}>{sessions.length}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            {insightsQuery.data?.metrics.memories_viewed_count ?? 0} memories viewed
          </div>
        </Card>

        <Card tint="mint">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>Memory Videos</span>
            <Film size={18} aria-hidden="true" />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: '8px' }}>{videos.length}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            {videos.filter((v) => v.approval_status === 'approved').length} approved for patient
          </div>
        </Card>
      </div>

      {/* Notifications & Pending Reviews */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-5)' }}>
        <Card title="Pending Memory Reviews" subtitle="Memories and AI suggestions waiting for caregiver verification">
          {pendingMemories.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>All uploaded memories have been reviewed.</p>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {pendingMemories.slice(0, 5).map((mem) => (
                <div
                  key={mem.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--color-surface-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{mem.title}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>{mem.category}</div>
                  </div>
                  <Link to={`/caregiver/memories/${mem.id}`}>
                    <Button variant="soft" size="sm">
                      Review <ArrowRight size={14} aria-hidden="true" />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="In-App Notifications & Alerts" subtitle="Updates on reviews, video jobs, and reminders">
          {notifications.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No unread notifications.</p>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {notifications.slice(0, 5).map((n) => (
                <div
                  key={n.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--color-pastel-cyan)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Bell size={14} aria-hidden="true" /> {n.title}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>{n.message}</div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => markRead.mutate(n.id)}>
                    Dismiss
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Sessions, Videos & Recommendations */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 'var(--space-5)' }}>
        <Card title="Recent Reminiscence Sessions" subtitle="Latest guided sessions">
          {sessions.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No sessions recorded yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {sessions.slice(0, 4).map((s) => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--color-light-grey)' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{s.title}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                      {new Date(s.started_at).toLocaleDateString()} • {s.language.toUpperCase()}
                    </div>
                  </div>
                  <Badge variant={s.status === 'completed' ? 'approved' : 'pending'}>{s.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Recent Video Jobs" subtitle="AI-generated memory video recreations">
          {videos.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No video jobs created yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {videos.slice(0, 4).map((v) => (
                <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--color-light-grey)' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{v.title}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>Progress: {v.progress}%</div>
                  </div>
                  <Badge variant={v.status === 'ready' ? 'approved' : v.status === 'failed' ? 'rejected' : 'pending'}>{v.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Activity Recommendations" subtitle="Optional suggestions from session history">
          {recommendations.length === 0 ? (
            <div style={{ display: 'grid', gap: '10px' }}>
              <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No pending suggestions right now.</p>
              <Link to="/caregiver/insights">
                <Button variant="soft" size="sm">
                  <Sparkles size={14} aria-hidden="true" /> View Insights & Recommendations
                </Button>
              </Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {recommendations.slice(0, 3).map((r) => (
                <div key={r.id} style={{ padding: '10px', borderRadius: 'var(--radius-md)', background: 'var(--color-soft-lavender)' }}>
                  <div style={{ fontWeight: 600 }}>{r.title}</div>
                  <div style={{ fontSize: '0.85rem', marginTop: '4px' }}>{r.recommendation_text}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
