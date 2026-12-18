import { ArrowDown, ArrowUp, CheckCircle2, Film, RotateCcw, Trash2, XCircle } from 'lucide-react';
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
import {
  useApproveVideoJobMutation,
  useCancelVideoJobMutation,
  useCreateVideoJobMutation,
  useDeleteVideoJobMutation,
  useMemoriesQuery,
  useMusicTracksQuery,
  useRejectVideoJobMutation,
  useRetryVideoJobMutation,
  useVideoJobsQuery,
  type ApiVideoJob,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

const MAX_FILM_MEMORIES = 10;

export function MemoryVideosPage() {
  const { activePatient, activePatientId, status } = useActivePatient();
  const memoriesQuery = useMemoriesQuery(activePatientId, { approval_status: 'approved' });
  const videosQuery = useVideoJobsQuery(activePatientId);
  const musicTracksQuery = useMusicTracksQuery();

  const createVideoJob = useCreateVideoJobMutation(activePatientId);
  const approveVideoJob = useApproveVideoJobMutation(activePatientId);
  const rejectVideoJob = useRejectVideoJobMutation(activePatientId);
  const retryVideoJob = useRetryVideoJobMutation(activePatientId);
  const cancelVideoJob = useCancelVideoJobMutation(activePatientId);
  const deleteVideoJob = useDeleteVideoJobMutation(activePatientId);

  const [title, setTitle] = useState('Family Memory Film');
  const [provider, setProvider] = useState<'ffmpeg_slideshow' | 'magichour' | 'replicate'>('ffmpeg_slideshow');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [selectedMemoryIds, setSelectedMemoryIds] = useState<string[]>([]);
  const [narrationMediaId, setNarrationMediaId] = useState<string>('');
  const [enableNarration, setEnableNarration] = useState<boolean>(true);
  const [narrationText, setNarrationText] = useState<string>('');
  const [narrationLanguage, setNarrationLanguage] = useState<string>('en');
  const [musicTrackId, setMusicTrackId] = useState<string>('gentle_morning');
  const [paidConfirmed, setPaidConfirmed] = useState(false);

  const [confirmDeleteJob, setConfirmDeleteJob] = useState<ApiVideoJob | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const approvedPhotoMemories = useMemo(
    () =>
      (memoriesQuery.data ?? []).filter((m) =>
        m.media.some((a) => a.media_type === 'image' && a.upload_status === 'uploaded'),
      ),
    [memoriesQuery.data],
  );

  const approvedAudioOptions = useMemo(
    () =>
      (memoriesQuery.data ?? []).flatMap((m) =>
        m.media
          .filter((a) => a.media_type === 'audio' && a.upload_status === 'uploaded')
          .map((a) => ({ id: a.id, label: `${m.title} (${a.original_filename})` })),
      ),
    [memoriesQuery.data],
  );

  const musicTracks = musicTracksQuery.data ?? [
    { id: 'gentle_morning', title: 'Gentle Morning Piano', mood: 'calm' },
    { id: 'warm_evening', title: 'Warm Evening Strings', mood: 'nostalgic' },
    { id: 'soft_flute', title: 'Soft Bamboo Flute', mood: 'peaceful' },
  ];

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading AI Film Studio..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient profile selected"
        description="Select or create a patient profile to create memory films."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patient Profiles</Button>
          </Link>
        }
      />
    );
  }

  const toggleMemoryPhoto = (memId: string) => {
    setFormError(null);
    if (selectedMemoryIds.includes(memId)) {
      setSelectedMemoryIds((prev) => prev.filter((id) => id !== memId));
      return;
    }
    if (selectedMemoryIds.length >= MAX_FILM_MEMORIES) {
      setFormError(`You can select up to ${MAX_FILM_MEMORIES} approved memories per film. Deselect one first.`);
      return;
    }
    setSelectedMemoryIds((prev) => [...prev, memId]);
  };

  const selectBestMemories = () => {
    setFormError(null);
    const ranked = [...approvedPhotoMemories].sort((a, b) => {
      const aCount = a.media.filter((m) => m.media_type === 'image' && m.upload_status === 'uploaded').length;
      const bCount = b.media.filter((m) => m.media_type === 'image' && m.upload_status === 'uploaded').length;
      return bCount - aCount;
    });
    setSelectedMemoryIds(ranked.slice(0, MAX_FILM_MEMORIES).map((m) => m.id));
  };

  const moveSelected = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= selectedMemoryIds.length) return;
    setSelectedMemoryIds((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const isPaidProvider = provider !== 'ffmpeg_slideshow';

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBanner(null);

    if (selectedMemoryIds.length === 0) {
      setFormError('Select at least 1 approved photo memory.');
      return;
    }
    if (isPaidProvider && !paidConfirmed) {
      setFormError('Please confirm external AI provider usage before starting a paid generation job.');
      return;
    }

    try {
      await createVideoJob.mutateAsync({
        patient_id: activePatientId,
        memory_ids: selectedMemoryIds,
        narration_media_id: narrationMediaId || undefined,
        enable_narration: !narrationMediaId && enableNarration,
        narration_text: !narrationMediaId && enableNarration && narrationText.trim() ? narrationText.trim() : undefined,
        language: narrationLanguage || activePatient.preferred_language || 'en',
        music_track_id: musicTrackId || undefined,
        title: title.trim() || 'Family Memory Film',
        provider,
        aspect_ratio: aspectRatio,
      });
      setBanner('Film job queued. Real-time status updates appear below.');
      setSelectedMemoryIds([]);
      setPaidConfirmed(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not start film job.');
    }
  };

  const jobs = videosQuery.data ?? [];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="AI Film Studio"
        subtitle={`Compose gentle photo-based memory films or AI-recreated clips for ${activePatient.display_name}.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'AI Film Studio' }]}
      />

      {banner && <SuccessBanner message={banner} />}
      {formError && <AsyncErrorBlock message={formError} />}
      {videosQuery.error && (
        <AsyncErrorBlock message={(videosQuery.error as Error).message} onRetry={() => videosQuery.refetch()} />
      )}

      <Card
        title="Create Memory Film"
        subtitle="FFmpeg photo films are free and local; Magic Hour and Replicate generate AI-recreated motion clips."
      >
        {approvedPhotoMemories.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
            Approve at least one photo memory in the <Link to="/caregiver/memories">Memory Library</Link> first.
          </p>
        ) : (
          <form onSubmit={handleGenerate} style={{ display: 'grid', gap: '18px' }}>
            {/* Step 1: Visual Thumbnail Photo Selector */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                <div style={{ fontWeight: 700 }}>
                  1. Select Approved Memories ({selectedMemoryIds.length}/{MAX_FILM_MEMORIES})
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <Button type="button" size="sm" variant="secondary" onClick={selectBestMemories}>
                    Select Top 10 Memories
                  </Button>
                  {selectedMemoryIds.length > 0 && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedMemoryIds([])}>
                      Clear
                    </Button>
                  )}
                </div>
              </div>
              <div className="cg-grid-3">
                {approvedPhotoMemories.map((m) => {
                  const checked = selectedMemoryIds.includes(m.id);
                  const photoAssets = m.media.filter((a) => a.media_type === 'image' && a.upload_status === 'uploaded');
                  const img = photoAssets[0] || m.media.find((a) => a.media_type === 'image');
                  const thumb = img?.thumbnail_url || img?.signed_url;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleMemoryPhoto(m.id)}
                      aria-pressed={checked}
                      style={{
                        textAlign: 'left',
                        padding: '10px',
                        borderRadius: '14px',
                        border: checked ? '2px solid var(--color-accent)' : '1px solid var(--color-border)',
                        background: checked ? 'var(--color-accent-soft)' : 'var(--color-surface)',
                        cursor: 'pointer',
                        display: 'grid',
                        gap: '8px',
                      }}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={m.title}
                          style={{ width: '100%', height: '110px', objectFit: 'cover', borderRadius: '10px' }}
                        />
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{m.title}</span>
                        <Badge tone={photoAssets.length > 1 ? 'mint' : 'grey'}>
                          {photoAssets.length} {photoAssets.length === 1 ? 'photo' : 'photos'}
                        </Badge>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Storyboard Order */}
            {selectedMemoryIds.length > 1 && (
              <div>
                <div style={{ fontWeight: 700, marginBottom: '8px' }}>2. Arrange Storyboard Order</div>
                <div style={{ display: 'grid', gap: '6px' }}>
                  {selectedMemoryIds.map((id, idx) => {
                    const mem = approvedPhotoMemories.find((m) => m.id === id);
                    return (
                      <div
                        key={id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 12px',
                          borderRadius: '10px',
                          background: 'var(--color-canvas)',
                          border: '1px solid var(--color-border)',
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{idx + 1}. {mem?.title || id}</span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <Button size="sm" variant="ghost" disabled={idx === 0} onClick={() => moveSelected(idx, -1)} aria-label="Move up">
                            <ArrowUp size={14} />
                          </Button>
                          <Button size="sm" variant="ghost" disabled={idx === selectedMemoryIds.length - 1} onClick={() => moveSelected(idx, 1)} aria-label="Move down">
                            <ArrowDown size={14} />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 3: Configuration */}
            <div className="cg-grid-2">
              <div>
                <label htmlFor="vid-title" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Film Title
                </label>
                <input
                  id="vid-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                />
              </div>

              <div>
                <label htmlFor="vid-provider" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Rendering Mode
                </label>
                <select
                  id="vid-provider"
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as 'ffmpeg_slideshow' | 'magichour' | 'replicate')}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                >
                  <option value="ffmpeg_slideshow">Photo-based Memory Film (FFmpeg — Free / Local)</option>
                  <option value="magichour">AI-Recreated Motion Clips (Magic Hour — External Paid API)</option>
                  <option value="replicate">AI-Recreated Motion Clips (Replicate — External Paid API)</option>
                </select>
              </div>

              <div>
                <label htmlFor="vid-aspect" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Aspect Ratio
                </label>
                <select
                  id="vid-aspect"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                >
                  <option value="16:9">Landscape (16:9)</option>
                  <option value="9:16">Portrait (9:16)</option>
                </select>
              </div>

              <div>
                <label htmlFor="vid-music" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Background Music (optional)
                </label>
                <select
                  id="vid-music"
                  value={musicTrackId}
                  onChange={(e) => setMusicTrackId(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                >
                  <option value="">No background music</option>
                  {musicTracks.map((t) => (
                    <option key={t.id} value={t.id}>{t.title} ({t.mood})</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Voice Narration Configuration */}
            <div style={{ display: 'grid', gap: '10px', padding: '12px', borderRadius: '12px', background: 'var(--color-canvas)', border: '1px solid var(--color-border)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={enableNarration}
                  disabled={Boolean(narrationMediaId)}
                  onChange={(e) => setEnableNarration(e.target.checked)}
                />
                <span>Include spoken voice narration from memory stories</span>
              </label>

              {enableNarration && !narrationMediaId && (
                <div className="cg-grid-2">
                  <div>
                    <label htmlFor="vid-nar-lang" style={{ display: 'block', fontWeight: 600, marginBottom: '4px', fontSize: '0.9rem' }}>
                      Narration Language
                    </label>
                    <select
                      id="vid-nar-lang"
                      value={narrationLanguage}
                      onChange={(e) => setNarrationLanguage(e.target.value)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                    >
                      <option value="en">English</option>
                      <option value="te">తెలుగు (Telugu)</option>
                      <option value="mixed">Tenglish</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="vid-nar-text" style={{ display: 'block', fontWeight: 600, marginBottom: '4px', fontSize: '0.9rem' }}>
                      Custom Narration Script (optional — auto-generated if empty)
                    </label>
                    <input
                      id="vid-nar-text"
                      value={narrationText}
                      onChange={(e) => setNarrationText(e.target.value)}
                      placeholder="Leave blank to narrate selected memories warmly"
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                    />
                  </div>
                </div>
              )}

              {approvedAudioOptions.length > 0 && (
                <div>
                  <label htmlFor="vid-narration" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                    Or Use Uploaded Caregiver Audio Recording (optional)
                  </label>
                  <select
                    id="vid-narration"
                    value={narrationMediaId}
                    onChange={(e) => setNarrationMediaId(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                  >
                    <option value="">Synthesize narration from memories</option>
                    {approvedAudioOptions.map((a) => (
                      <option key={a.id} value={a.id}>{a.label}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {isPaidProvider && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px', borderRadius: '10px', background: 'var(--color-warning-bg)', border: '1px solid var(--color-border)' }}>
                <input type="checkbox" checked={paidConfirmed} onChange={(e) => setPaidConfirmed(e.target.checked)} />
                <span style={{ fontSize: '0.9rem' }}>
                  I authorize external paid AI video generation and understand the result is an AI-recreated video, not authentic historical footage.
                </span>
              </label>
            )}

            <div>
              <Button type="submit" variant="primary" disabled={createVideoJob.isPending}>
                <Film size={16} aria-hidden="true" />
                {createVideoJob.isPending ? 'Queuing Film...' : 'Generate Memory Film'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Film Jobs List */}
      {videosQuery.isLoading ? (
        <AsyncLoadingBlock label="Loading film jobs..." />
      ) : jobs.length === 0 ? (
        <EmptyState title="No memory films generated yet" description="Select approved photos above to create a film." />
      ) : (
        <div className="cg-grid-2">
          {jobs.map((job) => (
            <Card key={job.id}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{job.title}</h3>
                    <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                      {job.provider === 'ffmpeg_slideshow' ? 'Photo-based memory film' : `AI recreation (${job.provider})`} · {job.progress}%
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <Badge tone={job.status === 'ready' ? 'mint' : job.status === 'failed' ? 'grey' : 'peach'}>
                      {job.status}
                    </Badge>
                    <Badge variant={job.approval_status === 'approved' ? 'approved' : job.approval_status === 'rejected' ? 'rejected' : 'pending'}>
                      {job.approval_status.replace('_', ' ')}
                    </Badge>
                  </div>
                </div>

                {job.error_message && <AsyncErrorBlock message={job.error_message} />}

                {job.status === 'ready' && job.signed_url && (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    <div style={{ fontSize: '0.84rem', padding: '6px 10px', borderRadius: '8px', background: 'var(--color-canvas)', border: '1px solid var(--color-border)' }}>
                      {job.provider === 'ffmpeg_slideshow'
                        ? 'Photo-based memory slideshow compiled from approved family photos.'
                        : 'AI-generated recreation from family photographs — requires caregiver approval.'}
                    </div>
                    <video controls src={job.signed_url} style={{ width: '100%', maxHeight: '280px', borderRadius: '10px' }} />
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {job.status === 'ready' && job.approval_status !== 'approved' && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={async () => {
                        try {
                          await approveVideoJob.mutateAsync(job.id);
                          setBanner(`Approved "${job.title}".`);
                        } catch (err) {
                          setFormError(err instanceof Error ? err.message : 'Owner role required to approve.');
                        }
                      }}
                    >
                      <CheckCircle2 size={14} /> Approve
                    </Button>
                  )}
                  {job.status === 'ready' && job.approval_status !== 'rejected' && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        try {
                          await rejectVideoJob.mutateAsync(job.id);
                          setBanner(`Rejected "${job.title}".`);
                        } catch (err) {
                          setFormError(err instanceof Error ? err.message : 'Reject failed.');
                        }
                      }}
                    >
                      <XCircle size={14} /> Reject
                    </Button>
                  )}
                  {job.status === 'failed' && (
                    <Button size="sm" variant="secondary" onClick={() => retryVideoJob.mutate(job.id)}>
                      <RotateCcw size={14} /> Retry
                    </Button>
                  )}
                  {(job.status === 'queued' || job.status === 'planning') && (
                    <Button size="sm" variant="secondary" onClick={() => cancelVideoJob.mutate(job.id)}>
                      Cancel Job
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteJob(job)} aria-label={`Delete ${job.title}`}>
                    <Trash2 size={14} /> Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(confirmDeleteJob)}
        title="Delete Film Job"
        message={`Delete "${confirmDeleteJob?.title}" and its rendered file?`}
        confirmLabel="Delete"
        danger
        busy={deleteVideoJob.isPending}
        onCancel={() => setConfirmDeleteJob(null)}
        onConfirm={async () => {
          if (!confirmDeleteJob) return;
          try {
            await deleteVideoJob.mutateAsync(confirmDeleteJob.id);
            setBanner(`Deleted "${confirmDeleteJob.title}".`);
          } catch (err) {
            setFormError(err instanceof Error ? err.message : 'Only the patient owner can delete video jobs.');
          } finally {
            setConfirmDeleteJob(null);
          }
        }}
      />
    </div>
  );
}
