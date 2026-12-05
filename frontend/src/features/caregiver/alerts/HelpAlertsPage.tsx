import { AlertTriangle, Bell, CheckCircle2, Clock } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useHelpRequestsQuery,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  useUpdateHelpRequestMutation,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

function sanitizeCaregiverLink(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/caregiver/')) return null;
  return path;
}

export function HelpAlertsPage() {
  const { activePatient, activePatientId, status } = useActivePatient();
  const helpQuery = useHelpRequestsQuery(activePatientId);
  const updateHelp = useUpdateHelpRequestMutation(activePatientId);
  const notificationsQuery = useNotificationsQuery(true);
  const markRead = useMarkNotificationReadMutation();

  const [helpFilter, setHelpFilter] = useState<'all' | 'open' | 'acknowledged' | 'resolved'>('all');
  const [banner, setBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading help requests and alerts..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No active patient profile"
        description="Select or create a patient profile to view assistance requests."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patients</Button>
          </Link>
        }
      />
    );
  }

  const allHelp = helpQuery.data ?? [];
  const filteredHelp = helpFilter === 'all' ? allHelp : allHelp.filter((r) => r.status === helpFilter);
  const notifications = notificationsQuery.data ?? [];

  const handleHelpUpdate = async (requestId: string, nextStatus: 'acknowledged' | 'resolved') => {
    setActionError(null);
    setBanner(null);
    try {
      await updateHelp.mutateAsync({ requestId, status: nextStatus });
      setBanner(`Assistance request marked as ${nextStatus}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update request status.');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Help & Alerts"
        subtitle={`Assistance requests for ${activePatient.display_name} and platform notifications.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Help & Alerts' }]}
      />

      <div
        style={{
          padding: '12px 16px',
          borderRadius: 'var(--radius-md)',
          background: 'var(--color-accent-soft)',
          border: '1px solid var(--color-border)',
          fontSize: '0.9rem',
          color: 'var(--color-text-secondary)',
        }}
      >
        <strong>Safety Notice:</strong> This inbox records in-app &ldquo;I Need Help&rdquo; requests submitted during a patient session. It is not a monitored emergency dispatch service.
      </div>

      {banner && <SuccessBanner message={banner} />}
      {actionError && <AsyncErrorBlock message={actionError} />}

      <Card
        title="Patient Assistance Requests"
        subtitle="Filter and acknowledge requests from the patient panel."
        actions={
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {(['all', 'open', 'acknowledged', 'resolved'] as const).map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={helpFilter === tab ? 'primary' : 'secondary'}
                onClick={() => setHelpFilter(tab)}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Button>
            ))}
          </div>
        }
      >
        {helpQuery.isLoading ? (
          <AsyncLoadingBlock label="Loading assistance requests..." />
        ) : helpQuery.error ? (
          <AsyncErrorBlock
            message={(helpQuery.error as Error).message}
            onRetry={() => helpQuery.refetch()}
          />
        ) : filteredHelp.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
            No assistance requests match this filter.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {filteredHelp.map((req) => (
              <div
                key={req.id}
                style={{
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-border)',
                  background: req.status === 'open' ? 'var(--color-danger-bg)' : 'var(--color-canvas)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'grid', gap: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {req.status === 'open' ? (
                      <AlertTriangle size={16} color="var(--color-danger)" aria-hidden="true" />
                    ) : req.status === 'acknowledged' ? (
                      <Clock size={16} color="var(--color-warning-text)" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 size={16} color="var(--color-success-text)" aria-hidden="true" />
                    )}
                    <span style={{ fontWeight: 700 }}>{new Date(req.created_at).toLocaleString()}</span>
                    <Badge tone={req.status === 'resolved' ? 'mint' : req.status === 'acknowledged' ? 'peach' : 'grey'}>
                      {req.status}
                    </Badge>
                  </div>
                  <div style={{ fontSize: '0.92rem', color: 'var(--color-text-secondary)' }}>
                    {req.note || 'Patient tapped I Need Help.'}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {req.status === 'open' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={updateHelp.isPending}
                      onClick={() => handleHelpUpdate(req.id, 'acknowledged')}
                    >
                      Acknowledge
                    </Button>
                  )}
                  {req.status !== 'resolved' && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={updateHelp.isPending}
                      onClick={() => handleHelpUpdate(req.id, 'resolved')}
                    >
                      Mark Resolved
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="In-App Notifications">
        {notificationsQuery.isLoading ? (
          <AsyncLoadingBlock label="Loading notifications..." />
        ) : notificationsQuery.error ? (
          <AsyncErrorBlock
            message={(notificationsQuery.error as Error).message}
            onRetry={() => notificationsQuery.refetch()}
          />
        ) : notifications.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No notifications yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: '10px' }}>
            {notifications.map((n) => {
              const safeLink = sanitizeCaregiverLink(n.link_path);
              return (
                <div
                  key={n.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-border)',
                    background: n.is_read ? 'var(--color-white)' : 'var(--color-canvas)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                      <Bell size={15} aria-hidden="true" />
                      <span>{n.title}</span>
                      {!n.is_read && <Badge tone="peach">Unread</Badge>}
                    </div>
                    <div style={{ fontSize: '0.88rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
                      {n.message}
                    </div>
                    {safeLink && (
                      <Link to={safeLink} style={{ fontSize: '0.85rem', fontWeight: 600, display: 'inline-block', marginTop: '4px' }}>
                        Open item →
                      </Link>
                    )}
                  </div>
                  {!n.is_read && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={markRead.isPending}
                      onClick={() => markRead.mutate(n.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
