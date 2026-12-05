import { ChevronLeft, ChevronRight, HeartHandshake, UserCheck } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { APP_CONFIG } from '../../app/config';
import { useAppContext } from '../../app/providers';
import { Button } from '../ui/Button';
import { CAREGIVER_NAV_GROUPS } from './CaregiverNavigationConfig';

interface CaregiverSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  unresolvedAlertsCount: number;
}

export function CaregiverSidebar({
  collapsed,
  onToggleCollapse,
  unresolvedAlertsCount,
}: CaregiverSidebarProps) {
  const { t } = useAppContext();

  return (
    <aside
      aria-label="Caregiver navigation"
      className={`cg-sidebar ${collapsed ? 'cg-sidebar-collapsed' : ''}`.trim()}
    >
      <div style={{ display: 'grid', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', gap: '8px' }}>
          <Link
            to="/"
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
                width: '36px',
                height: '36px',
                borderRadius: '12px',
                background: 'var(--color-accent)',
                color: '#FFF9EF',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <HeartHandshake size={20} aria-hidden="true" />
            </span>
            {!collapsed && <span>{APP_CONFIG.BRAND_NAME}</span>}
          </Link>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            style={{
              background: 'rgba(234, 210, 168, 0.12)',
              border: '1px solid rgba(234, 210, 168, 0.25)',
              color: '#EAD2A8',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        <nav style={{ display: 'grid', gap: '4px' }}>
          {CAREGIVER_NAV_GROUPS.map((group) => (
            <div key={group.group} style={{ display: 'grid', gap: '2px' }}>
              {!collapsed && <div className="cg-nav-group-label">{group.group}</div>}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isAlerts = item.to === '/caregiver/alerts';
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `cg-nav-link ${isActive ? 'cg-nav-link-active' : ''}`.trim()
                    }
                    style={{ justifyContent: collapsed ? 'center' : 'flex-start' }}
                  >
                    <Icon size={18} aria-hidden="true" />
                    {!collapsed && <span style={{ flex: 1 }}>{item.label}</span>}
                    {!collapsed && isAlerts && unresolvedAlertsCount > 0 && (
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
      </div>

      {!collapsed && (
        <div
          style={{
            padding: '14px',
            borderRadius: '14px',
            background: '#4A3B2C',
            border: '1px solid #634F3B',
            display: 'grid',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#EAD2A8' }}>
            Patient Companion Mode
          </div>
          <Link to="/patient" style={{ textDecoration: 'none' }}>
            <Button variant="primary" size="sm" style={{ width: '100%' }}>
              <UserCheck size={16} aria-hidden="true" />
              {t.navPatientMode}
            </Button>
          </Link>
        </div>
      )}
    </aside>
  );
}
