import { Mic, MicOff, Pause, Sparkles, Volume2, WifiOff, AlertCircle, Loader2 } from 'lucide-react';
import { usePatientContext } from '../PatientContext';

export type VoiceOrbState =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'paused'
  | 'error'
  | 'offline';

interface VoiceOrbProps {
  state: VoiceOrbState;
  audioLevel?: number; // 0..1 when listening
}

export function VoiceOrb({ state, audioLevel = 0 }: VoiceOrbProps) {
  const { t, preferences } = usePatientContext();

  const labelMap: Record<VoiceOrbState, string> = {
    idle: t.orbIdle,
    requesting_permission: t.orbRequestingPermission,
    listening: t.orbListening,
    processing: t.orbProcessing,
    speaking: t.orbSpeaking,
    paused: t.orbPaused,
    error: t.orbError,
    offline: t.orbOffline,
  };

  const isError = state === 'error' || state === 'offline';
  const bgColor = isError
    ? 'var(--memora-danger-surface)'
    : state === 'listening' || state === 'speaking'
      ? 'var(--memora-primary)'
      : 'var(--memora-secondary)';

  const iconColor = isError
    ? 'var(--memora-danger)'
    : state === 'listening' || state === 'speaking'
      ? '#FFFFFF'
      : 'var(--memora-primary)';

  const animClass =
    preferences.reduced_motion
      ? ''
      : state === 'idle'
        ? 'memora-orb-idle'
        : state === 'listening'
          ? 'memora-orb-listening'
          : state === 'speaking'
            ? 'memora-orb-speaking'
            : '';

  const dynamicScale =
    !preferences.reduced_motion && state === 'listening'
      ? 1 + Math.min(0.18, Math.max(0, audioLevel) * 0.25)
      : 1;

  const Icon =
    state === 'listening'
      ? Mic
      : state === 'speaking'
        ? Volume2
        : state === 'paused'
          ? Pause
          : state === 'offline'
            ? WifiOff
            : state === 'error'
              ? AlertCircle
              : state === 'processing' || state === 'requesting_permission'
                ? Loader2
                : state === 'idle'
                  ? Sparkles
                  : MicOff;

  return (
    <div style={{ display: 'grid', gap: '14px', justifyItems: 'center', textAlign: 'center' }}>
      <div
        className={animClass}
        style={{
          width: 'clamp(132px, 28vw, 176px)',
          height: 'clamp(132px, 28vw, 176px)',
          borderRadius: '9999px',
          background: bgColor,
          border: `3px solid ${isError ? '#E3B5B0' : 'var(--memora-primary)'}`,
          display: 'grid',
          placeItems: 'center',
          transform: `scale(${dynamicScale})`,
          transition: 'transform 120ms ease, background-color 200ms ease',
          boxShadow: '0 8px 28px rgba(49, 93, 73, 0.14)',
        }}
        aria-hidden="true"
      >
        <Icon size={48} style={{ color: iconColor }} />
      </div>

      <div
        role="status"
        aria-live="polite"
        style={{
          padding: '8px 18px',
          borderRadius: '9999px',
          background: isError ? 'var(--memora-danger-surface)' : 'var(--memora-warm-accent)',
          border: `1.5px solid ${isError ? '#E3B5B0' : 'var(--memora-border)'}`,
          color: isError ? 'var(--memora-danger)' : 'var(--memora-text-primary)',
          fontWeight: 700,
          fontSize: '1.15rem',
        }}
      >
        {labelMap[state]}
      </div>
    </div>
  );
}
