import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Images, Phone, UserRound, Users, Video, Volume2, Pause } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AccessibleButton } from '../../../components/patient/accessibility/AccessibleButton';
import { VideoCallModal } from '../../../components/patient/family/VideoCallModal';
import { usePatientContext, withSessionToken } from '../../../components/patient/PatientContext';
import {
  PatientEmptyState,
  PatientErrorState,
  PatientLoadingState,
} from '../../../components/patient/shared/PatientStates';
import { apiRequest } from '../../../lib/api/client';
import type { FamilyMember } from '../../../types';
import { useWebRTCCall } from './useWebRTCCall';

interface SessionFamilyResponse {
  members: FamilyMember[];
}

export function FamilyAlbumPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const memberIdParam = searchParams.get('memberId') || '';
  const autoplayParam = searchParams.get('autoplay') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';
  const navigate = useNavigate();

  const { t, language, preferences, registerCleanup, setVoiceContext, registerVoiceActionHandler } = usePatientContext();
  const [selected, setSelected] = useState<FamilyMember | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const webrtc = useWebRTCCall({ role: 'patient', sessionId, token });
  const handledAutoplayRef = useRef<string | null>(null);
  const playIntroRef = useRef<(member: FamilyMember) => void>(() => {});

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
    return registerCleanup('family-audio', stopAudio);
  }, [registerCleanup]);

  const query = useQuery({
    queryKey: ['patient-family', sessionId, token],
    queryFn: () => apiRequest<SessionFamilyResponse>(`/api/v1/sessions/${sessionId}/family${tokenQs}`),
    enabled: Boolean(sessionId),
  });

  const playIntroduction = async (member: FamilyMember) => {
    if (speakingId === member.id) {
      stopAudio();
      return;
    }
    stopAudio();
    const rate = preferences.speech_speed === 'slow' ? 0.85 : 1;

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

    const introText = [
      `${member.preferred_name}, ${member.relationship}.`,
      member.introduction,
    ]
      .filter(Boolean)
      .join(' ');

    if (!introText.trim() || !sessionId) return;

    try {
      const res = await apiRequest<{ audio_base64: string; audio_mime_type: string }>(
        `/api/v1/conversation/tts?session_id=${encodeURIComponent(sessionId)}${token ? `&token=${encodeURIComponent(token)}` : ''}`,
        {
          method: 'POST',
          body: JSON.stringify({ text: introText.slice(0, 600), language }),
        },
      );
      const audio = new Audio(`data:${res.audio_mime_type};base64,${res.audio_base64}`);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onplay = () => setSpeakingId(member.id);
      audio.onpause = () => setSpeakingId(null);
      audio.onended = () => setSpeakingId(null);
      await audio.play();
      return;
    } catch {
      // Fall back to browser speech synthesis
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(introText);
      utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
      utter.rate = rate;
      utter.onstart = () => setSpeakingId(member.id);
      utter.onend = () => setSpeakingId(null);
      utter.onerror = () => setSpeakingId(null);
      window.speechSynthesis.speak(utter);
    }
  };

  playIntroRef.current = playIntroduction;

  const members = query.data?.members ?? [];

  useEffect(() => {
    setVoiceContext({
      current_route: 'family',
      active_family_member_id: selected?.id ?? null,
    });
  }, [setVoiceContext, selected?.id]);

  useEffect(() => {
    if (!memberIdParam || members.length === 0) return;
    const match = members.find((m) => m.id === memberIdParam);
    if (!match) return;
    setSelected(match);
    const key = `${memberIdParam}:${autoplayParam}`;
    if (autoplayParam === 'voice' && handledAutoplayRef.current !== key) {
      handledAutoplayRef.current = key;
      playIntroRef.current(match);
    }
  }, [memberIdParam, autoplayParam, members]);

  useEffect(() => {
    return registerVoiceActionHandler((action) => {
      if (action.action_type === 'stop') {
        stopAudio();
        return true;
      }
      if (action.action_type === 'go_back') {
        if (selected) {
          stopAudio();
          setSelected(null);
          return true;
        }
        return false;
      }
      if (action.action_type === 'play_audio') {
        const target =
          (action.family_member_id
            ? members.find((m) => m.id === action.family_member_id)
            : undefined) ?? selected;
        if (target) {
          setSelected(target);
          playIntroRef.current(target);
          return true;
        }
      }
      return false;
    });
  }, [registerVoiceActionHandler, members, selected]);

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

  const visibleMembers = members;

  if (visibleMembers.length === 0) {
    return (
      <PatientEmptyState
        title={t.noFamilyTitle}
        description={t.noFamilyDesc}
        icon={<Users size={44} />}
      />
    );
  }

  if (selected) {
    const isPlaying = speakingId === selected.id;
    return (
      <div style={{ display: 'grid', gap: '24px', maxWidth: '860px', margin: '0 auto' }}>
        <div>
          <AccessibleButton
            variant="secondary"
            compact
            onClick={() => {
              stopAudio();
              setSelected(null);
            }}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            {t.backToFamily}
          </AccessibleButton>
        </div>

        <article className="memora-card">
          <div className="memora-memory-split">
            <div>
              {selected.photo_url ? (
                <img
                  src={selected.photo_url}
                  alt={`${selected.preferred_name}, ${selected.relationship}`}
                  style={{
                    width: '100%',
                    maxHeight: '420px',
                    objectFit: 'contain',
                    borderRadius: '18px',
                    background: 'var(--memora-warm-accent)',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    minHeight: '280px',
                    borderRadius: '18px',
                    background: 'var(--memora-secondary)',
                    display: 'grid',
                    placeItems: 'center',
                    color: 'var(--memora-primary)',
                  }}
                >
                  <UserRound size={72} aria-hidden="true" />
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gap: '16px' }}>
              <div>
                <h1 className="memora-h1">{selected.preferred_name}</h1>
                <p className="memora-body" style={{ margin: '6px 0 0', color: 'var(--memora-primary)', fontWeight: 600 }}>
                  {selected.relationship}
                </p>
              </div>

              {selected.introduction && (
                <p className="memora-body" style={{ margin: 0 }}>
                  {selected.introduction}
                </p>
              )}

              {(selected.voice_url || selected.introduction) && selected.allow_voice_message !== false && (
                <AccessibleButton variant="primary" fullWidth onClick={() => playIntroduction(selected)}>
                  {isPlaying ? <Pause size={22} aria-hidden="true" /> : <Volume2 size={22} aria-hidden="true" />}
                  {isPlaying ? t.pauseNarration : t.listenToMessage}
                </AccessibleButton>
              )}

              {selected.allow_video_call && selected.contact_verified && (
                <AccessibleButton
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    stopAudio();
                    webrtc.startCall(selected);
                  }}
                >
                  <Video size={22} aria-hidden="true" />
                  {t.videoCall}
                </AccessibleButton>
              )}

              <AccessibleButton
                variant="secondary"
                fullWidth
                onClick={() =>
                  navigate(
                    withSessionToken(
                      `/experience/${sessionId}/memory?person=${encodeURIComponent(selected.preferred_name)}`,
                      token,
                    ),
                  )
                }
              >
                <Images size={20} aria-hidden="true" />
                {t.openMemories} ({selected.preferred_name})
              </AccessibleButton>

              {selected.contact_phone && (
                <a
                  href={`tel:${selected.contact_phone}`}
                  className="memora-btn memora-btn-secondary"
                  style={{ width: '100%', textDecoration: 'none' }}
                >
                  <Phone size={20} aria-hidden="true" />
                  {selected.contact_label || `${t.helpCallLabel} ${selected.preferred_name}`}
                </a>
              )}

              {selected.related_memories && selected.related_memories.length > 0 && (
                <div style={{ display: 'grid', gap: '10px', marginTop: '8px' }}>
                  <h2 className="memora-h2" style={{ fontSize: '1.25rem' }}>
                    {t.sharedMemories}
                  </h2>
                  {selected.related_memories.map((m) => (
                    <AccessibleButton
                      key={m.id}
                      variant="warm"
                      compact
                      fullWidth
                      onClick={() =>
                        navigate(
                          withSessionToken(
                            `/experience/${sessionId}/memory?memoryId=${encodeURIComponent(m.id)}`,
                            token,
                          ),
                        )
                      }
                    >
                      {m.title}
                    </AccessibleButton>
                  ))}
                </div>
              )}
            </div>
          </div>
        </article>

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
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      <div style={{ textAlign: 'center', display: 'grid', gap: '8px' }}>
        <h1 className="memora-h1">{t.familyAlbumTitle}</h1>
        <p className="memora-body" style={{ margin: 0, color: 'var(--memora-text-secondary)' }}>
          {t.familyAlbumSubtitle}
        </p>
      </div>

      <div className="memora-grid-2">
        {members.map((member) => {
          const isPlaying = speakingId === member.id;
          return (
            <div key={member.id} className="memora-card" style={{ display: 'grid', gap: '16px' }}>
              <button
                type="button"
                onClick={() => setSelected(member)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'grid',
                  gap: '12px',
                }}
              >
                {member.photo_url ? (
                  <img
                    src={member.photo_url}
                    alt={`${member.preferred_name}, ${member.relationship}`}
                    style={{
                      width: '100%',
                      height: '240px',
                      objectFit: 'cover',
                      borderRadius: '16px',
                      background: 'var(--memora-warm-accent)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '200px',
                      borderRadius: '16px',
                      background: 'var(--memora-secondary)',
                      display: 'grid',
                      placeItems: 'center',
                      color: 'var(--memora-primary)',
                    }}
                  >
                    <UserRound size={56} aria-hidden="true" />
                  </div>
                )}

                <div>
                  <h2 className="memora-h2">{member.preferred_name}</h2>
                  <p className="memora-body" style={{ margin: '4px 0 0', color: 'var(--memora-primary)', fontWeight: 600 }}>
                    {member.relationship}
                  </p>
                </div>
              </button>

              <div style={{ display: 'grid', gap: '10px' }}>
                {(member.voice_url || member.introduction) && member.allow_voice_message !== false && (
                  <AccessibleButton variant="secondary" fullWidth onClick={() => playIntroduction(member)}>
                    {isPlaying ? <Pause size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
                    {isPlaying ? t.pauseNarration : t.listenToMessage}
                  </AccessibleButton>
                )}
                {member.allow_video_call && member.contact_verified && (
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
            </div>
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
    </div>
  );
}
