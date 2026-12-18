import { Mic, MicOff, PhoneIncoming, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useWebRTCCall } from '../../features/patient/family-album/useWebRTCCall';
import { useIncomingCallsQuery } from '../../lib/api/hooks';
import { Button } from '../ui/Button';

interface CaregiverIncomingCallBannerProps {
  patientId: string | null;
}

export function CaregiverIncomingCallBanner({ patientId }: CaregiverIncomingCallBannerProps) {
  const incomingQuery = useIncomingCallsQuery(patientId);
  const webrtc = useWebRTCCall({ role: 'caregiver', patientId });
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (remoteVideoRef.current && webrtc.remoteStream) {
      remoteVideoRef.current.srcObject = webrtc.remoteStream;
    }
  }, [webrtc.remoteStream]);

  useEffect(() => {
    if (localVideoRef.current && webrtc.localStream) {
      localVideoRef.current.srcObject = webrtc.localStream;
    }
  }, [webrtc.localStream]);

  const incomingCalls = incomingQuery.data ?? [];
  const nextIncoming = webrtc.callState === 'idle' ? incomingCalls[0] ?? null : null;

  return (
    <>
      {nextIncoming && (
        <div
          role="region"
          aria-label="Incoming family video call"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            padding: '12px 18px',
            marginBottom: '16px',
            borderRadius: '14px',
            background: 'var(--color-mint, #dcfce7)',
            border: '1.5px solid var(--color-success-text, #166534)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <PhoneIncoming size={20} aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 700 }}>
                Incoming Video Call for {nextIncoming.family_member_name || 'Family Member'}
              </div>
              <div style={{ fontSize: '0.88rem', opacity: 0.85 }}>
                {nextIncoming.family_member_relationship || 'Patient initiated a one-tap video call'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <Button
              variant="primary"
              size="sm"
              onClick={() => webrtc.acceptIncomingCall(nextIncoming)}
            >
              <Video size={15} aria-hidden="true" />
              Accept Call
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => webrtc.declineIncomingCall(nextIncoming.id)}
            >
              <PhoneOff size={15} aria-hidden="true" />
              Decline
            </Button>
          </div>
        </div>
      )}

      {webrtc.callState !== 'idle' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Caregiver Video Call"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(15, 23, 42, 0.82)',
            display: 'grid',
            placeItems: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '680px',
              borderRadius: '20px',
              background: 'var(--bg-surface, #ffffff)',
              padding: '20px',
              display: 'grid',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.2rem' }}>
                  Video Call · {webrtc.activeMember?.preferred_name || 'Patient'}
                </h2>
                <div style={{ fontSize: '0.88rem', opacity: 0.8 }}>Status: {webrtc.callState}</div>
              </div>
            </div>

            {webrtc.permissionError ? (
              <div role="alert" style={{ padding: '12px', borderRadius: '10px', background: '#fef2f2', color: '#991b1b' }}>
                {webrtc.permissionError}
              </div>
            ) : (
              <div
                style={{
                  position: 'relative',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  background: '#0f172a',
                  aspectRatio: '16 / 9',
                }}
              >
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                {webrtc.localStream && (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{
                      position: 'absolute',
                      bottom: '10px',
                      right: '10px',
                      width: '130px',
                      aspectRatio: '4 / 3',
                      objectFit: 'cover',
                      borderRadius: '10px',
                      border: '2px solid #fff',
                    }}
                  />
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {!['declined', 'unavailable', 'ended', 'failed'].includes(webrtc.callState) ? (
                <>
                  <Button variant="secondary" onClick={webrtc.toggleMic}>
                    {webrtc.micMuted ? <MicOff size={16} /> : <Mic size={16} />}
                    {webrtc.micMuted ? 'Unmute' : 'Mute'}
                  </Button>
                  <Button variant="secondary" onClick={webrtc.toggleCamera}>
                    {webrtc.cameraOff ? <VideoOff size={16} /> : <Video size={16} />}
                    {webrtc.cameraOff ? 'Camera On' : 'Camera Off'}
                  </Button>
                  <Button variant="danger" onClick={webrtc.endCall}>
                    <PhoneOff size={16} />
                    End Call
                  </Button>
                </>
              ) : (
                <Button variant="primary" onClick={webrtc.dismissCallModal}>
                  Close
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
