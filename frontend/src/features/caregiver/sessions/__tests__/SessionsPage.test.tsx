import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../../app/providers';
import { SessionsPage } from '../SessionsPage';

const mutateAsyncMock = vi.fn();

vi.mock('../../patient-profile/useActivePatient', () => ({
  useActivePatient: () => ({
    activePatientId: 'patient-1',
    activePatient: {
      id: 'patient-1',
      display_name: 'Lakshmi Devi',
      preferred_language: 'en',
      accessibility_preferences: {
        large_text: false,
        high_contrast: false,
        reduced_motion: false,
        notes: '',
      },
      created_by: 'caregiver-1',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    status: 'ready',
    patients: [],
    setSelectedPatientId: vi.fn(),
  }),
}));

vi.mock('../../../../lib/api/hooks', () => ({
  useSessionsQuery: () => ({ data: [], isLoading: false, error: null, refetch: vi.fn() }),
  useCollectionsQuery: () => ({ data: [], isLoading: false, error: null }),
  useObservationsQuery: () => ({ data: [], isLoading: false, error: null }),
  useCreateSessionMutation: () => ({
    mutateAsync: mutateAsyncMock,
    isPending: false,
  }),
  useUpdateSessionStatusMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useCreateObservationMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe('SessionsPage visitMode', () => {
  it('passes selected visitMode in the launched patient experience URL', async () => {
    mutateAsyncMock.mockResolvedValueOnce({
      id: 'session-42',
      title: 'Afternoon Reminiscence',
      patient_access_token: 'tok-abc',
    });

    render(
      <MemoryRouter>
        <AppProviders>
          <SessionsPage />
        </AppProviders>
      </MemoryRouter>,
    );

    const visitModeSelect = screen.getByLabelText(/Visit mode/i);
    expect(visitModeSelect).toHaveValue('together');

    fireEvent.change(visitModeSelect, { target: { value: 'comfort' } });
    expect(visitModeSelect).toHaveValue('comfort');

    fireEvent.click(screen.getByRole('button', { name: /Start Patient Session/i }));

    await waitFor(() => {
      expect(mutateAsyncMock).toHaveBeenCalledWith({
        patient_id: 'patient-1',
        collection_id: undefined,
        title: 'Afternoon Reminiscence',
        language: 'en',
      });
    });

    const launchLink = await screen.findByRole('link', { name: /Open Patient Experience/i });
    expect(launchLink).toHaveAttribute('href', '/experience/session-42?mode=comfort&token=tok-abc');

    fireEvent.change(visitModeSelect, { target: { value: 'explore' } });
    expect(launchLink).toHaveAttribute('href', '/experience/session-42?mode=explore&token=tok-abc');
  });
});
