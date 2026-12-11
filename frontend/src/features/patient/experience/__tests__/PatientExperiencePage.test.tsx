import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PatientProvider } from '../../../../components/patient/PatientContext';
import { apiRequest } from '../../../../lib/api/client';
import { PatientExperiencePage } from '../PatientExperiencePage';

vi.mock('../../../../lib/api/client', () => ({
  apiRequest: vi.fn(),
}));

const mockSessionPayload = {
  session: {
    id: 'session-1',
    title: 'Afternoon Reminiscence',
    language: 'en',
    status: 'active',
  },
  patient: {
    id: 'patient-1',
    display_name: 'Lakshmi Devi',
    preferred_language: 'en',
    accessibility_preferences: {
      large_text: false,
      high_contrast: false,
      reduced_motion: false,
      notes: '',
      interface_mode: 'independent',
      assisted_activity: 'memories',
    },
  },
};

function renderExperience(initialEntry: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(apiRequest).mockResolvedValue(mockSessionPayload);

  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <PatientProvider>
          <Routes>
            <Route path="/experience/:sessionId" element={<PatientExperiencePage />} />
          </Routes>
        </PatientProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PatientExperiencePage visitMode query parameter', () => {
  it('renders single caregiver-operated activity in comfort mode', async () => {
    renderExperience('/experience/session-1?mode=comfort&token=tok-1');

    expect(await screen.findByText(/My Memories/i)).toBeInTheDocument();
    expect(screen.queryByText(/Let's Talk/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/My Family/i)).not.toBeInTheDocument();
  });

  it('renders shared choices in together mode without full independent grid', async () => {
    renderExperience('/experience/session-1?mode=together&token=tok-1');

    expect(await screen.findByText(/My Memories/i)).toBeInTheDocument();
    expect(screen.getByText(/Let's Talk/i)).toBeInTheDocument();
    expect(screen.queryByText(/My Family/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Guided Journey/i)).not.toBeInTheDocument();
  });
});
