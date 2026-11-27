import { ArrowLeft, Check, Sparkles, Upload, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useApproveMemoryMutation,
  useBulkReviewSuggestionsMutation,
  useConfirmUploadMutation,
  useMemoryQuery,
  useOrganiseMemoryMutation,
  useRejectMemoryMutation,
  useReviewSuggestionMutation,
  useSuggestionsQuery,
  useUnpublishMemoryMutation,
  useUpdateMemoryMutation,
  useUploadIntentMutation,
} from '../../../lib/api/hooks';
import type { MediaAssetType, MemoryCategory } from '../memory-library/memoryTypes';
import { useActivePatient } from '../patient-profile/useActivePatient';

const CATEGORIES: MemoryCategory[] = ['Family', 'Celebration', 'Travel', 'Daily life'];

export function MemoryReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { activePatientId, status } = useActivePatient();

  const memoryQuery = useMemoryQuery(activePatientId, id);
  const suggestionsQuery = useSuggestionsQuery(activePatientId, id);

  const updateMemory = useUpdateMemoryMutation(activePatientId, id);
  const organiseMemory = useOrganiseMemoryMutation(activePatientId);
  const approveMemory = useApproveMemoryMutation(activePatientId, id);
  const rejectMemory = useRejectMemoryMutation(activePatientId, id);
  const unpublishMemory = useUnpublishMemoryMutation(activePatientId, id);
  const reviewSuggestion = useReviewSuggestionMutation(activePatientId, id);
  const bulkReview = useBulkReviewSuggestionsMutation(activePatientId, id);
  const uploadIntent = useUploadIntentMutation(activePatientId);
  const confirmUpload = useConfirmUploadMutation(activePatientId);

  const [uploadingMedia, setUploadingMedia] = useState(false);

  const [editTitle, setEditTitle] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<MemoryCategory | null>(null);
  const [selectedSuggestionIds, setSelectedSuggestionIds] = useState<string[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (status === 'loading' || memoryQuery.isLoading) {
    return <AsyncLoadingBlock label="Loading memory details..." />;
  }
  if (memoryQuery.error) {
    return <AsyncErrorBlock message={(memoryQuery.error as Error).message} onRetry={() => memoryQuery.refetch()} />;
  }
  const mem = memoryQuery.data;
  if (!mem) {
    return <EmptyState title="Memory not found" description="This memory could not be found." />;
  }

  const suggestions = suggestionsQuery.data ?? [];
  const primaryMedia = mem.media[0];

  const handleSaveMetadata = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    try {
      await updateMemory.mutateAsync({
        title: (editTitle ?? mem.title).trim(),
        caption: (editCaption ?? mem.caption ?? '').trim() || null,
        category: editCategory ?? mem.category,
      });
      setBanner('Memory metadata updated.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to update metadata.');
    }
  };

  const handleBulkAction = async (action: 'approve' | 'reject') => {
    if (selectedSuggestionIds.length === 0) return;
    const byId = new Map(suggestions.map((s) => [s.id, s]));
    await bulkReview.mutateAsync({
      action,
      items: selectedSuggestionIds
        .map((sid) => byId.get(sid))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => ({ suggestion_id: s.id, version: s.version, action })),
    });
    setSelectedSuggestionIds([]);
    setBanner(`Bulk ${action} applied to ${selectedSuggestionIds.length} suggestion(s).`);
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <Link to="/caregiver/memories">
          <Button variant="ghost">
            <ArrowLeft size={16} aria-hidden="true" /> Back to Library
          </Button>
        </Link>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <Badge variant={mem.approval_status === 'approved' ? 'approved' : mem.approval_status === 'rejected' ? 'rejected' : 'pending'}>
            {mem.approval_status.replace('_', ' ')}
          </Badge>
          {mem.approval_status !== 'approved' && (
            <Button
              variant="primary"
              onClick={async () => {
                setErrMsg(null);
                try {
                  await approveMemory.mutateAsync('Approved by caregiver');
                  setBanner('Memory approved for patient experience.');
                } catch (e) {
                  setErrMsg((e as Error).message);
                }
              }}
            >
              <Check size={16} aria-hidden="true" /> Approve & Publish
            </Button>
          )}
          {mem.approval_status === 'approved' && (
            <Button variant="soft" onClick={() => unpublishMemory.mutate('Unpublished by caregiver')}>
              Unpublish to Draft
            </Button>
          )}
          {mem.approval_status !== 'rejected' && (
            <Button variant="danger" onClick={() => rejectMemory.mutate('Rejected by caregiver')}>
              <X size={16} aria-hidden="true" /> Reject
            </Button>
          )}
        </div>
      </div>

      {banner && <SuccessBanner message={banner} />}
      {errMsg && <AsyncErrorBlock message={errMsg} />}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-5)' }}>
        <Card title="Media & Story" subtitle="Private storage preview (short-lived signed URL)">
          <div style={{ display: 'grid', gap: '14px' }}>
            {primaryMedia?.signed_url && primaryMedia.media_type === 'image' && (
              <img
                src={primaryMedia.signed_url}
                alt={primaryMedia.alt_text || mem.title}
                style={{ width: '100%', maxHeight: '360px', objectFit: 'contain', borderRadius: 'var(--radius-md)', background: '#f8fafc' }}
              />
            )}
            {primaryMedia?.signed_url && primaryMedia.media_type === 'video' && (
              <video controls src={primaryMedia.signed_url} style={{ width: '100%', borderRadius: 'var(--radius-md)' }} />
            )}
            {primaryMedia?.signed_url && primaryMedia.media_type === 'audio' && (
              <audio controls src={primaryMedia.signed_url} style={{ width: '100%' }} />
            )}
            {mem.media.length === 0 && (
              <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--color-light-peach)', display: 'grid', gap: '10px' }}>
                <strong>No image/media attached yet.</strong>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <Upload size={16} aria-hidden="true" />
                  <input
                    type="file"
                    accept="image/*,video/*,audio/*"
                    disabled={uploadingMedia}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file || !activePatientId) return;
                      setErrMsg(null);
                      setUploadingMedia(true);
                      try {
                        const mime = file.type || 'image/jpeg';
                        const mediaType: MediaAssetType = mime.startsWith('video/')
                          ? 'video'
                          : mime.startsWith('audio/')
                          ? 'audio'
                          : 'image';
                        const intent = await uploadIntent.mutateAsync({
                          patient_id: activePatientId,
                          memory_id: mem.id,
                          media_type: mediaType,
                          original_filename: file.name,
                          mime_type_hint: mime,
                          file_size_hint: file.size,
                        });
                        const putResp = await fetch(intent.upload_url, {
                          method: 'PUT',
                          headers: { 'Content-Type': mime },
                          body: file,
                        });
                        if (!putResp.ok) throw new Error(`Upload failed (${putResp.status})`);
                        await confirmUpload.mutateAsync({
                          memoryId: mem.id,
                          mediaId: intent.media_id,
                          payload: { has_thumbnail: false },
                        });
                        await memoryQuery.refetch();
                        setBanner('Media uploaded and attached to this memory.');
                      } catch (err) {
                        setErrMsg(err instanceof Error ? err.message : 'Failed to upload media.');
                      } finally {
                        setUploadingMedia(false);
                      }
                    }}
                  />
                  {uploadingMedia && <span>Uploading...</span>}
                </label>
              </div>
            )}
            {mem.story_text && (
              <div style={{ padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-subtle)' }}>
                <strong>Written Story:</strong>
                <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{mem.story_text}</p>
              </div>
            )}
          </div>
        </Card>

        <Card title="Caregiver Metadata" subtitle="Edit verified details before publishing">
          <form onSubmit={handleSaveMetadata} style={{ display: 'grid', gap: '12px' }}>
            <label style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontWeight: 600 }}>Title</span>
              <input
                value={editTitle ?? mem.title}
                onChange={(e) => setEditTitle(e.target.value)}
                disabled={mem.approval_status === 'approved'}
                style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
              />
            </label>
            <label style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontWeight: 600 }}>Category</span>
              <select
                value={editCategory ?? mem.category}
                onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                disabled={mem.approval_status === 'approved'}
                style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontWeight: 600 }}>Caption</span>
              <textarea
                rows={3}
                value={editCaption ?? mem.caption ?? ''}
                onChange={(e) => setEditCaption(e.target.value)}
                disabled={mem.approval_status === 'approved'}
                style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
              />
            </label>
            {mem.approval_status !== 'approved' && (
              <Button type="submit" variant="soft">Save Metadata</Button>
            )}
          </form>
        </Card>
      </div>

      {/* AI Memory Curator Suggestions */}
      <Card
        title="AI Memory Curator Suggestions"
        subtitle="AI suggestion — not verified until approved by caregiver"
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {selectedSuggestionIds.length > 0 && (
              <>
                <Button variant="primary" size="sm" onClick={() => handleBulkAction('approve')}>
                  Approve Selected ({selectedSuggestionIds.length})
                </Button>
                <Button variant="danger" size="sm" onClick={() => handleBulkAction('reject')}>
                  Reject Selected
                </Button>
              </>
            )}
            <Button
              variant="soft"
              size="sm"
              onClick={async () => {
                setErrMsg(null);
                try {
                  await organiseMemory.mutateAsync({ memoryId: mem.id });
                  setBanner('AI Memory Curator generated new suggestions for review.');
                } catch (e) {
                  setErrMsg((e as Error).message);
                }
              }}
              disabled={organiseMemory.isPending}
            >
              <Sparkles size={15} aria-hidden="true" /> {organiseMemory.isPending ? 'Analysing...' : 'Run AI Curator'}
            </Button>
          </div>
        }
      >
        {suggestions.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>
            No AI suggestions yet. Click "Run AI Curator" to generate pending-review title, caption, and category suggestions.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {suggestions.map((s) => {
              const payload = s.suggestion_json as Record<string, string | null>;
              const isPending = s.status === 'pending';
              return (
                <div
                  key={s.id}
                  style={{
                    padding: '14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-light-grey)',
                    background: isPending ? 'var(--color-light-peach)' : 'var(--color-surface-subtle)',
                    display: 'grid',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {isPending && (
                        <input
                          type="checkbox"
                          checked={selectedSuggestionIds.includes(s.id)}
                          onChange={(e) =>
                            setSelectedSuggestionIds((prev) =>
                              e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id),
                            )
                          }
                        />
                      )}
                      <Badge variant={s.status === 'approved' ? 'approved' : s.status === 'rejected' ? 'rejected' : 'pending'}>
                        {s.status === 'pending' ? 'AI suggestion — not verified' : s.status}
                      </Badge>
                      <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                        {s.provider} / {s.model}
                      </span>
                    </div>
                    {isPending && (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            reviewSuggestion.mutate({
                              suggestionId: s.id,
                              action: 'approve',
                              payload: { version: s.version },
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            reviewSuggestion.mutate({
                              suggestionId: s.id,
                              action: 'reject',
                              payload: { version: s.version },
                            })
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                  <div style={{ fontSize: '0.92rem' }}>
                    {payload.title && <div><strong>Suggested Title:</strong> {payload.title}</div>}
                    {payload.caption && <div><strong>Suggested Caption:</strong> {payload.caption}</div>}
                    {payload.category && <div><strong>Suggested Category:</strong> {payload.category}</div>}
                    {payload.possible_event_date && <div><strong>Possible Date:</strong> {payload.possible_event_date}</div>}
                    {payload.uncertainty_note && (
                      <div style={{ color: 'var(--color-text-secondary)', fontSize: '0.85rem' }}>
                        <strong>Uncertainty Note:</strong> {payload.uncertainty_note}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
