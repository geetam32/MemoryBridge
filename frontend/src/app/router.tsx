import { Navigate, createBrowserRouter } from 'react-router-dom';
import { CaregiverLayout } from '../components/layout/CaregiverLayout';
import { PatientLayout } from '../components/layout/PatientLayout';
import { LandingPage } from '../features/auth/LandingPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { RequireCaregiver } from '../features/auth/RequireCaregiver';
import { HelpAlertsPage } from '../features/caregiver/alerts/HelpAlertsPage';
import { ApprovalCenterPage } from '../features/caregiver/approvals/ApprovalCenterPage';
import { CompanionManagementPage } from '../features/caregiver/companion/CompanionManagementPage';
import { DashboardPage } from '../features/caregiver/dashboard/DashboardPage';
import { FamilyManagementPage } from '../features/caregiver/family/FamilyManagementPage';
import { InsightsPage } from '../features/caregiver/insights/InsightsPage';
import { MemoryLibraryPage } from '../features/caregiver/memory-library/MemoryLibraryPage';
import { MemoryGraphPage } from '../features/caregiver/memory-graph/MemoryGraphPage';
import { MemoryReviewPage } from '../features/caregiver/memory-review/MemoryReviewPage';
import { MemoryVideosPage } from '../features/caregiver/memory-videos/MemoryVideosPage';
import { PatientProfilePage } from '../features/caregiver/patient-profile/PatientProfilePage';
import { SessionsPage } from '../features/caregiver/sessions/SessionsPage';
import { SettingsPage } from '../features/caregiver/settings/SettingsPage';
import { LifeTimelinePage } from '../features/caregiver/timeline/LifeTimelinePage';
import { PatientExperiencePage } from '../features/patient/experience/PatientExperiencePage';
import { PatientDashboardPage } from '../features/patient/experience/PatientDashboardPage';
import { FamilyAlbumPage } from '../features/patient/family-album/FamilyAlbumPage';
import { GuidedMemoryJourneyPage } from '../features/patient/guided-journey/GuidedMemoryJourneyPage';
import { MemoryViewerPage } from '../features/patient/memory-viewer/MemoryViewerPage';
import { VoiceCompanionPage } from '../features/patient/voice-companion/VoiceCompanionPage';

import { EverydayCare } from '../features/everyday/EverydayCare';

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  {
    path: '/caregiver',
    element: (
      <RequireCaregiver>
        <CaregiverLayout />
      </RequireCaregiver>
    ),
    children: [
      { index: true, element: <Navigate to="/caregiver/dashboard" replace /> },
      { path: 'everyday', element: <EverydayCare /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'patient', element: <PatientProfilePage /> },
      { path: 'family', element: <FamilyManagementPage /> },
      { path: 'memories', element: <MemoryLibraryPage /> },
      { path: 'memories/:id', element: <MemoryReviewPage /> },
      { path: 'memory-graph', element: <MemoryGraphPage /> },
      { path: 'timeline', element: <LifeTimelinePage /> },
      { path: 'videos', element: <MemoryVideosPage /> },
      { path: 'approvals', element: <ApprovalCenterPage /> },
      { path: 'sessions', element: <SessionsPage /> },
      { path: 'companion', element: <CompanionManagementPage /> },
      { path: 'insights', element: <InsightsPage /> },
      { path: 'alerts', element: <HelpAlertsPage /> },
      { path: 'settings', element: <SettingsPage /> },
    ],
  },
  {
    path: '/patient',
    element: <PatientLayout />,
    children: [
      { index: true, element: <PatientDashboardPage /> },
    ],
  },
  {
    path: '/experience/:sessionId',
    element: <PatientLayout />,
    children: [
      { index: true, element: <PatientExperiencePage /> },
      { path: 'memory', element: <MemoryViewerPage /> },
      { path: 'talk', element: <VoiceCompanionPage /> },
      { path: 'family', element: <FamilyAlbumPage /> },
      { path: 'journey', element: <GuidedMemoryJourneyPage /> },
    ],
  },
]);
