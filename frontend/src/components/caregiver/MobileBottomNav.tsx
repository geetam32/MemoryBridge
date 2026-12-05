import { BellRing, Images, LayoutDashboard, Menu } from 'lucide-react';
import { NavLink } from 'react-router-dom';

interface MobileBottomNavProps {
  onOpenMore: () => void;
  unresolvedAlertsCount: number;
}

export function MobileBottomNav({ onOpenMore, unresolvedAlertsCount }: MobileBottomNavProps) {
  return (
    <nav className="cg-bottom-nav" aria-label="Quick mobile navigation">
      <NavLink
        to="/caregiver/dashboard"
        className={({ isActive }) =>
          `cg-bottom-nav-item ${isActive ? 'cg-bottom-nav-active' : ''}`.trim()
        }
      >
        <LayoutDashboard size={18} aria-hidden="true" />
        <span>Home</span>
      </NavLink>

      <NavLink
        to="/caregiver/memories"
        className={({ isActive }) =>
          `cg-bottom-nav-item ${isActive ? 'cg-bottom-nav-active' : ''}`.trim()
        }
      >
        <Images size={18} aria-hidden="true" />
        <span>Memories</span>
      </NavLink>

      <NavLink
        to="/caregiver/alerts"
        className={({ isActive }) =>
          `cg-bottom-nav-item ${isActive ? 'cg-bottom-nav-active' : ''}`.trim()
        }
        style={{ position: 'relative' }}
      >
        <BellRing size={18} aria-hidden="true" />
        <span>
          Alerts{unresolvedAlertsCount > 0 ? ` (${unresolvedAlertsCount})` : ''}
        </span>
      </NavLink>

      <button type="button" onClick={onOpenMore} className="cg-bottom-nav-item">
        <Menu size={18} aria-hidden="true" />
        <span>More</span>
      </button>
    </nav>
  );
}
