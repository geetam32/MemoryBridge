import { useQuery } from '@tanstack/react-query';
import { Compass, Images, MessageCircleHeart, Users } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AccessibleButton } from '../../../components/patient/accessibility/AccessibleButton';
import { ActivityCard } from '../../../components/patient/home/ActivityCard';
import { PatientCelebrationsSection } from '../../../components/patient/home/PatientCelebrationsSection';
import { PatientGreeting } from '../../../components/patient/home/PatientGreeting';
import { usePatientContext } from '../../../components/patient/PatientContext';
import { PatientErrorState, PatientLoadingState } from '../../../components/patient/shared/PatientStates';
import { apiRequest } from '../../../lib/api/client';
import type { AccessibilityPreferences, InterfaceMode, PatientLanguage } from '../../../types';

interface SessionDetailResponse {
  session: {
    id: string;
    title: string;
    language: PatientLanguage;
    status: 'active' | 'paused' | 'completed';
  };
  patient: {
    id: string;
    display_name: string;
    preferred_language: PatientLanguage;
    accessibility_preferences?: AccessibilityPreferences;
  } | null;
}

export function PatientExperiencePage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const { t, setLanguage, setPreferences, preferences, setVoiceContext } = usePatientContext();
  const initializedRef = useRef<string | null>(null);

  useEffect(() => {
    setVoiceContext({
      current_route: 'home',
      active_memory_id: null,
      active_family_member_id: null,
      active_video_id: null,
    });
  }, [setVoiceContext]);

  const sessionQuery = useQuery({
    queryKey: ['patient-session', sessionId, token],
    queryFn: () => apiRequest<SessionDetailResponse>(`/api/v1/sessions/${sessionId}${tokenQs}`),
    enabled: Boolean(sessionId),
  });

  useEffect(() => {
    const data = sessionQuery.data;
    if (!data || initializedRef.current === data.session.id) return;
    initializedRef.current = data.session.id;
    const prefLang = data.patient?.preferred_language || data.session.language || 'en';
    setLanguage(prefLang);
    if (data.patient?.accessibility_preferences) {
      setPreferences(data.patient.accessibility_preferences);
    }
  }, [sessionQuery.data, setLanguage, setPreferences]);

  if (sessionQuery.isLoading) {
    return <PatientLoadingState message={t.openingSpace} />;
  }

  if (sessionQuery.error || !sessionQuery.data) {
    return (
      <div style={{ display: 'grid', gap: '16px', maxWidth: '640px', margin: '0 auto' }}>
        <PatientErrorState
          title={t.connectionErrorTitle}
          description={t.sessionAuthError}
          onRetry={() => sessionQuery.refetch()}
        />
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <Link to="/login" style={{ textDecoration: 'none' }}>
            <AccessibleButton variant="secondary">{t.caregiverSignIn}</AccessibleButton>
          </Link>
        </div>
      </div>
    );
  }

  const { patient } = sessionQuery.data;
  const visitModeParam = searchParams.get('mode');
  const visitModeToInterfaceMode: Record<string, InterfaceMode> = {
    explore: 'independent',
    together: 'simplified',
    comfort: 'assisted',
  };
  const mode: InterfaceMode =
    (visitModeParam && visitModeToInterfaceMode[visitModeParam]) ||
    preferences.interface_mode ||
    'independent';
  const showFamily = mode === 'independent' && preferences.enable_family_album !== false;
  const showJourney = mode === 'independent' && preferences.enable_guided_journey !== false;

  const go = (subpath: string) => {
    navigate(`/experience/${sessionId}${subpath}${tokenQs}`);
  };

  if (mode === 'assisted') {
    const assisted = preferences.assisted_activity || 'memories';
    const cardConfig = {
      memories: {
        title: t.myMemoriesTitle,
        description: t.myMemoriesDesc,
        cta: t.openMemories,
        icon: <Images size={40} />,
        action: () => go('/memory'),
      },
      talk: {
        title: t.letsTalkTitle,
        description: t.letsTalkDesc,
        cta: t.startTalking,
        icon: <MessageCircleHeart size={40} />,
        action: () => go('/talk'),
      },
      family: {
        title: t.myFamilyTitle,
        description: t.myFamilyDesc,
        cta: t.openFamily,
        icon: <Users size={40} />,
        action: () => go('/family'),
      },
      journey: {
        title: t.guidedJourneyTitle,
        description: t.guidedJourneyDesc,
        cta: t.startJourney,
        icon: <Compass size={40} />,
        action: () => go('/journey'),
      },
    }[assisted];

    return (
      <div style={{ display: 'grid', gap: '28px', maxWidth: '620px', margin: '0 auto' }}>
        <PatientGreeting
          patientName={patient?.display_name}
          orientationMessage={preferences.orientation_message}
        />
        <PatientCelebrationsSection sessionId={sessionId} token={token} />
        <ActivityCard
          title={cardConfig.title}
          description={cardConfig.description}
          ctaLabel={cardConfig.cta}
          icon={cardConfig.icon}
          tone="secondary"
          onActivate={cardConfig.action}
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '28px' }}>
      <PatientGreeting
        patientName={patient?.display_name}
        orientationMessage={preferences.orientation_message}
      />
      <PatientCelebrationsSection sessionId={sessionId} token={token} />

      <div className="memora-grid-2">
        <ActivityCard
          title={t.myMemoriesTitle}
          description={t.myMemoriesDesc}
          ctaLabel={t.openMemories}
          icon={<Images size={38} />}
          tone="secondary"
          onActivate={() => go('/memory')}
        />

        <ActivityCard
          title={t.letsTalkTitle}
          description={t.letsTalkDesc}
          ctaLabel={t.startTalking}
          icon={<MessageCircleHeart size={38} />}
          tone="warm"
          onActivate={() => go('/talk')}
        />
      </div>

      {(showFamily || showJourney) && (
        <div className="memora-grid-2">
          {showFamily && (
            <ActivityCard
              title={t.myFamilyTitle}
              description={t.myFamilyDesc}
              ctaLabel={t.openFamily}
              icon={<Users size={36} />}
              tone="surface"
              onActivate={() => go('/family')}
            />
          )}

          {showJourney && (
            <ActivityCard
              title={t.guidedJourneyTitle}
              description={t.guidedJourneyDesc}
              ctaLabel={t.startJourney}
              icon={<Compass size={36} />}
              tone="surface"
              onActivate={() => go('/journey')}
            />
          )}
        </div>
      )}
    </div>
  );
}
