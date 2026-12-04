import { Navigate, createBrowserRouter } from 'react-router-dom';
import { CaregiverLayout } from '../components/layout/CaregiverLayout';
import { PatientLayout } from '../components/layout/PatientLayout';
import { LandingPage } from '../features/auth/LandingPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { RequireCaregiver } from '../features/auth/RequireCaregiver';
import { DashboardPage } from '../features/caregiver/dashboard/DashboardPage';
import { InsightsPage } from '../features/caregiver/insights/InsightsPage';
import { MemoryLibraryPage } from '../features/caregiver/memory-library/MemoryLibraryPage';
import { MemoryReviewPage } from '../features/caregiver/memory-review/MemoryReviewPage';
import { MemoryVideosPage } from '../features/caregiver/memory-videos/MemoryVideosPage';
import { PatientProfilePage } from '../features/caregiver/patient-profile/PatientProfilePage';
import { SessionsPage } from '../features/caregiver/sessions/SessionsPage';
import { PatientExperiencePage } from '../features/patient/experience/PatientExperiencePage';
import { PatientDashboardPage } from '../features/patient/experience/PatientDashboardPage';
import { MemoryViewerPage } from '../features/patient/memory-viewer/MemoryViewerPage';
import { VoiceCompanionPage } from '../features/patient/voice-companion/VoiceCompanionPage';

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
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'patient', element: <PatientProfilePage /> },
      { path: 'memories', element: <MemoryLibraryPage /> },
      { path: 'memories/:id', element: <MemoryReviewPage /> },
      { path: 'videos', element: <MemoryVideosPage /> },
      { path: 'sessions', element: <SessionsPage /> },
      { path: 'insights', element: <InsightsPage /> },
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
    ],
  },
]);
