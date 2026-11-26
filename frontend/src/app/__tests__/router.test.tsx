import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthContext, type AuthContextValue } from '../../features/auth/AuthProvider';
import { RequireCaregiver } from '../../features/auth/RequireCaregiver';

function createTestRouter(initialPath: string) {
  return createMemoryRouter(
    [
      { path: '/', element: <div>Landing Page</div> },
      { path: '/login', element: <div>Login Page</div> },
      { path: '/register', element: <div>Register Page</div> },
      {
        path: '/caregiver',
        element: (
          <RequireCaregiver>
            <div>Caregiver Layout Shell</div>
          </RequireCaregiver>
        ),
        children: [
          { path: 'dashboard', element: <div>Caregiver Dashboard Content</div> },
        ],
      },
      {
        path: '/experience/:sessionId',
        element: <div>Patient Layout Shell</div>,
        children: [
          { index: true, element: <div>Patient Experience Content</div> },
        ],
      },
    ],
    { initialEntries: [initialPath] },
  );
}

function renderWithAuth(router: ReturnType<typeof createTestRouter>, authOverrides: Partial<AuthContextValue>) {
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
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  );
}

describe('Route Protection & Accessibility', () => {
  it('redirects unauthenticated user accessing /caregiver/dashboard to /login', () => {
    const router = createTestRouter('/caregiver/dashboard');
    renderWithAuth(router, { user: null, loading: false });

    expect(screen.getByText('Login Page')).toBeInTheDocument();
    expect(screen.queryByText('Caregiver Dashboard Content')).not.toBeInTheDocument();
  });

  it('allows authenticated caregiver accessing /caregiver/dashboard', () => {
    const router = createTestRouter('/caregiver/dashboard');
    renderWithAuth(router, {
      user: { id: 'caregiver-1' } as AuthContextValue['user'],
      loading: false,
    });

    expect(screen.getByText('Caregiver Layout Shell')).toBeInTheDocument();
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });

  it('allows unauthenticated access to public patient experience at /experience/demo', () => {
    const router = createTestRouter('/experience/demo');
    renderWithAuth(router, { user: null, loading: false });

    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
    expect(screen.getByText('Patient Layout Shell')).toBeInTheDocument();
  });

  it('allows unauthenticated access to public landing page at /', () => {
    const router = createTestRouter('/');
    renderWithAuth(router, { user: null, loading: false });

    expect(screen.getByText('Landing Page')).toBeInTheDocument();
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });
});
