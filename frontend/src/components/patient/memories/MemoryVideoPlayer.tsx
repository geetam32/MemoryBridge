import {
  ArrowLeft,
  Film,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { AccessibleButton } from '../accessibility/AccessibleButton';
import { usePatientContext } from '../PatientContext';
import { PatientErrorState } from '../shared/PatientStates';

export type VideoOriginType = 'ai_recreation' | 'original_recording' | 'slideshow';

interface MemoryVideoPlayerProps {
  src: string;
  title: string;
  originType?: VideoOriginType;
  captionText?: string;
  autoPlay?: boolean;
  onExit?: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function MemoryVideoPlayer({
  src,
  title,
  originType = 'ai_recreation',
  captionText,
  autoPlay = false,
  onExit,
}: MemoryVideoPlayerProps) {
  const { t, registerCleanup } = usePatientContext();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const id = useId();

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasError, setHasError] = useState(false);

  const stopPlayback = () => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = 0;
    setPlaying(false);
    setCurrentTime(0);
  };

  useEffect(() => {
    return registerCleanup(`video-${id}`, () => {
      const v = videoRef.current;
      if (v) {
        v.pause();
      }
      setPlaying(false);
    });
  }, [id, registerCleanup]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!autoPlay || !videoRef.current) return;
    videoRef.current.play().catch(() => {
      // Browser autoplay policy may hold until manual tap; controls remain ready
    });
  }, [autoPlay, src]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => setHasError(true));
    } else {
      v.pause();
    }
  };

  const replay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    v.play().catch(() => setHasError(true));
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const handleVolumeChange = (next: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = next;
    v.muted = next === 0;
    setVolume(next);
    setMuted(next === 0);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const disclosureLabel =
    originType === 'original_recording'
      ? t.originalVideoBadge
      : originType === 'slideshow'
        ? t.slideshowVideoBadge
        : t.aiVideoDisclosure;

  if (hasError) {
    return (
      <PatientErrorState
        title={t.videoErrorTitle}
        description={t.videoErrorDesc}
        onRetry={() => {
          setHasError(false);
          videoRef.current?.load();
        }}
        onHome={onExit}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="memora-card"
      style={{
        display: 'grid',
        gap: '16px',
        background: isFullscreen ? '#18221C' : 'var(--memora-surface)',
        color: isFullscreen ? '#FFFFFF' : 'var(--memora-text-primary)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Film size={22} style={{ color: isFullscreen ? '#DFEAE0' : 'var(--memora-primary)' }} aria-hidden="true" />
          <h2 className="memora-h2" style={{ color: 'inherit' }}>
            {title}
          </h2>
        </div>

        {onExit && (
          <AccessibleButton variant="surface" compact onClick={() => { stopPlayback(); onExit(); }}>
            <ArrowLeft size={18} aria-hidden="true" />
            {t.exitVideo}
          </AccessibleButton>
        )}
      </div>

      <div
        style={{
          padding: '10px 14px',
          borderRadius: '12px',
          background: 'var(--memora-warm-accent)',
          color: 'var(--memora-text-primary)',
          border: '1px solid var(--memora-border)',
          fontSize: '0.98rem',
          fontWeight: 500,
        }}
      >
        {disclosureLabel}
      </div>

      <div
        style={{
          background: '#141B17',
          borderRadius: '16px',
          overflow: 'hidden',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <video
          ref={videoRef}
          src={src}
          playsInline
          preload="metadata"
          aria-label={title}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
          onLoadedMetadata={() => setDuration(videoRef.current?.duration || 0)}
          onError={() => setHasError(true)}
          style={{
            width: '100%',
            maxHeight: isFullscreen ? '72vh' : '480px',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </div>

      {captionText && (
        <p
          className="memora-body"
          style={{
            margin: 0,
            padding: '12px 16px',
            borderRadius: '12px',
            background: 'var(--memora-secondary)',
            color: 'var(--memora-text-primary)',
          }}
        >
          {captionText}
        </p>
      )}

      {/* Playback progress */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.5}
          value={currentTime}
          aria-label="Playback position"
          onChange={(e) => {
            const next = Number(e.target.value);
            if (videoRef.current) videoRef.current.currentTime = next;
            setCurrentTime(next);
          }}
          style={{ flex: 1, minWidth: '140px', accentColor: 'var(--memora-primary)', height: '8px' }}
        />
      </div>

      {/* Large accessible controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <AccessibleButton variant="primary" onClick={togglePlay}>
            {playing ? <Pause size={22} aria-hidden="true" /> : <Play size={22} aria-hidden="true" />}
            {playing ? t.pause : t.play}
          </AccessibleButton>

          <AccessibleButton variant="secondary" onClick={replay}>
            <RotateCcw size={20} aria-hidden="true" />
            {t.replay}
          </AccessibleButton>

          <AccessibleButton variant="warm" onClick={stopPlayback}>
            <Square size={18} aria-hidden="true" />
            {t.stopPlayback}
          </AccessibleButton>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <AccessibleButton variant="surface" compact onClick={toggleMute} aria-pressed={muted}>
            {muted ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
            {muted ? t.unmute : t.mute}
          </AccessibleButton>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span className="sr-only">{t.volume}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              aria-label={t.volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              style={{ width: '90px', accentColor: 'var(--memora-primary)' }}
            />
          </label>

          <AccessibleButton variant="surface" compact onClick={toggleFullscreen}>
            {isFullscreen ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}
            {isFullscreen ? t.exitFullscreen : t.fullscreen}
          </AccessibleButton>
        </div>
      </div>
    </div>
  );
}
