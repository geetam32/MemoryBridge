import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { lazy } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PatientProvider } from '../../components/patient/PatientContext';
import { AuthContext, type AuthContextValue } from '../../features/auth/AuthProvider';
import { RequireCaregiver } from '../../features/auth/RequireCaregiver';
import { LazyRoute } from '../LazyRoute';

function createPendingComponent() {
  return lazy(() => new Promise<{ default: () => JSX.Element }>(() => {}));
}

function ThrowingComponent(): JSX.Element {
  throw new Error('ChunkLoadError: Loading chunk 42 failed.');
}

function renderWithAuth(initialPath: string, authOverrides: Partial<AuthContextValue>, element: JSX.Element) {
  const value: AuthContextValue = {
    session: null,
    user: null,
    caregiver: null,
    loading: false,
    signIn: async () => {},
    signUp: async () => ({ needsEmailConfirmation: false }),
    signOut: async () => {},
    refreshProfile: async () => {},
    ...authOverrides,
  };

  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[initialPath]}>{element}</MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('LazyRoute', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders accessible English loading fallback while caregiver lazy route is pending', () => {
    const PendingPage = createPendingComponent();

    render(
      <LazyRoute variant="caregiver">
        <PendingPage />
      </LazyRoute>,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Loading view...')).toBeInTheDocument();
  });

  it('renders localized Telugu loading fallback when language is te', () => {
    const PendingPage = createPendingComponent();

    render(
      <LazyRoute variant="caregiver" language="te">
        <PendingPage />
      </LazyRoute>,
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('పేజీ లోడ్ అవుతోంది...')).toBeInTheDocument();
  });

  it('renders patient loading fallback inside PatientProvider', () => {
    const PendingPage = createPendingComponent();

    render(
      <MemoryRouter initialEntries={['/experience/demo']}>
        <PatientProvider>
          <LazyRoute variant="patient">
            <PendingPage />
          </LazyRoute>
        </PatientProvider>
      </MemoryRouter>,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
  });

  it('renders resolved lazy route content', async () => {
    const ResolvedPage = lazy(async () => ({
      default: () => <div>Insights Loaded</div>,
    }));

    render(
      <LazyRoute variant="caregiver">
        <ResolvedPage />
      </LazyRoute>,
    );

    expect(await screen.findByText('Insights Loaded')).toBeInTheDocument();
  });

  it('catches chunk load failures in ErrorBoundary and supports retry without blank screen', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onRetry = vi.fn();
    let shouldThrow = true;

    function FlakyLazyChild() {
      if (shouldThrow) {
        return <ThrowingComponent />;
      }
      return <div>Recovered Route</div>;
    }

    render(
      <LazyRoute variant="caregiver" onRetry={onRetry}>
        <FlakyLazyChild />
      </LazyRoute>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByText('Unable to load this view. Please check your connection and try again.'),
    ).toBeInTheDocument();

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Recovered Route')).toBeInTheDocument();
  });

  it('renders patient error fallback inside PatientProvider when a patient lazy route fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={['/experience/demo']}>
        <PatientProvider>
          <LazyRoute variant="patient">
            <ThrowingComponent />
          </LazyRoute>
        </PatientProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('preserves RequireCaregiver protection around lazy caregiver routes', async () => {
    const LazyInsights = lazy(async () => ({
      default: () => <div>Caregiver Insights Route</div>,
    }));

    const routes = (
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route
          path="/caregiver/insights"
          element={
            <RequireCaregiver>
              <LazyRoute variant="caregiver">
                <LazyInsights />
              </LazyRoute>
            </RequireCaregiver>
          }
        />
      </Routes>
    );

    const unauthView = renderWithAuth('/caregiver/insights', { user: null, loading: false }, routes);
    expect(screen.getByText('Login Page')).toBeInTheDocument();
    unauthView.unmount();

    renderWithAuth(
      '/caregiver/insights',
      { user: { id: 'cg-1' } as AuthContextValue['user'], loading: false },
      routes,
    );
    expect(await screen.findByText('Caregiver Insights Route')).toBeInTheDocument();
  });
});
