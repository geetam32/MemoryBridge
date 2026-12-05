import type { ApprovalStatus } from '../../../types';

export type MemoryCategory = 'Family' | 'Celebration' | 'Travel' | 'Daily life';
export type MemoryLanguage = 'en' | 'te' | 'mixed';
export type MediaAssetType = 'image' | 'video' | 'audio';
export type UploadStatus = 'pending' | 'verifying' | 'uploaded' | 'failed';
export type ThumbnailStatus = 'not_applicable' | 'pending' | 'ready' | 'failed';
export type SuggestionStatus = 'pending' | 'approved' | 'rejected';
export type SuggestionType = 'title' | 'caption' | 'category' | 'event_date' | 'metadata_bundle';
export type ReviewAction = 'approve' | 'reject';

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    request_id?: string;
  };
}

export interface MemoryMediaRead {
  id: string;
  memory_id: string;
  patient_id: string;
  media_type: MediaAssetType;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  upload_status: UploadStatus;
  thumbnail_status: ThumbnailStatus;
  alt_text: string | null;
  sort_order: number;
  metadata: Record<string, unknown>;
  signed_url: string | null;
  thumbnail_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemoryMediaMetadataUpdate {
  alt_text?: string | null;
  sort_order?: number | null;
}

export interface MemoryRead {
  id: string;
  patient_id: string;
  title: string;
  caption: string | null;
  story_text: string | null;
  category: MemoryCategory;
  event_date: string | null;
  people_notes: string | null;
  location_text?: string | null;
  group_caption?: string | null;
  language: MemoryLanguage;
  approval_status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  media: MemoryMediaRead[];
}

export interface MemoryCreate {
  patient_id: string;
  title: string;
  caption?: string | null;
  story_text?: string | null;
  category?: MemoryCategory;
  event_date?: string | null;
  people_notes?: string | null;
  language?: MemoryLanguage;
}

export interface MemoryUpdate {
  title?: string | null;
  caption?: string | null;
  story_text?: string | null;
  category?: MemoryCategory | null;
  event_date?: string | null;
  people_notes?: string | null;
  language?: MemoryLanguage | null;
}

export interface MemoryApprovalRequest {
  note?: string | null;
}

export interface UploadIntentRequest {
  patient_id: string;
  memory_id: string;
  media_type: MediaAssetType;
  original_filename: string;
  mime_type_hint: string;
  file_size_hint: number;
  include_thumbnail?: boolean;
  alt_text?: string | null;
  sort_order?: number;
}

export interface UploadIntentResponse {
  media_id: string;
  upload_url: string;
  thumbnail_upload_url: string | null;
  upload_status: UploadStatus;
  thumbnail_status: ThumbnailStatus;
}

export interface UploadConfirmRequest {
  has_thumbnail?: boolean;
}

export interface UploadConfirmResponse {
  media: MemoryMediaRead;
  thumbnail_verified: boolean;
}

export interface SuggestionRead {
  id: string;
  memory_id: string;
  patient_id: string;
  media_id: string | null;
  provider: string;
  model: string;
  suggestion_type: SuggestionType;
  suggestion_json: Record<string, unknown>;
  status: SuggestionStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface SuggestionSingleReviewRequest {
  version: number;
  edits?: Record<string, unknown> | null;
  review_note?: string | null;
}

export interface SuggestionReviewItem {
  suggestion_id: string;
  version: number;
  action?: ReviewAction | null;
  edits?: Record<string, unknown> | null;
  review_note?: string | null;
}

export interface BulkSuggestionReviewRequest {
  action?: ReviewAction | null;
  items: SuggestionReviewItem[];
}

export interface CollectionCreate {
  title: string;
  description?: string | null;
}

export interface CollectionUpdate {
  title?: string | null;
  description?: string | null;
}

export interface CollectionRead {
  id: string;
  patient_id: string;
  title: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CollectionItemCreate {
  memory_id: string;
  sort_order?: number;
}

export interface CollectionItemRead {
  id: string;
  collection_id: string;
  memory_id: string;
  patient_id: string;
  sort_order: number;
  created_at: string;
}
