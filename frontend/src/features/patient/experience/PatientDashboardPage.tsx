import { Compass, Images, MessageCircleHeart, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/providers';
import { AccessibleButton } from '../../../components/patient/accessibility/AccessibleButton';
import { ActivityCard } from '../../../components/patient/home/ActivityCard';
import { PatientCelebrationsSection } from '../../../components/patient/home/PatientCelebrationsSection';
import { PatientFamilyConnectionsSection } from '../../../components/patient/home/PatientFamilyConnectionsSection';
import { PatientGreeting } from '../../../components/patient/home/PatientGreeting';
import { usePatientContext } from '../../../components/patient/PatientContext';
import {
  PatientEmptyState,
  PatientErrorState,
  PatientLoadingState,
} from '../../../components/patient/shared/PatientStates';
import { useCreateSessionMutation } from '../../../lib/api/hooks';
import { useAuth } from '../../auth/useAuth';
import { usePatientsQuery } from '../../caregiver/patient-profile/usePatients';

/**
 * Caregiver-authenticated /patient dashboard that launches directly into
 * My Memories, Let's Talk, My Family, or Guided Memory Journey in 1 click.
 */
export function PatientDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { selectedPatientId, setSelectedPatientId } = useAppContext();
  const { t, setLanguage, setPreferences, preferences } = usePatientContext();
  const navigate = useNavigate();
  const patientsQuery = usePatientsQuery();

  const [launchingTarget, setLaunchingTarget] = useState<'home' | 'memory' | 'talk' | 'family' | 'journey' | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const patients = patientsQuery.data ?? [];
  const activePatient = patients.find((p) => p.id === selectedPatientId) ?? patients[0] ?? null;
  const createSession = useCreateSessionMutation(activePatient?.id ?? null);

  useEffect(() => {
    if (!activePatient) return;
    setLanguage(activePatient.preferred_language || 'en');
    if (activePatient.accessibility_preferences) {
      setPreferences(activePatient.accessibility_preferences);
    }
  }, [activePatient, setLanguage, setPreferences]);

  if (authLoading || (user && patientsQuery.isLoading)) {
    return <PatientLoadingState message={t.openingSpace} />;
  }

  if (!user) {
    return (
      <PatientEmptyState
        title={t.patientDashboardTitle}
        description={t.patientDashboardDesc}
        action={
          <Link to="/login" style={{ textDecoration: 'none' }}>
            <AccessibleButton variant="primary">{t.caregiverSignIn}</AccessibleButton>
          </Link>
        }
      />
    );
  }

  if (patientsQuery.error) {
    return (
      <PatientErrorState
        title={t.connectionErrorTitle}
        description={t.connectionErrorDesc}
        onRetry={() => patientsQuery.refetch()}
      />
    );
  }

  if (patients.length === 0 || !activePatient) {
    return (
      <PatientEmptyState
        title={t.noPatientProfileTitle}
        description={t.noPatientProfileDesc}
        action={
          <Link to="/caregiver/patient" style={{ textDecoration: 'none' }}>
            <AccessibleButton variant="primary">{t.createPatientProfile}</AccessibleButton>
          </Link>
        }
      />
    );
  }

  const handleLaunch = async (target: 'home' | 'memory' | 'talk' | 'family' | 'journey') => {
    setLaunchError(null);
    setLaunchingTarget(target);
    try {
      const created = await createSession.mutateAsync({
        patient_id: activePatient.id,
        title: t.memorySpace,
        language: activePatient.preferred_language,
      });
      const tokenQs = created.patient_access_token
        ? `?token=${encodeURIComponent(created.patient_access_token)}`
        : '';
      const suffix = target === 'home' ? '' : `/${target}`;
      navigate(`/experience/${created.id}${suffix}${tokenQs}`);
    } catch {
      setLaunchError(t.connectionErrorDesc);
    } finally {
      setLaunchingTarget(null);
    }
  };

  const mode = preferences.interface_mode || 'independent';
  const showFamily = mode === 'independent' && preferences.enable_family_album !== false;
  const showJourney = mode === 'independent' && preferences.enable_guided_journey !== false;

  return (
    <div style={{ display: 'grid', gap: '28px' }}>
      <PatientGreeting
        patientName={activePatient.display_name}
        orientationMessage={preferences.orientation_message}
      />

      <PatientCelebrationsSection patientId={activePatient.id} />

      {patients.length > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 16px',
              borderRadius: '14px',
              background: 'var(--memora-surface)',
              border: '1.5px solid var(--memora-border)',
            }}
          >
            <span className="memora-secondary-text" style={{ fontWeight: 600 }}>
              Profile:
            </span>
            <select
              value={activePatient.id}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '10px',
                border: '1px solid var(--memora-border)',
                background: 'var(--memora-bg)',
                fontSize: '1rem',
              }}
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {launchError && (
        <PatientErrorState
          title={t.connectionErrorTitle}
          description={launchError}
          onRetry={() => setLaunchError(null)}
        />
      )}

      <div className="memora-grid-2">
        <ActivityCard
          title={t.myMemoriesTitle}
          description={t.myMemoriesDesc}
          ctaLabel={launchingTarget === 'memory' ? t.openingSpace : t.openMemories}
          icon={<Images size={38} />}
          tone="secondary"
          disabled={launchingTarget !== null}
          onActivate={() => handleLaunch('memory')}
        />

        <ActivityCard
          title={t.letsTalkTitle}
          description={t.letsTalkDesc}
          ctaLabel={launchingTarget === 'talk' ? t.openingSpace : t.startTalking}
          icon={<MessageCircleHeart size={38} />}
          tone="warm"
          disabled={launchingTarget !== null}
          onActivate={() => handleLaunch('talk')}
        />
      </div>

      {(showFamily || showJourney) && (
        <div className="memora-grid-2">
          {showFamily && (
            <ActivityCard
              title={t.myFamilyTitle}
              description={t.myFamilyDesc}
              ctaLabel={launchingTarget === 'family' ? t.openingSpace : t.openFamily}
              icon={<Users size={36} />}
              tone="surface"
              disabled={launchingTarget !== null}
              onActivate={() => handleLaunch('family')}
            />
          )}

          {showJourney && (
            <ActivityCard
              title={t.guidedJourneyTitle}
              description={t.guidedJourneyDesc}
              ctaLabel={launchingTarget === 'journey' ? t.openingSpace : t.startJourney}
              icon={<Compass size={36} />}
              tone="surface"
              disabled={launchingTarget !== null}
              onActivate={() => handleLaunch('journey')}
            />
          )}
        </div>
      )}

      {showFamily && <PatientFamilyConnectionsSection patientId={activePatient.id} />}
    </div>
  );
}
