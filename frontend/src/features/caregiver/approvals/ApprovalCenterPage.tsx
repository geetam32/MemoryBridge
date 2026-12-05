import { CheckCircle2, CheckSquare, Film, Images, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { apiRequest } from '../../../lib/api/client';
import {
  useApproveVideoJobMutation,
  useMemoriesQuery,
  useRejectVideoJobMutation,
  useVideoJobsQuery,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

export function ApprovalCenterPage() {
  const { activePatient, activePatientId, status } = useActivePatient();
  const memoriesQuery = useMemoriesQuery(activePatientId);
  const videosQuery = useVideoJobsQuery(activePatientId);
  const approveVideo = useApproveVideoJobMutation(activePatientId);
  const rejectVideo = useRejectVideoJobMutation(activePatientId);

  const [statusTab, setStatusTab] = useState<'pending_review' | 'approved' | 'rejected'>('pending_review');
  const [contentType, setContentType] = useState<'all' | 'memories' | 'videos'>('all');
  const [banner, setBanner] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading approval center..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No active patient profile"
        description="Select or create a patient profile to review pending content."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patients</Button>
          </Link>
        }
      />
    );
  }

  const memories = (memoriesQuery.data ?? []).filter((m) => m.approval_status === statusTab);
  const videos = (videosQuery.data ?? []).filter(
    (v) => v.status === 'ready' && v.approval_status === statusTab,
  );

  const handleMemoryDecision = async (memoryId: string, action: 'approve' | 'reject' | 'unpublish') => {
    setErrMsg(null);
    setBanner(null);
    try {
      await apiRequest(`/api/v1/patients/${activePatientId}/memories/${memoryId}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ note: `Updated via Approval Center (${action})` }),
      });
      await memoriesQuery.refetch();
      setBanner(`Memory ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'unpublished'}.`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Owner role is required for this action.');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Unified Approval Center"
        subtitle={`Owner-only review queue for ${activePatient.display_name}. Unapproved items never appear in the patient panel.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Approval Center' }]}
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(['pending_review', 'approved', 'rejected'] as const).map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={statusTab === tab ? 'primary' : 'secondary'}
                onClick={() => setStatusTab(tab)}
              >
                {tab === 'pending_review' ? 'Pending' : tab === 'approved' ? 'Approved' : 'Rejected'}
              </Button>
            ))}
            <select
              aria-label="Filter content type"
              value={contentType}
              onChange={(e) => setContentType(e.target.value as 'all' | 'memories' | 'videos')}
              style={{ padding: '6px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            >
              <option value="all">All content</option>
              <option value="memories">Memories only</option>
              <option value="videos">Films only</option>
            </select>
          </div>
        }
      />

      {banner && <SuccessBanner message={banner} />}
      {errMsg && <AsyncErrorBlock message={errMsg} />}

      {(contentType === 'all' || contentType === 'memories') && (
        <Card title={`Memories (${memories.length})`}>
          {memoriesQuery.isLoading ? (
            <AsyncLoadingBlock />
          ) : memories.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No memories in this state.</p>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {memories.map((m) => (
                <div
                  key={m.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-canvas)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Images size={18} color="var(--color-accent)" aria-hidden="true" />
                    <div>
                      <div style={{ fontWeight: 600 }}>{m.title}</div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                        {m.category} · {m.media.length} media file(s)
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <Link to={`/caregiver/memories/${m.id}`}>
                      <Button size="sm" variant="secondary">Preview</Button>
                    </Link>
                    {m.approval_status !== 'approved' && (
                      <Button size="sm" variant="primary" onClick={() => handleMemoryDecision(m.id, 'approve')}>
                        <CheckCircle2 size={14} /> Approve
                      </Button>
                    )}
                    {m.approval_status === 'approved' && (
                      <Button size="sm" variant="secondary" onClick={() => handleMemoryDecision(m.id, 'unpublish')}>
                        Unpublish
                      </Button>
                    )}
                    {m.approval_status !== 'rejected' && (
                      <Button size="sm" variant="danger" onClick={() => handleMemoryDecision(m.id, 'reject')}>
                        <XCircle size={14} /> Reject
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {(contentType === 'all' || contentType === 'videos') && (
        <Card title={`Ready Memory Films (${videos.length})`}>
          {videosQuery.isLoading ? (
            <AsyncLoadingBlock />
          ) : videos.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No memory films in this state.</p>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {videos.map((v) => (
                <div
                  key={v.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-canvas)',
                    display: 'grid',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Film size={18} color="var(--color-accent)" aria-hidden="true" />
                      <span style={{ fontWeight: 600 }}>{v.title}</span>
                      <Badge tone="cyan">{v.provider}</Badge>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {v.approval_status !== 'approved' && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={async () => {
                            try {
                              await approveVideo.mutateAsync(v.id);
                              setBanner(`Approved film "${v.title}".`);
                            } catch (err) {
                              setErrMsg(err instanceof Error ? err.message : 'Approve failed.');
                            }
                          }}
                        >
                          <CheckSquare size={14} /> Approve Film
                        </Button>
                      )}
                      {v.approval_status !== 'rejected' && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={async () => {
                            try {
                              await rejectVideo.mutateAsync(v.id);
                              setBanner(`Rejected film "${v.title}".`);
                            } catch (err) {
                              setErrMsg(err instanceof Error ? err.message : 'Reject failed.');
                            }
                          }}
                        >
                          Reject
                        </Button>
                      )}
                    </div>
                  </div>
                  {v.signed_url && (
                    <video controls src={v.signed_url} style={{ width: '100%', maxHeight: '240px', borderRadius: '10px' }} />
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
