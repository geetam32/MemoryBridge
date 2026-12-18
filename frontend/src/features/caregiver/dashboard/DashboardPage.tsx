import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Film,
  Images,
  Moon,
  Play,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { apiRequest } from '../../../lib/api/client';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useCreateSessionMutation,
  useHelpRequestsQuery,
  useInsightsQuery,
  useMarkNotificationReadMutation,
  useMemoriesQuery,
  useNotificationsQuery,
  useRecommendationsQuery,
  useSessionsQuery,
  useVideoJobsQuery,
} from '../../../lib/api/hooks';
import { useAuth } from '../../auth/useAuth';
import { useActivePatient } from '../patient-profile/useActivePatient';

function sanitizeCaregiverLink(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/caregiver/')) return null;
  return path;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { activePatient, activePatientId, status, patientsError, refetchPatients } = useActivePatient();
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approvedBanner, setApprovedBanner] = useState<string | null>(null);
  const memoriesQuery = useMemoriesQuery(activePatientId);
  const sessionsQuery = useSessionsQuery(activePatientId);
  const videosQuery = useVideoJobsQuery(activePatientId);
  const insightsQuery = useInsightsQuery(activePatientId);
  const recsQuery = useRecommendationsQuery(activePatientId);
  const helpQuery = useHelpRequestsQuery(activePatientId);
  const notificationsQuery = useNotificationsQuery(Boolean(activePatientId));
  const markRead = useMarkNotificationReadMutation();
  const createSession = useCreateSessionMutation(activePatientId ?? '');

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading caregiver workspace..." />;
  }

  if (patientsError) {
    return (
      <AsyncErrorBlock
        message={patientsError.message || 'Could not load patient profiles from the backend server.'}
        onRetry={() => refetchPatients()}
      />
    );
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    const accountHint = user?.email ? ` Signed in as ${user.email}.` : '';
    return (
      <EmptyState
        title="No patient profile selected"
        description={`Welcome to Memora AI.${accountHint} Create a patient profile (or sign out and sign in with an account that owns a patient profile) to view memories and launch guided sessions.`}
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Create Patient Profile</Button>
          </Link>
        }
      />
    );
  }

  const memories = memoriesQuery.data ?? [];
  const sessions = sessionsQuery.data ?? [];
  const videos = videosQuery.data ?? [];
  const recommendations = recsQuery.data ?? [];
  const notifications = notificationsQuery.data ?? [];
  const helpRequests = helpQuery.data ?? [];

  const approvedMemories = memories.filter((m) => m.approval_status === 'approved');
  const pendingMemories = memories.filter((m) => m.approval_status === 'pending_review');
  const approvedVideos = videos.filter((v) => v.approval_status === 'approved');
  const unreadNotifications = notifications.filter((n) => !n.is_read);
  const openHelpRequests = helpRequests.filter((r) => r.status === 'open');

  const anyError =
    memoriesQuery.error ||
    sessionsQuery.error ||
    videosQuery.error ||
    insightsQuery.error ||
    recsQuery.error ||
    notificationsQuery.error;

  const retryAll = () => {
    memoriesQuery.refetch();
    sessionsQuery.refetch();
    videosQuery.refetch();
    insightsQuery.refetch();
    recsQuery.refetch();
    notificationsQuery.refetch();
    helpQuery.refetch();
  };

  const prefs = activePatient.accessibility_preferences;
  const relationshipNote = prefs?.notes ? ` · ${prefs.notes}` : '';

  const handleQuickApprove = async (memoryId: string, title: string) => {
    setApprovingId(memoryId);
    setApprovedBanner(null);
    try {
      await apiRequest(`/api/v1/patients/${activePatientId}/memories/${memoryId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ note: 'Approved from Caregiver Overview' }),
      });
      await qc.invalidateQueries({ queryKey: ['memories', activePatientId] });
      setApprovedBanner(`"${title}" is now approved and visible in Lakshmi's Patient View.`);
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Caregiver Overview"
        subtitle={`Managing ${activePatient.display_name}${relationshipNote} · Language: ${activePatient.preferred_language.toUpperCase()} · Mode: ${prefs?.interface_mode || 'independent'}`}
        actions={
          <>
            <Link to="/caregiver/memories">
              <Button variant="secondary">Upload Memory</Button>
            </Link>
            <Link to="/patient">
              <Button variant="secondary">
                <UserCheck size={16} aria-hidden="true" />
                Preview Patient Panel
              </Button>
            </Link>
            <Link to="/caregiver/sessions">
              <Button variant="primary">
                <Play size={16} aria-hidden="true" />
                Start Patient Session
              </Button>
            </Link>
            <Button
              variant="secondary"
              disabled={createSession.isPending}
              onClick={async () => {
                const created = await createSession.mutateAsync({
                  patient_id: activePatientId,
                  title: 'Evening Calm',
                  language: activePatient.preferred_language,
                });
                navigate(`/experience/${created.id}?mode=comfort&token=${encodeURIComponent(created.patient_access_token || '')}`);
              }}
            >
              <Moon size={16} aria-hidden="true" />
              {createSession.isPending ? 'Opening…' : 'Evening Calm'}
            </Button>
          </>
        }
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        <Link to="/caregiver/everyday?kind=event">
          <Button variant="secondary" size="sm">Record what happened</Button>
        </Link>
        <Link to="/caregiver/everyday?kind=handover">
          <Button variant="secondary" size="sm">Leave a handover note</Button>
        </Link>
        <Link to="/caregiver/everyday?kind=object">
          <Button variant="secondary" size="sm">Find my things</Button>
        </Link>
        <Link to="/caregiver/everyday?kind=routine">
          <Button variant="secondary" size="sm">Today’s routines</Button>
        </Link>
      </div>

      {anyError && (
        <AsyncErrorBlock
          message={(anyError as Error).message || 'Some dashboard data could not be loaded.'}
          onRetry={retryAll}
        />
      )}

      {/* Unresolved Patient Assistance Requests Banner */}
      {openHelpRequests.length > 0 && (
        <div
          role="alert"
          style={{
            padding: '16px 20px',
            borderRadius: 'var(--radius-lg)',
            background: 'var(--color-danger-bg)',
            border: '1.5px solid #E3B5B0',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <AlertTriangle size={22} color="var(--color-danger)" aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 700, color: 'var(--color-danger)' }}>
                {openHelpRequests.length} Unresolved Patient Assistance Request{openHelpRequests.length > 1 ? 's' : ''}
              </div>
              <div style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                {activePatient.display_name} requested caregiver assistance.
              </div>
            </div>
          </div>
          <Link to="/caregiver/alerts">
            <Button variant="danger" size="sm">
              Open Help &amp; Alerts
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </Link>
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      <div className="cg-grid-4">
        <Card tone="mint">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-success-text)' }}>
              Approved Memories
            </span>
            <CheckCircle2 size={20} color="var(--color-success-text)" aria-hidden="true" />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, margin: '8px 0 4px' }}>{approvedMemories.length}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            {memories.length} total in library
          </div>
        </Card>

        <Card tone="peach">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-warning-text)' }}>
              Pending Reviews
            </span>
            <Clock size={20} color="var(--color-warning-text)" aria-hidden="true" />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, margin: '8px 0 4px' }}>{pendingMemories.length}</div>
          <Link to="/caregiver/approvals" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
            Open Approval Center →
          </Link>
        </Card>

        <Card tone="cyan">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-info-text)' }}>
              Guided Sessions
            </span>
            <Images size={20} color="var(--color-info-text)" aria-hidden="true" />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, margin: '8px 0 4px' }}>{sessions.length}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            {insightsQuery.data?.metrics.memories_viewed_count ?? 0} memories viewed
          </div>
        </Card>

        <Card tone="lavender">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-accent)' }}>
              Memory Films
            </span>
            <Film size={20} color="var(--color-accent)" aria-hidden="true" />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700, margin: '8px 0 4px' }}>{videos.length}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            {approvedVideos.length} approved for patient
          </div>
        </Card>
      </div>

      {/* Pending Approvals + Notifications */}
      <div className="cg-grid-2">
        <Card
          title="Pending Memory Reviews"
          actions={
            <Link to="/caregiver/approvals" style={{ fontSize: '0.88rem', fontWeight: 600 }}>
              View all
            </Link>
          }
        >
          {approvedBanner && (
            <div style={{ marginBottom: '12px', display: 'grid', gap: '8px' }}>
              <SuccessBanner message={approvedBanner} />
              <Link to="/patient">
                <Button variant="primary" size="sm">
                  <UserCheck size={15} aria-hidden="true" />
                  Open Patient View
                </Button>
              </Link>
            </div>
          )}
          {memoriesQuery.isLoading ? (
            <AsyncLoadingBlock label="Loading pending reviews..." />
          ) : pendingMemories.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
              All memories have been reviewed.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {pendingMemories.slice(0, 5).map((mem) => (
                <div
                  key={mem.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--color-canvas)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{mem.title}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                      {mem.category} · {mem.language.toUpperCase()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={approvingId === mem.id}
                      onClick={() => handleQuickApprove(mem.id, mem.title)}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      {approvingId === mem.id ? 'Approving…' : 'Approve'}
                    </Button>
                    <Link to={`/caregiver/memories/${mem.id}`}>
                      <Button variant="secondary" size="sm">
                        Review <ArrowRight size={14} aria-hidden="true" />
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Notifications & Actionable Alerts"
          actions={
            <Link to="/caregiver/alerts" style={{ fontSize: '0.88rem', fontWeight: 600 }}>
              All alerts
            </Link>
          }
        >
          {notificationsQuery.isLoading ? (
            <AsyncLoadingBlock label="Loading notifications..." />
          ) : unreadNotifications.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
              No unread notifications.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {unreadNotifications.slice(0, 5).map((n) => {
                const safeLink = sanitizeCaregiverLink(n.link_path);
                return (
                  <div
                    key={n.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      background: n.kind === 'video_failed' ? 'var(--color-danger-bg)' : 'var(--color-canvas)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                        <Bell size={14} aria-hidden="true" />
                        <span>{n.title}</span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
                        {n.message}
                      </div>
                      {safeLink && (
                        <Link to={safeLink} style={{ fontSize: '0.83rem', fontWeight: 600, display: 'inline-block', marginTop: '4px' }}>
                          Open related item →
                        </Link>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={markRead.isPending}
                      onClick={() => markRead.mutate(n.id)}
                    >
                      Dismiss
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Sessions, Video Jobs, Recommendations */}
      <div className="cg-grid-3">
        <Card title="Recent Guided Sessions">
          {sessions.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No sessions yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {sessions.slice(0, 4).map((s) => (
                <Link
                  key={s.id}
                  to="/caregiver/sessions"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    background: 'var(--color-canvas)',
                    color: 'inherit',
                    textDecoration: 'none',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{s.title}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                      {new Date(s.started_at).toLocaleDateString()} · {s.language.toUpperCase()}
                    </div>
                  </div>
                  <Badge tone={s.status === 'completed' ? 'mint' : 'peach'}>{s.status}</Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card title="Recent Film Jobs">
          {videos.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No memory films created yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {videos.slice(0, 4).map((v) => (
                <Link
                  key={v.id}
                  to="/caregiver/videos"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    background: 'var(--color-canvas)',
                    color: 'inherit',
                    textDecoration: 'none',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{v.title}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                      {v.provider} · {v.progress}%
                    </div>
                  </div>
                  <Badge tone={v.status === 'ready' ? 'mint' : v.status === 'failed' ? 'grey' : 'peach'}>
                    {v.status}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card title="Activity Recommendations">
          {recommendations.filter((r) => r.status === 'pending').length === 0 ? (
            <div style={{ display: 'grid', gap: '10px' }}>
              <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
                No pending recommendations.
              </p>
              <Link to="/caregiver/insights">
                <Button variant="soft" size="sm">
                  <Sparkles size={15} aria-hidden="true" />
                  View Insights
                </Button>
              </Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {recommendations
                .filter((r) => r.status === 'pending')
                .slice(0, 3)
                .map((r) => (
                  <div key={r.id} style={{ padding: '10px', borderRadius: '10px', background: 'var(--color-canvas)' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{r.title}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', marginTop: '4px' }}>
                      {r.recommendation_text}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
