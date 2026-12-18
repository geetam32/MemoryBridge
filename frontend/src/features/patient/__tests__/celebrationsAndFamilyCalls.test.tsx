import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PatientProvider } from '../../../components/patient/PatientContext';
import { PatientCelebrationsSection } from '../../../components/patient/home/PatientCelebrationsSection';
import { PatientFamilyConnectionsSection } from '../../../components/patient/home/PatientFamilyConnectionsSection';

const apiRequestMock = vi.fn();

vi.mock('../../../lib/api/client', () => ({
  apiRequest: (...args: unknown[]) => apiRequestMock(...args),
}));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <PatientProvider>{ui}</PatientProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PatientCelebrationsSection & PatientFamilyConnectionsSection', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
  });

  it('renders today celebration with Play Family Message and upcoming celebrations, and records delivery', async () => {
    apiRequestMock.mockImplementation((url: string) => {
      if (url.includes('/celebrations/patient-view')) {
        return Promise.resolve({
          today: [
            {
              id: 'cel-1',
              patient_id: 'pat-1',
              event_type: 'birthday',
              person_name: 'Anu',
              relationship: 'daughter',
              event_date: '1995-12-18',
              is_recurring_annual: true,
              photo_url: 'https://example.com/anu.jpg',
              voice_url: 'https://example.com/anu-msg.webm',
              reminder_preference: 'on_day_with_voice',
              notes: 'Have a wonderful day!',
              is_approved: true,
              next_occurrence: '2026-12-18',
              days_until: 0,
              is_today: true,
              announcement_text: "Today is your daughter Anu's birthday!",
            },
          ],
          upcoming: [
            {
              id: 'cel-2',
              patient_id: 'pat-1',
              event_type: 'anniversary',
              person_name: 'Ravi',
              relationship: 'son',
              event_date: '2020-12-22',
              is_recurring_annual: true,
              photo_url: null,
              voice_url: null,
              reminder_preference: 'week_before_and_day',
              notes: '',
              is_approved: true,
              next_occurrence: '2026-12-22',
              days_until: 4,
              is_today: false,
              announcement_text: "In 4 days: your son Ravi's anniversary.",
            },
          ],
          reference_date: '2026-12-18',
        });
      }
      if (url.includes('/delivered')) {
        return Promise.resolve({ recorded: true });
      }
      return Promise.resolve({});
    });

    renderWithProviders(<PatientCelebrationsSection patientId="pat-1" />);

    expect(await screen.findByText("Today is your daughter Anu's birthday!")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play Family Message/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hear Announcement/i })).toBeInTheDocument();
    expect(screen.getByText('Ravi')).toBeInTheDocument();

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        '/api/v1/patients/pat-1/celebrations/cel-1/delivered',
        { method: 'POST' },
      );
    });
  });

  it('renders approved family connection cards and gates Video Call on permission + verification', async () => {
    apiRequestMock.mockResolvedValue({
      members: [
        {
          id: 'fam-1',
          preferred_name: 'Anu',
          relationship: 'Daughter',
          introduction: 'Lives nearby.',
          photo_url: 'https://example.com/anu.jpg',
          voice_url: 'https://example.com/anu.webm',
          contact_verified: true,
          allow_video_call: true,
          allow_voice_message: true,
        },
        {
          id: 'fam-2',
          preferred_name: 'Kiran',
          relationship: 'Brother',
          introduction: 'Visits on Sundays.',
          photo_url: null,
          voice_url: null,
          contact_verified: false,
          allow_video_call: false,
          allow_voice_message: true,
        },
      ],
    });

    renderWithProviders(<PatientFamilyConnectionsSection patientId="pat-1" />);

    expect(await screen.findByText('Anu')).toBeInTheDocument();
    expect(screen.getByText('Kiran')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Listen to Message/i })).toHaveLength(2);
    // Only Anu has contact_verified=true and allow_video_call=true
    expect(screen.getAllByRole('button', { name: /Video Call/i })).toHaveLength(1);
  });
});
