import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ApprovalStatus,
  BulkSuggestionReviewRequest,
  CollectionCreate,
  CollectionItemCreate,
  CollectionRead,
  MemoryCategory,
  MemoryCreate,
  MemoryRead,
  MemoryUpdate,
  SuggestionRead,
  SuggestionSingleReviewRequest,
  UploadConfirmRequest,
  UploadConfirmResponse,
  UploadIntentRequest,
  UploadIntentResponse,
} from '../../types';
import { apiRequest } from './client';

// ---------------------------------------------------------------------------
// Memories & Curator
// ---------------------------------------------------------------------------

export function useMemoriesQuery(
  patientId: string | null,
  filters?: { category?: MemoryCategory; approval_status?: ApprovalStatus },
) {
  const params = new URLSearchParams();
  if (filters?.category) params.set('category', filters.category);
  if (filters?.approval_status) params.set('approval_status', filters.approval_status);
  const qs = params.toString() ? `?${params.toString()}` : '';

  return useQuery({
    queryKey: ['memories', patientId, filters?.category ?? null, filters?.approval_status ?? null],
    queryFn: () => apiRequest<MemoryRead[]>(`/api/v1/patients/${patientId}/memories${qs}`),
    enabled: Boolean(patientId),
  });
}

export function useMemoryQuery(patientId: string | null, memoryId: string | undefined) {
  return useQuery({
    queryKey: ['memory', patientId, memoryId],
    queryFn: () => apiRequest<MemoryRead>(`/api/v1/patients/${patientId}/memories/${memoryId}`),
    enabled: Boolean(patientId && memoryId),
  });
}

export function useSuggestionsQuery(patientId: string | null, memoryId: string | undefined) {
  return useQuery({
    queryKey: ['suggestions', patientId, memoryId],
    queryFn: () => apiRequest<SuggestionRead[]>(`/api/v1/patients/${patientId}/memories/${memoryId}/suggestions`),
    enabled: Boolean(patientId && memoryId),
  });
}

export function useCreateMemoryMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemoryCreate) =>
      apiRequest<MemoryRead>('/api/v1/memories', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['memories', data.patient_id] });
    },
  });
}

export function useUpdateMemoryMutation(patientId: string | null, memoryId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemoryUpdate) =>
      apiRequest<MemoryRead>(`/api/v1/patients/${patientId}/memories/${memoryId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memory', patientId, memoryId] });
      qc.invalidateQueries({ queryKey: ['memories', patientId] });
    },
  });
}

export function useUploadIntentMutation(_patientId: string | null) {
  return useMutation({
    mutationFn: (payload: UploadIntentRequest) =>
      apiRequest<UploadIntentResponse>('/api/v1/memories/upload-intent', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}

export function useConfirmUploadMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      memoryId,
      mediaId,
      payload,
    }: {
      memoryId: string;
      mediaId: string;
      payload: UploadConfirmRequest;
    }) =>
      apiRequest<UploadConfirmResponse>(
        `/api/v1/patients/${patientId}/memories/${memoryId}/media/${mediaId}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memories', patientId] });
    },
  });
}

export function useOrganiseMemoryMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ memoryId, caregiverContext }: { memoryId: string; caregiverContext?: string }) =>
      apiRequest<SuggestionRead[]>(`/api/v1/patients/${patientId}/memories/${memoryId}/organise`, {
        method: 'POST',
        body: JSON.stringify({ caregiver_context: caregiverContext ?? '' }),
      }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['suggestions', patientId, vars.memoryId] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useApproveMemoryMutation(patientId: string | null, memoryId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (note?: string) =>
      apiRequest<MemoryRead>(`/api/v1/patients/${patientId}/memories/${memoryId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ note: note ?? null }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memory', patientId, memoryId] });
      qc.invalidateQueries({ queryKey: ['memories', patientId] });
    },
  });
}

export function useRejectMemoryMutation(patientId: string | null, memoryId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (note?: string) =>
      apiRequest<MemoryRead>(`/api/v1/patients/${patientId}/memories/${memoryId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: note ?? null }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memory', patientId, memoryId] });
      qc.invalidateQueries({ queryKey: ['memories', patientId] });
    },
  });
}

