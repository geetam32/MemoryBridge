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

export function useUploadIntentMutation() {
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
  provider: 'ffmpeg_slideshow' | 'magichour' | 'replicate';
  status: 'queued' | 'planning' | 'generating_clips' | 'composing' | 'rendering' | 'ready' | 'failed';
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
      if (data?.some((j) => ['queued', 'planning', 'generating_clips', 'composing', 'rendering'].includes(j.status))) {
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
      enable_narration?: boolean;
      narration_text?: string | null;
      language?: string;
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

// ---------------------------------------------------------------------------
// Caregiver v2: Collections Items, Media Delete, Video Cancel/Delete, Sessions
// ---------------------------------------------------------------------------

export function useCollectionItemsQuery(patientId: string | null, collectionId: string | null) {
  return useQuery({
    queryKey: ['collection-items', patientId, collectionId],
    queryFn: () =>
      apiRequest<Array<{ id: string; collection_id: string; memory_id: string; sort_order: number }>>(
        `/api/v1/patients/${patientId}/collections/${collectionId}/items`,
      ),
    enabled: Boolean(patientId && collectionId),
  });
}

export function useUpdateCollectionMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ collectionId, title, description }: { collectionId: string; title?: string; description?: string }) =>
      apiRequest(`/api/v1/patients/${patientId}/collections/${collectionId}`, {
        method: 'PATCH',
        body: JSON.stringify({ title, description }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['collections', patientId] });
    },
  });
}

export function useDeleteCollectionMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (collectionId: string) =>
      apiRequest(`/api/v1/patients/${patientId}/collections/${collectionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['collections', patientId] });
    },
  });
}

export function useDeleteMediaMutation(patientId: string | null, memoryId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (mediaId: string) =>
      apiRequest(`/api/v1/patients/${patientId}/memories/${memoryId}/media/${mediaId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memory', patientId, memoryId] });
      qc.invalidateQueries({ queryKey: ['memories', patientId] });
    },
  });
}

export function useCancelVideoJobMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => apiRequest<ApiVideoJob>(`/api/v1/videos/${jobId}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['video-jobs', patientId] });
    },
  });
}

export function useDeleteVideoJobMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => apiRequest(`/api/v1/videos/${jobId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['video-jobs', patientId] });
    },
  });
}

export function useUpdateSessionStatusMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, status }: { sessionId: string; status: 'active' | 'paused' | 'completed' }) =>
      apiRequest(`/api/v1/sessions/${sessionId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sessions', patientId] });
    },
  });
}

// ---------------------------------------------------------------------------
// Family Members, Help Requests, Patient Access, Companion Answers
// ---------------------------------------------------------------------------

export interface ApiFamilyMember {
  id: string;
  patient_id: string;
  preferred_name: string;
  relationship: string;
  introduction: string;
  photo_bucket?: string | null;
  photo_path?: string | null;
  voice_bucket?: string | null;
  voice_path?: string | null;
  photo_url?: string | null;
  voice_url?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  contact_label?: string | null;
  contact_verified?: boolean;
  allow_video_call?: boolean;
  allow_voice_message?: boolean;
  is_visible: boolean;
  sort_order: number;
}

export interface SignedUploadIntent {
  bucket: string;
  path: string;
  upload_url: string;
  token?: string | null;
}

export async function uploadAssetViaIntent(
  endpoint: string,
  mediaKind: 'photo' | 'voice',
  file: File,
): Promise<{ bucket: string; path: string }> {
  const mime = file.type || (mediaKind === 'photo' ? 'image/jpeg' : 'audio/webm');
  const intent = await apiRequest<SignedUploadIntent>(endpoint, {
    method: 'POST',
    body: JSON.stringify({
      media_kind: mediaKind,
      filename: file.name || (mediaKind === 'photo' ? 'photo.jpg' : 'voice.webm'),
      mime_type: mime,
    }),
  });
  const putRes = await fetch(intent.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': mime },
    body: file,
  });
  if (!putRes.ok) {
    throw new Error(`Storage upload failed (${putRes.status}).`);
  }
  return { bucket: intent.bucket, path: intent.path };
}

export function useFamilyMembersQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['family-members', patientId],
    queryFn: () => apiRequest<ApiFamilyMember[]>(`/api/v1/patients/${patientId}/family`),
    enabled: Boolean(patientId),
  });
}

export function useCreateFamilyMemberMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      preferred_name: string;
      relationship: string;
      introduction?: string;
      photo_bucket?: string | null;
      photo_path?: string | null;
      voice_bucket?: string | null;
      voice_path?: string | null;
      contact_phone?: string;
      contact_email?: string;
      contact_label?: string;
      contact_verified?: boolean;
      allow_video_call?: boolean;
      allow_voice_message?: boolean;
      is_visible?: boolean;
    }) =>
      apiRequest<ApiFamilyMember>(`/api/v1/patients/${patientId}/family`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['family-members', patientId] });
    },
  });
}

export function useUpdateFamilyMemberMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      memberId,
      ...payload
    }: {
      memberId: string;
      preferred_name?: string;
      relationship?: string;
      introduction?: string;
      photo_bucket?: string | null;
      photo_path?: string | null;
      voice_bucket?: string | null;
      voice_path?: string | null;
      contact_phone?: string | null;
      contact_email?: string | null;
      contact_label?: string | null;
      contact_verified?: boolean;
      allow_video_call?: boolean;
      allow_voice_message?: boolean;
      is_visible?: boolean;
    }) =>
      apiRequest<ApiFamilyMember>(`/api/v1/patients/${patientId}/family/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['family-members', patientId] });
    },
  });
}

export function useDeleteFamilyMemberMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) =>
      apiRequest(`/api/v1/patients/${patientId}/family/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['family-members', patientId] });
    },
  });
}

export interface ApiHelpRequest {
  id: string;
  patient_id: string;
  session_id: string | null;
  status: 'open' | 'acknowledged' | 'resolved';
  note: string;
  created_at: string;
}

export function useHelpRequestsQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['help-requests', patientId],
    queryFn: () => apiRequest<ApiHelpRequest[]>(`/api/v1/patients/${patientId}/help-requests`),
    enabled: Boolean(patientId),
    refetchInterval: 15_000,
  });
}

export function useUpdateHelpRequestMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, status }: { requestId: string; status: 'open' | 'acknowledged' | 'resolved' }) =>
      apiRequest<ApiHelpRequest>(`/api/v1/patients/${patientId}/help-requests/${requestId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['help-requests', patientId] });
    },
  });
}

export interface ApiPatientAccess {
  id: string;
  caregiver_id: string;
  patient_id: string;
  role: 'owner' | 'family';
  status: 'active' | 'revoked';
  created_at: string;
}

export function usePatientAccessQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['patient-access', patientId],
    queryFn: () => apiRequest<ApiPatientAccess[]>(`/api/v1/patients/${patientId}/access`),
    enabled: Boolean(patientId),
  });
}

export function useGrantPatientAccessMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { caregiver_id: string; role: 'owner' | 'family' }) =>
      apiRequest<ApiPatientAccess>(`/api/v1/patients/${patientId}/access`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patient-access', patientId] });
    },
  });
}

export function useUpdatePatientAccessMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accessId, status }: { accessId: string; status: 'active' | 'revoked' }) =>
      apiRequest<ApiPatientAccess>(`/api/v1/patients/${patientId}/access/${accessId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patient-access', patientId] });
    },
  });
}

export interface ApiCompanionAnswer {
  id: string;
  memory_id: string;
  patient_id: string;
  question_id: string;
  question_text: string;
  question_aliases: string[];
  answer_text: string;
  language: 'en' | 'te' | 'mixed';
  approval_status: 'pending_review' | 'approved' | 'rejected';
  updated_at: string;
}

export function useCompanionAnswersQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['companion-answers', patientId],
    queryFn: () => apiRequest<ApiCompanionAnswer[]>(`/api/v1/patients/${patientId}/companion-answers`),
    enabled: Boolean(patientId),
  });
}

export function useUpsertCompanionAnswerMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      memoryId,
      ...payload
    }: {
      memoryId: string;
      question_id: string;
      question_text: string;
      question_aliases: string[];
      answer_text: string;
      language: 'en' | 'te' | 'mixed';
    }) =>
      apiRequest<ApiCompanionAnswer>(
        `/api/v1/patients/${patientId}/memories/${memoryId}/companion-answers`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['companion-answers', patientId] });
    },
  });
}

export function useDeleteCompanionAnswerMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (answerId: string) =>
      apiRequest(`/api/v1/patients/${patientId}/companion-answers/${answerId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['companion-answers', patientId] });
    },
  });
}

// ---------------------------------------------------------------------------
// Family Celebrations & Video Calls
// ---------------------------------------------------------------------------

export function useCelebrationsQuery(patientId: string | null) {
  const localToday = new Date().toLocaleDateString('en-CA');
  return useQuery({
    queryKey: ['celebrations', patientId, localToday],
    queryFn: () =>
      apiRequest<import('../../types').FamilyCelebration[]>(
        `/api/v1/patients/${patientId}/celebrations?today=${encodeURIComponent(localToday)}`,
      ),
    enabled: Boolean(patientId),
  });
}

export function useCreateCelebrationMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      event_type: import('../../types').CelebrationEventType;
      custom_event_label?: string | null;
      person_name: string;
      relationship: string;
      event_date: string;
      is_recurring_annual?: boolean;
      photo_bucket?: string | null;
      photo_path?: string | null;
      voice_bucket?: string | null;
      voice_path?: string | null;
      reminder_preference?: import('../../types').ReminderPreference;
      notes?: string;
      is_approved?: boolean;
    }) =>
      apiRequest<import('../../types').FamilyCelebration>(`/api/v1/patients/${patientId}/celebrations`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['celebrations', patientId] });
    },
  });
}

export function useUpdateCelebrationMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      celebrationId,
      ...payload
    }: {
      celebrationId: string;
      event_type?: import('../../types').CelebrationEventType;
      custom_event_label?: string | null;
      person_name?: string;
      relationship?: string;
      event_date?: string;
      is_recurring_annual?: boolean;
      photo_bucket?: string | null;
      photo_path?: string | null;
      voice_bucket?: string | null;
      voice_path?: string | null;
      reminder_preference?: import('../../types').ReminderPreference;
      notes?: string;
      is_approved?: boolean;
    }) =>
      apiRequest<import('../../types').FamilyCelebration>(
        `/api/v1/patients/${patientId}/celebrations/${celebrationId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['celebrations', patientId] });
    },
  });
}

export function useDeleteCelebrationMutation(patientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (celebrationId: string) =>
      apiRequest(`/api/v1/patients/${patientId}/celebrations/${celebrationId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['celebrations', patientId] });
    },
  });
}

export function useIncomingCallsQuery(patientId: string | null) {
  return useQuery({
    queryKey: ['incoming-calls', patientId],
    queryFn: () =>
      apiRequest<import('../../types').FamilyCallSession[]>(
        `/api/v1/patients/${patientId}/calls/incoming`,
      ),
    enabled: Boolean(patientId),
    refetchInterval: 4000,
  });
}
