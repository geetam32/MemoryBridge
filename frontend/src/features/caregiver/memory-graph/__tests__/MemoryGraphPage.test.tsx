import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { MemoryGraphPage } from '../MemoryGraphPage';

vi.mock('../../patient-profile/useActivePatient', () => ({
  useActivePatient: () => ({
    status: 'success',
    activePatientId: 'patient-1',
    activePatient: {
      id: 'patient-1',
      display_name: 'Lakshmi',
      preferred_language: 'te',
      accessibility_preferences: { reduced_motion: true },
    },
    patients: [
      {
        id: 'patient-1',
        display_name: 'Lakshmi',
        preferred_language: 'te',
      },
    ],
    setSelectedPatientId: vi.fn(),
  }),
}));

vi.mock('../useMemoryGraph', () => ({
  useMemoryGraphQuery: () => ({
    isLoading: false,
    error: null,
    data: {
      patient_id: 'patient-1',
      mode: 'complete',
      nodes: [
        {
          id: 'n1',
          patient_id: 'patient-1',
          entity_type: 'patient',
          name: 'Lakshmi',
          description: 'Patient',
          attributes_json: {},
          alternative_names: [],
          verification_status: 'verified',
          confidence_score: 1,
          degree: 1,
        },
        {
          id: 'n2',
          patient_id: 'patient-1',
          entity_type: 'place',
          name: 'Vijayawada',
          description: 'Hometown',
          attributes_json: {},
          alternative_names: [],
          verification_status: 'verified',
          confidence_score: 1,
          degree: 1,
        },
      ],
      edges: [
        {
          id: 'e1',
          patient_id: 'patient-1',
          source_node_id: 'n1',
          target_node_id: 'n2',
          relationship_type: 'LIVED_IN',
          confidence_score: 1,
          verification_status: 'verified',
          metadata_json: {},
        },
      ],
      total_nodes: 2,
      total_edges: 1,
      truncated: false,
    },
  }),
  useGraphSummaryQuery: () => ({
    data: {
      patient_id: 'patient-1',
      counts: {
        total_memories: 4,
        total_people: 2,
        total_relationships: 3,
        total_places: 1,
        total_events: 1,
        verified_entities: 5,
        pending_suggestions: 1,
        unconnected_memories: 0,
        duplicate_candidates: 0,
      },
      coverage: {
        pct_connected_memories: 100,
        pct_with_known_date: 75,
        pct_linked_to_people: 100,
        pct_linked_to_events: 50,
        isolated_memories: 0,
      },
      highly_connected_entities: [],
      recent_memories: [],
    },
  }),
  useGraphSuggestionsQuery: () => ({ isLoading: false, data: [] }),
  useGraphCommunitiesQuery: () => ({ data: { patient_id: 'patient-1', communities: [] } }),
  useGraphNodeDetailQuery: () => ({ isLoading: false, data: undefined }),
  useGraphMutations: () => ({
    backfill: { mutate: vi.fn(), isPending: false },
    createNode: { mutateAsync: vi.fn(), isPending: false },
    updateNode: { mutateAsync: vi.fn(), isPending: false },
    deleteNode: { mutateAsync: vi.fn(), isPending: false },
    createEdge: { mutateAsync: vi.fn(), isPending: false },
    approveSuggestion: { mutateAsync: vi.fn(), isPending: false },
    rejectSuggestion: { mutateAsync: vi.fn(), isPending: false },
    bulkApprove: { mutateAsync: vi.fn(), isPending: false },
    analyseAll: { mutateAsync: vi.fn(), isPending: false },
    detectDuplicates: { mutateAsync: vi.fn(), isPending: false },
    suggestConnections: { mutateAsync: vi.fn(), isPending: false },
    searchGraph: { mutateAsync: vi.fn(), isPending: false },
    generateVideoFromNode: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

describe('MemoryGraphPage', () => {
  it('renders Memory Knowledge Graph workspace, toolbar, and coverage metrics', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <MemoryGraphPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Memory Knowledge Graph')).toBeInTheDocument();
    expect(screen.getByText('Connecting People, Places, Moments and Stories.')).toBeInTheDocument();
    expect(screen.getByLabelText('Interactive Memory Knowledge Graph')).toBeInTheDocument();
    expect(screen.getByLabelText('Global graph search')).toBeInTheDocument();
    expect(screen.getByLabelText('Graph visualization mode')).toBeInTheDocument();
  });
});
