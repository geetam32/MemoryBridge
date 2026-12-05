import { HeartHandshake, UserCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { APP_CONFIG } from '../../app/config';
import { useAppContext } from '../../app/providers';
import { Button } from '../ui/Button';
import { CAREGIVER_NAV_GROUPS } from './CaregiverNavigationConfig';

interface MobileNavigationDrawerProps {
  open: boolean;
  onClose: () => void;
  unresolvedAlertsCount: number;
}

export function MobileNavigationDrawer({
  open,
  onClose,
  unresolvedAlertsCount,
}: MobileNavigationDrawerProps) {
  const { t } = useAppContext();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="cg-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation"
      onClick={onClose}
    >
      <div className="cg-drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <Link
            to="/"
            onClick={onClose}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: '#FFF9EF',
              fontWeight: 700,
              fontSize: '1.1rem',
              textDecoration: 'none',
            }}
          >
            <span
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: 'var(--color-accent)',
                color: '#FFF9EF',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <HeartHandshake size={18} aria-hidden="true" />
            </span>
            <span>{APP_CONFIG.BRAND_NAME}</span>
          </Link>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            style={{
              minWidth: '44px',
              minHeight: '44px',
              borderRadius: '10px',
              border: '1px solid rgba(234, 210, 168, 0.3)',
              background: 'transparent',
              color: '#FFF9EF',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={20} />
          </button>
        </div>

        <nav style={{ display: 'grid', gap: '6px' }}>
          {CAREGIVER_NAV_GROUPS.map((group) => (
            <div key={group.group} style={{ display: 'grid', gap: '2px' }}>
              <div className="cg-nav-group-label">{group.group}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isAlerts = item.to === '/caregiver/alerts';
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `cg-nav-link ${isActive ? 'cg-nav-link-active' : ''}`.trim()
                    }
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span style={{ flex: 1 }}>{item.label}</span>
                    {isAlerts && unresolvedAlertsCount > 0 && (
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '9999px',
                          background: '#963E37',
                          color: '#FFFFFF',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                        }}
                      >
                        {unresolvedAlertsCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div
          style={{
            marginTop: 'auto',
            padding: '14px',
            borderRadius: '14px',
            background: '#4A3B2C',
            border: '1px solid #634F3B',
            display: 'grid',
            gap: '10px',
          }}
        >
          <Link to="/patient" onClick={onClose} style={{ textDecoration: 'none' }}>
            <Button variant="primary" size="md" style={{ width: '100%' }}>
              <UserCheck size={16} aria-hidden="true" />
              {t.navPatientMode}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
