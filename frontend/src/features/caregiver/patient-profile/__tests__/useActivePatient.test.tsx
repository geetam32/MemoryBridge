import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../../app/providers';
import type { ApiPatient } from '../../../../types';
import { AuthContext, type AuthContextValue } from '../../../auth/AuthProvider';
import { resolveActivePatient, useActivePatient } from '../useActivePatient';

const PATIENT_A: ApiPatient = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  display_name: 'Lakshmi',
  preferred_language: 'en',
  accessibility_preferences: {
    large_text: true,
    high_contrast: false,
    reduced_motion: false,
    notes: '',
  },
  created_by: 'user-1',
  created_at: '2026-11-26T00:00:00Z',
  updated_at: '2026-11-26T00:00:00Z',
};

const PATIENT_B: ApiPatient = {
  ...PATIENT_A,
  id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  display_name: 'Padma',
};

const mockUsePatientsQuery = vi.fn();

vi.mock('../usePatients', () => ({
  usePatientsQuery: () => mockUsePatientsQuery(),
}));

function Probe() {
  const { activePatientId, status, setSelectedPatientId } = useActivePatient();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="patient-id">{activePatientId ?? 'none'}</span>
      <button onClick={() => setSelectedPatientId(PATIENT_B.id)}>switch</button>
    </div>
  );
}

function renderProbe(user: AuthContextValue['user']) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const authValue: AuthContextValue = {
    session: null,
    user,
    caregiver: null,
    loading: false,
    signIn: async () => {},
    signUp: async () => ({ needsEmailConfirmation: false }),
    signOut: async () => {},
    refreshProfile: async () => {},
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AppProviders>
        <AuthContext.Provider value={authValue}>
          <Probe />
        </AuthContext.Provider>
      </AppProviders>
    </QueryClientProvider>,
  );
}

describe('resolveActivePatient & useActivePatient', () => {
  it('never returns placeholder pat-1 when unauthenticated, loading, or empty', () => {
    expect(
      resolveActivePatient({
        isAuthenticated: false,
        patients: [PATIENT_A],
        patientsLoading: false,
        selectedPatientId: 'pat-1',
      }),
    ).toEqual({ activePatientId: null, activePatient: null, status: 'unauthenticated' });

    expect(
      resolveActivePatient({
        isAuthenticated: true,
        patients: undefined,
        patientsLoading: true,
        selectedPatientId: 'pat-1',
      }),
    ).toEqual({ activePatientId: null, activePatient: null, status: 'loading' });

    expect(
      resolveActivePatient({
        isAuthenticated: true,
        patients: [],
        patientsLoading: false,
        selectedPatientId: 'pat-1',
      }),
    ).toEqual({ activePatientId: null, activePatient: null, status: 'empty' });
  });

  it('resolves backend patient, switches patients, and resets on sign-out', () => {
    mockUsePatientsQuery.mockReturnValue({ data: undefined, isLoading: true });
    const authedUser = { id: 'user-1' } as AuthContextValue['user'];
    const { rerender } = renderProbe(authedUser);

    expect(screen.getByTestId('status')).toHaveTextContent('loading');
    expect(screen.getByTestId('patient-id')).toHaveTextContent('none');

    // Loaded with two patients while AppContext still has 'pat-1' -> resolves to PATIENT_A
    mockUsePatientsQuery.mockReturnValue({ data: [PATIENT_A, PATIENT_B], isLoading: false });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <AppProviders>
          <AuthContext.Provider
            value={{
              session: null,
              user: authedUser,
              caregiver: null,
              loading: false,
              signIn: async () => {},
              signUp: async () => ({ needsEmailConfirmation: false }),
              signOut: async () => {},
              refreshProfile: async () => {},
            }}
          >
            <Probe />
          </AuthContext.Provider>
        </AppProviders>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('status')).toHaveTextContent('ready');
    expect(screen.getByTestId('patient-id')).toHaveTextContent(PATIENT_A.id);

    // Switch to PATIENT_B
    act(() => {
      screen.getByText('switch').click();
    });
    expect(screen.getByTestId('patient-id')).toHaveTextContent(PATIENT_B.id);

    // Sign out -> activePatientId immediately resets to none
    const signedOut = resolveActivePatient({
      isAuthenticated: false,
      patients: [PATIENT_A, PATIENT_B],
      patientsLoading: false,
      selectedPatientId: PATIENT_B.id,
    });
    expect(signedOut.activePatientId).toBeNull();
    expect(signedOut.status).toBe('unauthenticated');
  });
});
