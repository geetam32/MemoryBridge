import { useQuery } from '@tanstack/react-query';
import { Pause, UserRound, Users, Video, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useWebRTCCall } from '../../../features/patient/family-album/useWebRTCCall';
import { apiRequest } from '../../../lib/api/client';
import type { FamilyMember } from '../../../types';
import { usePatientContext } from '../PatientContext';
import { AccessibleButton } from '../accessibility/AccessibleButton';
import { VideoCallModal } from '../family/VideoCallModal';

interface PatientFamilyConnectionsSectionProps {
  patientId: string;
}

export function PatientFamilyConnectionsSection({ patientId }: PatientFamilyConnectionsSectionProps) {
  const { t, language, preferences, registerCleanup } = usePatientContext();
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const webrtc = useWebRTCCall({ role: 'patient', patientId });

  const query = useQuery({
    queryKey: ['patient-dashboard-family', patientId],
    queryFn: () => apiRequest<{ members: FamilyMember[] }>(`/api/v1/patients/${patientId}/family/patient-view`),
    enabled: Boolean(patientId),
  });

  const stopAudio = () => {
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
    setSpeakingId(null);
  };

  useEffect(() => {
    return registerCleanup('dashboard-family-audio', stopAudio);
  }, [registerCleanup]);

  const members = query.data?.members ?? [];
  if (query.isLoading || query.error || members.length === 0) {
    return null;
  }

  const rate = preferences.speech_speed === 'slow' ? 0.85 : 1;

  const playMessage = (member: FamilyMember) => {
    if (speakingId === member.id) {
      stopAudio();
      return;
    }
    stopAudio();
    if (member.voice_url) {
      const audio = new Audio(member.voice_url);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onplay = () => setSpeakingId(member.id);
      audio.onpause = () => setSpeakingId(null);
      audio.onended = () => setSpeakingId(null);
      audio.play().catch(() => setSpeakingId(null));
      return;
    }
    const text = [`${member.preferred_name}, ${member.relationship}.`, member.introduction].filter(Boolean).join(' ');
    if (text && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
      utter.rate = rate;
      utter.onstart = () => setSpeakingId(member.id);
      utter.onend = () => setSpeakingId(null);
      utter.onerror = () => setSpeakingId(null);
      window.speechSynthesis.speak(utter);
    }
  };

  return (
    <section aria-label={t.myFamilyTitle} style={{ display: 'grid', gap: '14px' }}>
      <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Users size={24} aria-hidden="true" />
        {t.myFamilyTitle}
      </h2>

      <div className="memora-grid-2">
        {members.map((member) => {
          const isPlaying = speakingId === member.id;
          const canListen = (Boolean(member.voice_url) || Boolean(member.introduction)) && member.allow_voice_message !== false;
          const canCall = Boolean(member.allow_video_call && member.contact_verified);

          return (
            <article key={member.id} className="memora-card" style={{ display: 'grid', gap: '14px' }}>
              {member.photo_url ? (
                <img
                  src={member.photo_url}
                  alt={`${member.preferred_name}, ${member.relationship}`}
                  style={{
                    width: '100%',
                    height: '220px',
                    objectFit: 'cover',
                    borderRadius: '16px',
                    background: 'var(--memora-warm-accent)',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '180px',
                    borderRadius: '16px',
                    background: 'var(--memora-secondary)',
                    display: 'grid',
                    placeItems: 'center',
                    color: 'var(--memora-primary)',
                  }}
                >
                  <UserRound size={52} aria-hidden="true" />
                </div>
              )}

              <div>
                <h3 className="memora-h2" style={{ margin: 0 }}>{member.preferred_name}</h3>
                <p className="memora-body" style={{ margin: '4px 0 0', color: 'var(--memora-primary)', fontWeight: 600 }}>
                  {member.relationship}
                </p>
              </div>

              <div style={{ display: 'grid', gap: '10px' }}>
                {canListen && (
                  <AccessibleButton variant="secondary" fullWidth onClick={() => playMessage(member)}>
                    {isPlaying ? <Pause size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
                    {isPlaying ? t.pauseNarration : t.listenToMessage}
                  </AccessibleButton>
                )}
                {canCall && (
                  <AccessibleButton
                    variant="primary"
                    fullWidth
                    onClick={() => {
                      stopAudio();
                      webrtc.startCall(member);
                    }}
                  >
                    <Video size={20} aria-hidden="true" />
                    {t.videoCall}
                  </AccessibleButton>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <VideoCallModal
        callState={webrtc.callState}
        member={webrtc.activeMember}
        localStream={webrtc.localStream}
        remoteStream={webrtc.remoteStream}
        permissionError={webrtc.permissionError}
        micMuted={webrtc.micMuted}
        cameraOff={webrtc.cameraOff}
        onToggleMic={webrtc.toggleMic}
        onToggleCamera={webrtc.toggleCamera}
        onEndCall={webrtc.endCall}
        onClose={webrtc.dismissCallModal}
      />
    </section>
  );
}
