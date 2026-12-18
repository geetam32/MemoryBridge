import { Mic, MicOff, PhoneOff, UserRound, Video, VideoOff } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { FamilyMember } from '../../../types';
import type { WebRTCCallState } from '../../../features/patient/family-album/useWebRTCCall';
import { usePatientContext } from '../PatientContext';
import { AccessibleButton } from '../accessibility/AccessibleButton';

interface VideoCallModalProps {
  callState: WebRTCCallState;
  member: Pick<FamilyMember, 'id' | 'preferred_name' | 'relationship' | 'photo_url'> | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  permissionError: string | null;
  micMuted: boolean;
  cameraOff: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onEndCall: () => void;
  onClose: () => void;
}

export function VideoCallModal({
  callState,
  member,
  localStream,
  remoteStream,
  permissionError,
  micMuted,
  cameraOff,
  onToggleMic,
  onToggleCamera,
  onEndCall,
  onClose,
}: VideoCallModalProps) {
  const { t } = usePatientContext();
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  if (callState === 'idle' || !member) return null;

  const statusText = {
    calling: t.callStateCalling,
    ringing: t.callStateRinging,
    connected: t.callStateConnected,
    declined: t.callStateDeclined,
    unavailable: t.callStateUnavailable,
    ended: t.callStateEnded,
    failed: t.callStateFailed,
    idle: '',
  }[callState];

  const isTerminal = ['declined', 'unavailable', 'ended', 'failed'].includes(callState);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${t.videoCall}: ${member.preferred_name}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(15, 23, 42, 0.85)',
        display: 'grid',
        placeItems: 'center',
        padding: '20px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '720px',
          borderRadius: '28px',
          background: 'var(--memora-surface, #ffffff)',
          color: 'var(--memora-text, #111827)',
          padding: '24px',
          display: 'grid',
          gap: '18px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            {member.photo_url ? (
              <img
                src={member.photo_url}
                alt={member.preferred_name}
                style={{ width: '56px', height: '56px', borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'var(--memora-bg, #f3f4f6)',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <UserRound size={28} aria-hidden="true" />
              </div>
            )}
            <div>
              <h2 style={{ margin: 0, fontSize: '1.35rem' }}>{member.preferred_name}</h2>
              {member.relationship && (
                <div className="memora-secondary-text" style={{ fontSize: '1rem' }}>
                  {member.relationship}
                </div>
              )}
            </div>
          </div>

          <span
            role="status"
            aria-live="polite"
            style={{
              padding: '8px 16px',
              borderRadius: '999px',
              fontWeight: 700,
              fontSize: '1rem',
              background:
                callState === 'connected'
                  ? '#dcfce7'
                  : isTerminal
                    ? '#fee2e2'
                    : '#e0e7ff',
              color:
                callState === 'connected'
                  ? '#166534'
                  : isTerminal
                    ? '#991b1b'
                    : '#3730a3',
            }}
          >
            {statusText}
          </span>
        </div>

        {permissionError ? (
          <div
            role="alert"
            style={{
              padding: '18px',
              borderRadius: '18px',
              background: '#fef2f2',
              color: '#991b1b',
              fontSize: '1.05rem',
              lineHeight: 1.5,
            }}
          >
            {t.cameraPermissionDenied}
          </div>
        ) : (
          <div
            style={{
              position: 'relative',
              borderRadius: '20px',
              overflow: 'hidden',
              background: '#0f172a',
              aspectRatio: '16 / 9',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: remoteStream && callState === 'connected' ? 'block' : 'none',
              }}
            />

            {(!remoteStream || callState !== 'connected') && (
              <div style={{ textAlign: 'center', color: '#f8fafc', padding: '20px', display: 'grid', gap: '10px', justifyItems: 'center' }}>
                {member.photo_url ? (
                  <img
                    src={member.photo_url}
                    alt={member.preferred_name}
                    style={{ width: '96px', height: '96px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #fff' }}
                  />
                ) : (
                  <UserRound size={56} aria-hidden="true" />
                )}
                <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{statusText}</div>
                {callState === 'calling' && (
                  <div style={{ fontSize: '0.95rem', opacity: 0.85, maxWidth: '420px' }}>
                    {t.cameraPermissionHint}
                  </div>
                )}
              </div>
            )}

            {localStream && !isTerminal && (
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                style={{
                  position: 'absolute',
                  bottom: '12px',
                  right: '12px',
                  width: '140px',
                  aspectRatio: '4 / 3',
                  objectFit: 'cover',
                  borderRadius: '14px',
                  border: '2px solid #ffffff',
                  background: '#1e293b',
                }}
              />
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
          {!isTerminal ? (
            <>
              <AccessibleButton variant="secondary" onClick={onToggleMic}>
                {micMuted ? <MicOff size={22} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
                {micMuted ? t.unmuteMic : t.muteMic}
              </AccessibleButton>
              <AccessibleButton variant="secondary" onClick={onToggleCamera}>
                {cameraOff ? <VideoOff size={22} aria-hidden="true" /> : <Video size={22} aria-hidden="true" />}
                {cameraOff ? t.turnOnCamera : t.turnOffCamera}
              </AccessibleButton>
              <AccessibleButton variant="danger" onClick={onEndCall}>
                <PhoneOff size={22} aria-hidden="true" />
                {t.endCall}
              </AccessibleButton>
            </>
          ) : (
            <AccessibleButton variant="primary" onClick={onClose}>
              {t.close}
            </AccessibleButton>
          )}
        </div>
      </div>
    </div>
  );
}
