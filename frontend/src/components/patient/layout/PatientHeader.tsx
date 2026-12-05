import { Coffee, Home, Power, Sparkles } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AccessibleButton } from '../accessibility/AccessibleButton';
import { LanguageSelector } from '../accessibility/LanguageSelector';
import { usePatientContext } from '../PatientContext';

export function PatientHeader() {
  const { t, paused, activateBreak, resumeFromBreak, stopAndExit, sessionId, token } =
    usePatientContext();
  const location = useLocation();
  const navigate = useNavigate();

  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';
  const homePath = sessionId ? `/experience/${sessionId}${tokenQs}` : '/patient';
  const isHome =
    location.pathname === '/patient' ||
    (Boolean(sessionId) && location.pathname === `/experience/${sessionId}`);

  return (
    <header className="memora-header">
      <div className="memora-header-inner">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <span
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'var(--memora-primary)',
                color: '#FFFFFF',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
              aria-hidden="true"
            >
              <Sparkles size={22} />
            </span>
            <div>
              <div
                style={{
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  lineHeight: 1.15,
                  color: 'var(--memora-text-primary)',
                }}
              >
                {t.brandName}
              </div>
              <div
                className="memora-hide-mobile"
                style={{
                  fontSize: '0.88rem',
                  color: 'var(--memora-text-secondary)',
                }}
              >
                {t.memorySpace}
              </div>
            </div>
          </div>

          {!isHome && (
            <AccessibleButton
              variant="secondary"
              compact
              onClick={() => {
                if (paused) resumeFromBreak();
                navigate(homePath);
              }}
            >
              <Home size={18} aria-hidden="true" />
              {t.home}
            </AccessibleButton>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <LanguageSelector compact />

          <div className="memora-hide-mobile" style={{ display: 'flex', gap: '10px' }}>
            <AccessibleButton
              variant="warm"
              compact
              onClick={() => (paused ? resumeFromBreak() : activateBreak())}
              aria-pressed={paused}
            >
              <Coffee size={18} aria-hidden="true" />
              {paused ? t.resumeActivity : t.takeABreak}
            </AccessibleButton>

            <AccessibleButton
              variant="danger"
              compact
              onClick={() => stopAndExit({ sessionId, token, completeSession: false })}
            >
              <Power size={18} aria-hidden="true" />
              {t.stopAndExit}
            </AccessibleButton>
          </div>
        </div>
      </div>
    </header>
  );
}
