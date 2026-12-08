import { Check, Pencil, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppContext } from '../../../app/providers';
import { PageHeader } from '../../../components/caregiver/PageHeader';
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
  const { t } = useAppContext();
  const { activePatient, activePatientId, status } = useActivePatient();
  const insightsQuery = useInsightsQuery(activePatientId);
  const recsQuery = useRecommendationsQuery(activePatientId);
  const generateRec = useGenerateRecommendationMutation(activePatientId);
  const feedbackRec = useRecommendationFeedbackMutation(activePatientId);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [banner, setBanner] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (status === 'loading' || insightsQuery.isLoading) {
    return <AsyncLoadingBlock label="Loading activity insights..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient profile selected"
        description="Create a patient profile to view session activity metrics."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patient Profiles</Button>
          </Link>
        }
      />
    );
  }

  if (insightsQuery.error) {
    return (
      <AsyncErrorBlock
        message={(insightsQuery.error as Error).message}
        onRetry={() => insightsQuery.refetch()}
      />
    );
  }

  const metrics = insightsQuery.data?.metrics;
  const observations = insightsQuery.data?.observations ?? [];
  const categoriesUsed = metrics?.categories_used ?? [];
  const recs = recsQuery.data ?? [];
  const trends = [...(metrics?.trends ?? [])].sort((a, b) => {
    const da = Date.parse(`${a.period} ${new Date().getFullYear()}`);
    const db = Date.parse(`${b.period} ${new Date().getFullYear()}`);
    return Number.isNaN(da) || Number.isNaN(db) ? a.period.localeCompare(b.period) : da - db;
  });

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Activity Insights & Recommendations"
        subtitle={t.insightsDisclaimer}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Activity Insights' }]}
      />

      {banner && <SuccessBanner message={banner} />}
      {errMsg && <AsyncErrorBlock message={errMsg} />}
      {recsQuery.error && (
        <AsyncErrorBlock message={(recsQuery.error as Error).message} onRetry={() => recsQuery.refetch()} />
      )}

      <div className="cg-grid-4">
        <Card tone="cyan">
          <div style={{ fontSize: '0.88rem', color: 'var(--color-info-text)', fontWeight: 600 }}>Total Sessions</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>{metrics?.total_sessions ?? 0}</div>
        </Card>
        <Card tone="mint">
          <div style={{ fontSize: '0.88rem', color: 'var(--color-success-text)', fontWeight: 600 }}>Completed Sessions</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>{metrics?.completed_sessions ?? 0}</div>
        </Card>
        <Card tone="lavender">
          <div style={{ fontSize: '0.88rem', color: 'var(--color-accent)', fontWeight: 600 }}>Memories Viewed</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>{metrics?.memories_viewed_count ?? 0}</div>
        </Card>
        <Card tone="peach">
          <div style={{ fontSize: '0.88rem', color: 'var(--color-warning-text)', fontWeight: 600 }}>Avg Duration</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>
            {Math.round((metrics?.avg_duration_seconds ?? 0) / 60)} min
          </div>
        </Card>
      </div>

      <div className="cg-grid-2">
        <Card title="Session Activity Over Time">
          {trends.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No session activity recorded yet.</p>
          ) : (
            <div style={{ width: '100%', height: '240px' }}>
              <ResponsiveContainer>
                <BarChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2D5BE" />
                  <XAxis dataKey="period" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="sessions" fill="#855221" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Session Duration (Minutes)">
          {trends.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>Duration chart will appear after sessions are recorded.</p>
          ) : (
            <div style={{ width: '100%', height: '240px' }}>
              <ResponsiveContainer>
                <LineChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2D5BE" />
                  <XAxis dataKey="period" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="durationMinutes" stroke="#286348" strokeWidth={3} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Categories & Caregiver Observations */}
      <div className="cg-grid-2">
        <Card title="Categories Explored" subtitle="Observed from approved memories viewed during sessions.">
          {categoriesUsed.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No category activity recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {categoriesUsed.map((cat) => (
                <Badge key={cat.category} tone="cyan">{cat.category} ({cat.count})</Badge>
              ))}
            </div>
          )}
        </Card>

        <Card title={`Recent Caregiver Observations (${observations.length})`}>
          {observations.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
              No observations recorded yet. Add notes on the <Link to="/caregiver/sessions">Guided Sessions</Link> page.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {observations.slice(0, 5).map((obs) => (
                <div key={obs.id} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--color-canvas)', border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '0.92rem' }}>{obs.note}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', marginTop: '3px' }}>
                    {new Date(obs.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* AI Recommendations */}
      <Card
        title="Activity Recommendations (Optional & Caregiver-Reviewable)"
        subtitle="Suggestions based solely on session activity counts and approved categories."
        actions={
          <Button
            variant="primary"
            size="sm"
            disabled={generateRec.isPending}
            onClick={async () => {
              setErrMsg(null);
              try {
                await generateRec.mutateAsync();
                setBanner('Generated a new activity suggestion.');
              } catch (err) {
                setErrMsg(err instanceof Error ? err.message : 'Could not generate suggestion.');
              }
            }}
          >
            <Sparkles size={16} aria-hidden="true" />
            {generateRec.isPending ? 'Generating...' : 'Suggest Next Activity'}
          </Button>
        }
      >
        {recs.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
            No recommendations yet. Click &ldquo;Suggest Next Activity&rdquo; above.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {recs.map((rec) => {
              const isEditing = editingId === rec.id;
              return (
                <div
                  key={rec.id}
                  style={{
                    padding: '14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-canvas)',
                    display: 'grid',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong>{rec.title}</strong>
                    <Badge tone={rec.status === 'accepted' ? 'mint' : rec.status === 'dismissed' ? 'grey' : 'peach'}>
                      {rec.status}
                    </Badge>
                  </div>

                  {isEditing ? (
                    <div style={{ display: 'grid', gap: '8px' }}>
                      <textarea
                        rows={2}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        style={{ width: '100%', padding: '8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                      />
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={async () => {
                            await feedbackRec.mutateAsync({ id: rec.id, action: 'edited', edited_text: editText });
                            setEditingId(null);
                            setBanner('Recommendation updated.');
                          }}
                        >
                          Save Edit
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
                      {rec.edited_text || rec.recommendation_text}
                    </p>
                  )}

                  {rec.status === 'pending' && !isEditing && (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <Button size="sm" variant="primary" onClick={() => feedbackRec.mutate({ id: rec.id, action: 'accepted' })}>
                        <Check size={14} aria-hidden="true" /> Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingId(rec.id);
                          setEditText(rec.edited_text || rec.recommendation_text);
                        }}
                      >
                        <Pencil size={14} aria-hidden="true" /> Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => feedbackRec.mutate({ id: rec.id, action: 'dismissed' })}>
                        <X size={14} aria-hidden="true" /> Dismiss
                      </Button>
                    </div>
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