export function useUnpublishMemoryMutation(patientId: string | null, memoryId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (note?: string) =>
      apiRequest<MemoryRead>(`/api/v1/patients/${patientId}/memories/${memoryId}/unpublish`, {
        method: 'POST',
        body: JSON.stringify({ note: note ?? null }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memory', patientId, memoryId] });
      qc.invalidateQueries({ queryKey: ['memories', patientId] });
    },
  });
}

export function useDeleteMemoryMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (memoryId: string) =>
      apiRequest<void>(`/api/v1/patients/${patientId}/memories/${memoryId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memories', patientId] });
    },
  });
}

export function useReviewSuggestionMutation(patientId: string | null, memoryId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      suggestionId,
      action,
      payload,
    }: {
      suggestionId: string;
      action: 'approve' | 'reject';
      payload: SuggestionSingleReviewRequest;
    }) =>
      apiRequest<SuggestionRead>(`/api/v1/patients/${patientId}/suggestions/${suggestionId}/${action}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suggestions', patientId, memoryId] });
      qc.invalidateQueries({ queryKey: ['memory', patientId, memoryId] });
      qc.invalidateQueries({ queryKey: ['memories', patientId] });
    },
  });
}

export function useBulkReviewSuggestionsMutation(patientId: string | null, memoryId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: BulkSuggestionReviewRequest) =>
      apiRequest<SuggestionRead[]>(`/api/v1/patients/${patientId}/suggestions/bulk-review`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suggestions', patientId, memoryId] });
      qc.invalidateQueries({ queryKey: ['memory', patientId, memoryId] });
    },
  });
}

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

export function useCollectionsQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['collections', patientId],
    queryFn: () => apiRequest<CollectionRead[]>(`/api/v1/patients/${patientId}/collections`),
    enabled: Boolean(patientId),
  });
}

export function useCreateCollectionMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CollectionCreate) =>
      apiRequest<CollectionRead>(`/api/v1/patients/${patientId}/collections`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['collections', patientId] });
    },
  });
}

export function useAddCollectionItemMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ collectionId, payload }: { collectionId: string; payload: CollectionItemCreate }) =>
      apiRequest(`/api/v1/patients/${patientId}/collections/${collectionId}/items`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['collections', patientId] });
    },
  });
}

// ---------------------------------------------------------------------------
// Sessions & Observations
// ---------------------------------------------------------------------------

export interface ApiSession {
  id: string;
  patient_id: string;
  collection_id: string | null;
  title: string;
  language: 'en' | 'te' | 'mixed';
  status: 'active' | 'paused' | 'completed';
  started_at: string;
  ended_at: string | null;
  patient_access_token?: string;
}

export interface ApiObservation {
  id: string;
  patient_id: string;
  session_id: string | null;
  author_id: string;
  note: string;
  created_at: string;
}

export function useSessionsQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['sessions', patientId],
    queryFn: () => apiRequest<ApiSession[]>(`/api/v1/patients/${patientId}/sessions`),
    enabled: Boolean(patientId),
  });
}

export function useCreateSessionMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { patient_id: string; title?: string; language: 'en' | 'te' | 'mixed'; collection_id?: string | null }) =>
      apiRequest<ApiSession>('/api/v1/sessions', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sessions', patientId] });
    },
  });
}

export function useObservationsQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['observations', patientId],
    queryFn: () => apiRequest<ApiObservation[]>(`/api/v1/patients/${patientId}/observations`),
    enabled: Boolean(patientId),
  });
}

export function useCreateObservationMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { session_id?: string | null; note: string }) =>
      apiRequest<ApiObservation>(`/api/v1/patients/${patientId}/observations`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['observations', patientId] });
      qc.invalidateQueries({ queryKey: ['insights', patientId] });
    },
  });
}

// ---------------------------------------------------------------------------
// Video Jobs
// ---------------------------------------------------------------------------

