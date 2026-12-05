import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../lib/api/client';
import type {
  GraphCommunity,
  GraphEdge,
  GraphMode,
  GraphNode,
  GraphNodeDetail,
  GraphPayload,
  GraphSuggestion,
  GraphSummary,
  GraphTimelineResponse,
  GraphVerificationStatus,
} from './memoryGraphTypes';

export function useMemoryGraphQuery(
  patientId: string | null,
  options: {
    mode?: GraphMode;
    verificationStatus?: GraphVerificationStatus | '';
    focusNodeId?: string | null;
    depth?: number;
  } = {},
) {
  const params = new URLSearchParams();
  if (options.mode) params.set('mode', options.mode);
  if (options.verificationStatus) params.set('verification_status', options.verificationStatus);
  if (options.focusNodeId) params.set('focus_node_id', options.focusNodeId);
  if (options.depth) params.set('depth', String(options.depth));
  const qs = params.toString() ? `?${params.toString()}` : '';

  return useQuery({
    queryKey: ['memory-graph', patientId, options.mode, options.verificationStatus, options.focusNodeId, options.depth],
    queryFn: () => apiRequest<GraphPayload>(`/api/v1/memory-graph/${patientId}${qs}`),
    enabled: Boolean(patientId),
  });
}

export function useGraphSummaryQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['memory-graph-summary', patientId],
    queryFn: () => apiRequest<GraphSummary>(`/api/v1/memory-graph/${patientId}/summary`),
    enabled: Boolean(patientId),
  });
}

export function useGraphNodeDetailQuery(nodeId: string | null) {
  return useQuery({
    queryKey: ['memory-graph-node', nodeId],
    queryFn: () => apiRequest<GraphNodeDetail>(`/api/v1/memory-graph/nodes/${nodeId}`),
    enabled: Boolean(nodeId),
  });
}

export function useGraphSuggestionsQuery(
  patientId: string | null,
  status: GraphVerificationStatus | '' = 'pending',
) {
  const params = new URLSearchParams();
  if (patientId) params.set('patient_id', patientId);
  if (status) params.set('status', status);

  return useQuery({
    queryKey: ['memory-graph-suggestions', patientId, status],
    queryFn: () => apiRequest<GraphSuggestion[]>(`/api/v1/memory-graph/suggestions?${params.toString()}`),
    enabled: Boolean(patientId),
  });
}

export function useGraphCommunitiesQuery(patientId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['memory-graph-communities', patientId],
    queryFn: () =>
      apiRequest<{ patient_id: string; communities: GraphCommunity[] }>(
        `/api/v1/memory-graph/${patientId}/communities`,
      ),
    enabled: Boolean(patientId) && enabled,
  });
}

export function useGraphTimelineQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['memory-graph-timeline', patientId],
    queryFn: () => apiRequest<GraphTimelineResponse>(`/api/v1/memory-graph/${patientId}/timeline`),
    enabled: Boolean(patientId),
  });
}

