import { ArrowLeft, CheckCircle2, Sparkles, Trash2, Upload, XCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  SuccessBanner,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useApproveMemoryMutation,
  useBulkReviewSuggestionsMutation,
  useConfirmUploadMutation,
  useDeleteMediaMutation,
  useMemoryQuery,
  useOrganiseMemoryMutation,
  useRejectMemoryMutation,
  useReviewSuggestionMutation,
  useSuggestionsQuery,
  useUnpublishMemoryMutation,
  useUpdateMemoryMutation,
  useUploadIntentMutation,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';
import type { MemoryCategory } from '../memory-library/memoryTypes';

const CATEGORIES: MemoryCategory[] = ['Family', 'Celebration', 'Travel', 'Daily life'];

export function MemoryReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { activePatientId, status } = useActivePatient();

  const memoryQuery = useMemoryQuery(activePatientId, id || undefined);
  const suggestionsQuery = useSuggestionsQuery(activePatientId, id || undefined);

  const updateMemory = useUpdateMemoryMutation(activePatientId, id || undefined);
  const organiseMemory = useOrganiseMemoryMutation(activePatientId);
  const approveMemory = useApproveMemoryMutation(activePatientId, id || undefined);
  const rejectMemory = useRejectMemoryMutation(activePatientId, id || undefined);
  const unpublishMemory = useUnpublishMemoryMutation(activePatientId, id || undefined);
  const reviewSuggestion = useReviewSuggestionMutation(activePatientId, id || undefined);
  const bulkReview = useBulkReviewSuggestionsMutation(activePatientId, id || undefined);
  const uploadIntent = useUploadIntentMutation(activePatientId);
  const confirmUpload = useConfirmUploadMutation(activePatientId);
  const deleteMedia = useDeleteMediaMutation(activePatientId, id || null);

  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editStory, setEditStory] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('Family');
  const [selectedSuggestionIds, setSelectedSuggestionIds] = useState<string[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const mem = memoryQuery.data;

  useEffect(() => {
    if (!mem) return;
    setEditTitle(mem.title);
    setEditCaption(mem.caption || '');
    setEditStory(mem.story_text || '');
    setEditDate(mem.event_date || '');
    setEditCategory(mem.category);
    setSelectedSuggestionIds([]);
  }, [mem?.id, mem?.updated_at]);

  if (status === 'loading' || memoryQuery.isLoading) {
    return <AsyncLoadingBlock label="Loading memory review workspace..." />;
  }
  if (memoryQuery.error) {
    return <AsyncErrorBlock message={(memoryQuery.error as Error).message} onRetry={() => memoryQuery.refetch()} />;
  }
  if (!mem) {
    return <EmptyState title="Memory not found" description="Return to Memory Library to select a memory." />;
  }

  const isPendingReview = mem.approval_status === 'pending_review';
  const suggestions = suggestionsQuery.data ?? [];

  const handleSaveMetadata = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setBanner(null);
    try {
      await updateMemory.mutateAsync({
        title: editTitle.trim(),
        caption: editCaption.trim() || null,
        story_text: editStory.trim() || null,
        event_date: editDate || null,
        category: editCategory,
      });
      setBanner('Caregiver metadata saved.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to save metadata.');
    }
  };

  const handleMediaUpload = async (file: File) => {
    setErrMsg(null);
    setBanner(null);
    try {
      const mediaType = file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
          ? 'audio'
          : 'image';
      const intent = await uploadIntent.mutateAsync({
        patient_id: mem.patient_id,
        memory_id: mem.id,
        media_type: mediaType,
        original_filename: file.name,
        mime_type_hint: file.type || 'application/octet-stream',
        file_size_hint: file.size,
        include_thumbnail: false,
        alt_text: mem.title,
        sort_order: mem.media.length,
      });
      const putRes = await fetch(intent.upload_url, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putRes.ok) throw new Error(`Upload failed (${putRes.status})`);
      await confirmUpload.mutateAsync({ memoryId: mem.id, mediaId: intent.media_id, payload: { has_thumbnail: false } });
      await memoryQuery.refetch();
      setBanner(`Uploaded ${file.name}.`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Media upload failed.');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title={mem.title}
        subtitle="Review all media, edit caregiver-verified details, and manage AI suggestions."
        breadcrumbs={[
          { label: 'Memory Library', to: '/caregiver/memories' },
          { label: 'Review Workspace' },
        ]}
        actions={
          <>
            <Link to="/caregiver/memories">
              <Button variant="secondary" size="sm">
                <ArrowLeft size={15} aria-hidden="true" />
                Back to Library
              </Button>
            </Link>
            <Badge variant={mem.approval_status === 'approved' ? 'approved' : mem.approval_status === 'rejected' ? 'rejected' : 'pending'}>
              {mem.approval_status.replace('_', ' ')}
            </Badge>
            {mem.approval_status !== 'approved' && (
              <Button
                variant="primary"
                size="sm"
                disabled={approveMemory.isPending}
                onClick={async () => {
                  setErrMsg(null);
                  try {
                    await approveMemory.mutateAsync('Approved by caregiver owner');
                    setBanner('Memory approved and visible in patient panel.');
                  } catch (err) {
                    setErrMsg(err instanceof Error ? err.message : 'Owner role is required to approve.');
                  }
                }}
              >
                <CheckCircle2 size={15} aria-hidden="true" />
                Approve &amp; Publish
              </Button>
            )}
            {mem.approval_status === 'approved' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  setErrMsg(null);
                  try {
                    await unpublishMemory.mutateAsync('Returned to pending review for editing');
                    setBanner('Memory unpublished to Pending Review. You can now edit fields.');
                  } catch (err) {
                    setErrMsg(err instanceof Error ? err.message : 'Could not unpublish memory.');
                  }
                }}
              >
                Unpublish to Edit
              </Button>
            )}
            {mem.approval_status !== 'rejected' && (
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  setErrMsg(null);
                  try {
                    await rejectMemory.mutateAsync('Rejected by caregiver');
                    setBanner('Memory marked as rejected.');
                  } catch (err) {
                    setErrMsg(err instanceof Error ? err.message : 'Could not reject memory.');
                  }
                }}
              >
                <XCircle size={15} aria-hidden="true" />
                Reject
              </Button>
            )}
          </>
        }
      />

      {banner && <SuccessBanner message={banner} />}
      {errMsg && <AsyncErrorBlock message={errMsg} />}

      <div className="cg-grid-2" style={{ alignItems: 'start' }}>
        {/* Complete Multi-Media Gallery */}
        <Card title={`Media Gallery (${mem.media.length})`} subtitle="All caregiver-uploaded files attached to this memory.">
          <div style={{ display: 'grid', gap: '14px' }}>
            {mem.media.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
                No media files attached yet. You can keep this as a story-only memory or upload media below.
              </p>
            ) : (
              mem.media.map((asset) => (
                <div
                  key={asset.id}
                  style={{
                    padding: '10px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-canvas)',
                    display: 'grid',
                    gap: '8px',
                  }}
                >
                  {asset.media_type === 'image' && asset.signed_url && (
                    <img
                      src={asset.signed_url}
                      alt={asset.alt_text || mem.title}
                      style={{ width: '100%', maxHeight: '300px', objectFit: 'contain', borderRadius: '10px' }}
                    />
                  )}
                  {asset.media_type === 'video' && asset.signed_url && (
                    <video controls src={asset.signed_url} style={{ width: '100%', maxHeight: '280px', borderRadius: '10px' }} />
                  )}
                  {asset.media_type === 'audio' && asset.signed_url && (
                    <audio controls src={asset.signed_url} style={{ width: '100%' }} />
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                    <span>{asset.media_type.toUpperCase()} · {asset.original_filename}</span>
                    {isPendingReview && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          try {
                            await deleteMedia.mutateAsync(asset.id);
                            setBanner(`Removed ${asset.original_filename}.`);
                          } catch (err) {
                            setErrMsg(err instanceof Error ? err.message : 'Could not remove media.');
                          }
                        }}
                      >
                        <Trash2 size={14} /> Remove
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}

            {isPendingReview && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 12px', borderRadius: '10px', border: '1px dashed var(--color-border)', cursor: 'pointer' }}>
                <Upload size={16} aria-hidden="true" />
                <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Add another photo, video, or audio file</span>
                <input
                  type="file"
                  accept="image/*,video/*,audio/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleMediaUpload(file);
                  }}
                />
              </label>
            )}
          </div>
        </Card>

        {/* Caregiver-Verified Metadata Form */}
        <Card
          title="Caregiver-Verified Information"
          subtitle={isPendingReview ? 'Edit details before approving for patient view.' : 'Unpublish to Pending Review to edit approved content.'}
        >
          <form onSubmit={handleSaveMetadata} style={{ display: 'grid', gap: '14px' }}>
            <div>
              <label htmlFor="rev-title" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>Title</label>
              <input
                id="rev-title"
                disabled={!isPendingReview}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>

            <div className="cg-grid-2">
              <div>
                <label htmlFor="rev-cat" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>Category</label>
                <select
                  id="rev-cat"
                  disabled={!isPendingReview}
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                >
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="rev-date" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>Event Date</label>
                <input
                  id="rev-date"
                  type="date"
                  disabled={!isPendingReview}
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="rev-caption" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>Caption</label>
              <textarea
                id="rev-caption"
                rows={2}
                disabled={!isPendingReview}
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>

            <div>
              <label htmlFor="rev-story" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>Written Story</label>
              <textarea
                id="rev-story"
                rows={4}
                disabled={!isPendingReview}
                value={editStory}
                onChange={(e) => setEditStory(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>

            {isPendingReview && (
              <Button type="submit" variant="primary" disabled={updateMemory.isPending}>
                {updateMemory.isPending ? 'Saving...' : 'Save Metadata'}
              </Button>
            )}
          </form>
        </Card>
      </div>

      {/* AI Memory Curator Suggestions */}
      <Card
        title="AI Memory Curator Suggestions"
        subtitle="AI-generated suggestions are never published to the patient without explicit caregiver review."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {selectedSuggestionIds.length > 0 && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    try {
                      await bulkReview.mutateAsync({
                        action: 'approve',
                        items: suggestions
                          .filter((s) => selectedSuggestionIds.includes(s.id))
                          .map((s) => ({ suggestion_id: s.id, version: s.version })),
                      });
                      setSelectedSuggestionIds([]);
                      setBanner('Selected AI suggestions approved.');
                    } catch (err) {
                      setErrMsg(err instanceof Error ? err.message : 'Bulk approve failed.');
                    }
                  }}
                >
                  Approve Selected ({selectedSuggestionIds.length})
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    try {
                      await bulkReview.mutateAsync({
                        action: 'reject',
                        items: suggestions
                          .filter((s) => selectedSuggestionIds.includes(s.id))
                          .map((s) => ({ suggestion_id: s.id, version: s.version })),
                      });
                      setSelectedSuggestionIds([]);
                      setBanner('Selected AI suggestions rejected.');
                    } catch (err) {
                      setErrMsg(err instanceof Error ? err.message : 'Bulk reject failed.');
                    }
                  }}
                >
                  Reject Selected
                </Button>
              </>
            )}
            <Button
              variant="soft"
              size="sm"
              disabled={organiseMemory.isPending}
              onClick={async () => {
                setErrMsg(null);
                try {
                  await organiseMemory.mutateAsync({ memoryId: mem.id, caregiverContext: mem.caption || mem.story_text || '' });
                  await suggestionsQuery.refetch();
                  setBanner('AI Curator generated a new suggestion.');
                } catch (err) {
                  setErrMsg(err instanceof Error ? err.message : 'AI Curator failed.');
                }
              }}
            >
              <Sparkles size={15} aria-hidden="true" />
              {organiseMemory.isPending ? 'Analyzing...' : 'Run AI Curator'}
            </Button>
          </div>
        }
      >
        {suggestions.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
            No AI suggestions yet. Click &ldquo;Run AI Curator&rdquo; to generate non-intrusive metadata suggestions.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {suggestions.map((s) => (
              <div
                key={s.id}
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-canvas)',
                  display: 'grid',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {s.status === 'pending' && (
                      <input
                        type="checkbox"
                        aria-label={`Select suggestion ${s.id}`}
                        checked={selectedSuggestionIds.includes(s.id)}
                        onChange={(e) =>
                          setSelectedSuggestionIds((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id),
                          )
                        }
                      />
                    )}
                    <Badge variant={s.status === 'approved' ? 'approved' : s.status === 'rejected' ? 'rejected' : 'pending'}>
                      AI {s.status}
                    </Badge>
                    <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                      {s.provider} / {s.model}
                    </span>
                  </div>

                  {s.status === 'pending' && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={async () => {
                          try {
                            await reviewSuggestion.mutateAsync({ suggestionId: s.id, action: 'approve', payload: { version: s.version } });
                            setBanner('AI suggestion approved.');
                          } catch (err) {
                            setErrMsg(err instanceof Error ? err.message : 'Approve failed.');
                          }
                        }}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          try {
                            await reviewSuggestion.mutateAsync({ suggestionId: s.id, action: 'reject', payload: { version: s.version } });
                            setBanner('AI suggestion rejected.');
                          } catch (err) {
                            setErrMsg(err instanceof Error ? err.message : 'Reject failed.');
                          }
                        }}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gap: '4px', fontSize: '0.94rem' }}>
                  {Boolean(s.suggestion_json.title) && <div><strong>Suggested Title:</strong> {String(s.suggestion_json.title)}</div>}
                  {Boolean(s.suggestion_json.caption) && <div><strong>Suggested Caption:</strong> {String(s.suggestion_json.caption)}</div>}
                  {Boolean(s.suggestion_json.category) && <div><strong>Suggested Category:</strong> {String(s.suggestion_json.category)}</div>}
                  {Boolean(s.suggestion_json.possible_event_date) && <div><strong>Possible Date:</strong> {String(s.suggestion_json.possible_event_date)}</div>}
                  {Boolean(s.suggestion_json.uncertainty_note) && (
                    <div style={{ color: 'var(--color-warning-text)' }}>
                      <strong>Uncertainty:</strong> {String(s.suggestion_json.uncertainty_note)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
