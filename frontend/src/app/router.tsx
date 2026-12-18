import { lazy } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { CaregiverLayout } from '../components/layout/CaregiverLayout';
import { PatientLayout } from '../components/layout/PatientLayout';
import { LandingPage } from '../features/auth/LandingPage';
import { RequireCaregiver } from '../features/auth/RequireCaregiver';
import { LazyRoute } from './LazyRoute';

// Public auth routes
const LoginPage = lazy(() =>
  import('../features/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('../features/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);

// P0 heavy caregiver routes (recharts, ForceGraphCanvas)
const InsightsPage = lazy(() =>
  import('../features/caregiver/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })),
);
const MemoryGraphPage = lazy(() =>
  import('../features/caregiver/memory-graph/MemoryGraphPage').then((m) => ({
    default: m.MemoryGraphPage,
  })),
);

// P1 caregiver routes
const EverydayCare = lazy(() =>
  import('../features/everyday/EverydayCare').then((m) => ({ default: m.EverydayCare })),
);
const DashboardPage = lazy(() =>
  import('../features/caregiver/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
);
const PatientProfilePage = lazy(() =>
  import('../features/caregiver/patient-profile/PatientProfilePage').then((m) => ({
    default: m.PatientProfilePage,
  })),
);
const FamilyManagementPage = lazy(() =>
  import('../features/caregiver/family/FamilyManagementPage').then((m) => ({
    default: m.FamilyManagementPage,
  })),
);
const CelebrationsManagementPage = lazy(() =>
  import('../features/caregiver/celebrations/CelebrationsManagementPage').then((m) => ({
    default: m.CelebrationsManagementPage,
  })),
);
const MemoryLibraryPage = lazy(() =>
  import('../features/caregiver/memory-library/MemoryLibraryPage').then((m) => ({
    default: m.MemoryLibraryPage,
  })),
);
const MemoryReviewPage = lazy(() =>
  import('../features/caregiver/memory-review/MemoryReviewPage').then((m) => ({
    default: m.MemoryReviewPage,
  })),
);
const LifeTimelinePage = lazy(() =>
  import('../features/caregiver/timeline/LifeTimelinePage').then((m) => ({
    default: m.LifeTimelinePage,
  })),
);
const MemoryVideosPage = lazy(() =>
  import('../features/caregiver/memory-videos/MemoryVideosPage').then((m) => ({
    default: m.MemoryVideosPage,
  })),
);
const ApprovalCenterPage = lazy(() =>
  import('../features/caregiver/approvals/ApprovalCenterPage').then((m) => ({
    default: m.ApprovalCenterPage,
  })),
);
const SessionsPage = lazy(() =>
  import('../features/caregiver/sessions/SessionsPage').then((m) => ({
    default: m.SessionsPage,
  })),
);
const CompanionManagementPage = lazy(() =>
  import('../features/caregiver/companion/CompanionManagementPage').then((m) => ({
    default: m.CompanionManagementPage,
  })),
);
const HelpAlertsPage = lazy(() =>
  import('../features/caregiver/alerts/HelpAlertsPage').then((m) => ({
    default: m.HelpAlertsPage,
  })),
);
const SettingsPage = lazy(() =>
  import('../features/caregiver/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
);

// P1 patient routes
const PatientDashboardPage = lazy(() =>
  import('../features/patient/experience/PatientDashboardPage').then((m) => ({
    default: m.PatientDashboardPage,
  })),
);
const PatientExperiencePage = lazy(() =>
  import('../features/patient/experience/PatientExperiencePage').then((m) => ({
    default: m.PatientExperiencePage,
  })),
);
const MemoryViewerPage = lazy(() =>
  import('../features/patient/memory-viewer/MemoryViewerPage').then((m) => ({
    default: m.MemoryViewerPage,
  })),
);
const VoiceCompanionPage = lazy(() =>
  import('../features/patient/voice-companion/VoiceCompanionPage').then((m) => ({
    default: m.VoiceCompanionPage,
  })),
);
const FamilyAlbumPage = lazy(() =>
  import('../features/patient/family-album/FamilyAlbumPage').then((m) => ({
    default: m.FamilyAlbumPage,
  })),
);
const GuidedMemoryJourneyPage = lazy(() =>
  import('../features/patient/guided-journey/GuidedMemoryJourneyPage').then((m) => ({
    default: m.GuidedMemoryJourneyPage,
  })),
);

const DesignSystemPreviewPage = import.meta.env.DEV
  ? lazy(() =>
      import('../features/dev/DesignSystemPreviewPage').then((m) => ({
        default: m.DesignSystemPreviewPage,
      })),
    )
  : null;

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  {
    path: '/login',
    element: (
      <LazyRoute variant="public">
        <LoginPage />
      </LazyRoute>
    ),
  },
  {
    path: '/register',
    element: (
      <LazyRoute variant="public">
        <RegisterPage />
      </LazyRoute>
    ),
  },
  {
    path: '/caregiver',
    element: (
      <RequireCaregiver>
        <CaregiverLayout />
      </RequireCaregiver>
    ),
    children: [
      { index: true, element: <Navigate to="/caregiver/dashboard" replace /> },
      {
        path: 'everyday',
        element: (
          <LazyRoute variant="caregiver">
            <EverydayCare />
          </LazyRoute>
        ),
      },
      {
        path: 'dashboard',
        element: (
          <LazyRoute variant="caregiver">
            <DashboardPage />
          </LazyRoute>
        ),
      },
      {
        path: 'patient',
        element: (
          <LazyRoute variant="caregiver">
            <PatientProfilePage />
          </LazyRoute>
        ),
      },
      {
        path: 'family',
        element: (
          <LazyRoute variant="caregiver">
            <FamilyManagementPage />
          </LazyRoute>
        ),
      },
      {
        path: 'celebrations',
        element: (
          <LazyRoute variant="caregiver">
            <CelebrationsManagementPage />
          </LazyRoute>
        ),
      },
      {
        path: 'memories',
        element: (
          <LazyRoute variant="caregiver">
            <MemoryLibraryPage />
          </LazyRoute>
        ),
      },
      {
        path: 'memories/:id',
        element: (
          <LazyRoute variant="caregiver">
            <MemoryReviewPage />
          </LazyRoute>
        ),
      },
      {
        path: 'memory-graph',
        element: (
          <LazyRoute variant="caregiver">
            <MemoryGraphPage />
          </LazyRoute>
        ),
      },
      {
        path: 'timeline',
        element: (
          <LazyRoute variant="caregiver">
            <LifeTimelinePage />
          </LazyRoute>
        ),
      },
      {
        path: 'videos',
        element: (
          <LazyRoute variant="caregiver">
            <MemoryVideosPage />
          </LazyRoute>
        ),
      },
      {
        path: 'approvals',
        element: (
          <LazyRoute variant="caregiver">
            <ApprovalCenterPage />
          </LazyRoute>
        ),
      },
      {
        path: 'sessions',
        element: (
          <LazyRoute variant="caregiver">
            <SessionsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'companion',
        element: (
          <LazyRoute variant="caregiver">
            <CompanionManagementPage />
          </LazyRoute>
        ),
      },
      {
        path: 'insights',
        element: (
          <LazyRoute variant="caregiver">
            <InsightsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'alerts',
        element: (
          <LazyRoute variant="caregiver">
            <HelpAlertsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'settings',
        element: (
          <LazyRoute variant="caregiver">
            <SettingsPage />
          </LazyRoute>
        ),
      },
    ],
  },
  {
    path: '/patient',
    element: <PatientLayout />,
    children: [
      {
        index: true,
        element: (
          <LazyRoute variant="patient">
            <PatientDashboardPage />
          </LazyRoute>
        ),
      },
    ],
  },
  {
    path: '/experience/:sessionId',
    element: <PatientLayout />,
    children: [
      {
        index: true,
        element: (
          <LazyRoute variant="patient">
            <PatientExperiencePage />
          </LazyRoute>
        ),
      },
      {
        path: 'memory',
        element: (
          <LazyRoute variant="patient">
            <MemoryViewerPage />
          </LazyRoute>
        ),
      },
      {
        path: 'talk',
        element: (
          <LazyRoute variant="patient">
            <VoiceCompanionPage />
          </LazyRoute>
        ),
      },
      {
        path: 'family',
        element: (
          <LazyRoute variant="patient">
            <FamilyAlbumPage />
          </LazyRoute>
        ),
      },
      {
        path: 'journey',
        element: (
          <LazyRoute variant="patient">
            <GuidedMemoryJourneyPage />
          </LazyRoute>
        ),
      },
    ],
  },
  ...(import.meta.env.DEV && DesignSystemPreviewPage
    ? [
        {
          path: '/dev/design-system',
          element: (
            <LazyRoute variant="public">
              <DesignSystemPreviewPage />
            </LazyRoute>
          ),
        },
      ]
    : []),
]);
