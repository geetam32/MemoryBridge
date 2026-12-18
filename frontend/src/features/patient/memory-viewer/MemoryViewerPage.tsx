import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Square,
  Users,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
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

interface PatientMemoriesPayload {
  memories: MemoryRead[];
  approved_videos: Array<{
    id: string;
    title: string;
    signed_url: string | null;
    provider?: string;
    source_memory_ids?: string[];
  }>;
}

export function MemoryViewerPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const { t, language, preferences, registerCleanup } = usePatientContext();

  const [index, setIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideshowPlaying, setSlideshowPlaying] = useState(false);
  const [activeVideo, setActiveVideo] = useState<{
    src: string;
    title: string;
    originType: 'ai_recreation' | 'original_recording';
    captionText?: string;
  } | null>(null);
  const [narrating, setNarrating] = useState(false);
  const [narrationLoading, setNarrationLoading] = useState(false);
  const [narrationError, setNarrationError] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopNarration = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setNarrating(false);
  };

  useEffect(() => {
    return registerCleanup('memory-narration', stopNarration);
  }, [registerCleanup]);

  const query = useQuery({
    queryKey: ['patient-memories', sessionId, token],
    queryFn: () => apiRequest<PatientMemoriesPayload>(`/api/v1/sessions/${sessionId}/memories${tokenQs}`),
    enabled: Boolean(sessionId),
  });

  const explorerQuery = useQuery({
    queryKey: ['patient-memory-explorer', sessionId, token],
    queryFn: () =>
      apiRequest<{
        connections_by_memory: Record<string, Array<{ id: string; entity_type: string; name: string }>>;
      }>(`/api/v1/sessions/${sessionId}/memory-explorer${tokenQs}`),
    enabled: Boolean(sessionId),
  });

  const memories = query.data?.memories ?? [];
  const videos = query.data?.approved_videos ?? [];
  const current = memories[index];
  const currentConnections = current ? explorerQuery.data?.connections_by_memory?.[current.id] ?? [] : [];

  useEffect(() => {
    setImageError(false);
    setSlideIndex(0);
    setSlideshowPlaying(false);
    stopNarration();
    setNarrationError(null);
  }, [index]);

  const imageSlides = (current?.media ?? []).filter((m) => m.media_type === 'image' && m.signed_url);

  useEffect(() => {
    if (!slideshowPlaying || imageSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => {
        if (prev >= imageSlides.length - 1) {
          setSlideshowPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 3500);
    return () => window.clearInterval(timer);
  }, [slideshowPlaying, imageSlides.length]);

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

  if (memories.length === 0 && videos.length === 0) {
    return (
      <PatientEmptyState
        title={t.noMemoriesTitle}
        description={t.noMemoriesDesc}
        icon={<ImageIcon size={44} />}
      />
    );
  }

  if (activeVideo) {
    return (
      <MemoryVideoPlayer
        src={activeVideo.src}
        title={activeVideo.title}
        originType={activeVideo.originType}
        captionText={activeVideo.captionText}
        onExit={() => setActiveVideo(null)}
      />
    );
  }

  const activeSlide = imageSlides[slideIndex] ?? imageSlides[0];
  const primaryImage = activeSlide;
  const attachedAudio = current?.media.find((m) => m.media_type === 'audio' && m.signed_url);
  const attachedVideo = current?.media.find((m) => m.media_type === 'video' && m.signed_url);
  const linkedGeneratedVideo = current
    ? videos.find((v) => v.signed_url && v.source_memory_ids?.includes(current.id))
    : undefined;

  const storyTextForNarration = [current?.title, current?.caption, current?.story_text]
    .filter(Boolean)
    .join('. ');

  const playNarration = async (restart = false) => {
    if (!current || !sessionId) return;
    setNarrationError(null);

    if (narrating && !restart) {
      stopNarration();
      return;
    }

    stopNarration();
    const rate = preferences.speech_speed === 'slow' ? 0.85 : preferences.speech_speed === 'gentle' ? 0.92 : 1;

    // 1. Prefer caregiver-approved audio recording
    if (attachedAudio?.signed_url) {
      const audio = new Audio(attachedAudio.signed_url);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onplay = () => setNarrating(true);
      audio.onpause = () => setNarrating(false);
      audio.onended = () => setNarrating(false);
      audio.onerror = () => {
        setNarrating(false);
        setNarrationError(t.connectionErrorDesc);
      };
      audio.play().catch(() => setNarrationError(t.connectionErrorDesc));
      return;
    }

    if (!storyTextForNarration.trim()) return;

    // 2. Try backend TTS endpoint
    setNarrationLoading(true);
    try {
      const res = await apiRequest<{ audio_base64: string; audio_mime_type: string }>(
        `/api/v1/conversation/tts?session_id=${encodeURIComponent(sessionId)}${token ? `&token=${encodeURIComponent(token)}` : ''}`,
        {
          method: 'POST',
          body: JSON.stringify({
            text: storyTextForNarration.slice(0, 800),
            language,
          }),
        },
      );
      const audio = new Audio(`data:${res.audio_mime_type};base64,${res.audio_base64}`);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onplay = () => setNarrating(true);
      audio.onpause = () => setNarrating(false);
      audio.onended = () => setNarrating(false);
      await audio.play();
      setNarrationLoading(false);
      return;
    } catch {
      setNarrationLoading(false);
    }

    // 3. Fallback to browser SpeechSynthesis if available
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utter = new SpeechSynthesisUtterance(storyTextForNarration);
        utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
        utter.rate = rate;
        utter.onstart = () => setNarrating(true);
        utter.onend = () => setNarrating(false);
        utter.onerror = () => {
          setNarrating(false);
          setNarrationError(t.connectionErrorDesc);
        };
        window.speechSynthesis.speak(utter);
        return;
      } catch {
        // Fall through to honest error
      }
    }

    setNarrationError(t.connectionErrorDesc);
  };

  const showOriginalLanguageNote =
    current && current.language && current.language !== language && current.language !== 'mixed';

  return (
    <div style={{ display: 'grid', gap: '28px' }}>
      {current && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <h1 className="memora-h1">{t.myMemoriesTitle}</h1>
            <span
              style={{
                padding: '8px 16px',
                borderRadius: '9999px',
                background: 'var(--memora-secondary)',
                border: '1px solid var(--memora-border)',
                fontWeight: 600,
                fontSize: '1.05rem',
              }}
            >
              {t.memoryCount} {index + 1} / {memories.length}
            </span>
          </div>

          <article className="memora-card">
            <div className="memora-memory-split">
              {/* Media side */}
              <div style={{ display: 'grid', gap: '14px' }}>
                {primaryImage && !imageError ? (
                  <img
                    src={primaryImage.signed_url!}
                    alt={primaryImage.alt_text || current.title}
                    loading="eager"
                    onError={() => setImageError(true)}
                    style={{
                      width: '100%',
                      maxHeight: '520px',
                      objectFit: 'contain',
                      borderRadius: '18px',
                      background: 'var(--memora-warm-accent)',
                      border: '1px solid var(--memora-border)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      minHeight: '300px',
                      borderRadius: '18px',
                      background: 'var(--memora-warm-accent)',
                      border: '1.5px dashed var(--memora-border)',
                      display: 'grid',
                      placeItems: 'center',
                      padding: '24px',
                      textAlign: 'center',
                      color: 'var(--memora-text-secondary)',
                    }}
                  >
                    <div style={{ display: 'grid', gap: '10px', justifyItems: 'center' }}>
                      <ImageIcon size={48} aria-hidden="true" />
                      <span className="memora-body">{t.noPhotoPlaceholder}</span>
                    </div>
                  </div>
                )}

                {imageSlides.length > 1 && (
                  <div
                    style={{
                      display: 'grid',
                      gap: '10px',
                      padding: '12px 14px',
                      borderRadius: '14px',
                      background: 'var(--memora-canvas, #FFF9EF)',
                      border: '1px solid var(--memora-border)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.05rem' }}>
                        Slide {slideIndex + 1} of {imageSlides.length}
                      </strong>
                      {activeSlide?.alt_text && (
                        <span style={{ fontSize: '0.98rem', color: 'var(--memora-text-secondary)' }}>
                          {activeSlide.alt_text}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <AccessibleButton
                        variant={slideshowPlaying ? 'secondary' : 'primary'}
                        onClick={() => setSlideshowPlaying((p) => !p)}
                      >
                        {slideshowPlaying ? <Square size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                        {slideshowPlaying ? 'Stop' : 'Play Slideshow'}
                      </AccessibleButton>
                      <AccessibleButton
                        variant="secondary"
                        disabled={slideIndex === 0}
                        onClick={() => {
                          setSlideshowPlaying(false);
                          setSlideIndex((s) => Math.max(0, s - 1));
                        }}
                      >
                        <ChevronLeft size={18} aria-hidden="true" />
                        Back
                      </AccessibleButton>
                      <AccessibleButton
                        variant="secondary"
                        disabled={slideIndex >= imageSlides.length - 1}
                        onClick={() => {
                          setSlideshowPlaying(false);
                          setSlideIndex((s) => Math.min(imageSlides.length - 1, s + 1));
                        }}
                      >
                        Next
                        <ChevronRight size={18} aria-hidden="true" />
                      </AccessibleButton>
                    </div>
                  </div>
                )}
              </div>

              {/* Story & Controls side */}
              <div style={{ display: 'grid', gap: '18px' }}>
                <h2 className="memora-h2">{current.title}</h2>

                {showOriginalLanguageNote && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      background: 'var(--memora-warm-accent)',
                      fontSize: '0.95rem',
                      color: 'var(--memora-text-secondary)',
                    }}
                  >
                    {t.originalLanguageNote}
                  </div>
                )}

                {(current.event_date || current.location_text || current.people_notes) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    {current.location_text && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '9999px',
                          background: 'var(--memora-secondary)',
                          fontSize: '0.98rem',
                        }}
                      >
                        <MapPin size={16} aria-hidden="true" />
                        {current.location_text}
                      </span>
                    )}
                    {current.people_notes && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '9999px',
                          background: 'var(--memora-warm-accent)',
                          fontSize: '0.98rem',
                        }}
                      >
                        <Users size={16} aria-hidden="true" />
                        {current.people_notes}
                      </span>
                    )}
                  </div>
                )}

                {current.caption && (
                  <p className="memora-body" style={{ margin: 0, fontWeight: 500 }}>
                    {current.caption}
                  </p>
                )}

                {current.story_text && (
                  <div
                    className="memora-body"
                    style={{
                      padding: '18px 20px',
                      borderRadius: '16px',
                      background: 'var(--memora-bg)',
                      border: '1px solid var(--memora-border)',
                    }}
                  >
                    {current.story_text}
                  </div>
                )}

                {narrationError && (
                  <p role="alert" style={{ margin: 0, color: 'var(--memora-danger)', fontWeight: 500 }}>
                    {narrationError}
                  </p>
                )}

                {/* Narration & Video Actions */}
                <div style={{ display: 'grid', gap: '12px', marginTop: '4px' }}>
                  {preferences.enable_narration !== false && (attachedAudio || storyTextForNarration) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                      <AccessibleButton
                        variant="primary"
                        fullWidth
                        disabled={narrationLoading}
                        onClick={() => playNarration(false)}
                      >
                        {narrating ? <Pause size={22} aria-hidden="true" /> : <Volume2 size={22} aria-hidden="true" />}
                        {narrating ? t.pauseNarration : t.listenToStory}
                      </AccessibleButton>

                      {narrating && (
                        <AccessibleButton variant="secondary" fullWidth onClick={() => playNarration(true)}>
                          <RotateCcw size={20} aria-hidden="true" />
                          {t.listenAgain}
                        </AccessibleButton>
                      )}
                    </div>
                  )}

                  {(attachedVideo?.signed_url || linkedGeneratedVideo?.signed_url) && (
                    <AccessibleButton
                      variant="secondary"
                      fullWidth
                      onClick={() => {
                        stopNarration();
                        if (attachedVideo?.signed_url) {
                          setActiveVideo({
                            src: attachedVideo.signed_url,
                            title: current.title,
                            originType: 'original_recording',
                            captionText: current.caption || undefined,
                          });
                        } else if (linkedGeneratedVideo?.signed_url) {
                          setActiveVideo({
                            src: linkedGeneratedVideo.signed_url,
                            title: linkedGeneratedVideo.title,
                            originType: 'ai_recreation',
                            captionText: current.caption || undefined,
                          });
                        }
                      }}
                    >
                      <Film size={22} aria-hidden="true" />
                      {t.watchMemoryVideo}
                    </AccessibleButton>
                  )}
                </div>

                {currentConnections.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                    {currentConnections.map((conn) => (
                      <span
                        key={conn.id}
                        style={{
                          padding: '6px 14px',
                          borderRadius: '999px',
                          background: 'var(--memora-secondary, #F3E5CC)',
                          color: 'var(--memora-text, #382C20)',
                          fontSize: '0.95rem',
                          fontWeight: 600,
                        }}
                      >
                        {conn.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Previous / Next Navigation */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '14px',
                flexWrap: 'wrap',
                marginTop: '28px',
                paddingTop: '20px',
                borderTop: '1.5px solid var(--memora-border)',
              }}
            >
              <AccessibleButton
                variant="secondary"
                disabled={index === 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={22} aria-hidden="true" />
                {t.previousMemory}
              </AccessibleButton>

              <AccessibleButton
                variant="primary"
                disabled={index >= memories.length - 1}
                onClick={() => setIndex((i) => Math.min(memories.length - 1, i + 1))}
              >
                {t.nextMemory}
                <ChevronRight size={22} aria-hidden="true" />
              </AccessibleButton>
            </div>
          </article>
        </>
      )}

      {videos.length > 0 && (
        <section aria-label={t.memoryVideosTitle} style={{ display: 'grid', gap: '16px' }}>
          <h2 className="memora-h2">{t.memoryVideosTitle}</h2>
          <div className="memora-grid-2">
            {videos.map((v) => (
              <div key={v.id} className="memora-card" style={{ display: 'grid', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Film size={24} style={{ color: 'var(--memora-primary)' }} aria-hidden="true" />
                  <h3 style={{ margin: 0, fontSize: '1.3rem' }}>{v.title}</h3>
                </div>
                <p className="memora-secondary-text" style={{ margin: 0 }}>
                  {t.aiVideoDisclosure}
                </p>
                {v.signed_url && (
                  <AccessibleButton
                    variant="primary"
                    fullWidth
                    onClick={() => {
                      stopNarration();
                      setActiveVideo({
                        src: v.signed_url!,
                        title: v.title,
                        originType: 'ai_recreation',
                      });
                    }}
                  >
                    <Film size={20} aria-hidden="true" />
                    {t.watchMemoryVideo}
                  </AccessibleButton>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
