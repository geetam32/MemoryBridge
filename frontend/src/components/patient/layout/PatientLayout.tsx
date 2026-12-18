import { useEffect } from 'react';
import { Outlet, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { PatientProvider, usePatientContext } from '../PatientContext';
import { VoiceNavigationBar } from '../navigation/VoiceNavigationBar';
import { CaregiverHelp } from '../safety/CaregiverHelp';
import { ComfortMode } from '../safety/ComfortMode';
import { PatientHeader } from './PatientHeader';
import { PatientSafetyBar } from './PatientSafetyBar';

function PatientShellInner() {
  const { paused, preferences, setSessionMeta } = usePatientContext();
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const token = searchParams.get('token') || '';
  const isTalkRoute = location.pathname.endsWith('/talk');

  useEffect(() => {
    setSessionMeta({ sessionId, token });
  }, [sessionId, token, setSessionMeta]);

  const textScaleClass =
    preferences.text_scale === 'extra_large'
      ? 'memora-scale-extra-large'
      : preferences.text_scale === 'large' || preferences.large_text
        ? 'memora-scale-large'
        : '';

  const contrastClass = preferences.high_contrast ? 'memora-high-contrast' : '';
  const motionClass = preferences.reduced_motion ? 'memora-reduced-motion' : '';

  return (
    <div className={`memora-patient-shell ${textScaleClass} ${contrastClass} ${motionClass}`.trim()}>
      <PatientHeader />
      <main className="memora-main">
        {paused ? (
          <ComfortMode />
        ) : (
          <>
            {sessionId && !isTalkRoute && <VoiceNavigationBar />}
            <Outlet />
          </>
        )}
      </main>
      <PatientSafetyBar />
      <CaregiverHelp />
    </div>
  );
}

export function MemoraPatientLayout() {
  return (
    <PatientProvider>
      <PatientShellInner />
    </PatientProvider>
  );
}
