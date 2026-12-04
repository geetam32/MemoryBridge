import { Check, Film, RefreshCw, Sparkles, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useApproveVideoJobMutation,
  useCreateVideoJobMutation,
  useMemoriesQuery,
  useMusicTracksQuery,
  useRejectVideoJobMutation,
  useRetryVideoJobMutation,
  useVideoJobsQuery,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

export function MemoryVideosPage() {
  const { activePatientId, activePatient, status } = useActivePatient();
  const memoriesQuery = useMemoriesQuery(activePatientId, { approval_status: 'approved' });
  const videosQuery = useVideoJobsQuery(activePatientId);
  const musicTracksQuery = useMusicTracksQuery();

  const createJob = useCreateVideoJobMutation(activePatientId);
  const approveJob = useApproveVideoJobMutation(activePatientId);
  const rejectJob = useRejectVideoJobMutation(activePatientId);
  const retryJob = useRetryVideoJobMutation(activePatientId);

  const [title, setTitle] = useState('Family Memory Video');
  const [provider, setProvider] = useState<'ffmpeg_slideshow' | 'magichour' | 'replicate'>('ffmpeg_slideshow');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [narrationMediaId, setNarrationMediaId] = useState<string>('');
  const [musicTrackId, setMusicTrackId] = useState<string>('');
  const [banner, setBanner] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading memory videos..." />;
  }
  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No patient selected"
        description="Select a patient profile to generate and review memory videos."
        action={<Link to="/caregiver/patient"><Button variant="primary">Patient Profile</Button></Link>}
      />
    );
  }

  const approvedPhotoMemories = (memoriesQuery.data ?? []).filter((m) =>
    m.media.some((a) => a.media_type === 'image' && a.upload_status === 'uploaded'),
  );
  const approvedAudioOptions = (memoriesQuery.data ?? []).flatMap((m) =>
    m.media
      .filter((a) => a.media_type === 'audio' && a.upload_status === 'uploaded')
      .map((a) => ({
        id: a.id,
        label: `${m.title} (${a.original_filename || 'audio recording'})`,
      })),
  );
  const musicTracks = musicTracksQuery.data ?? [
    { id: 'gentle_morning', title: 'Gentle Morning Acoustic', mood: 'calm' },
    { id: 'warm_evening', title: 'Warm Evening Strings', mood: 'nostalgic' },
    { id: 'soft_flute', title: 'Soft Bamboo Flute', mood: 'peaceful' },
  ];
  const jobs = videosQuery.data ?? [];

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setBanner(null);
    if (selectedIds.length === 0) {
      setErrMsg('Select at least one caregiver-approved photograph.');
      return;
    }
    try {
      await createJob.mutateAsync({
        patient_id: activePatientId,
        title: title.trim() || 'Memory Video Recreation',
        memory_ids: selectedIds,
        narration_media_id: narrationMediaId || null,
        music_track_id: musicTrackId || null,
        provider,
        aspect_ratio: '16:9',
      });
      setSelectedIds([]);
      setNarrationMediaId('');
      setMusicTrackId('');
      setBanner('Video generation job queued. The worker will render your photos, captions, and audio into the final video.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not create video job.');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.75rem' }}>Memory Videos</h1>
        <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)' }}>
          Generate subtle AI-animated video recreations from caregiver-approved photos for{' '}
          <strong>{activePatient.display_name}</strong>. Every video is clearly labelled as an AI-generated recreation.
        </p>
      </div>

      {banner && <SuccessBanner message={banner} />}
      {errMsg && <AsyncErrorBlock message={errMsg} />}

      <Card title="Create New Memory Video" subtitle="Only caregiver-approved photos can be included">
        {approvedPhotoMemories.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>
            No approved photo memories available yet. Upload and approve photos in the Memory Library first.
          </p>
        ) : (
          <form onSubmit={handleGenerate} style={{ display: 'grid', gap: '14px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <label style={{ display: 'grid', gap: '6px' }}>
                <span style={{ fontWeight: 600 }}>Video Title</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
                />
              </label>
              <label style={{ display: 'grid', gap: '6px' }}>
                <span style={{ fontWeight: 600 }}>Image-to-Video Provider</span>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as 'ffmpeg_slideshow' | 'magichour' | 'replicate')}
                  style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
                >
                  <option value="ffmpeg_slideshow">FFmpeg Slideshow (Free, Telugu captions &amp; audio)</option>
                  <option value="magichour">Magic Hour (ltx-2.5)</option>
                  <option value="replicate">Replicate (wan-2.1-i2v)</option>
                </select>
              </label>
            </div>

            <div>
              <div style={{ fontWeight: 600, marginBottom: '8px' }}>Select Approved Photos (up to 5)</div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {approvedPhotoMemories.map((m) => {
                  const checked = selectedIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-md)',
                        border: checked ? '2px solid var(--color-accent)' : '1px solid var(--color-light-grey)',
                        background: checked ? 'var(--color-soft-lavender)' : 'var(--color-white)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev.slice(0, 4), m.id] : prev.filter((x) => x !== m.id),
                          )
                        }
                      />
                      <span>{m.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <label style={{ display: 'grid', gap: '6px' }}>
                <span style={{ fontWeight: 600 }}>Narration Recording (optional)</span>
                <select
                  value={narrationMediaId}
                  onChange={(e) => setNarrationMediaId(e.target.value)}
                  style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
                >
                  <option value="">None (no narration)</option>
                  {approvedAudioOptions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '6px' }}>
                <span style={{ fontWeight: 600 }}>Background Music (optional)</span>
                <select
                  value={musicTrackId}
                  onChange={(e) => setMusicTrackId(e.target.value)}
                  style={{ padding: '10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-light-grey)' }}
                >
                  <option value="">None (silent / narration only)</option>
                  {musicTracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.mood})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <Button type="submit" variant="primary" disabled={createJob.isPending}>
                <Sparkles size={16} aria-hidden="true" /> {createJob.isPending ? 'Queueing...' : 'Generate Memory Video'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {videosQuery.isLoading ? (
        <AsyncLoadingBlock label="Loading video jobs..." />
      ) : jobs.length === 0 ? (
        <EmptyState title="No video jobs yet" description="Select approved photos above to create your first memory video recreation." />
      ) : (
        <div style={{ display: 'grid', gap: 'var(--space-4)' }}>
          {jobs.map((job) => (
            <Card key={job.id}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Film size={18} aria-hidden="true" /> {job.title}
                    </h3>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', marginTop: '4px' }}>
                      Provider: {job.provider} • Progress: {job.progress}% • AI-generated recreation
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <Badge variant={job.status === 'ready' ? 'approved' : job.status === 'failed' ? 'rejected' : 'pending'}>
                      {job.status}
                    </Badge>
                    <Badge variant={job.approval_status === 'approved' ? 'approved' : job.approval_status === 'rejected' ? 'rejected' : 'pending'}>
                      {job.approval_status.replace('_', ' ')}
                    </Badge>
                  </div>
                </div>

                {job.error_message && <AsyncErrorBlock message={`${job.error_code || 'ERROR'}: ${job.error_message}`} />}

                {job.status === 'ready' && job.signed_url && (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    <div style={{ fontSize: '0.85rem', padding: '6px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--color-light-peach)' }}>
                      Disclosure: AI-generated recreation from still photographs — not authentic historical video.
                    </div>
                    <video controls src={job.signed_url} style={{ width: '100%', maxHeight: '360px', borderRadius: 'var(--radius-md)', background: '#000' }} />
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  {job.status === 'ready' && job.approval_status !== 'approved' && (
                    <Button variant="primary" size="sm" onClick={() => approveJob.mutate(job.id)}>
                      <Check size={15} aria-hidden="true" /> Approve for Patient
                    </Button>
                  )}
                  {job.status === 'ready' && job.approval_status !== 'rejected' && (
                    <Button variant="danger" size="sm" onClick={() => rejectJob.mutate(job.id)}>
                      <X size={15} aria-hidden="true" /> Reject
                    </Button>
                  )}
                  {job.status === 'failed' && (
                    <Button variant="soft" size="sm" onClick={() => retryJob.mutate(job.id)}>
                      <RefreshCw size={15} aria-hidden="true" /> Retry Job
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
