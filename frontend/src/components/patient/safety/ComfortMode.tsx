import { Coffee, Home, PhoneCall, Play, Power } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AccessibleButton } from '../accessibility/AccessibleButton';
import { usePatientContext } from '../PatientContext';

export function ComfortMode() {
  const {
    t,
    preferences,
    resumeFromBreak,
    openHelp,
    stopAndExit,
    sessionId,
    token,
  } = usePatientContext();
  const navigate = useNavigate();

  const homePath = sessionId
    ? `/experience/${sessionId}${token ? `?token=${encodeURIComponent(token)}` : ''}`
    : '/patient';

  const hasCaregiverContact = Boolean(
    preferences.caregiver_contact_name || preferences.caregiver_contact_phone,
  );

  return (
    <section
      role="status"
      aria-live="polite"
      className="memora-card memora-card-warm"
      style={{
        maxWidth: '680px',
        margin: '24px auto',
        textAlign: 'center',
        padding: '44px 28px',
        display: 'grid',
        gap: '20px',
        justifyItems: 'center',
      }}
    >
      <div
        style={{
          width: '72px',
          height: '72px',
          borderRadius: '9999px',
          background: 'var(--memora-secondary)',
          display: 'grid',
          placeItems: 'center',
          color: 'var(--memora-primary)',
        }}
        aria-hidden="true"
      >
        <Coffee size={36} />
      </div>

      <h1 className="memora-h1">{t.breakTitle}</h1>
      <p className="memora-body" style={{ margin: 0, color: 'var(--memora-text-secondary)', maxWidth: '520px' }}>
        {t.breakSubtitle}
      </p>

      <div
        style={{
          display: 'grid',
          gap: '14px',
          width: '100%',
          maxWidth: '420px',
          marginTop: '8px',
        }}
      >
        <AccessibleButton variant="primary" fullWidth onClick={resumeFromBreak}>
          <Play size={22} aria-hidden="true" />
          {t.resumeActivity}
        </AccessibleButton>

        <AccessibleButton
          variant="secondary"
          fullWidth
          onClick={() => {
            resumeFromBreak();
            navigate(homePath);
          }}
        >
          <Home size={22} aria-hidden="true" />
          {t.returnHome}
        </AccessibleButton>

        {hasCaregiverContact && (
          <AccessibleButton variant="surface" fullWidth onClick={openHelp}>
            <PhoneCall size={22} aria-hidden="true" />
            {t.contactCaregiver}
          </AccessibleButton>
        )}

        <AccessibleButton
          variant="danger"
          fullWidth
          onClick={() => stopAndExit({ sessionId, token, completeSession: false })}
        >
          <Power size={22} aria-hidden="true" />
          {t.stopAndExit}
        </AccessibleButton>
      </div>
    </section>
  );
}
