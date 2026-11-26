import { describe, expect, it } from 'vitest';
import type {
  ApiErrorEnvelope,
  BulkSuggestionReviewRequest,
  CollectionItemRead,
  CollectionRead,
  MemoryMediaRead,
  MemoryRead,
  SuggestionRead,
  UploadConfirmResponse,
  UploadIntentResponse,
} from '../memoryTypes';

describe('Phase 2 Memory DTO Types', () => {
  it('matches backend MemoryRead and MemoryMediaRead contracts', () => {
    const media: MemoryMediaRead = {
      id: '11111111-1111-1111-1111-111111111111',
      memory_id: '22222222-2222-2222-2222-222222222222',
      patient_id: '33333333-3333-3333-3333-333333333333',
      media_type: 'image',
      original_filename: 'family.png',
      mime_type: 'image/png',
      file_size_bytes: 2048,
      upload_status: 'uploaded',
      thumbnail_status: 'ready',
      alt_text: 'Family photo',
      sort_order: 0,
      metadata: { width: 800, height: 600, format: 'png' },
      signed_url: 'https://signed.example/original',
      thumbnail_url: 'https://signed.example/thumb',
      created_at: '2026-11-26T10:00:00Z',
      updated_at: '2026-11-26T10:00:01Z',
    };

    const memory: MemoryRead = {
      id: media.memory_id,
      patient_id: media.patient_id,
      title: 'Evening Tea',
      caption: 'Courtyard tea time',
      story_text: null,
      category: 'Family',
      event_date: '2024-05-01',
      people_notes: null,
      language: 'en',
      approval_status: 'pending_review',
      approved_by: null,
      approved_at: null,
      created_by: '44444444-4444-4444-4444-444444444444',
      created_at: '2026-11-26T10:00:00Z',
      updated_at: '2026-11-26T10:00:01Z',
      media: [media],
    };

    expect(memory.media[0].upload_status).toBe('uploaded');
    expect(memory.approval_status).toBe('pending_review');
  });

  it('matches upload, suggestion, collection, and error contracts', () => {
    const intent: UploadIntentResponse = {
      media_id: '11111111-1111-1111-1111-111111111111',
      upload_url: 'https://storage.example/upload',
      thumbnail_upload_url: null,
      upload_status: 'pending',
      thumbnail_status: 'pending',
    };

    const confirm: UploadConfirmResponse = {
      media: {
        id: intent.media_id,
        memory_id: '22222222-2222-2222-2222-222222222222',
        patient_id: '33333333-3333-3333-3333-333333333333',
        media_type: 'audio',
        original_filename: 'story.mp3',
        mime_type: 'audio/mpeg',
        file_size_bytes: 4096,
        upload_status: 'uploaded',
        thumbnail_status: 'not_applicable',
        alt_text: null,
        sort_order: 0,
        metadata: { duration_seconds: 12.5, codec: 'mp3' },
        signed_url: 'https://signed.example/audio',
        thumbnail_url: null,
        created_at: '2026-11-26T10:00:00Z',
        updated_at: '2026-11-26T10:00:01Z',
      },
      thumbnail_verified: false,
    };

    const suggestion: SuggestionRead = {
      id: '55555555-5555-5555-5555-555555555555',
      memory_id: confirm.media.memory_id,
      patient_id: confirm.media.patient_id,
      media_id: null,
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestion_type: 'title',
      suggestion_json: { title: 'Suggested' },
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      review_note: null,
      version: 1,
      created_at: '2026-11-26T10:00:00Z',
      updated_at: '2026-11-26T10:00:00Z',
    };

    const bulkReq: BulkSuggestionReviewRequest = {
      action: 'approve',
      items: [{ suggestion_id: suggestion.id, version: suggestion.version }],
    };

    const collection: CollectionRead = {
      id: '66666666-6666-6666-6666-666666666666',
      patient_id: confirm.media.patient_id,
      title: 'Festivals',
      description: null,
      created_by: '44444444-4444-4444-4444-444444444444',
      created_at: '2026-11-26T10:00:00Z',
      updated_at: '2026-11-26T10:00:00Z',
    };

    const item: CollectionItemRead = {
      id: '77777777-7777-7777-7777-777777777777',
      collection_id: collection.id,
      memory_id: confirm.media.memory_id,
      patient_id: confirm.media.patient_id,
      sort_order: 0,
      created_at: '2026-11-26T10:00:00Z',
    };

    const err: ApiErrorEnvelope = {
      error: { code: 'PATIENT_NOT_FOUND', message: 'Patient not found.', request_id: 'req-1' },
    };

    expect(confirm.thumbnail_verified).toBe(false);
    expect(bulkReq.items[0].version).toBe(1);
    expect(item.collection_id).toBe(collection.id);
    expect(err.error.code).toBe('PATIENT_NOT_FOUND');
  });
});
