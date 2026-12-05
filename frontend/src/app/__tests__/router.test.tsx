import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthContext, type AuthContextValue } from '../../features/auth/AuthProvider';
import { RequireCaregiver } from '../../features/auth/RequireCaregiver';

function TestAppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<div>Landing Page</div>} />
      <Route path="/login" element={<div>Login Page</div>} />
      <Route path="/register" element={<div>Register Page</div>} />
      <Route
        path="/caregiver/dashboard"
        element={
          <RequireCaregiver>
            <div>Caregiver Layout Shell</div>
          </RequireCaregiver>
        }
      />
      <Route path="/experience/:sessionId" element={<div>Patient Layout Shell</div>} />
    </Routes>
  );
}

function renderWithAuth(initialPath: string, authOverrides: Partial<AuthContextValue>) {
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
      <MemoryRouter initialEntries={[initialPath]}>
        <TestAppRoutes />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('Route Protection & Accessibility', () => {
  it('redirects unauthenticated user accessing /caregiver/dashboard to /login', () => {
    renderWithAuth('/caregiver/dashboard', { user: null, loading: false });

    expect(screen.getByText('Login Page')).toBeInTheDocument();
    expect(screen.queryByText('Caregiver Layout Shell')).not.toBeInTheDocument();
  });

  it('allows authenticated caregiver accessing /caregiver/dashboard', () => {
    renderWithAuth('/caregiver/dashboard', {
      user: { id: 'caregiver-1' } as AuthContextValue['user'],
      loading: false,
    });

    expect(screen.getByText('Caregiver Layout Shell')).toBeInTheDocument();
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });

  it('allows unauthenticated access to public patient experience at /experience/demo', () => {
    renderWithAuth('/experience/demo', { user: null, loading: false });

    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
    expect(screen.getByText('Patient Layout Shell')).toBeInTheDocument();
  });

  it('allows unauthenticated access to public landing page at /', () => {
    renderWithAuth('/', { user: null, loading: false });

    expect(screen.getByText('Landing Page')).toBeInTheDocument();
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });
});
