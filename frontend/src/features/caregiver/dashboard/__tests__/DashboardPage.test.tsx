import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../../app/providers';
import { DashboardPage } from '../DashboardPage';

vi.mock('../../patient-profile/useActivePatient', () => ({
  useActivePatient: () => ({
    activePatientId: null,
    activePatient: null,
    status: 'empty',
    patients: [],
    setSelectedPatientId: vi.fn(),
  }),
}));

describe('DashboardPage', () => {
  it('renders empty state when caregiver has no patient profile yet', () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <DashboardPage />
        </AppProviders>
      </MemoryRouter>,
    );
    expect(screen.getByText(/No patient profile selected/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Patient Profile/i })).toBeInTheDocument();
  });
});