export function useGraphMutations(patientId: string | null) {
  const qc = useQueryClient();

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['memory-graph', patientId] });
    qc.invalidateQueries({ queryKey: ['memory-graph-summary', patientId] });
    qc.invalidateQueries({ queryKey: ['memory-graph-suggestions', patientId] });
    qc.invalidateQueries({ queryKey: ['memory-graph-communities', patientId] });
    qc.invalidateQueries({ queryKey: ['memory-graph-timeline', patientId] });
  };

  const backfill = useMutation({
    mutationFn: () =>
      apiRequest<{ created_nodes: number; created_edges: number }>(
        `/api/v1/memory-graph/backfill/${patientId}`,
        { method: 'POST' },
      ),
    onSuccess: invalidateAll,
  });

  const createNode = useMutation({
    mutationFn: (payload: {
      entity_type: string;
      name: string;
      description?: string;
      alternative_names?: string[];
      verification_status?: GraphVerificationStatus;
    }) =>
      apiRequest<GraphNode>('/api/v1/memory-graph/nodes', {
        method: 'POST',
        body: JSON.stringify({ ...payload, patient_id: patientId }),
      }),
    onSuccess: invalidateAll,
  });

  const updateNode = useMutation({
    mutationFn: ({ nodeId, updates }: { nodeId: string; updates: Record<string, unknown> }) =>
      apiRequest<GraphNode>(`/api/v1/memory-graph/nodes/${nodeId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }),
    onSuccess: (_data, vars) => {
      invalidateAll();
      qc.invalidateQueries({ queryKey: ['memory-graph-node', vars.nodeId] });
    },
  });

  const deleteNode = useMutation({
    mutationFn: (nodeId: string) =>
      apiRequest<void>(`/api/v1/memory-graph/nodes/${nodeId}`, { method: 'DELETE' }),
    onSuccess: invalidateAll,
  });

  const mergeNodes = useMutation({
    mutationFn: (payload: { primary_node_id: string; duplicate_node_id: string; note?: string }) =>
      apiRequest<GraphNode>('/api/v1/memory-graph/nodes/merge', {
        method: 'POST',
        body: JSON.stringify({ ...payload, patient_id: patientId }),
      }),
    onSuccess: invalidateAll,
  });

  const createEdge = useMutation({
    mutationFn: (payload: {
      source_node_id: string;
      target_node_id: string;
      relationship_type: string;
      create_inverse?: boolean;
      evidence_text?: string;
    }) =>
      apiRequest<GraphEdge>('/api/v1/memory-graph/edges', {
        method: 'POST',
        body: JSON.stringify({ ...payload, patient_id: patientId }),
      }),
    onSuccess: invalidateAll,
  });

  const deleteEdge = useMutation({
    mutationFn: (edgeId: string) =>
      apiRequest<void>(`/api/v1/memory-graph/edges/${edgeId}`, { method: 'DELETE' }),
    onSuccess: invalidateAll,
  });

  const analyseAll = useMutation({
    mutationFn: () =>
      apiRequest<Record<string, unknown>>('/api/v1/memory-graph/analyse', {
        method: 'POST',
        body: JSON.stringify({ patient_id: patientId, backfill_all: true }),
      }),
    onSuccess: invalidateAll,
  });

  const suggestConnections = useMutation({
    mutationFn: () =>
      apiRequest<{ connections_suggested: number }>('/api/v1/memory-graph/suggest-connections', {
        method: 'POST',
        body: JSON.stringify({ patient_id: patientId }),
      }),
    onSuccess: invalidateAll,
  });

  const detectDuplicates = useMutation({
    mutationFn: () =>
      apiRequest<{ duplicate_candidates_found: number }>('/api/v1/memory-graph/detect-duplicates', {
        method: 'POST',
        body: JSON.stringify({ patient_id: patientId }),
      }),
    onSuccess: invalidateAll,
  });

  const approveSuggestion = useMutation({
    mutationFn: ({ suggestionId, note = '' }: { suggestionId: string; note?: string }) =>
      apiRequest<GraphSuggestion>(`/api/v1/memory-graph/suggestions/${suggestionId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ patient_id: patientId, note }),
      }),
    onSuccess: invalidateAll,
  });

  const rejectSuggestion = useMutation({
    mutationFn: ({ suggestionId, note = '' }: { suggestionId: string; note?: string }) =>
      apiRequest<GraphSuggestion>(`/api/v1/memory-graph/suggestions/${suggestionId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ patient_id: patientId, note }),
      }),
    onSuccess: invalidateAll,
  });

  const bulkApprove = useMutation({
    mutationFn: (suggestionIds: string[]) =>
      apiRequest<{ approved_count: number }>('/api/v1/memory-graph/suggestions/bulk-approve', {
        method: 'POST',
        body: JSON.stringify({ patient_id: patientId, suggestion_ids: suggestionIds }),
      }),
    onSuccess: invalidateAll,
  });

  const searchGraph = useMutation({
    mutationFn: (payload: { query: string; entity_types?: string[] }) =>
      apiRequest<{ query: string; nodes: GraphNode[]; edges: GraphEdge[]; total: number }>(
        '/api/v1/memory-graph/search',
        {
          method: 'POST',
          body: JSON.stringify({ ...payload, patient_id: patientId }),
        },
      ),
  });

  const generateVideoFromNode = useMutation({
    mutationFn: (payload: { node_id: string; title: string; language?: string; enable_music?: boolean }) =>
      apiRequest<Record<string, unknown>>('/api/v1/memory-graph/generate-video', {
        method: 'POST',
        body: JSON.stringify({ ...payload, patient_id: patientId }),
      }),
  });

  const createSessionFromNode = useMutation({
    mutationFn: (payload: { node_id: string; title: string; language?: string }) =>
      apiRequest<{ id: string; patient_access_token?: string }>('/api/v1/memory-graph/create-session', {
        method: 'POST',
        body: JSON.stringify({ ...payload, patient_id: patientId }),
      }),
  });

  return {
    backfill,
    createNode,
    updateNode,
    deleteNode,
    mergeNodes,
    createEdge,
    deleteEdge,
    analyseAll,
    suggestConnections,
    detectDuplicates,
    approveSuggestion,
    rejectSuggestion,
    bulkApprove,
    searchGraph,
    generateVideoFromNode,
    createSessionFromNode,
  };
}
