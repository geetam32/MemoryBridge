import { Images, MessageCircleHeart, Play } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/providers';
import { AsyncErrorBlock, AsyncLoadingBlock } from '../../../components/ui/AsyncStateBar';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useCreateSessionMutation } from '../../../lib/api/hooks';
import { usePatientsQuery } from '../../caregiver/patient-profile/usePatients';
import { useAuth } from '../../auth/useAuth';

/**
 * Standalone /patient dashboard that lets a signed-in caregiver or family member
 * launch directly into View Memories or Talk Together in 1 click without
 * manually creating a session first.
 */
export function PatientDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { selectedPatientId, setSelectedPatientId } = useAppContext();
  const navigate = useNavigate();
  const patientsQuery = usePatientsQuery();

  const [launchingTarget, setLaunchingTarget] = useState<'home' | 'memory' | 'talk' | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const patients = patientsQuery.data ?? [];
  const activePatient = patients.find((p) => p.id === selectedPatientId) ?? patients[0] ?? null;
  const createSession = useCreateSessionMutation(activePatient?.id ?? null);

  if (authLoading || (user && patientsQuery.isLoading)) {
    return <AsyncLoadingBlock label="Preparing patient dashboard..." />;
  }

  if (!user) {
    return (
      <Card>
        <div style={{ display: 'grid', gap: '16px', textAlign: 'center', padding: 'var(--space-6)' }}>
          <h1 style={{ margin: 0, fontSize: '1.8rem' }}>Patient Dashboard</h1>
          <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '1.05rem' }}>
            Sign in as a caregiver to open a patient&apos;s memories and voice companion, or use a session link shared by your caregiver.
          </p>
          <div>
            <Link to="/login">
              <Button variant="primary" size="lg">Caregiver Sign In</Button>
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  if (patientsQuery.error) {
    return (
      <AsyncErrorBlock
        message={(patientsQuery.error as Error).message}
        onRetry={() => patientsQuery.refetch()}
      />
    );
  }

  if (patients.length === 0 || !activePatient) {
    return (
      <Card>
        <div style={{ display: 'grid', gap: '16px', textAlign: 'center', padding: 'var(--space-6)' }}>
          <h1 style={{ margin: 0, fontSize: '1.8rem' }}>No Patient Profile Yet</h1>
          <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '1.05rem' }}>
            Create a patient profile first so memories and conversations can be personalised.
          </p>
          <div>
            <Link to="/caregiver/patient">
              <Button variant="primary" size="lg">Create Patient Profile</Button>
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const handleLaunch = async (target: 'home' | 'memory' | 'talk') => {
    setLaunchError(null);
    setLaunchingTarget(target);
    try {
      const created = await createSession.mutateAsync({
        patient_id: activePatient.id,
        title: 'Guided Reminiscence',
        language: activePatient.preferred_language,
      });
      const tokenQs = created.patient_access_token
        ? `?token=${encodeURIComponent(created.patient_access_token)}`
        : '';
      const suffix = target === 'home' ? '' : `/${target}`;
      navigate(`/experience/${created.id}${suffix}${tokenQs}`);
    } catch (err) {
      setLaunchError(err instanceof Error ? err.message : 'Unable to open patient session.');
    } finally {
      setLaunchingTarget(null);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div style={{ textAlign: 'center', display: 'grid', gap: '10px', justifyItems: 'center' }}>
        <h1 style={{ fontSize: '2.1rem', margin: 0 }}>
          Welcome, {activePatient.display_name}
        </h1>
        <p style={{ fontSize: '1.15rem', color: 'var(--color-text-secondary)', margin: 0 }}>
          Take your time and choose what you would like to do today.
        </p>

        {patients.length > 1 && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
              Patient:
            </span>
            <select
              value={activePatient.id}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-light-grey)',
                background: 'var(--color-white)',
              }}
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name} ({p.preferred_language.toUpperCase()})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {launchError && <AsyncErrorBlock message={launchError} />}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--space-5)' }}>
        <Card tint="pastel-cyan">
          <div style={{ display: 'grid', gap: '16px', textAlign: 'center', padding: 'var(--space-4)' }}>
            <Images size={44} style={{ margin: '0 auto', color: 'var(--color-accent)' }} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: '1.5rem' }}>View Memories</h2>
            <p style={{ margin: 0, fontSize: '1.05rem', color: 'var(--color-text-secondary)' }}>
              Look at family photos, listen to recordings, and watch approved memory videos.
            </p>
            <Button
              variant="primary"
              size="xl"
              style={{ width: '100%' }}
              disabled={launchingTarget !== null}
              onClick={() => handleLaunch('memory')}
            >
              {launchingTarget === 'memory' ? 'Opening...' : 'Open Memories'}
            </Button>
          </div>
        </Card>

        <Card tint="lavender">
          <div style={{ display: 'grid', gap: '16px', textAlign: 'center', padding: 'var(--space-4)' }}>
            <MessageCircleHeart size={44} style={{ margin: '0 auto', color: 'var(--color-accent)' }} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: '1.5rem' }}>Talk Together</h2>
            <p style={{ margin: 0, fontSize: '1.05rem', color: 'var(--color-text-secondary)' }}>
              Have a warm, unhurried conversation about approved family memories.
            </p>
            <Button
              variant="primary"
              size="xl"
              style={{ width: '100%' }}
              disabled={launchingTarget !== null}
              onClick={() => handleLaunch('talk')}
            >
              {launchingTarget === 'talk' ? 'Opening...' : 'Start Talking'}
            </Button>
          </div>
        </Card>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <Button
          variant="soft"
          size="lg"
          disabled={launchingTarget !== null}
          onClick={() => handleLaunch('home')}
        >
          <Play size={18} aria-hidden="true" />
          {launchingTarget === 'home' ? 'Starting Session...' : 'Open Full Guided Session'}
        </Button>
        <Link to="/caregiver/dashboard">
          <Button variant="ghost" size="lg">Back to Caregiver Portal</Button>
        </Link>
      </div>
    </div>
  );
}
