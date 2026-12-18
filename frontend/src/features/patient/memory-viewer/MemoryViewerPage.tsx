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
import { useEffect, useMemo, useRef, useState } from 'react';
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

const TOPIC_ALIASES: Record<string, string[]> = {
  wedding: ['wedding', 'marriage', 'marigold', 'turmeric'],
  temple: ['temple', 'darshan'],
  diwali: ['diwali', 'deepavali', 'rangoli', 'diyas'],
  sankranti: ['sankranti', 'kite', 'kites'],
  graduation: ['graduation', 'college', 'degree'],
  retirement: ['retirement', 'railway'],
  jasmine: ['jasmine', 'flower', 'garland'],
  music: ['music', 'veena', 'radio', 'song', 'songs'],
  coffee: ['coffee', 'breakfast', 'dosa', 'pesarattu', 'pickle', 'avakaya', 'food'],
  train: ['train', 'ferry', 'tirupati', 'rajahmundry', 'godavari'],
  garden: ['garden', 'park', 'walk', 'banyan'],
};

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
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const categoryParam = searchParams.get('category') || '';
  const personParam = searchParams.get('person') || '';
  const topicParam = searchParams.get('topic') || '';
  const dateParam = searchParams.get('date') || '';
  const memoryIdParam = searchParams.get('memoryId') || '';
  const autoplayParam = searchParams.get('autoplay') || '';
  const videoIdParam = searchParams.get('videoId') || '';
  const hasFilter = Boolean(categoryParam || personParam || topicParam || dateParam);

  const {
    t,
    language,
    preferences,
    registerCleanup,
    setVoiceContext,
    registerVoiceActionHandler,
  } = usePatientContext();

  const [index, setIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideshowPlaying, setSlideshowPlaying] = useState(false);
  const [activeVideo, setActiveVideo] = useState<{
    id?: string;
    src: string;
    title: string;
    originType: 'ai_recreation' | 'original_recording';
    captionText?: string;
    autoPlay?: boolean;
  } | null>(null);
  const [narrating, setNarrating] = useState(false);
  const [narrationLoading, setNarrationLoading] = useState(false);
  const [narrationError, setNarrationError] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const handledAutoplayKeyRef = useRef<string | null>(null);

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

  const allMemories = query.data?.memories ?? [];
  const videos = query.data?.approved_videos ?? [];
  const connectionsByMemory = explorerQuery.data?.connections_by_memory;

  const memories = useMemo(() => {
    let list = allMemories;
    if (categoryParam && !topicParam) {
      list = list.filter((m) => m.category === categoryParam);
    }
    if (personParam) {
      const pLow = personParam.trim().toLowerCase();
      const firstToken = pLow.split(/\s+/)[0] || pLow;
      list = list.filter((m) => {
        const hay = [m.people_notes, m.group_caption, m.title, m.caption, m.story_text]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (hay.includes(pLow)) return true;
        if (firstToken.length >= 3 && new RegExp(`\\b${firstToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(hay)) {
          return true;
        }
        const conns = connectionsByMemory?.[m.id] ?? [];
        return conns.some((c) => c.name.toLowerCase().includes(pLow) || (firstToken.length >= 3 && c.name.toLowerCase().includes(firstToken)));
      });
    }
    if (topicParam) {
      const tLow = topicParam.trim().toLowerCase();
      const aliases = TOPIC_ALIASES[tLow] ?? [tLow];
      list = list.filter((m) => {
        const hay = [m.title, m.caption, m.story_text, m.category, m.location_text, m.people_notes]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return aliases.some((a) => hay.includes(a));
      });
    }
    if (dateParam) {
      const dLow = dateParam.trim().toLowerCase();
      list = list.filter((m) => {
        const ev = (m.event_date || '').toLowerCase();
        if (/^\d{4}$/.test(dLow)) return ev.startsWith(dLow);
        if (/^\d{4}s$/.test(dLow)) return ev.startsWith(dLow.slice(0, 3));
        return [m.title, m.caption, m.story_text, m.event_date].filter(Boolean).join(' ').toLowerCase().includes(dLow);
      });
    }
    return list;
  }, [allMemories, categoryParam, personParam, topicParam, dateParam, connectionsByMemory]);

  useEffect(() => {
    if (memoryIdParam && memories.length > 0) {
      const foundIdx = memories.findIndex((m) => m.id === memoryIdParam);
      setIndex(foundIdx >= 0 ? foundIdx : 0);
    } else {
      setIndex(0);
    }
    setSlideIndex(0);
    setSlideshowPlaying(false);
  }, [categoryParam, personParam, topicParam, dateParam, memoryIdParam, memories.length]);

  useEffect(() => {
    if (autoplayParam !== 'video' || videos.length === 0) return;
    const key = `${autoplayParam}:${videoIdParam}:${videos[0]?.id}`;
    if (handledAutoplayKeyRef.current === key) return;
    const match = (videoIdParam ? videos.find((v) => v.id === videoIdParam) : videos[0]) ?? videos[0];
    if (match?.signed_url) {
      handledAutoplayKeyRef.current = key;
      stopNarration();
      setSlideshowPlaying(false);
      setActiveVideo({
        id: match.id,
        src: match.signed_url,
        title: match.title,
        originType: 'ai_recreation',
        autoPlay: true,
      });
    }
  }, [autoplayParam, videoIdParam, videos]);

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
    setVoiceContext({
      current_route: 'memory',
      active_memory_id: current?.id ?? null,
      active_video_id: activeVideo?.id ?? null,
      active_filter_category: categoryParam || null,
      active_filter_person: personParam || null,
      active_filter_topic: topicParam || null,
      slide_index: slideIndex,
      memory_index: index,
    });
  }, [
    setVoiceContext,
    current?.id,
    activeVideo?.id,
    categoryParam,
    personParam,
    topicParam,
    slideIndex,
    index,
  ]);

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

  const playNarrationRef = useRef<(restart?: boolean) => void>(() => {});

  useEffect(() => {
    return registerVoiceActionHandler((action) => {
      if (action.action_type === 'stop') {
        setSlideshowPlaying(false);
        stopNarration();
        setActiveVideo(null);
        return true;
      }
      if (action.action_type === 'next') {
        if (activeVideo) return true;
        if (slideIndex < imageSlides.length - 1) {
          setSlideshowPlaying(false);
          setSlideIndex((s) => Math.min(imageSlides.length - 1, s + 1));
          return true;
        }
        if (index < memories.length - 1) {
          setIndex((i) => Math.min(memories.length - 1, i + 1));
        }
        return true;
      }
      if (action.action_type === 'previous') {
        if (activeVideo) return true;
        if (slideIndex > 0) {
          setSlideshowPlaying(false);
          setSlideIndex((s) => Math.max(0, s - 1));
          return true;
        }
        if (index > 0) {
          setIndex((i) => Math.max(0, i - 1));
        }
        return true;
      }
      if (action.action_type === 'play_current') {
        if (imageSlides.length > 1) {
          setSlideshowPlaying(true);
        }
        playNarrationRef.current(true);
        return true;
      }
      if (action.action_type === 'play_video') {
        const chosen =
          (action.video_id ? videos.find((v) => v.id === action.video_id) : undefined) ??
          linkedGeneratedVideo ??
          videos.find((v) => v.signed_url);
        if (chosen?.signed_url) {
          stopNarration();
          setSlideshowPlaying(false);
          setActiveVideo({
            id: chosen.id,
            src: chosen.signed_url,
            title: chosen.title,
            originType: 'ai_recreation',
            captionText: current?.caption || undefined,
            autoPlay: true,
          });
          return true;
        }
        if (attachedVideo?.signed_url && current) {
          stopNarration();
          setSlideshowPlaying(false);
          setActiveVideo({
            id: attachedVideo.id,
            src: attachedVideo.signed_url,
            title: current.title,
            originType: 'original_recording',
            captionText: current.caption || undefined,
            autoPlay: true,
          });
          return true;
        }
        return false;
      }
      if (action.action_type === 'go_back') {
        if (activeVideo) {
          setActiveVideo(null);
          return true;
        }
        if (hasFilter && sessionId) {
          navigate(`/experience/${sessionId}/memory${tokenQs}`);
          return true;
        }
        return false;
      }
      return false;
    });
  }, [
    registerVoiceActionHandler,
    activeVideo,
    slideIndex,
    imageSlides.length,
    index,
    memories.length,
    videos,
    linkedGeneratedVideo,
    attachedVideo,
    current,
    hasFilter,
    sessionId,
    navigate,
    tokenQs,
  ]);

  const filterSummaryText = [personParam, topicParam, categoryParam, dateParam]
    .filter(Boolean)
    .join(' · ');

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

  if (allMemories.length > 0 && memories.length === 0) {
    return (
      <PatientEmptyState
        title={t.noMemoriesTitle}
        description={filterSummaryText || t.noMemoriesDesc}
        icon={<ImageIcon size={44} />}
        action={
          <AccessibleButton
            variant="primary"
            onClick={() => navigate(`/experience/${sessionId}/memory${tokenQs}`)}
          >
            {t.voiceNavShowAll}
          </AccessibleButton>
        }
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
        autoPlay={Boolean(activeVideo.autoPlay)}
        onExit={() => setActiveVideo(null)}
      />
    );
  }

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

  playNarrationRef.current = playNarration;

  const showOriginalLanguageNote =
    current && current.language && current.language !== language && current.language !== 'mixed';

  return (
    <div style={{ display: 'grid', gap: '28px' }}>
      {hasFilter && (
        <div
          className="memora-card"
          style={{
            padding: '14px 18px',
            background: 'var(--memora-secondary)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <span className="memora-body" style={{ fontWeight: 700 }}>
            {t.voiceNavShowingFiltered}: {filterSummaryText} ({memories.length})
          </span>
          <AccessibleButton
            variant="surface"
            compact
            onClick={() => navigate(`/experience/${sessionId}/memory${tokenQs}`)}
          >
            {t.voiceNavShowAll}
          </AccessibleButton>
        </div>
      )}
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
