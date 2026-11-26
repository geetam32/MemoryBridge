import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Film } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AsyncErrorBlock, AsyncLoadingBlock } from '../../../components/ui/AsyncStateBar';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { apiRequest } from '../../../lib/api/client';
import type { MemoryRead } from '../../caregiver/memory-library/memoryTypes';

interface PatientMemoriesPayload {
  memories: MemoryRead[];
  approved_videos: Array<{
    id: string;
    title: string;
    signed_url: string | null;
  }>;
}

export function MemoryViewerPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const [index, setIndex] = useState(0);

  const query = useQuery({
    queryKey: ['patient-memories', sessionId, token],
    queryFn: () => apiRequest<PatientMemoriesPayload>(`/api/v1/sessions/${sessionId}/memories${tokenQs}`),
    enabled: Boolean(sessionId),
  });

  const memories = query.data?.memories ?? [];
  const videos = query.data?.approved_videos ?? [];
  const current = memories[index];

  useEffect(() => {
    if (!sessionId || !current) return;
    apiRequest(`/api/v1/sessions/${sessionId}/activities${tokenQs}`, {
      method: 'POST',
      body: JSON.stringify({
        memory_id: current.id,
        activity_type: 'view_memory',
        duration_seconds: 15,
      }),
    }).catch(() => {});
  }, [sessionId, current?.id, tokenQs]);

  if (query.isLoading) {
    return <AsyncLoadingBlock label="Loading approved memories..." />;
  }
  if (query.error) {
    return <AsyncErrorBlock message={(query.error as Error).message} onRetry={() => query.refetch()} />;
  }

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <Link to={`/experience/${sessionId}${tokenQs}`}>
          <Button variant="soft" size="lg">
            <ArrowLeft size={20} aria-hidden="true" /> Back
          </Button>
        </Link>
        {memories.length > 0 && (
          <span style={{ fontSize: '1.1rem', fontWeight: 600 }}>
            Memory {index + 1} of {memories.length}
          </span>
        )}
      </div>

      {memories.length === 0 ? (
        <EmptyState
          title="No approved memories ready yet"
          description="Ask your caregiver to approve memories in the Memory Library first."
        />
      ) : (
        <Card>
          <div style={{ display: 'grid', gap: 'var(--space-5)' }}>
            <h1 style={{ margin: 0, fontSize: '1.9rem' }}>{current.title}</h1>

            {current.media.map((asset) => (
              <div key={asset.id}>
                {asset.media_type === 'image' && asset.signed_url && (
                  <img
                    src={asset.signed_url}
                    alt={asset.alt_text || current.title}
                    style={{ width: '100%', maxHeight: '460px', objectFit: 'contain', borderRadius: 'var(--radius-lg)', background: '#f8fafc' }}
                  />
                )}
                {asset.media_type === 'video' && asset.signed_url && (
                  <video controls src={asset.signed_url} style={{ width: '100%', maxHeight: '440px', borderRadius: 'var(--radius-lg)' }} />
                )}
                {asset.media_type === 'audio' && asset.signed_url && (
                  <audio controls src={asset.signed_url} style={{ width: '100%' }} />
                )}
              </div>
            ))}

            {current.caption && (
              <p style={{ fontSize: '1.25rem', lineHeight: 1.6, margin: 0 }}>{current.caption}</p>
            )}

            {current.story_text && (
              <div style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--color-pastel-cyan)', fontSize: '1.15rem', lineHeight: 1.65 }}>
                {current.story_text}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <Button
                variant="soft"
                size="xl"
                disabled={index === 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={22} aria-hidden="true" /> Previous
              </Button>
              <Button
                variant="primary"
                size="xl"
                disabled={index >= memories.length - 1}
                onClick={() => setIndex((i) => Math.min(memories.length - 1, i + 1))}
              >
                Next Memory <ChevronRight size={22} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {videos.length > 0 && (
        <Card title="Approved Memory Videos" subtitle="AI-generated recreations approved by your caregiver">
          <div style={{ display: 'grid', gap: '16px' }}>
            {videos.map((v) => (
              <div key={v.id} style={{ display: 'grid', gap: '8px' }}>
                <div style={{ fontWeight: 700, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Film size={18} aria-hidden="true" /> {v.title}
                </div>
                <div style={{ fontSize: '0.9rem', padding: '6px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--color-light-peach)' }}>
                  AI-generated recreation from family photographs.
                </div>
                {v.signed_url && (
                  <video controls src={v.signed_url} style={{ width: '100%', maxHeight: '360px', borderRadius: 'var(--radius-md)' }} />
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
