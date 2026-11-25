import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthContext, type AuthContextValue } from '../AuthProvider';
import { RequireCaregiver } from '../RequireCaregiver';

function renderWithAuth(authOverrides: Partial<AuthContextValue>) {
  const value: AuthContextValue = {
    session: null,
    user: null,
    loading: false,
    signIn: async () => {},
    signUp: async () => ({ needsEmailConfirmation: false }),
    signOut: async () => {},
    ...authOverrides,
  };

  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/caregiver/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route
            path="/caregiver/dashboard"
            element={
              <RequireCaregiver>
                <div>Protected Caregiver Dashboard</div>
              </RequireCaregiver>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('RequireCaregiver', () => {
  it('redirects unauthenticated users to /login', () => {
    renderWithAuth({ user: null, loading: false });
    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('renders protected content when authenticated', () => {
    renderWithAuth({
      user: { id: 'user-1' } as AuthContextValue['user'],
      loading: false,
    });
    expect(screen.getByText('Protected Caregiver Dashboard')).toBeInTheDocument();
  });
});
