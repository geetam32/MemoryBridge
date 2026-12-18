import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAppContext } from '../../app/providers';
import { useAuth } from '../../features/auth/useAuth';
import { usePatientsQuery } from '../../features/caregiver/patient-profile/usePatients';
import { useHelpRequestsQuery, useNotificationsQuery } from '../../lib/api/hooks';
import { CaregiverHeader } from '../caregiver/CaregiverHeader';
import { CaregiverIncomingCallBanner } from '../caregiver/CaregiverIncomingCallBanner';
import { CaregiverSidebar } from '../caregiver/CaregiverSidebar';
import { MobileBottomNav } from '../caregiver/MobileBottomNav';
import { MobileNavigationDrawer } from '../caregiver/MobileNavigationDrawer';
import '../../features/everyday/everyday.css';

export function CaregiverLayout() {
  const { selectedPatientId, setSelectedPatientId, caregiverTheme } = useAppContext();
  const { user } = useAuth();
  const { data: apiPatients } = usePatientsQuery();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!user) {
      if (selectedPatientId !== '') {
        setSelectedPatientId('');
      }
      return;
    }

    if (apiPatients && apiPatients.length > 0 && !apiPatients.some((p) => p.id === selectedPatientId)) {
      setSelectedPatientId(apiPatients[0].id);
    }
  }, [user, apiPatients, selectedPatientId, setSelectedPatientId]);

  const activeId = selectedPatientId || apiPatients?.[0]?.id || null;
  const helpQuery = useHelpRequestsQuery(activeId);
  const notificationsQuery = useNotificationsQuery(Boolean(user));

  const openHelpCount = (helpQuery.data ?? []).filter((r) => r.status === 'open').length;
  const unreadNotifCount = (notificationsQuery.data ?? []).filter((n) => !n.is_read).length;
  const unresolvedAlertsCount = openHelpCount + unreadNotifCount;

  return (
    <div className="cg-shell" data-caregiver-theme={caregiverTheme}>
      <CaregiverSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        unresolvedAlertsCount={unresolvedAlertsCount}
      />

      <MobileNavigationDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        unresolvedAlertsCount={unresolvedAlertsCount}
      />

      <div className="cg-main-col">
        <CaregiverHeader
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          unresolvedAlertsCount={unresolvedAlertsCount}
        />

        <main className="cg-main">
          <CaregiverIncomingCallBanner patientId={activeId} />
          <Outlet />
        </main>
      </div>

      <MobileBottomNav
        onOpenMore={() => setMobileMenuOpen(true)}
        unresolvedAlertsCount={unresolvedAlertsCount}
      />
    </div>
  );
}
