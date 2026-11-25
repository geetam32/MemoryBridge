import { PauseCircle, Power } from 'lucide-react';
import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { APP_CONFIG } from '../../app/config';
import { useAppContext } from '../../app/providers';
import { Button } from '../ui/Button';
import { LanguageToggle } from '../ui/LanguageToggle';

/**
 * Separate patient-facing layout with NO caregiver management navigation,
 * large touch targets, high contrast, and always-visible Pause / Stop controls.
 */
export function PatientLayout() {
  const { t, selectedPatient } = useAppContext();
  const [paused, setPaused] = useState(false);
  const navigate = useNavigate();

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(180deg, #ffffff 0%, #f4f7fb 100%)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <header
        style={{
          background: 'var(--color-white)',
          borderBottom: '2px solid var(--color-light-grey)',
          padding: 'var(--space-4) var(--space-6)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
        }}
      >
        <div>
          <span style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            {APP_CONFIG.BRAND_NAME}
          </span>
          <span
            style={{
              marginLeft: '12px',
              fontSize: '1rem',
              color: 'var(--color-text-secondary)',
            }}
          >
            • {selectedPatient.displayName}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
          <LanguageToggle />
          <Button
            variant={paused ? 'primary' : 'soft'}
            size="lg"
            onClick={() => setPaused((prev) => !prev)}
            aria-pressed={paused}
          >
            <PauseCircle size={22} aria-hidden="true" />
            {paused ? 'Resume' : t.pause}
          </Button>
          <Button variant="danger" size="lg" onClick={() => navigate('/')}>
            <Power size={22} aria-hidden="true" />
            {t.stop}
          </Button>
        </div>
      </header>

      <main
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 'var(--space-8) var(--space-6)',
        }}
      >
        <div style={{ width: '100%', maxWidth: '920px' }}>
          {paused ? (
            <div
              role="status"
              style={{
                background: 'var(--color-light-peach)',
                padding: 'var(--space-10)',
                borderRadius: 'var(--radius-xl)',
                textAlign: 'center',
                boxShadow: 'var(--shadow-md)',
              }}
            >
              <h1 style={{ fontSize: '2rem', marginTop: 0 }}>Activity Paused</h1>
              <p style={{ fontSize: '1.25rem', color: 'var(--color-text-primary)' }}>
                Take your time. You can continue whenever you feel ready.
              </p>
              <Button size="xl" variant="primary" onClick={() => setPaused(false)}>
                Continue
              </Button>
            </div>
          ) : (
            <Outlet />
          )}
        </div>
      </main>
    </div>
  );
}
