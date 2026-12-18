import { useQuery } from '@tanstack/react-query';
import { Cake, CalendarHeart, Heart, Pause, Sparkles, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../../../lib/api/client';
import type { FamilyCelebration, PatientCelebrationsResponse } from '../../../types';
import { usePatientContext } from '../PatientContext';
import { AccessibleButton } from '../accessibility/AccessibleButton';

interface PatientCelebrationsSectionProps {
  patientId?: string | null;
  sessionId?: string | null;
  token?: string;
}

export function PatientCelebrationsSection({
  patientId,
  sessionId,
  token = '',
}: PatientCelebrationsSectionProps) {
  const { t, language, preferences, registerCleanup } = usePatientContext();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [announcingId, setAnnouncingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const deliveredIdsRef = useRef<Set<string>>(new Set());

  const localToday = new Date().toLocaleDateString('en-CA');
  const tokenQs = token ? `&token=${encodeURIComponent(token)}` : '';

  const endpoint = sessionId
    ? `/api/v1/sessions/${sessionId}/celebrations?today=${encodeURIComponent(localToday)}${tokenQs}`
    : patientId
      ? `/api/v1/patients/${patientId}/celebrations/patient-view?today=${encodeURIComponent(localToday)}`
      : null;

  const query = useQuery({
    queryKey: ['patient-celebrations', sessionId ?? patientId, localToday, token],
    queryFn: () => apiRequest<PatientCelebrationsResponse>(endpoint!),
    enabled: Boolean(endpoint),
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
    setPlayingId(null);
    setAnnouncingId(null);
  };

  useEffect(() => {
    return registerCleanup('celebrations-audio', stopAudio);
  }, [registerCleanup]);

  const todayItems = useMemo(() => query.data?.today ?? [], [query.data?.today]);
  const upcomingItems = query.data?.upcoming ?? [];

  // Honestly mark today's celebrations as delivered only after they are rendered
  useEffect(() => {
    for (const item of todayItems) {
      if (deliveredIdsRef.current.has(item.id)) continue;
      deliveredIdsRef.current.add(item.id);
      const deliverUrl = sessionId
        ? `/api/v1/sessions/${sessionId}/celebrations/${item.id}/delivered${token ? `?token=${encodeURIComponent(token)}` : ''}`
        : patientId
          ? `/api/v1/patients/${patientId}/celebrations/${item.id}/delivered`
          : null;
      if (deliverUrl) {
        apiRequest(deliverUrl, { method: 'POST' }).catch(() => {
          // Non-blocking telemetry
        });
      }
    }
  }, [todayItems, sessionId, patientId, token]);

  if (query.isLoading || query.error || (todayItems.length === 0 && upcomingItems.length === 0)) {
    return null;
  }

  const rate = preferences.speech_speed === 'slow' ? 0.85 : preferences.speech_speed === 'gentle' ? 0.92 : 1;

  const playVoiceMessage = (item: FamilyCelebration) => {
    if (!item.voice_url) return;
    if (playingId === item.id) {
      stopAudio();
      return;
    }
    stopAudio();
    const audio = new Audio(item.voice_url);
    audio.playbackRate = rate;
    audioRef.current = audio;
    audio.onplay = () => setPlayingId(item.id);
    audio.onpause = () => setPlayingId(null);
    audio.onended = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
  };

  const playGentleAnnouncement = async (item: FamilyCelebration) => {
    if (announcingId === item.id) {
      stopAudio();
      return;
    }
    stopAudio();
    const text = item.announcement_text;
    if (!text) return;

    if (sessionId) {
      try {
        const res = await apiRequest<{ audio_base64: string; audio_mime_type: string }>(
          `/api/v1/conversation/tts?session_id=${encodeURIComponent(sessionId)}${token ? `&token=${encodeURIComponent(token)}` : ''}`,
          {
            method: 'POST',
            body: JSON.stringify({ text: text.slice(0, 400), language }),
          },
        );
        const audio = new Audio(`data:${res.audio_mime_type};base64,${res.audio_base64}`);
        audio.playbackRate = rate;
        audioRef.current = audio;
        audio.onplay = () => setAnnouncingId(item.id);
        audio.onpause = () => setAnnouncingId(null);
        audio.onended = () => setAnnouncingId(null);
        await audio.play();
        return;
      } catch {
        // Fall back to browser speech synthesis
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
      utter.rate = rate;
      utter.onstart = () => setAnnouncingId(item.id);
      utter.onend = () => setAnnouncingId(null);
      utter.onerror = () => setAnnouncingId(null);
      window.speechSynthesis.speak(utter);
    }
  };

  const renderIcon = (type: FamilyCelebration['event_type']) => {
    if (type === 'birthday') return <Cake size={28} aria-hidden="true" />;
    if (type === 'anniversary') return <Heart size={28} aria-hidden="true" />;
    return <Sparkles size={28} aria-hidden="true" />;
  };

  return (
    <section aria-label={t.todaysCelebrationsTitle} style={{ display: 'grid', gap: '20px' }}>
      {todayItems.length > 0 && (
        <div style={{ display: 'grid', gap: '14px' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <CalendarHeart size={24} aria-hidden="true" />
            {t.todaysCelebrationsTitle}
          </h2>
          <div style={{ display: 'grid', gap: '16px' }}>
            {todayItems.map((item) => {
              const isVoicePlaying = playingId === item.id;
              const isAnnouncing = announcingId === item.id;
              const allowVoiceAnnouncement =
                preferences.enable_narration !== false &&
                (item.reminder_preference === 'on_day_with_voice' ||
                  item.reminder_preference === 'week_before_and_day');

              return (
                <article
                  key={item.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: item.photo_url ? 'minmax(120px, 160px) 1fr' : '1fr',
                    gap: '20px',
                    alignItems: 'center',
                    padding: '22px',
                    borderRadius: '24px',
                    background: 'var(--memora-surface)',
                    border: '2px solid var(--memora-accent, #7c3aed)',
                    boxShadow: 'var(--memora-shadow, 0 8px 24px rgba(0,0,0,0.06))',
                  }}
                >
                  {item.photo_url && (
                    <img
                      src={item.photo_url}
                      alt={`${item.person_name} (${item.relationship})`}
                      style={{
                        width: '100%',
                        aspectRatio: '1 / 1',
                        objectFit: 'cover',
                        borderRadius: '18px',
                      }}
                    />
                  )}
                  <div style={{ display: 'grid', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--memora-accent)' }}>
                      {renderIcon(item.event_type)}
                      <span style={{ fontWeight: 700, fontSize: '1.35rem', lineHeight: 1.35 }}>
                        {item.announcement_text}
                      </span>
                    </div>
                    {item.notes && (
                      <p className="memora-secondary-text" style={{ margin: 0, fontSize: '1.05rem' }}>
                        {item.notes}
                      </p>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '4px' }}>
                      {item.voice_url && (
                        <AccessibleButton
                          variant="primary"
                          onClick={() => playVoiceMessage(item)}
                        >
                          {isVoicePlaying ? <Pause size={22} aria-hidden="true" /> : <Volume2 size={22} aria-hidden="true" />}
                          {isVoicePlaying ? t.pauseFamilyMessage : t.playFamilyMessage}
                        </AccessibleButton>
                      )}
                      {allowVoiceAnnouncement && (
                        <AccessibleButton
                          variant="secondary"
                          onClick={() => playGentleAnnouncement(item)}
                        >
                          {isAnnouncing ? <Pause size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
                          {t.hearAnnouncement}
                        </AccessibleButton>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {upcomingItems.length > 0 && (
        <div style={{ display: 'grid', gap: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{t.upcomingCelebrationsTitle}</h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: '14px',
            }}
          >
            {upcomingItems.map((item) => (
              <article
                key={item.id}
                style={{
                  display: 'flex',
                  gap: '14px',
                  alignItems: 'center',
                  padding: '16px',
                  borderRadius: '20px',
                  background: 'var(--memora-surface)',
                  border: '1.5px solid var(--memora-border)',
                }}
              >
                {item.photo_url ? (
                  <img
                    src={item.photo_url}
                    alt={item.person_name}
                    style={{ width: '64px', height: '64px', borderRadius: '14px', objectFit: 'cover', flexShrink: 0 }}
                  />
                ) : (
                  <div
                    style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '14px',
                      background: 'var(--memora-bg)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {renderIcon(item.event_type)}
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{item.person_name}</div>
                  <div className="memora-secondary-text" style={{ fontSize: '0.95rem' }}>
                    {item.relationship} ·{' '}
                    {item.days_until === 1
                      ? t.tomorrowLabel
                      : t.inDaysLabel.replace('{days}', String(item.days_until))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
