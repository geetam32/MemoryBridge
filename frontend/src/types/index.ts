export type Language = 'en' | 'te';
export type PatientLanguage = 'en' | 'te' | 'mixed';

export type AsyncStatus = 'idle' | 'loading' | 'success' | 'empty' | 'error';

export type ApprovalStatus = 'pending_review' | 'approved' | 'rejected';

export type MediaType = 'image' | 'audio' | 'video' | 'story';

export type InterfaceMode = 'independent' | 'simplified' | 'assisted';
export type TextScale = 'normal' | 'large' | 'extra_large';
export type SpeechSpeed = 'slow' | 'normal' | 'gentle';

export interface CaregiverProfile {
  id: string;
  display_name: string;
  email: string | null;
  created_at: string | null;
}

export interface AccessibilityPreferences {
  stage?: 'unsure'|'early'|'middle'|'late';
  pinned_choice?: 'stories'|'music'|'objects'|'today'|'activity';
  stop_signal?: string;
  consent_by?: 'self' | 'caregiver' | 'pending';
  allow_cloud_voice?: boolean;
  large_text: boolean;
  high_contrast: boolean;
  reduced_motion: boolean;
  notes: string;
  interface_mode?: InterfaceMode;
  text_scale?: TextScale;
  speech_speed?: SpeechSpeed;
  show_orientation?: boolean;
  orientation_message?: string;
  enable_family_album?: boolean;
  enable_guided_journey?: boolean;
  enable_suggestions?: boolean;
  enable_narration?: boolean;
  assisted_activity?: 'memories' | 'talk' | 'family' | 'journey';
  caregiver_contact_name?: string;
  caregiver_contact_phone?: string;
}

export interface FamilyMember {
  id: string;
  preferred_name: string;
  relationship: string;
  introduction: string;
  photo_url?: string | null;
  voice_url?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  contact_label?: string | null;
  contact_verified?: boolean;
  allow_video_call?: boolean;
  allow_voice_message?: boolean;
  is_visible?: boolean;
  sort_order?: number;
  related_memories?: Array<{ id: string; title: string }>;
}

export type CelebrationEventType = 'birthday' | 'anniversary' | 'other';
export type ReminderPreference =
  | 'on_day_banner'
  | 'on_day_with_voice'
  | 'week_before_and_day'
  | 'muted';

export interface FamilyCelebration {
  id: string;
  patient_id: string;
  event_type: CelebrationEventType;
  custom_event_label?: string | null;
  person_name: string;
  relationship: string;
  event_date: string;
  is_recurring_annual: boolean;
  photo_bucket?: string | null;
  photo_path?: string | null;
  voice_bucket?: string | null;
  voice_path?: string | null;
  photo_url?: string | null;
  voice_url?: string | null;
  reminder_preference: ReminderPreference;
  notes: string;
  is_approved: boolean;
  last_delivered_at?: string | null;
  next_occurrence: string;
  days_until: number;
  is_today: boolean;
  announcement_text: string;
}

export interface PatientCelebrationsResponse {
  today: FamilyCelebration[];
  upcoming: FamilyCelebration[];
  reference_date: string;
}

export type CallStatus =
  | 'calling'
  | 'ringing'
  | 'connected'
  | 'declined'
  | 'unavailable'
  | 'ended'
  | 'failed';

export interface FamilyCallSession {
  id: string;
  patient_id: string;
  family_member_id: string;
  session_id?: string | null;
  initiated_by: 'patient' | 'caregiver';
  status: CallStatus;
  end_reason?: string | null;
  started_at: string;
  answered_at?: string | null;
  ended_at?: string | null;
  family_member_name?: string;
  family_member_relationship?: string;
}

export interface FamilyCallSignal {
  id: string;
  call_id: string;
  sender_role: 'patient' | 'caregiver';
  signal_type: 'offer' | 'answer' | 'ice_candidate' | 'hangup' | 'ringing';
  payload: Record<string, unknown>;
  created_at: string;
}

export interface ApiPatient {
  id: string;
  display_name: string;
  preferred_language: 'en' | 'te' | 'mixed';
  accessibility_preferences: AccessibilityPreferences;
  speech_cloud_consent?: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface PatientCreateInput {
  display_name: string;
  preferred_language: 'en' | 'te' | 'mixed';
  accessibility_preferences: AccessibilityPreferences;
}

export interface PatientUpdateInput {
  display_name?: string;
  preferred_language?: 'en' | 'te' | 'mixed';
  accessibility_preferences?: AccessibilityPreferences;
}

export interface PatientProfile {
  id: string;
  displayName: string;
  relationship: string;
  preferredLanguage: 'en' | 'te' | 'mixed';
  accessibilityNotes: string;
  consentRecorded: boolean;
}

export interface MemoryItem {
  id: string;
  patientId: string;
  mediaType: MediaType;
  title: string;
  caption: string;
  category: 'Family' | 'Celebration' | 'Travel' | 'Daily life';
  eventDate: string;
  imageUrl: string;
  altText: string;
  approvalStatus: ApprovalStatus;
  aiSuggested: boolean;
  aiSuggestion?: {
    title: string;
    caption: string;
    category: 'Family' | 'Celebration' | 'Travel' | 'Daily life';
    dateHint: string;
    uncertaintyNote: string;
  };
}

export interface VideoJob {
  id: string;
  title: string;
  status: 'queued' | 'generating' | 'composing' | 'review' | 'approved';
  progress: number;
  clipCount: number;
  createdAt: string;
  isAiRecreation: true;
}

export interface SessionRecord {
  id: string;
  patientId: string;
  date: string;
  durationMinutes: number;
  language: 'English' | 'Telugu' | 'Tenglish';
  memoriesViewed: number;
  categoriesUsed: string[];
  caregiverObservation: string;
}

export interface InsightPoint {
  week: string;
  sessions: number;
  avgMinutes: number;
}

export type {
  ApiErrorEnvelope,
  BulkSuggestionReviewRequest,
  CollectionCreate,
  CollectionItemCreate,
  CollectionItemRead,
  CollectionRead,
  CollectionUpdate,
  MediaAssetType,
  MemoryApprovalRequest,
  MemoryCategory,
  MemoryCreate,
  MemoryLanguage,
  MemoryMediaMetadataUpdate,
  MemoryMediaRead,
  MemoryRead,
  MemoryUpdate,
  ReviewAction,
  SuggestionRead,
  SuggestionReviewItem,
  SuggestionSingleReviewRequest,
  SuggestionStatus,
  SuggestionType,
  ThumbnailStatus,
  UploadConfirmRequest,
  UploadConfirmResponse,
  UploadIntentRequest,
  UploadIntentResponse,
  UploadStatus,
} from '../features/caregiver/memory-library/memoryTypes';