export interface ApiVideoJob {
  id: string;
  patient_id: string;
  collection_id: string | null;
  title: string;
  provider: 'magichour' | 'replicate';
  status: 'queued' | 'planning' | 'generating_clips' | 'composing' | 'ready' | 'failed';
  approval_status: 'pending_review' | 'approved' | 'rejected';
  progress: number;
  storyboard_json: Array<{ memory_id: string; title: string; caption: string; motion_prompt: string }>;
  error_code: string | null;
  error_message: string | null;
  signed_url: string | null;
  created_at: string;
}

export function useVideoJobsQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['videos', patientId],
    queryFn: () => apiRequest<ApiVideoJob[]>(`/api/v1/patients/${patientId}/videos`),
    enabled: Boolean(patientId),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.some((j) => ['queued', 'planning', 'generating_clips', 'composing'].includes(j.status))) {
        return 4000;
      }
      return false;
    },
  });
}

export interface PermittedMusicTrack {
  id: string;
  title: string;
  mood: string;
}

export function useMusicTracksQuery() {
  return useQuery({
    queryKey: ['music-tracks'],
    queryFn: () => apiRequest<PermittedMusicTrack[]>('/api/v1/music-tracks'),
  });
}

export function useCreateVideoJobMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      patient_id: string;
      title: string;
      memory_ids?: string[];
      collection_id?: string | null;
      narration_media_id?: string | null;
      music_track_id?: string | null;
      provider?: 'ffmpeg_slideshow' | 'magichour' | 'replicate';
      aspect_ratio?: '16:9' | '9:16';
    }) => apiRequest<ApiVideoJob>('/api/v1/videos', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['videos', patientId] });
    },
  });
}

export function useApproveVideoJobMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => apiRequest<ApiVideoJob>(`/api/v1/videos/${jobId}/approve`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['videos', patientId] });
    },
  });
}

export function useRejectVideoJobMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => apiRequest<ApiVideoJob>(`/api/v1/videos/${jobId}/reject`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['videos', patientId] });
    },
  });
}

export function useRetryVideoJobMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => apiRequest<ApiVideoJob>(`/api/v1/videos/${jobId}/retry`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['videos', patientId] });
    },
  });
}

// ---------------------------------------------------------------------------
// Insights, Recommendations & Notifications
// ---------------------------------------------------------------------------

export interface InsightsResponse {
  metrics: {
    total_sessions: number;
    completed_sessions: number;
    total_duration_seconds: number;
    avg_duration_seconds: number;
    memories_viewed_count: number;
    total_activities: number;
    categories_used: Array<{ category: string; count: number }>;
    trends: Array<{ period: string; sessions: number; durationMinutes: number }>;
    observations_count: number;
  };
  observations: ApiObservation[];
}

export interface ApiRecommendation {
  id: string;
  patient_id: string;
  title: string;
  recommendation_text: string;
  basis_json: Record<string, unknown>;
  status: 'pending' | 'accepted' | 'dismissed' | 'edited';
  edited_text: string | null;
  created_at: string;
}

export interface ApiNotification {
  id: string;
  kind: string;
  title: string;
  message: string;
  link_path: string | null;
  is_read: boolean;
  created_at: string;
}

export function useInsightsQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['insights', patientId],
    queryFn: () => apiRequest<InsightsResponse>(`/api/v1/insights/${patientId}`),
    enabled: Boolean(patientId),
  });
}

export function useRecommendationsQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['recommendations', patientId],
    queryFn: () => apiRequest<ApiRecommendation[]>(`/api/v1/recommendations/${patientId}`),
    enabled: Boolean(patientId),
  });
}

export function useGenerateRecommendationMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<ApiRecommendation>(`/api/v1/recommendations/${patientId}/generate`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recommendations', patientId] });
    },
  });
}

export function useRecommendationFeedbackMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, edited_text }: { id: string; action: 'accepted' | 'dismissed' | 'edited'; edited_text?: string }) =>
      apiRequest<ApiRecommendation>(`/api/v1/recommendations/${id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ action, edited_text }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recommendations', patientId] });
    },
  });
}

export function useNotificationsQuery(enabled = true) {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<ApiNotification[]>('/api/v1/notifications'),
    enabled,
  });
}

export function useMarkNotificationReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/api/v1/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
