import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Compass, Home, SkipForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AccessibleButton } from '../../../components/patient/accessibility/AccessibleButton';
import { MemoryVideoPlayer } from '../../../components/patient/memories/MemoryVideoPlayer';
import { usePatientContext } from '../../../components/patient/PatientContext';
import {
  PatientEmptyState,
  PatientErrorState,
  PatientLoadingState,
} from '../../../components/patient/shared/PatientStates';
import { apiRequest } from '../../../lib/api/client';
import type { MemoryRead } from '../../caregiver/memory-library/memoryTypes';

interface JourneyMemoriesPayload {
  memories: MemoryRead[];
  approved_videos: Array<{ id: string; title: string; signed_url: string | null }>;
}

export function GuidedMemoryJourneyPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';
  const navigate = useNavigate();

  const { t, stopAllMedia, setVoiceContext, registerVoiceActionHandler } = usePatientContext();
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    setVoiceContext({ current_route: 'journey', memory_index: stepIndex });
  }, [setVoiceContext, stepIndex]);

  const query = useQuery({
    queryKey: ['patient-journey-memories', sessionId, token],
    queryFn: () => apiRequest<JourneyMemoriesPayload>(`/api/v1/sessions/${sessionId}/memories${tokenQs}`),
    enabled: Boolean(sessionId),
  });

  const memories = query.data?.memories ?? [];
  const videos = (query.data?.approved_videos ?? []).filter((v) => v.signed_url);

  const steps: Array<
    | { kind: 'memory'; memory: MemoryRead }
    | { kind: 'video'; video: { id: string; title: string; signed_url: string } }
  > = [
    ...memories.map((memory) => ({ kind: 'memory' as const, memory })),
    ...videos.map((video) => ({
      kind: 'video' as const,
      video: { id: video.id, title: video.title, signed_url: video.signed_url! },
    })),
  ];

  useEffect(() => {
    return registerVoiceActionHandler((action) => {
      if (action.action_type === 'stop') {
        stopAllMedia();
        return true;
      }
      if (action.action_type === 'next') {
        stopAllMedia();
        setStepIndex((i) => Math.min(steps.length, i + 1));
        return true;
      }
      if (action.action_type === 'previous') {
        stopAllMedia();
        setStepIndex((i) => Math.max(0, i - 1));
        return true;
      }
      return false;
    });
  }, [registerVoiceActionHandler, stopAllMedia, steps.length]);

  if (query.isLoading) {
    return <PatientLoadingState message={t.loadingMemories} />;
  }

  if (query.error) {
    return (
      <PatientErrorState
        title={t.connectionErrorTitle}
        description={t.connectionErrorDesc}
        onRetry={() => query.refetch()}
      />
    );
  }

  if (steps.length === 0) {
    return (
      <PatientEmptyState
        title={t.noMemoriesTitle}
        description={t.noMemoriesDesc}
        icon={<Compass size={44} />}
      />
    );
  }

  if (stepIndex >= steps.length) {
    return (
      <section
        className="memora-card memora-card-secondary"
        style={{ maxWidth: '640px', margin: '0 auto', textAlign: 'center', display: 'grid', gap: '18px', justifyItems: 'center' }}
      >
        <CheckCircle2 size={52} style={{ color: 'var(--memora-primary)' }} aria-hidden="true" />
        <h1 className="memora-h1">{t.journeyCompleteTitle}</h1>
        <p className="memora-body" style={{ margin: 0, color: 'var(--memora-text-secondary)' }}>
          {t.journeyCompleteDesc}
        </p>
        <AccessibleButton
          variant="primary"
          onClick={() => navigate(`/experience/${sessionId}${tokenQs}`)}
        >
          <Home size={20} aria-hidden="true" />
          {t.returnHome}
        </AccessibleButton>
      </section>
    );
  }

  const currentStep = steps[stepIndex];

  const advance = () => {
    stopAllMedia();
    setStepIndex((i) => i + 1);
  };

  return (
    <div style={{ display: 'grid', gap: '24px', maxWidth: '900px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <h1 className="memora-h1">{t.journeyTitle}</h1>
        <span
          style={{
            padding: '8px 16px',
            borderRadius: '9999px',
            background: 'var(--memora-secondary)',
            fontWeight: 600,
          }}
        >
          {t.journeyStep} {stepIndex + 1} / {steps.length}
        </span>
      </div>

      {currentStep.kind === 'memory' ? (
        <article className="memora-card" style={{ display: 'grid', gap: '18px' }}>
          <h2 className="memora-h2">{currentStep.memory.title}</h2>
          {(() => {
            const img = currentStep.memory.media.find((m) => m.media_type === 'image' && m.signed_url);
            return img ? (
              <img
                src={img.signed_url!}
                alt={img.alt_text || currentStep.memory.title}
                style={{
                  width: '100%',
                  maxHeight: '460px',
                  objectFit: 'contain',
                  borderRadius: '16px',
                  background: 'var(--memora-warm-accent)',
                }}
              />
            ) : null;
          })()}
          {currentStep.memory.caption && (
            <p className="memora-body" style={{ margin: 0 }}>
              {currentStep.memory.caption}
            </p>
          )}
          {currentStep.memory.story_text && (
            <p className="memora-body" style={{ margin: 0, color: 'var(--memora-text-secondary)' }}>
              {currentStep.memory.story_text}
            </p>
          )}
        </article>
      ) : (
        <MemoryVideoPlayer
          src={currentStep.video.signed_url}
          title={currentStep.video.title}
          originType="ai_recreation"
        />
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap' }}>
        <AccessibleButton variant="warm" onClick={advance}>
          <SkipForward size={20} aria-hidden="true" />
          {t.skipLabel}
        </AccessibleButton>

        <AccessibleButton variant="primary" onClick={advance}>
          {t.continueLabel}
          <ArrowRight size={20} aria-hidden="true" />
        </AccessibleButton>
      </div>
    </div>
  );
}
