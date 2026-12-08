import {
  FolderPlus,
  Grid,
  Image as ImageIcon,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmationDialog } from '../../../components/caregiver/ConfirmationDialog';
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
import { Modal } from '../../../components/ui/Modal';
import {
  useAddCollectionItemMutation,
  useCollectionItemsQuery,
  useCollectionsQuery,
  useConfirmUploadMutation,
  useCreateCollectionMutation,
  useCreateMemoryMutation,
  useDeleteCollectionMutation,
  useDeleteMemoryMutation,
  useMemoriesQuery,
  useOrganiseMemoryMutation,
  useUpdateCollectionMutation,
  useUploadIntentMutation,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';
import type { ApprovalStatus } from '../../../types';
import type { CollectionRead, MemoryCategory, MemoryRead } from './memoryTypes';

const CATEGORIES: MemoryCategory[] = ['Family', 'Celebration', 'Travel', 'Daily life'];

function statusBadgeVariant(status: ApprovalStatus): 'approved' | 'pending' | 'rejected' {
  if (status === 'approved') return 'approved';
  if (status === 'rejected') return 'rejected';
  return 'pending';
}

export function MemoryLibraryPage() {
  const { activePatient, activePatientId, status } = useActivePatient();

  const [categoryFilter, setCategoryFilter] = useState<MemoryCategory | ''>('');
  const [statusFilter, setStatusFilter] = useState<ApprovalStatus | ''>('');
  const [mediaFilter, setMediaFilter] = useState<'' | 'image' | 'video' | 'audio' | 'story'>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('');

  const memoriesQuery = useMemoriesQuery(activePatientId, {
    category: categoryFilter || undefined,
    approval_status: statusFilter || undefined,
  });
  const collectionsQuery = useCollectionsQuery(activePatientId);
  const collectionItemsQuery = useCollectionItemsQuery(activePatientId, selectedCollectionId || null);

  const createMemory = useCreateMemoryMutation();
  const uploadIntent = useUploadIntentMutation();
  const confirmUpload = useConfirmUploadMutation(activePatientId);
  const organiseMemory = useOrganiseMemoryMutation(activePatientId);
  const deleteMemory = useDeleteMemoryMutation(activePatientId);
  const createCollection = useCreateCollectionMutation(activePatientId);
  const updateCollection = useUpdateCollectionMutation(activePatientId);
  const deleteCollection = useDeleteCollectionMutation(activePatientId);
  const addCollectionItem = useAddCollectionItemMutation(activePatientId);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<CollectionRead | null>(null);
  const [confirmDeleteMem, setConfirmDeleteMem] = useState<MemoryRead | null>(null);
  const [confirmDeleteCol, setConfirmDeleteCol] = useState<CollectionRead | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newCaption, setNewCaption] = useState('');
  const [newStory, setNewStory] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('Family');
  const [newDate, setNewDate] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [runCurator, setRunCurator] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');

  const collectionMemoryIds = useMemo(() => {
    if (!selectedCollectionId || !collectionItemsQuery.data) return null;
    return new Set(collectionItemsQuery.data.map((i) => i.memory_id));
  }, [selectedCollectionId, collectionItemsQuery.data]);

  const filteredMemories = useMemo(() => {
    const list = (memoriesQuery.data ?? []).filter((mem) => {
      if (collectionMemoryIds && !collectionMemoryIds.has(mem.id)) {
        return false;
      }
      if (mediaFilter) {
        if (mediaFilter === 'story') {
          if (mem.media.length > 0 && !mem.story_text) return false;
        } else if (!mem.media.some((m) => m.media_type === mediaFilter)) {
          return false;
        }
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hay = `${mem.title} ${mem.caption ?? ''} ${mem.story_text ?? ''} ${mem.people_notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'oldest') return a.created_at.localeCompare(b.created_at);
      return b.created_at.localeCompare(a.created_at);
    });
  }, [memoriesQuery.data, collectionMemoryIds, mediaFilter, searchTerm, sortBy]);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading memory library..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient profile selected"
        description="Create or select a patient profile before uploading memories."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patient Profiles</Button>
          </Link>
        }
      />
    );
  }

  const handleCreateAndUpload = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBanner(null);

    if (!newTitle.trim()) {
      setFormError('Please provide a memory title.');
      return;
    }

    if (selectedFiles.length === 0 && !newStory.trim() && !newCaption.trim()) {
      setFormError('Please add at least one media file, caption, or written story.');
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

      for (let i = 0; i < selectedFiles.length; i += 1) {
        const file = selectedFiles[i];
        const mediaType = file.type.startsWith('video/')
          ? 'video'
          : file.type.startsWith('audio/')
            ? 'audio'
            : 'image';

        setUploadProgress(`Uploading ${file.name} (${i + 1}/${selectedFiles.length})...`);
        const intent = await uploadIntent.mutateAsync({
          patient_id: activePatientId,
          memory_id: created.id,
          media_type: mediaType,
          original_filename: file.name,
          mime_type_hint: file.type || 'application/octet-stream',
          file_size_hint: file.size,
          include_thumbnail: false,
          alt_text: newTitle.trim(),
          sort_order: i,
        });

        const putRes = await fetch(intent.upload_url, {
          method: 'PUT',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        });
        if (!putRes.ok) {
          throw new Error(`Storage upload failed for ${file.name} (${putRes.status}).`);
        }

        setUploadProgress(`Verifying ${file.name}...`);
        await confirmUpload.mutateAsync({
          memoryId: created.id,
          mediaId: intent.media_id,
          payload: { has_thumbnail: false },
        });
      }

      if (runCurator) {
        setUploadProgress('Running AI Memory Curator...');
        try {
          await organiseMemory.mutateAsync({
            memoryId: created.id,
            caregiverContext: newCaption.trim() || newStory.trim(),
          });
        } catch {
          // Memory and media are already saved; curator can be run from the review screen.
        }
      }

      setUploadOpen(false);
      setNewTitle('');
      setNewCaption('');
      setNewStory('');
      setNewDate('');
      setSelectedFiles([]);
      setUploadProgress(null);
      setBanner(`"${created.title}" saved as Pending Review.`);
    } catch (err) {
      setUploadProgress(null);
      setFormError(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const handleSaveCollection = async (e: FormEvent) => {
    e.preventDefault();
    if (!colTitle.trim()) return;
    try {
      if (editingCollection) {
        await updateCollection.mutateAsync({
          collectionId: editingCollection.id,
          title: colTitle.trim(),
          description: colDesc.trim() || undefined,
        });
        setBanner(`Updated collection "${colTitle.trim()}".`);
      } else {
        await createCollection.mutateAsync({
          title: colTitle.trim(),
          description: colDesc.trim() || undefined,
        });
        setBanner(`Created collection "${colTitle.trim()}".`);
      }
      setColTitle('');
      setColDesc('');
      setEditingCollection(null);
      setCollectionModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save collection.');
    }
  };

  const collections = collectionsQuery.data ?? [];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Personal Memory Library"
        subtitle={`Organise photos, videos, audio, and written stories for ${activePatient.display_name}.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Memory Library' }]}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setEditingCollection(null);
                setColTitle('');
                setColDesc('');
                setCollectionModalOpen(true);
              }}
            >
              <FolderPlus size={18} aria-hidden="true" />
              New Collection
            </Button>
            <Button variant="primary" onClick={() => setUploadOpen(true)}>
              <Plus size={18} aria-hidden="true" />
              Add Memory
            </Button>
          </>
        }
      />

      {banner && <SuccessBanner message={banner} />}
      {memoriesQuery.error && (
        <AsyncErrorBlock
          message={(memoriesQuery.error as Error).message}
          onRetry={() => memoriesQuery.refetch()}
        />
      )}

      {/* Search, Filters & View Toggle */}
      <Card>
        <div style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
            <label style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Search</span>
              <div style={{ position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)' }} />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Title, story, people..."
                  style={{ width: '100%', padding: '8px 10px 8px 32px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                />
              </div>
            </label>

            <label style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Category</span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as MemoryCategory | '')}
                style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                <option value="">All categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Approval Status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ApprovalStatus | '')}
                style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                <option value="">All statuses</option>
                <option value="pending_review">Pending review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </label>

            <label style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Media Type</span>
              <select
                value={mediaFilter}
                onChange={(e) => setMediaFilter(e.target.value as '' | 'image' | 'video' | 'audio' | 'story')}
                style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                <option value="">All types</option>
                <option value="image">Photos</option>
                <option value="video">Videos</option>
                <option value="audio">Audio</option>
                <option value="story">Written stories</option>
              </select>
            </label>

            <label style={{ display: 'grid', gap: '4px' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Sort</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'title')}
                style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="title">Title A–Z</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
              Showing {filteredMemories.length} memor{filteredMemories.length === 1 ? 'y' : 'ies'}
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <Button size="sm" variant={viewMode === 'grid' ? 'primary' : 'secondary'} onClick={() => setViewMode('grid')} aria-label="Grid view">
                <Grid size={15} />
              </Button>
              <Button size="sm" variant={viewMode === 'list' ? 'primary' : 'secondary'} onClick={() => setViewMode('list')} aria-label="List view">
                <List size={15} />
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Collections Bar */}
      {collections.length > 0 && (
        <Card title="Memory Collections" subtitle="Select a collection to filter memories or assign items.">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <Button
              size="sm"
              variant={selectedCollectionId === '' ? 'primary' : 'secondary'}
              onClick={() => setSelectedCollectionId('')}
            >
              All Memories
            </Button>
            {collections.map((c) => {
              const active = selectedCollectionId === c.id;
              return (
                <div key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Button
                    size="sm"
                    variant={active ? 'primary' : 'soft'}
                    onClick={() => setSelectedCollectionId(active ? '' : c.id)}
                  >
                    {c.title}
                  </Button>
                  {active && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Edit ${c.title}`}
                        onClick={() => {
                          setEditingCollection(c);
                          setColTitle(c.title);
                          setColDesc(c.description || '');
                          setCollectionModalOpen(true);
                        }}
                      >
                        <Pencil size={13} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${c.title}`}
                        onClick={() => setConfirmDeleteCol(c)}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Memories Grid / List */}
      {memoriesQuery.isLoading ? (
        <AsyncLoadingBlock label="Loading memories..." />
      ) : filteredMemories.length === 0 ? (
        <EmptyState
          title="No memories match your filters"
          description="Add a new memory or adjust your search and collection filters."
          action={
            <Button variant="primary" onClick={() => setUploadOpen(true)}>
              <Upload size={16} aria-hidden="true" />
              Add Memory
            </Button>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="cg-grid-3">
          {filteredMemories.map((mem) => {
            const firstMedia = mem.media[0];
            const imgSrc = firstMedia?.thumbnail_url || firstMedia?.signed_url;
            return (
              <Card key={mem.id} style={{ display: 'grid', gap: '12px', alignContent: 'space-between' }}>
                <div style={{ display: 'grid', gap: '10px' }}>
                  {imgSrc && firstMedia?.media_type === 'image' ? (
                    <img
                      src={imgSrc}
                      alt={firstMedia.alt_text || mem.title}
                      loading="lazy"
                      style={{ width: '100%', height: '180px', objectFit: 'cover', borderRadius: 'var(--radius-md)' }}
                    />
                  ) : (
                    <div
                      style={{
                        height: '130px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--color-canvas)',
                        border: '1px dashed var(--color-border)',
                        display: 'grid',
                        placeItems: 'center',
                        color: 'var(--color-text-secondary)',
                        fontSize: '0.88rem',
                      }}
                    >
                      {firstMedia ? `${firstMedia.media_type} · ${firstMedia.original_filename}` : 'Written Story'}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <Badge variant={statusBadgeVariant(mem.approval_status)}>
                      {mem.approval_status.replace('_', ' ')}
                    </Badge>
                    <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                      {mem.category}{mem.media.length > 1 ? ` · ${mem.media.length} files` : ''}
                    </span>
                  </div>

                  <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{mem.title}</h3>
                  {(mem.caption || mem.story_text) && (
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text-secondary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {mem.caption || mem.story_text}
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
                  <Link to={`/caregiver/memories/${mem.id}`} style={{ flex: 1, textDecoration: 'none' }}>
                    <Button variant="secondary" size="sm" style={{ width: '100%' }}>
                      Open &amp; Review
                    </Button>
                  </Link>
                  {selectedCollectionId && !collectionMemoryIds?.has(mem.id) && (
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={async () => {
                        await addCollectionItem.mutateAsync({ collectionId: selectedCollectionId, payload: { memory_id: mem.id } });
                        setBanner(`Added "${mem.title}" to collection.`);
                      }}
                    >
                      + Collection
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${mem.title}`}
                    onClick={() => setConfirmDeleteMem(mem)}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="cg-table-wrap">
          <table className="cg-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Media</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMemories.map((mem) => (
                <tr key={mem.id}>
                  <td style={{ fontWeight: 600 }}>{mem.title}</td>
                  <td>{mem.category}</td>
                  <td>{mem.media.length > 0 ? `${mem.media.length} file(s)` : 'Story only'}</td>
                  <td>
                    <Badge variant={statusBadgeVariant(mem.approval_status)}>
                      {mem.approval_status.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <Link to={`/caregiver/memories/${mem.id}`}>
                        <Button size="sm" variant="secondary">Review</Button>
                      </Link>
                      <Button size="sm" variant="ghost" aria-label={`Delete ${mem.title}`} onClick={() => setConfirmDeleteMem(mem)}>
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Upload & Story Modal */}
      <Modal open={uploadOpen} title="Add New Memory" onClose={() => setUploadOpen(false)}>
        <form onSubmit={handleCreateAndUpload} style={{ display: 'grid', gap: '14px' }}>
          {formError && <AsyncErrorBlock message={formError} />}
          {uploadProgress && <AsyncLoadingBlock label={uploadProgress} />}

          <div>
            <label htmlFor="mem-title" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Title *
            </label>
            <input
              id="mem-title"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Sunday Garden Tea"
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>

          <div className="cg-grid-2">
            <div>
              <label htmlFor="mem-cat" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Category
              </label>
              <select
                id="mem-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mem-date" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Event Date (optional)
              </label>
              <input
                id="mem-date"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>
          </div>

          <div>
            <label htmlFor="mem-file" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Media Files (optional for story-only memories)
            </label>
            <input
              id="mem-file"
              type="file"
              multiple
              accept="image/*,video/*,audio/*"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                if (picked.length > 0) setSelectedFiles((prev) => [...prev, ...picked]);
              }}
            />
            {selectedFiles.length > 0 && (
              <div style={{ display: 'grid', gap: '6px', marginTop: '8px' }}>
                {selectedFiles.map((f, idx) => (
                  <div key={`${f.name}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.86rem', padding: '6px 10px', borderRadius: '8px', background: 'var(--color-canvas)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <ImageIcon size={14} /> {f.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ background: 'transparent', border: 'none', color: 'var(--color-danger)', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="mem-caption" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Caption / Context
            </label>
            <textarea
              id="mem-caption"
              rows={2}
              value={newCaption}
              onChange={(e) => setNewCaption(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>

          <div>
            <label htmlFor="mem-story" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Written Story (optional)
            </label>
            <textarea
              id="mem-story"
              rows={3}
              value={newStory}
              onChange={(e) => setNewStory(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" checked={runCurator} onChange={(e) => setRunCurator(e.target.checked)} />
            Generate AI Memory Curator suggestions (requires caregiver approval)
          </label>

          {uploadProgress && <AsyncLoadingBlock label={uploadProgress} />}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button type="button" variant="secondary" disabled={Boolean(uploadProgress)} onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={Boolean(uploadProgress)}>
              <Upload size={16} aria-hidden="true" /> {uploadProgress ? uploadProgress : 'Save Memory'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Collection Modal */}
      <Modal
        open={collectionModalOpen}
        title={editingCollection ? 'Edit Collection' : 'Create Memory Collection'}
        onClose={() => setCollectionModalOpen(false)}
      >
        <form onSubmit={handleSaveCollection} style={{ display: 'grid', gap: '14px' }}>
          <div>
            <label htmlFor="col-title" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Collection Title *
            </label>
            <input
              id="col-title"
              required
              value={colTitle}
              onChange={(e) => setColTitle(e.target.value)}
              placeholder="e.g., Family Weddings"
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>
          <div>
            <label htmlFor="col-desc" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Description
            </label>
            <textarea
              id="col-desc"
              rows={2}
              value={colDesc}
              onChange={(e) => setColDesc(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button variant="secondary" onClick={() => setCollectionModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Collection</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(confirmDeleteMem)}
        title="Delete Memory"
        message={`Delete "${confirmDeleteMem?.title}" and all its private media files? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleteMemory.isPending}
        onCancel={() => setConfirmDeleteMem(null)}
        onConfirm={async () => {
          if (!confirmDeleteMem) return;
          await deleteMemory.mutateAsync(confirmDeleteMem.id);
          setBanner(`Deleted "${confirmDeleteMem.title}".`);
          setConfirmDeleteMem(null);
        }}
      />

      <ConfirmationDialog
        open={Boolean(confirmDeleteCol)}
        title="Delete Collection"
        message={`Delete collection "${confirmDeleteCol?.title}"? Memories inside it will remain in the library.`}
        confirmLabel="Delete"
        danger
        busy={deleteCollection.isPending}
        onCancel={() => setConfirmDeleteCol(null)}
        onConfirm={async () => {
          if (!confirmDeleteCol) return;
          await deleteCollection.mutateAsync(confirmDeleteCol.id);
          if (selectedCollectionId === confirmDeleteCol.id) setSelectedCollectionId('');
          setBanner(`Deleted collection "${confirmDeleteCol.title}".`);
          setConfirmDeleteCol(null);
        }}
      />
    </div>
  );
}
