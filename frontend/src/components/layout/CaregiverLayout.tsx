import {
  BarChart3,
  CalendarClock,
  Film,
  HeartHandshake,
  Images,
  LayoutDashboard,
  Settings,
  UserCheck,
} from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { APP_CONFIG } from '../../app/config';
import { useAppContext } from '../../app/providers';
import { SAMPLE_PATIENTS } from '../../data/sampleData';
import { useAuth } from '../../features/auth/useAuth';
import { usePatientsQuery } from '../../features/caregiver/patient-profile/usePatients';
import { Button } from '../ui/Button';
import { LanguageToggle } from '../ui/LanguageToggle';

export function CaregiverLayout() {
  const { t, patients: samplePatients, selectedPatientId, setSelectedPatientId } = useAppContext();
  const { user, signOut } = useAuth();
  const { data: apiPatients, isLoading: patientsLoading } = usePatientsQuery();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) {
      if (selectedPatientId !== SAMPLE_PATIENTS[0].id) {
        setSelectedPatientId(SAMPLE_PATIENTS[0].id);
      }
      return;
    }

    if (apiPatients && apiPatients.length > 0 && !apiPatients.some((p) => p.id === selectedPatientId)) {
      setSelectedPatientId(apiPatients[0].id);
    }
  }, [user, apiPatients, selectedPatientId, setSelectedPatientId]);

  const navItems = [
    { to: '/caregiver/dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { to: '/caregiver/memories', label: t.navMemories, icon: Images },
    { to: '/caregiver/videos', label: t.navVideos, icon: Film },
    { to: '/caregiver/sessions', label: t.navSessions, icon: CalendarClock },
    { to: '/caregiver/insights', label: t.navInsights, icon: BarChart3 },
    { to: '/caregiver/patient', label: t.navSettings, icon: Settings },
  ];

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--color-surface-subtle)' }}>
      {/* Left Sidebar */}
      <aside
        aria-label="Caregiver navigation"
        style={{
          width: '260px',
          flexShrink: 0,
          background: 'var(--color-white)',
          borderRight: '1px solid var(--color-light-grey)',
          padding: 'var(--space-6) var(--space-4)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 'var(--space-6)',
        }}
      >
        <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
          <Link
            to="/"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: 'var(--color-text-primary)',
              fontWeight: 700,
              fontSize: '1.15rem',
              padding: '0 var(--space-2)',
            }}
          >
            <span
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '12px',
                background: 'var(--color-soft-lavender)',
                color: 'var(--color-accent)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <HeartHandshake size={20} aria-hidden="true" />
            </span>
            <span>{APP_CONFIG.BRAND_NAME}</span>
          </Link>

          <nav style={{ display: 'grid', gap: '6px' }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  style={({ isActive }) => ({
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '11px 14px',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: isActive ? 600 : 500,
                    background: isActive ? 'var(--color-soft-lavender)' : 'transparent',
                    color: isActive ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                    textDecoration: 'none',
                    transition: 'background var(--transition-fast)',
                  })}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div
          style={{
            padding: 'var(--space-4)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-pastel-cyan)',
            display: 'grid',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-info-text)' }}>
            Simplified Patient Mode
          </div>
          <Link to="/experience/demo" style={{ textDecoration: 'none' }}>
            <Button variant="primary" size="sm" style={{ width: '100%' }}>
              <UserCheck size={16} aria-hidden="true" />
              {t.navPatientMode}
            </Button>
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <header
          style={{
            background: 'var(--color-white)',
            borderBottom: '1px solid var(--color-light-grey)',
            padding: 'var(--space-4) var(--space-8)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-4)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <label
              htmlFor="patient-selector"
              style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-text-secondary)' }}
            >
              Active profile:
            </label>
            {user && patientsLoading ? (
              <span style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                Loading profiles...
              </span>
            ) : user && apiPatients && apiPatients.length > 0 ? (
              <select
                id="patient-selector"
                value={apiPatients.some((p) => p.id === selectedPatientId) ? selectedPatientId : apiPatients[0].id}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-white)',
                  fontWeight: 600,
                }}
              >
                {apiPatients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.display_name} ({patient.preferred_language.toUpperCase()})
                  </option>
                ))}
              </select>
            ) : !user ? (
              <select
                id="patient-selector"
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-white)',
                  fontWeight: 600,
                }}
              >
                {samplePatients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.displayName} ({patient.relationship})
                  </option>
                ))}
              </select>
            ) : (
              <Link to="/caregiver/patient" style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                + Create patient profile
              </Link>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <LanguageToggle />
            {user ? (
              <Button variant="secondary" size="sm" onClick={handleSignOut}>
                Sign out
              </Button>
            ) : (
              <Link to="/login">
                <Button variant="secondary" size="sm">
                  {t.signIn}
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main style={{ padding: 'var(--space-8)', flex: 1, maxWidth: '1160px', width: '100%' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
