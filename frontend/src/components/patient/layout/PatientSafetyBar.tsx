import { Coffee, HeartHandshake, Power, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AccessibleButton } from '../accessibility/AccessibleButton';
import { usePatientContext } from '../PatientContext';

export function PatientSafetyBar() {
  const { t, paused, activateBreak, resumeFromBreak, openHelp, stopAndExit, sessionId, token } =
    usePatientContext();

  return (
    <footer className="memora-safety-bar" aria-label="Patient safety and assistance controls">
      <div className="memora-safety-bar-inner">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <AccessibleButton variant="secondary" compact onClick={openHelp}>
            <HeartHandshake size={20} aria-hidden="true" />
            {t.iNeedHelp}
          </AccessibleButton>

          <AccessibleButton
            variant="warm"
            compact
            onClick={() => (paused ? resumeFromBreak() : activateBreak())}
            aria-pressed={paused}
          >
            <Coffee size={20} aria-hidden="true" />
            {paused ? t.resumeActivity : t.takeABreak}
          </AccessibleButton>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <AccessibleButton
            variant="danger"
            compact
            onClick={() => stopAndExit({ sessionId, token, completeSession: false })}
          >
            <Power size={18} aria-hidden="true" />
            {t.stopAndExit}
          </AccessibleButton>

          <Link to="/caregiver/dashboard" style={{ textDecoration: 'none' }}>
            <AccessibleButton variant="surface" compact>
              <ShieldCheck size={18} aria-hidden="true" />
              <span className="memora-hide-mobile">{t.caregiverAccess}</span>
            </AccessibleButton>
          </Link>

          <span
            className="memora-hide-mobile"
            style={{
              fontSize: '0.88rem',
              color: 'var(--memora-text-secondary)',
              marginLeft: '4px',
            }}
          >
            {t.brandName} · {t.tagline}
          </span>
        </div>
      </div>
    </footer>
  );
}
