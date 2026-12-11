import { ExternalLink, MessageSquarePlus, Play, StopCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  SuccessBanner,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useCollectionsQuery,
  useCreateObservationMutation,
  useCreateSessionMutation,
  useObservationsQuery,
  useSessionsQuery,
  useUpdateSessionStatusMutation,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

type VisitMode = 'explore' | 'together' | 'comfort';

export function SessionsPage() {
  const { activePatient, activePatientId, status } = useActivePatient();
  const sessionsQuery = useSessionsQuery(activePatientId);
  const collectionsQuery = useCollectionsQuery(activePatientId);
  const observationsQuery = useObservationsQuery(activePatientId);
  const createSession = useCreateSessionMutation(activePatientId);
  const updateSession = useUpdateSessionStatusMutation(activePatientId);
  const createObservation = useCreateObservationMutation(activePatientId);

  const [visitMode, setVisitMode] = useState<VisitMode>('together');
  const [sessionTitle, setSessionTitle] = useState('Afternoon Reminiscence');
  const [sessionLang, setSessionLang] = useState<'en' | 'te' | 'mixed'>('en');
  const [collectionId, setCollectionId] = useState<string>('');
  const [createdSession, setCreatedSession] = useState<{ id: string; title: string; patient_access_token?: string } | null>(null);
  const [obsNote, setObsNote] = useState('');
  const [obsSessionId, setObsSessionId] = useState('');
  const [banner, setBanner] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading guided sessions..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient profile selected"
        description="Create a patient profile first to launch guided memory sessions."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patient Profiles</Button>
          </Link>
        }
      />
    );
  }

  const handleStartSession = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setBanner(null);
    try {
      const res = await createSession.mutateAsync({
        patient_id: activePatientId,
        collection_id: collectionId || undefined,
        title: sessionTitle.trim() || 'Afternoon Reminiscence',
        language: sessionLang,
      });
      setCreatedSession(res);
      setBanner('Authorised patient session created.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not start session.');
    }
  };

  const handleAddObservation = async (e: FormEvent) => {
    e.preventDefault();
    if (!obsNote.trim()) return;
    setErrMsg(null);
    try {
      await createObservation.mutateAsync({
        session_id: obsSessionId || undefined,
        note: obsNote.trim(),
      });
      setObsNote('');
      setBanner('Caregiver observation saved.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not save observation.');
    }
  };

  const sessions = sessionsQuery.data ?? [];
  const observations = observationsQuery.data ?? [];
  const collections = collectionsQuery.data ?? [];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Guided Sessions & Observations"
        subtitle={`Launch authorised patient sessions for ${activePatient.display_name} and record caregiver notes.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Guided Sessions' }]}
      />

      {activePatient.accessibility_preferences.stop_signal && <p><strong>How I ask to stop</strong> · {activePatient.accessibility_preferences.stop_signal}</p>}
      {banner && <SuccessBanner message={banner} />}
      {errMsg && <AsyncErrorBlock message={errMsg} />}
      {sessionsQuery.error && (
        <AsyncErrorBlock message={(sessionsQuery.error as Error).message} onRetry={() => sessionsQuery.refetch()} />
      )}

      <Card title="Start Authorised Patient Session" subtitle="Generates a one-time patient access link scoped to approved memories.">
        <form onSubmit={handleStartSession} style={{ display: 'grid', gap: '14px' }}>
          <div className="cg-grid-3">
            <div>
              <label htmlFor="sess-title" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Session Title
              </label>
              <input
                id="sess-title"
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>

            <div>
              <label htmlFor="sess-lang" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Language Mode
              </label>
              <select
                id="sess-lang"
                value={sessionLang}
                onChange={(e) => setSessionLang(e.target.value as 'en' | 'te' | 'mixed')}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                <option value="en">English</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="mixed">Tenglish (Mixed)</option>
              </select>
            </div>

            <div>
              <label htmlFor="sess-col" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Collection Scope (optional)
              </label>
              <select
                id="sess-col"
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                <option value="">All approved memories</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
            <label htmlFor="sess-visit-mode" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', fontWeight: 600 }}>
              Visit mode
              <select
                id="sess-visit-mode"
                value={visitMode}
                onChange={(e) => setVisitMode(e.target.value as VisitMode)}
                style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                <option value="explore">Explore · independent</option>
                <option value="together">Together · shared choices</option>
                <option value="comfort">Comfort · caregiver operates</option>
              </select>
            </label>
            <Button type="submit" variant="primary" disabled={createSession.isPending}>
              <Play size={16} aria-hidden="true" />
              {createSession.isPending ? 'Creating Session...' : 'Start Patient Session'}
            </Button>
          </div>
        </form>

        {createdSession && (() => {
          const launchParams = new URLSearchParams({ mode: visitMode });
          if (createdSession.patient_access_token) {
            launchParams.set('token', createdSession.patient_access_token);
          }
          return (
            <div
              style={{
                marginTop: '14px',
                padding: '14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-mint-green)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ fontWeight: 700 }}>Patient Experience Ready</div>
                <div style={{ fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
                  Session &ldquo;{createdSession.title}&rdquo; is active ({visitMode} mode).
                </div>
              </div>
              <Link to={`/experience/${createdSession.id}?${launchParams.toString()}`}>
                <Button variant="primary">
                  Open Patient Experience <ExternalLink size={16} aria-hidden="true" />
                </Button>
              </Link>
            </div>
          );
        })()}
      </Card>

      <div className="cg-grid-2" style={{ alignItems: 'start' }}>
        <Card title="Session History">
          {sessionsQuery.isLoading ? (
            <AsyncLoadingBlock />
          ) : sessions.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No sessions started yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {sessions.map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--color-canvas)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{s.title}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                      {new Date(s.started_at).toLocaleString()} · {s.language.toUpperCase()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <Badge tone={s.status === 'completed' ? 'mint' : 'peach'}>{s.status}</Badge>
                    {s.status !== 'completed' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={updateSession.isPending}
                        onClick={() => updateSession.mutate({ sessionId: s.id, status: 'completed' })}
                      >
                        <StopCircle size={14} /> End
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Caregiver Observations">
          <form onSubmit={handleAddObservation} style={{ display: 'grid', gap: '10px', marginBottom: '14px' }}>
            <select
              aria-label="Related session (optional)"
              value={obsSessionId}
              onChange={(e) => setObsSessionId(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            >
              <option value="">General observation (no specific session)</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({new Date(s.started_at).toLocaleDateString()})
                </option>
              ))}
            </select>
            <textarea
              rows={3}
              required
              placeholder="Write a brief observation (e.g., 'Enjoyed looking at garden photos')"
              value={obsNote}
              onChange={(e) => setObsNote(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
            <Button type="submit" variant="secondary" disabled={createObservation.isPending}>
              <MessageSquarePlus size={16} aria-hidden="true" />
              {createObservation.isPending ? 'Saving...' : 'Add Observation'}
            </Button>
          </form>

          {observationsQuery.isLoading ? (
            <AsyncLoadingBlock />
          ) : observationsQuery.error ? (
            <AsyncErrorBlock message={(observationsQuery.error as Error).message} />
          ) : observations.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>No observations recorded yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {observations.map((o) => (
                <div key={o.id} style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--color-canvas)', border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '0.94rem' }}>{o.note}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', marginTop: '4px' }}>
                    {new Date(o.created_at).toLocaleString()}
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
