import { BellRing, LogOut, Menu, Settings } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppContext } from '../../app/providers';
import { useAuth } from '../../features/auth/useAuth';
import { usePatientsQuery } from '../../features/caregiver/patient-profile/usePatients';
import { Button } from '../ui/Button';
import { LanguageToggle } from '../ui/LanguageToggle';
import { CaregiverThemeToggle } from './CaregiverThemeToggle';

interface CaregiverHeaderProps {
  onOpenMobileMenu: () => void;
  unresolvedAlertsCount: number;
}

export function CaregiverHeader({ onOpenMobileMenu, unresolvedAlertsCount }: CaregiverHeaderProps) {
  const { t, selectedPatientId, setSelectedPatientId } = useAppContext();
  const { user, signOut } = useAuth();
  const { data: apiPatients, isLoading: patientsLoading } = usePatientsQuery();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <header className="cg-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', minWidth: 0 }}>
        <button
          type="button"
          className="cg-mobile-only"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          style={{
            minWidth: '44px',
            minHeight: '44px',
            borderRadius: '10px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Menu size={20} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <label
            htmlFor="patient-selector"
            className="cg-desktop-only"
            style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-text-secondary)' }}
          >
            Active profile:
          </label>
          {user && patientsLoading ? (
            <span style={{ fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>Loading...</span>
          ) : user && apiPatients && apiPatients.length > 0 ? (
            <select
              id="patient-selector"
              aria-label="Active patient profile"
              value={apiPatients.some((p) => p.id === selectedPatientId) ? selectedPatientId : apiPatients[0].id}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              style={{
                padding: '8px 12px',
                minHeight: '40px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--color-border)',
                background: 'var(--color-white)',
                fontWeight: 600,
                maxWidth: '220px',
              }}
            >
              {apiPatients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.display_name} ({patient.preferred_language.toUpperCase()})
                </option>
              ))}
            </select>
          ) : (
            <Link to="/caregiver/patient" style={{ fontSize: '0.9rem', fontWeight: 600 }}>
              + Create patient profile
            </Link>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <Link
          to="/caregiver/alerts"
          aria-label={`Help and Alerts (${unresolvedAlertsCount} unresolved)`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            minHeight: '40px',
            padding: '6px 12px',
            borderRadius: '10px',
            border: '1px solid var(--color-border)',
            background: unresolvedAlertsCount > 0 ? 'var(--color-danger-bg)' : 'var(--color-surface)',
            color: unresolvedAlertsCount > 0 ? 'var(--color-danger)' : 'var(--color-text-primary)',
            fontWeight: 600,
            fontSize: '0.88rem',
            textDecoration: 'none',
          }}
        >
          <BellRing size={16} aria-hidden="true" />
          <span className="cg-desktop-only">Alerts</span>
          {unresolvedAlertsCount > 0 && <span>({unresolvedAlertsCount})</span>}
        </Link>

        <div className="cg-desktop-only">
          <LanguageToggle />
        </div>

        <CaregiverThemeToggle />

        <Link to="/caregiver/settings" className="cg-desktop-only" aria-label="Settings">
          <Button variant="secondary" size="sm">
            <Settings size={15} aria-hidden="true" />
          </Button>
        </Link>

        {user ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            {user.email && (
              <span
                className="cg-desktop-only"
                title={user.email}
                style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {user.email}
              </span>
            )}
            <Button variant="secondary" size="sm" onClick={handleSignOut}>
              <LogOut size={15} aria-hidden="true" />
              <span className="cg-desktop-only">Sign out</span>
            </Button>
          </div>
        ) : (
          <Link to="/login">
            <Button variant="secondary" size="sm">
              {t.signIn}
            </Button>
          </Link>
        )}
      </div>
    </header>
  );
}
