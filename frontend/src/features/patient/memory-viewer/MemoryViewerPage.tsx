import { ArrowLeft, ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAppContext } from '../../../app/providers';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  AsyncStateBar,
} from '../../../components/ui/AsyncStateBar';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useAsyncState } from '../../../hooks/useAsyncDemo';

export function MemoryViewerPage() {
  const { t, selectedPatient, memories } = useAppContext();
  const [searchParams] = useSearchParams();
  const isListenMode = searchParams.get('mode') === 'listen';
  const { status, errorMessage, simulateLoad } = useAsyncState('success');

  const approvedMemories = memories.filter(
    (m) => m.patientId === selectedPatient.id && m.approvalStatus === 'approved',
  );
  const [index, setIndex] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const current = approvedMemories[index];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px' }}>
        <Link to="/experience/demo" style={{ textDecoration: 'none' }}>
          <Button variant="secondary" size="lg">
            <ArrowLeft size={20} aria-hidden="true" />
            {t.backHome}
          </Button>
        </Link>
        <AsyncStateBar status={status} onSimulate={simulateLoad} />
      </div>

      {status === 'loading' ? <AsyncLoadingBlock /> : null}
      {status === 'error' ? (
        <AsyncErrorBlock
          message={errorMessage || 'Could not load memory.'}
          onRetry={() => simulateLoad('success')}
        />
      ) : null}
      {status === 'empty' || (status === 'success' && approvedMemories.length === 0) ? (
        <EmptyState
          icon={<Volume2 size={24} />}
          title="No approved memories ready yet"
          description="Ask your caregiver to approve a photo or story to view it here."
        />
      ) : null}

      {status === 'success' && current ? (
        <Card padding="lg" style={{ display: 'grid', gap: 'var(--space-5)' }}>
          <img
            src={current.imageUrl}
            alt={current.altText}
            style={{
              width: '100%',
              maxHeight: '380px',
              objectFit: 'cover',
              borderRadius: 'var(--radius-md)',
            }}
          />

          <div style={{ display: 'grid', gap: '8px' }}>
            <h1 style={{ margin: 0, fontSize: '1.9rem' }}>{current.title}</h1>
            <p style={{ margin: 0, fontSize: '1.25rem', color: 'var(--color-text-secondary)' }}>
              {current.caption}
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', justifyContent: 'space-between' }}>
            <Button
              size="xl"
              variant={isPlayingAudio ? 'soft' : 'primary'}
              onClick={() => setIsPlayingAudio((prev) => !prev)}
              aria-pressed={isPlayingAudio}
            >
              <Volume2 size={24} aria-hidden="true" />
              {isPlayingAudio ? 'Pause Story Audio' : isListenMode ? 'Play Story Audio' : 'Read Aloud'}
            </Button>

            <div style={{ display: 'flex', gap: '12px' }}>
              <Button
                size="xl"
                variant="secondary"
                disabled={index === 0}
                onClick={() => {
                  setIsPlayingAudio(false);
                  setIndex((i) => Math.max(0, i - 1));
                }}
              >
                <ChevronLeft size={24} aria-hidden="true" />
                Previous
              </Button>
              <Button
                size="xl"
                variant="secondary"
                disabled={index >= approvedMemories.length - 1}
                onClick={() => {
                  setIsPlayingAudio(false);
                  setIndex((i) => Math.min(approvedMemories.length - 1, i + 1));
                }}
              >
                Next
                <ChevronRight size={24} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
