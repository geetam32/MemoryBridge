import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoraPatientLayout } from '../../../components/patient/layout/PatientLayout';
import { PatientProvider } from '../../../components/patient/PatientContext';
import { MemoryViewerPage } from '../memory-viewer/MemoryViewerPage';

const mockMemoriesPayload = {
  memories: [
    {
      id: 'mem-family-1',
      patient_id: 'p1',
      title: 'Morning Filter Coffee',
      caption: 'Coffee on the verandah with Suresh Rao.',
      story_text: 'Warm filter coffee every morning.',
      category: 'Family',
      event_date: '1988-06-14',
      people_notes: 'Suresh Rao, Lakshmi Rao',
      language: 'en',
      approval_status: 'approved',
      approved_by: 'u1',
      approved_at: '2026-12-01T00:00:00Z',
      created_by: 'u1',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      media: [],
    },
    {
      id: 'mem-wed-1',
      patient_id: 'p1',
      title: "Meera's Wedding Morning",
      caption: 'Marigold garlands with Meera Rao.',
      story_text: 'Celebration in the courtyard.',
      category: 'Celebration',
      event_date: '1996-05-18',
      people_notes: 'Meera Rao, Suresh Rao',
      language: 'en',
      approval_status: 'approved',
      approved_by: 'u1',
      approved_at: '2026-12-01T00:00:00Z',
      created_by: 'u1',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      media: [],
    },
  ],
  approved_videos: [],
};

describe('Patient Voice Navigation & Memory Viewer Filtering', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('handles microphone permission denial gracefully and executes text navigation into gallery', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(new Error('Permission denied')),
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          request_id: 'req-1',
          session_id: 's1',
          transcript: 'Show my family photos',
          language: 'en',
          intent: 'SHOW_CATEGORY_PHOTOS',
          params: { category: 'Family' },
          confidence: 0.95,
          status: 'executed',
          clarification_needed: false,
          confirmation_text: 'Opening 1 approved Family memories.',
          action: {
            action_type: 'open_gallery',
            route: '/experience/s1/memory?category=Family',
            memory_ids: ['mem-family-1'],
            matched_count: 1,
            category: 'Family',
          },
          candidates: [],
          audio_status: 'unavailable',
          provider: 'deterministic',
          model: 'multilingual-rules-v1',
        }),
      }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/experience/s1?token=ok']}>
          <Routes>
            <Route path="/experience/:sessionId" element={<MemoraPatientLayout />}>
              <Route index element={<div data-testid="home-dest">Home</div>} />
              <Route path="memory" element={<div data-testid="gallery-dest">Gallery Opened</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const micBtn = await screen.findByRole('button', { name: /Speak command/i });
    fireEvent.click(micBtn);
    await waitFor(() => {
      expect(screen.getByText(/Microphone access is turned off/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Show photos with my daughter/i);
    fireEvent.change(input, { target: { value: 'Show my family photos' } });
    fireEvent.click(screen.getByRole('button', { name: /^Send$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('gallery-dest')).toBeInTheDocument();
      expect(screen.getByText('Opening 1 approved Family memories.')).toBeInTheDocument();
    });
  });

  it('filters MemoryViewerPage cleanly by ?person=Meera+Rao and supports Show all memories', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: string) => {
        if (input.includes('/memory-explorer')) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({ connections_by_memory: {} }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => mockMemoriesPayload,
        });
      }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/experience/s1/memory?person=Meera+Rao&token=ok']}>
          <Routes>
            <Route
              path="/experience/:sessionId/memory"
              element={
                <PatientProvider>
                  <MemoryViewerPage />
                </PatientProvider>
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Meera's Wedding Morning")).toBeInTheDocument();
    });
    expect(screen.getByText(/Filtered view: Meera Rao \(1\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show all memories/i })).toBeInTheDocument();
  });
});
