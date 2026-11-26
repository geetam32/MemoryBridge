import { CalendarClock, ExternalLink, Play, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useCreateObservationMutation,
  useCreateSessionMutation,
  useObservationsQuery,
  useSessionsQuery,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

export function SessionsPage() {
  const { activePatientId, activePatient, status } = useActivePatient();
  const sessionsQuery = useSessionsQuery(activePatientId);
  const observationsQuery = useObservationsQuery(activePatientId);
  const createSession = useCreateSessionMutation(activePatientId);
  const createObservation = useCreateObservationMutation(activePatientId);

  const [sessionTitle, setSessionTitle] = useState('Afternoon Reminiscence');
  const [sessionLang, setSessionLang] = useState<'en' | 'te' | 'mixed'>('en');
  const [launchedLink, setLaunchedLink] = useState<string | null>(null);
  const [obsNote, setObsNote] = useState('');
  const [obsSessionId, setObsSessionId] = useState<string>('');
  const [banner, setBanner] = useState<string | null>(null);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading sessions..." />;
  }
  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient selected"
        description="Select or create a patient profile to start guided reminiscence sessions."
        action={<Link to="/caregiver/patient"><Button variant="primary">Patient Profile</Button></Link>}
      />
    );
  }

  const sessions = sessionsQuery.data ?? [];
  const observations = observationsQuery.data ?? [];

  const handleStartSession = async (e: FormEvent) => {
    e.preventDefault();
    const created = await createSession.mutateAsync({
      patient_id: activePatientId,
      title: sessionTitle.trim() || 'Guided Reminiscence Session',
      language: sessionLang,
    });
    const url = `/experience/${created.id}?token=${encodeURIComponent(created.patient_access_token || '')}`;
    setLaunchedLink(url);
    setBanner('Authorised patient session created. Open the patient experience link below.');
  };

  const handleAddObservation = async (e: FormEvent) => {
    e.preventDefault();
    if (!obsNote.trim()) return;
    await createObservation.mutateAsync({
      session_id: obsSessionId || null,
      note: obsNote.trim(),
    });
    setObsNote('');
    setBanner('Caregiver observation saved.');
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.75rem' }}>Sessions & Caregiver Observations</h1>
        <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)' }}>
          Start an authorised patient reminiscence session and record neutral, factual observations for{' '}
          <strong>{activePatient.display_name}</strong>.
        </p>
      </div>

      {banner && <SuccessBanner message={banner} />}
      {sessionsQuery.error && <AsyncErrorBlock message={(sessionsQuery.error as Error).message} />}

      <Card title="Start Authorised Patient Session" subtitle="Generates a session-scoped access link for the simplified patient UI">
        <form onSubmit={handleStartSession} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Session Title</span>
            <input
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            />
          </label>
          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Language Mode</span>
            <select
              value={sessionLang}
              onChange={(e) => setSessionLang(e.target.value as 'en' | 'te' | 'mixed')}
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            >
              <option value="en">English</option>
              <option value="te">Telugu (తెలుగు)</option>
              <option value="mixed">Tenglish (Telugu + English)</option>
            </select>
          </label>
          <Button type="submit" variant="primary" disabled={createSession.isPending}>
            <Play size={16} aria-hidden="true" /> Start Patient Session
          </Button>
        </form>

        {launchedLink && (
          <div style={{ marginTop: '14px', padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--color-mint-green)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span>Authorised session ready!</span>
            <Link to={launchedLink}>
              <Button variant="primary" size="sm">
                Open Patient Experience <ExternalLink size={14} aria-hidden="true" />
              </Button>
            </Link>
          </div>
        )}
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-5)' }}>
        <Card title="Session History" subtitle="Recorded guided reminiscence sessions">
          {sessionsQuery.isLoading ? (
            <AsyncLoadingBlock label="Loading sessions..." />
          ) : sessions.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No sessions recorded yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {sessions.map((s) => (
                <div key={s.id} style={{ padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <CalendarClock size={15} aria-hidden="true" /> {s.title}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                      {new Date(s.started_at).toLocaleString()} • {s.language.toUpperCase()}
                    </div>
                  </div>
                  <Badge variant={s.status === 'completed' ? 'approved' : 'pending'}>{s.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Caregiver Observations" subtitle="Neutral, factual notes entered by the caregiver">
          <form onSubmit={handleAddObservation} style={{ display: 'grid', gap: '10px', marginBottom: '16px' }}>
            <select
              value={obsSessionId}
              onChange={(e) => setObsSessionId(e.target.value)}
              style={{ padding: '9px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            >
              <option value="">General observation (no specific session)</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>{s.title} ({new Date(s.started_at).toLocaleDateString()})</option>
              ))}
            </select>
            <textarea
              rows={3}
              required
              value={obsNote}
              onChange={(e) => setObsNote(e.target.value)}
              placeholder="Write a factual observation (e.g., 'Enjoyed looking at the 2018 picnic photos in Telugu mode')..."
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            />
            <Button type="submit" variant="soft" disabled={createObservation.isPending}>
              <Plus size={15} aria-hidden="true" /> Add Observation
            </Button>
          </form>

          {observations.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No observations recorded yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {observations.map((o) => (
                <div key={o.id} style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}>
                  <div style={{ fontSize: '0.9rem' }}>{o.note}</div>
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
