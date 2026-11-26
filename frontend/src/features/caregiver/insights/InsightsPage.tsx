import { Check, Edit3, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useGenerateRecommendationMutation,
  useInsightsQuery,
  useRecommendationFeedbackMutation,
  useRecommendationsQuery,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

export function InsightsPage() {
  const { activePatientId, activePatient, status } = useActivePatient();
  const insightsQuery = useInsightsQuery(activePatientId);
  const recsQuery = useRecommendationsQuery(activePatientId);
  const generateRec = useGenerateRecommendationMutation(activePatientId);
  const feedbackRec = useRecommendationFeedbackMutation(activePatientId);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [banner, setBanner] = useState<string | null>(null);

  if (status === 'loading' || insightsQuery.isLoading) {
    return <AsyncLoadingBlock label="Calculating factual activity insights..." />;
  }
  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient selected"
        description="Select a patient profile to view factual activity summaries and adaptive recommendations."
        action={<Link to="/caregiver/patient"><Button variant="primary">Patient Profile</Button></Link>}
      />
    );
  }
  if (insightsQuery.error) {
    return <AsyncErrorBlock message={(insightsQuery.error as Error).message} onRetry={() => insightsQuery.refetch()} />;
  }

  const metrics = insightsQuery.data?.metrics;
  const recs = recsQuery.data ?? [];
  const trends = metrics?.trends ?? [];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.75rem' }}>Caregiver Insights & Recommendations</h1>
        <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)' }}>
          Factual engagement records for <strong>{activePatient.display_name}</strong>. These metrics record activity
          history only and are not clinical or cognitive assessments.
        </p>
      </div>

      {banner && <SuccessBanner message={banner} />}

      {metrics && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--space-4)' }}>
          <Card tint="cyan">
            <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>Total Sessions</div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700 }}>{metrics.total_sessions}</div>
          </Card>
          <Card tint="mint">
            <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>Completed Sessions</div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700 }}>{metrics.completed_sessions}</div>
          </Card>
          <Card tint="lavender">
            <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>Memories Viewed</div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700 }}>{metrics.memories_viewed_count}</div>
          </Card>
          <Card tint="peach">
            <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>Avg Duration</div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700 }}>{Math.round(metrics.avg_duration_seconds / 60)} min</div>
          </Card>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-5)' }}>
        <Card title="Session Activity Over Time" subtitle="Number of guided sessions per period">
          {trends.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No session history recorded yet.</p>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="sessions" fill="#6b5ce7" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Session Duration (Minutes)" subtitle="Total minutes per period">
          {trends.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No duration data recorded yet.</p>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="durationMinutes" stroke="#0d9488" strokeWidth={3} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Adaptive Recommendations */}
      <Card
        title="Adaptive Activity Recommendations"
        subtitle="Optional suggestions based on approved memories and usage history"
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              await generateRec.mutateAsync();
              setBanner('Generated a new activity recommendation from usage history.');
            }}
            disabled={generateRec.isPending}
          >
            <Sparkles size={15} aria-hidden="true" /> {generateRec.isPending ? 'Generating...' : 'Suggest Next Activity'}
          </Button>
        }
      >
        {recs.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>
            No recommendations yet. Click "Suggest Next Activity" to create one based on approved memories.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {recs.map((rec) => (
              <div
                key={rec.id}
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-light-grey)',
                  background: rec.status === 'pending' ? 'var(--color-soft-lavender)' : 'var(--color-surface-subtle)',
                  display: 'grid',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{rec.title}</strong>
                  <Badge variant={rec.status === 'accepted' ? 'approved' : rec.status === 'dismissed' ? 'rejected' : 'pending'}>
                    {rec.status}
                  </Badge>
                </div>

                {editingId === rec.id ? (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    <textarea
                      rows={2}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      style={{ padding: '8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-light-grey)' }}
                    />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={async () => {
                          await feedbackRec.mutateAsync({ id: rec.id, action: 'edited', edited_text: editText });
                          setEditingId(null);
                        }}
                      >
                        Save Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <p style={{ margin: 0 }}>{rec.edited_text || rec.recommendation_text}</p>
                )}

                {rec.status === 'pending' && editingId !== rec.id && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <Button size="sm" variant="primary" onClick={() => feedbackRec.mutate({ id: rec.id, action: 'accepted' })}>
                      <Check size={14} aria-hidden="true" /> Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="soft"
                      onClick={() => {
                        setEditingId(rec.id);
                        setEditText(rec.recommendation_text);
                      }}
                    >
                      <Edit3 size={14} aria-hidden="true" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => feedbackRec.mutate({ id: rec.id, action: 'dismissed' })}>
                      <X size={14} aria-hidden="true" /> Dismiss
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
