import { FolderPlus, Plus, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Modal } from '../../../components/ui/Modal';
import {
  useAddCollectionItemMutation,
  useCollectionsQuery,
  useConfirmUploadMutation,
  useCreateCollectionMutation,
  useCreateMemoryMutation,
  useDeleteMemoryMutation,
  useMemoriesQuery,
  useOrganiseMemoryMutation,
  useUploadIntentMutation,
} from '../../../lib/api/hooks';
import type { ApprovalStatus } from '../../../types';
import { useActivePatient } from '../patient-profile/useActivePatient';
import type { MediaAssetType, MemoryCategory } from './memoryTypes';

const CATEGORIES: MemoryCategory[] = ['Family', 'Celebration', 'Travel', 'Daily life'];

export function MemoryLibraryPage() {
  const { activePatientId, activePatient, status } = useActivePatient();
  const [categoryFilter, setCategoryFilter] = useState<MemoryCategory | ''>('');
  const [approvalFilter, setApprovalFilter] = useState<ApprovalStatus | ''>('');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');

  const memoriesQuery = useMemoriesQuery(activePatientId, {
    category: categoryFilter || undefined,
    approval_status: approvalFilter || undefined,
  });
  const collectionsQuery = useCollectionsQuery(activePatientId);

  const createMemory = useCreateMemoryMutation();
  const uploadIntent = useUploadIntentMutation(activePatientId);
  const confirmUpload = useConfirmUploadMutation(activePatientId);
  const organiseMemory = useOrganiseMemoryMutation(activePatientId);
  const deleteMemory = useDeleteMemoryMutation(activePatientId);
  const createCollection = useCreateCollectionMutation(activePatientId);
  const addCollectionItem = useAddCollectionItemMutation(activePatientId);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCaption, setNewCaption] = useState('');
  const [newStory, setNewStory] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('Family');
  const [newDate, setNewDate] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [runCurator, setRunCurator] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('');

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading memory library..." />;
  }
  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient selected"
        description="Create or select a patient profile before uploading personal memories."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Go to Patient Profile</Button>
          </Link>
        }
      />
    );
  }

  const memories = (memoriesQuery.data ?? []).filter((m) => {
    if (mediaTypeFilter) {
      const hasType =
        mediaTypeFilter === 'story'
          ? m.media.length === 0 && Boolean(m.story_text)
          : m.media.some((a) => a.media_type === mediaTypeFilter);
      if (!hasType) return false;
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        m.title.toLowerCase().includes(q) ||
        (m.caption ?? '').toLowerCase().includes(q) ||
        (m.story_text ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreateAndUpload = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFeedbackMsg(null);
    if (!newTitle.trim()) {
      setFormError('Please enter a title for this memory.');
      return;
    }
    if (selectedFiles.length === 0) {
      setFormError('Please select at least one photo, video, or audio file.');
      return;
    }

    try {
      setUploadProgress('Creating memory record...');
      const created = await createMemory.mutateAsync({
        patient_id: activePatientId,
        title: newTitle.trim(),
        caption: newCaption.trim() || null,
        story_text: newStory.trim() || null,
        category: newCategory,
        event_date: newDate || null,
        language: activePatient.preferred_language,
      });

      for (let idx = 0; idx < selectedFiles.length; idx += 1) {
        const file = selectedFiles[idx];
        const mime = file.type || 'image/jpeg';
        const mediaType: MediaAssetType = mime.startsWith('video/')
          ? 'video'
          : mime.startsWith('audio/')
          ? 'audio'
          : 'image';

        const prefix = selectedFiles.length > 1 ? `(${idx + 1}/${selectedFiles.length}) ` : '';
        setUploadProgress(`${prefix}Requesting secure upload URL...`);
        const intent = await uploadIntent.mutateAsync({
          patient_id: activePatientId,
          memory_id: created.id,
          media_type: mediaType,
          original_filename: file.name,
          mime_type_hint: mime,
          file_size_hint: file.size,
        });

        setUploadProgress(`${prefix}Uploading ${file.name} to private storage...`);
        const putResp = await fetch(intent.upload_url, {
          method: 'PUT',
          headers: { 'Content-Type': mime },
          body: file,
        });
        if (!putResp.ok) {
          throw new Error(`Storage upload failed for ${file.name} (${putResp.status})`);
        }

        setUploadProgress(`${prefix}Verifying ${file.name} and generating thumbnail...`);
        await confirmUpload.mutateAsync({
          memoryId: created.id,
          mediaId: intent.media_id,
          payload: { has_thumbnail: false },
        });
      }

      if (runCurator) {
        setUploadProgress('Running AI Memory Curator...');
        await organiseMemory.mutateAsync({
          memoryId: created.id,
          caregiverContext: newCaption.trim() || newStory.trim(),
        });
      }

      setUploadProgress(null);
      setUploadOpen(false);
      setNewTitle('');
      setNewCaption('');
      setNewStory('');
      setNewDate('');
      setSelectedFiles([]);
      setFeedbackMsg('Memory saved privately. Review and approve it before sharing with the patient.');
      memoriesQuery.refetch();
    } catch (err) {
      setUploadProgress(null);
      setFormError(err instanceof Error ? err.message : 'Could not save memory.');
    }
  };

  const handleCreateCollection = async (e: FormEvent) => {
    e.preventDefault();
    if (!colTitle.trim()) return;
    await createCollection.mutateAsync({ title: colTitle.trim(), description: colDesc.trim() || null });
    setColTitle('');
    setColDesc('');
    setCollectionOpen(false);
    setFeedbackMsg('Collection created.');
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-4)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>Personal Memory Library</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)' }}>
            Private photos, videos, audio recordings, and stories for <strong>{activePatient.display_name}</strong>
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Button variant="soft" onClick={() => setCollectionOpen(true)}>
            <FolderPlus size={18} aria-hidden="true" /> New Collection
          </Button>
          <Button variant="primary" onClick={() => setUploadOpen(true)}>
            <Plus size={18} aria-hidden="true" /> Add Memory
          </Button>
        </div>
      </div>

      {feedbackMsg && <SuccessBanner message={feedbackMsg} />}
      {memoriesQuery.error && (
        <AsyncErrorBlock message={(memoriesQuery.error as Error).message} onRetry={() => memoriesQuery.refetch()} />
      )}

      {/* Search & Filters */}
      <Card>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Search</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid var(--color-light-grey)', borderRadius: 'var(--radius-md)', padding: '8px 10px' }}>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search title or caption..."
                style={{ border: 'none', outline: 'none', width: '100%' }}
              />
            </div>
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Category</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as MemoryCategory | '')}
              style={{ padding: '9px 10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Approval Status</span>
            <select
              value={approvalFilter}
              onChange={(e) => setApprovalFilter(e.target.value as ApprovalStatus | '')}
              style={{ padding: '9px 10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            >
              <option value="">All statuses</option>
              <option value="pending_review">Pending review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Media Type</span>
            <select
              value={mediaTypeFilter}
              onChange={(e) => setMediaTypeFilter(e.target.value)}
              style={{ padding: '9px 10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            >
              <option value="">All types</option>
              <option value="image">Photos</option>
              <option value="video">Videos</option>
              <option value="audio">Audio</option>
              <option value="story">Written stories</option>
            </select>
          </label>
        </div>
      </Card>

      {/* Collections Bar */}
      {(collectionsQuery.data?.length ?? 0) > 0 && (
        <Card title="Collections" subtitle="Organize approved memories for sessions and memory videos">
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {collectionsQuery.data!.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => setSelectedCollectionId(selectedCollectionId === col.id ? '' : col.id)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-md)',
                  border: selectedCollectionId === col.id ? '2px solid var(--color-accent)' : '1px solid var(--color-light-grey)',
                  background: selectedCollectionId === col.id ? 'var(--color-soft-lavender)' : 'var(--color-white)',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                {col.title}
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Memories Grid */}
      {memoriesQuery.isLoading ? (
        <AsyncLoadingBlock label="Fetching memories..." />
      ) : memories.length === 0 ? (
        <EmptyState
          title="No memories match your filters"
          description="Upload a photograph, video, audio recording, or written story to begin building the private library."
          action={<Button variant="primary" onClick={() => setUploadOpen(true)}>Add First Memory</Button>}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--space-5)' }}>
          {memories.map((mem) => {
            const primaryMedia = mem.media[0];
            const previewUrl = primaryMedia?.thumbnail_url || primaryMedia?.signed_url;
            return (
              <Card key={mem.id}>
                <div style={{ display: 'grid', gap: '12px' }}>
                  {previewUrl && primaryMedia?.media_type === 'image' ? (
                    <img
                      src={previewUrl}
                      alt={primaryMedia.alt_text || mem.title}
                      style={{ width: '100%', height: '180px', objectFit: 'cover', borderRadius: 'var(--radius-md)' }}
                    />
                  ) : (
                    <div
                      style={{
                        height: '120px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--color-surface-subtle)',
                        display: 'grid',
                        placeItems: 'center',
                        color: 'var(--color-text-secondary)',
                        fontSize: '0.9rem',
                        padding: '12px',
                        textAlign: 'center',
                      }}
                    >
                      {primaryMedia ? `${primaryMedia.media_type.toUpperCase()} • ${primaryMedia.original_filename}` : 'Written Story'}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <Badge variant={mem.approval_status === 'approved' ? 'approved' : mem.approval_status === 'rejected' ? 'rejected' : 'pending'}>
                      {mem.approval_status.replace('_', ' ')}
                    </Badge>
                    <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>{mem.category}</span>
                  </div>

                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{mem.title}</h3>
                    {mem.caption && (
                      <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>{mem.caption}</p>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <Link to={`/caregiver/memories/${mem.id}`}>
                      <Button variant="soft" size="sm">Open & Review</Button>
                    </Link>
                    {selectedCollectionId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          addCollectionItem.mutate({
                            collectionId: selectedCollectionId,
                            payload: { memory_id: mem.id, sort_order: 0 },
                          })
                        }
                      >
                        + Add to Collection
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${mem.title}`}
                      onClick={() => {
                        if (window.confirm(`Delete "${mem.title}" and its private storage files?`)) {
                          deleteMemory.mutate(mem.id);
                        }
                      }}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      <Modal open={uploadOpen} title="Add Personal Memory" onClose={() => setUploadOpen(false)}>
        <form onSubmit={handleCreateAndUpload} style={{ display: 'grid', gap: '14px' }}>
          {formError && <AsyncErrorBlock message={formError} />}
          {uploadProgress && <AsyncLoadingBlock label={uploadProgress} />}

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Title *</span>
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Family picnic at the park"
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            />
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Category</span>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Media Files (Photos, Video, or Audio) *</span>
            <input
              type="file"
              multiple
              accept="image/*,video/*,audio/*"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length > 0) {
                  setSelectedFiles((prev) => [...prev, ...files]);
                }
                e.target.value = '';
              }}
            />
            {selectedFiles.length > 0 && (
              <div style={{ display: 'grid', gap: '4px', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                {selectedFiles.map((file, i) => (
                  <div key={`${file.name}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span>{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      style={{ background: 'none', border: 'none', color: 'var(--color-danger-text)', cursor: 'pointer', fontSize: '0.8rem' }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Caption / Context</span>
            <textarea
              rows={2}
              value={newCaption}
              onChange={(e) => setNewCaption(e.target.value)}
              placeholder="Optional description or context for AI Memory Curator..."
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            />
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Written Story (optional)</span>
            <textarea
              rows={3}
              value={newStory}
              onChange={(e) => setNewStory(e.target.value)}
              placeholder="Write a story to be read or shared during reminiscence..."
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            />
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Event Date (optional)</span>
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" checked={runCurator} onChange={(e) => setRunCurator(e.target.checked)} />
            <Sparkles size={16} aria-hidden="true" />
            <span>Generate AI Memory Curator suggestions (requires caregiver review)</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button type="button" variant="ghost" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={Boolean(uploadProgress)}>
              <Upload size={16} aria-hidden="true" /> Save Memory
            </Button>
          </div>
        </form>
      </Modal>

      {/* Collection Modal */}
      <Modal open={collectionOpen} title="Create Memory Collection" onClose={() => setCollectionOpen(false)}>
        <form onSubmit={handleCreateCollection} style={{ display: 'grid', gap: '14px' }}>
          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Collection Title *</span>
            <input
              required
              value={colTitle}
              onChange={(e) => setColTitle(e.target.value)}
              placeholder="e.g., Sunday Family Dinners"
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            />
          </label>
          <label style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Description</span>
            <textarea
              rows={2}
              value={colDesc}
              onChange={(e) => setColDesc(e.target.value)}
              style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
            />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button type="button" variant="ghost" onClick={() => setCollectionOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
