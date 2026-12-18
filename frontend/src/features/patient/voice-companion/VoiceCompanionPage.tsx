import { useQuery } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronUp,
  Gauge,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AccessibleButton } from '../../../components/patient/accessibility/AccessibleButton';
import { VoiceOrb, type VoiceOrbState } from '../../../components/patient/companion/VoiceOrb';
import { usePatientContext, withSessionToken } from '../../../components/patient/PatientContext';
import { PatientErrorState } from '../../../components/patient/shared/PatientStates';
import { apiRequest } from '../../../lib/api/client';
import type { MemoryRead } from '../../caregiver/memory-library/memoryTypes';
import type { VoiceNavigationCandidate, VoiceNavigationResult } from '../../../types';

interface ConversationTurnResponse {
  transcript: string;
  response_text: string;
  referenced_memory_ids: string[];
  is_uncertain: boolean;
  language: 'en' | 'te' | 'mixed';
  audio_base64: string | null;
  audio_mime_type: string | null;
  navigation?: VoiceNavigationResult | null;
}

interface ChatItem {
  id: string;
  role: 'patient' | 'companion';
  text: string;
  audioUrl?: string;
  candidates?: VoiceNavigationCandidate[];
}

export function VoiceCompanionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const {
    t,
    language,
    preferences,
    registerCleanup,
    voiceContext,
    setVoiceContext,
    executeVoiceResult,
  } = usePatientContext();
  const navigate = useNavigate();

  useEffect(() => {
    setVoiceContext({ current_route: 'talk' });
  }, [setVoiceContext]);

  const [orbState, setOrbState] = useState<VoiceOrbState>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
  );
  const [audioLevel, setAudioLevel] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [micDenied, setMicDenied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [slowSpeech, setSlowSpeech] = useState(() => preferences.speech_speed === 'slow');
  const [muted, setMuted] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const stoppedSessionRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestSeqRef = useRef(0);

  // Load approved memories to generate up to 3 grounded suggestions
  const memoriesQuery = useQuery({
    queryKey: ['patient-memories-suggestions', sessionId, token],
    queryFn: () =>
      apiRequest<{ memories: MemoryRead[] }>(`/api/v1/sessions/${sessionId}/memories${tokenQs}`),
    enabled: Boolean(sessionId),
  });

  const stopAudioMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  };

  const stopMicrophone = () => {
    stopAudioMeter();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  };

  const stopPlayback = () => {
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
    setOrbState((prev) => (prev === 'speaking' ? 'idle' : prev));
  };

  const fullStopAll = () => {
    cancelledRef.current = true;
    requestSeqRef.current += 1;
    stopMicrophone();
    stopPlayback();
    setOrbState('paused');
  };

  useEffect(() => {
    const onOnline = () => setOrbState((s) => (s === 'offline' ? 'idle' : s));
    const onOffline = () => setOrbState('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    stoppedSessionRef.current = false;
    cancelledRef.current = false;
    setOrbState((prev) => (prev === 'paused' ? (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle') : prev));

    const unregister = registerCleanup('voice-companion', () => {
      stoppedSessionRef.current = true;
      fullStopAll();
    });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      unregister();
      requestSeqRef.current += 1;
      stopMicrophone();
      stopPlayback();
    };
  }, [registerCleanup]);

  const speakWithBrowserFallback = (text: string) => {
    if (muted || typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
      setOrbState('idle');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
      utter.rate = slowSpeech ? 0.82 : 1.0;
      utter.onstart = () => setOrbState('speaking');
      utter.onend = () => setOrbState('idle');
      utter.onerror = () => setOrbState('idle');
      window.speechSynthesis.speak(utter);
    } catch {
      setOrbState('idle');
    }
  };

  const playAudioUrl = (url: string) => {
    if (muted) return;
    stopPlayback();
    const audio = new Audio(url);
    audio.playbackRate = slowSpeech ? 0.82 : 1.0;
    audioRef.current = audio;
    audio.onplay = () => setOrbState('speaking');
    audio.onpause = () => setOrbState((s) => (s === 'speaking' ? 'idle' : s));
    audio.onended = () => setOrbState('idle');
    audio.play().catch(() => setOrbState('idle'));
  };

  const sendTurn = async (opts: { audioBlob?: Blob; text?: string }) => {
    if (!sessionId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOrbState('offline');
      return;
    }

    const mySeq = ++requestSeqRef.current;
    stoppedSessionRef.current = false;
    setOrbState('processing');
    setErrorMsg(null);

    try {
      const form = new FormData();
      form.append('session_id', sessionId);
      form.append('language', language);
      form.append('synthesize_speech', muted ? 'false' : 'true');
      form.append('context_json', JSON.stringify(voiceContext));
      if (opts.text) form.append('text', opts.text);
      if (opts.audioBlob) form.append('audio', opts.audioBlob, 'utterance.webm');

      const res = await apiRequest<ConversationTurnResponse>(`/api/v1/conversation/turn${tokenQs}`, {
        method: 'POST',
        body: form,
      });

      // Disregard late response if conversation was stopped/cancelled
      if (stoppedSessionRef.current || requestSeqRef.current !== mySeq) {
        return;
      }

      let audioUrl: string | undefined;
      if (res.audio_base64 && res.audio_mime_type) {
        audioUrl = `data:${res.audio_mime_type};base64,${res.audio_base64}`;
      }

      const nav = res.navigation ?? null;
      const willNavigateAway =
        nav &&
        nav.status === 'executed' &&
        (Boolean(nav.action.route) || nav.action.action_type === 'go_back');

      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-p`, role: 'patient', text: res.transcript },
        {
          id: `${Date.now()}-c`,
          role: 'companion',
          text: res.response_text,
          audioUrl,
          candidates: nav?.candidates,
        },
      ]);

      if (nav && nav.status === 'executed') {
        if (nav.action.action_type === 'stop') {
          stopPlayback();
          setOrbState('idle');
        }
        const navWithAudio: VoiceNavigationResult = {
          ...nav,
          audio_base64: res.audio_base64,
          audio_mime_type: res.audio_mime_type,
        };
        if (willNavigateAway) {
          executeVoiceResult(navWithAudio);
          return;
        }
      }

      if (audioUrl && !muted) {
        playAudioUrl(audioUrl);
      } else if (!muted) {
        speakWithBrowserFallback(res.response_text);
      } else {
        setOrbState('idle');
      }
    } catch (err) {
      if (stoppedSessionRef.current || requestSeqRef.current !== mySeq) return;
      setOrbState('error');
      setErrorMsg(err instanceof Error && err.message ? err.message : t.connectionErrorDesc);
    }
  };

  const startRecording = async () => {
    if (orbState === 'listening' || orbState === 'processing') return;
    setErrorMsg(null);
    setMicDenied(false);
    cancelledRef.current = false;
    stoppedSessionRef.current = false;
    stopPlayback();

    setOrbState('requesting_permission');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Live audio level meter
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteFrequencyData(data);
            const avg = data.reduce((a, b) => a + b, 0) / (data.length || 1);
            setAudioLevel(Math.min(1, avg / 90));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Meter optional
      }

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stopAudioMeter();
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        if (!cancelledRef.current && chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          sendTurn({ audioBlob: blob });
        } else if (orbState !== 'paused') {
          setOrbState('idle');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setOrbState('listening');
    } catch {
      setMicDenied(true);
      setOrbState('error');
    }
  };

  const stopAndSendRecording = () => {
    if (mediaRecorderRef.current && orbState === 'listening') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    stopMicrophone();
    setOrbState('idle');
  };

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const msg = textInput.trim();
    setTextInput('');
    sendTurn({ text: msg });
  };

  const lastCompanionMsg = [...messages].reverse().find((m) => m.role === 'companion');
  const approvedMemories = memoriesQuery.data?.memories ?? [];

  const suggestions: string[] = [];
  if (preferences.enable_suggestions !== false) {
    if (approvedMemories[0]?.title) {
      suggestions.push(`${t.suggestionMemory}: ${approvedMemories[0].title}`);
    } else {
      suggestions.push(t.suggestionMemory);
    }
    suggestions.push(t.suggestionFamily);
    if (approvedMemories.length > 1) {
      suggestions.push(t.suggestionStory);
    }
  }

  return (
    <div style={{ display: 'grid', gap: '24px', maxWidth: '860px', margin: '0 auto' }}>
      <div style={{ textAlign: 'center', display: 'grid', gap: '6px' }}>
        <h1 className="memora-h1">{t.talkWithMemora}</h1>
        <p className="memora-body" style={{ margin: 0, color: 'var(--memora-text-secondary)' }}>
          {t.voiceSubtitle}
        </p>
      </div>

      {micDenied && (
        <PatientErrorState
          title={t.micDeniedTitle}
          description={t.micDeniedDesc}
          onRetry={startRecording}
        />
      )}

      {errorMsg && !micDenied && (
        <PatientErrorState
          title={t.connectionErrorTitle}
          description={errorMsg}
          onRetry={() => setErrorMsg(null)}
        />
      )}

      {/* Central Voice Orb & Primary Controls */}
      <section className="memora-card" style={{ display: 'grid', gap: '22px', justifyItems: 'center' }}>
        <VoiceOrb state={orbState} audioLevel={audioLevel} />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center', width: '100%' }}>
          {orbState === 'listening' ? (
            <>
              <AccessibleButton variant="primary" onClick={stopAndSendRecording}>
                <Square size={22} aria-hidden="true" />
                {t.stopListening}
              </AccessibleButton>
              <AccessibleButton variant="danger" onClick={cancelRecording}>
                <X size={22} aria-hidden="true" />
                {t.cancelSpeech}
              </AccessibleButton>
            </>
          ) : orbState === 'paused' ? (
            <AccessibleButton variant="primary" onClick={() => setOrbState('idle')}>
              <Play size={22} aria-hidden="true" />
              {t.resumeConversation}
            </AccessibleButton>
          ) : (
            <AccessibleButton
              variant="primary"
              disabled={orbState === 'processing' || orbState === 'requesting_permission'}
              onClick={startRecording}
            >
              <Mic size={24} aria-hidden="true" />
              {t.tapToSpeak}
            </AccessibleButton>
          )}

          {orbState === 'speaking' && (
            <AccessibleButton variant="warm" onClick={stopPlayback}>
              <Pause size={22} aria-hidden="true" />
              {t.cancelSpeech}
            </AccessibleButton>
          )}
        </div>

        {/* Current Assistant Response */}
        {lastCompanionMsg && (
          <div
            style={{
              width: '100%',
              padding: '20px 22px',
              borderRadius: '18px',
              background: 'var(--memora-secondary)',
              border: '1.5px solid var(--memora-border)',
              display: 'grid',
              gap: '12px',
            }}
          >
            <div style={{ fontWeight: 700, color: 'var(--memora-primary)', fontSize: '1rem' }}>
              {t.memoraLabel}
            </div>
            <p className="memora-body" style={{ margin: 0 }}>
              {lastCompanionMsg.text}
            </p>
            {lastCompanionMsg.candidates && lastCompanionMsg.candidates.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '6px' }}>
                {lastCompanionMsg.candidates.map((cand) => (
                  <AccessibleButton
                    key={cand.id}
                    variant="primary"
                    compact
                    onClick={() => navigate(withSessionToken(cand.route, token))}
                  >
                    <UserRound size={18} aria-hidden="true" />
                    <span>
                      {cand.label}
                      {cand.subtitle ? ` (${cand.subtitle})` : ''}
                    </span>
                  </AccessibleButton>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Secondary Voice Controls */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center' }}>
          {lastCompanionMsg?.audioUrl && (
            <AccessibleButton
              variant="secondary"
              compact
              onClick={() => playAudioUrl(lastCompanionMsg.audioUrl!)}
            >
              <RotateCcw size={18} aria-hidden="true" />
              {t.replayResponse}
            </AccessibleButton>
          )}

          <AccessibleButton
            variant={slowSpeech ? 'primary' : 'surface'}
            compact
            aria-pressed={slowSpeech}
            onClick={() => setSlowSpeech((s) => !s)}
          >
            <Gauge size={18} aria-hidden="true" />
            {slowSpeech ? t.speakSlowly : t.normalSpeed}
          </AccessibleButton>

          <AccessibleButton
            variant={muted ? 'warm' : 'surface'}
            compact
            aria-pressed={muted}
            onClick={() => {
              if (!muted) stopPlayback();
              setMuted((m) => !m);
            }}
          >
            {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
            {muted ? t.unmuteAudio : t.muteAudio}
          </AccessibleButton>

          {messages.length > 0 && (
            <AccessibleButton variant="danger" compact onClick={fullStopAll}>
              <Square size={16} aria-hidden="true" />
              {t.endConversation}
            </AccessibleButton>
          )}
        </div>
      </section>

      {/* Contextual Conversation Suggestions (max 3) */}
      {suggestions.length > 0 && (
        <section aria-label={t.suggestionsLabel} style={{ display: 'grid', gap: '10px' }}>
          <div className="memora-secondary-text" style={{ textAlign: 'center', fontWeight: 600 }}>
            {t.suggestionsLabel}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center' }}>
            {suggestions.slice(0, 3).map((s) => (
              <AccessibleButton
                key={s}
                variant="warm"
                compact
                disabled={orbState === 'processing' || orbState === 'listening'}
                onClick={() => sendTurn({ text: s })}
              >
                {s}
              </AccessibleButton>
            ))}
          </div>
        </section>
      )}

      {/* Text Fallback Input */}
      <form
        onSubmit={handleTextSubmit}
        className="memora-card"
        style={{
          padding: '16px',
          display: 'flex',
          gap: '10px',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <input
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder={t.typePlaceholder}
          aria-label={t.typePlaceholder}
          style={{
            flex: 1,
            minWidth: '200px',
            minHeight: '56px',
            padding: '12px 16px',
            fontSize: '1.15rem',
            borderRadius: '14px',
            border: '1.5px solid var(--memora-border)',
            background: 'var(--memora-bg)',
          }}
        />
        <AccessibleButton
          type="submit"
          variant="primary"
          disabled={orbState === 'processing' || !textInput.trim()}
        >
          <Send size={20} aria-hidden="true" />
          {t.send}
        </AccessibleButton>
      </form>

      {/* Optional Accessible Transcript */}
      {messages.length > 0 && (
        <div className="memora-card" style={{ padding: '16px 20px' }}>
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            aria-expanded={showTranscript}
            style={{
              width: '100%',
              background: 'transparent',
              border: 'none',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              cursor: 'pointer',
              fontSize: '1.05rem',
              fontWeight: 600,
              padding: '6px 0',
            }}
          >
            <span>{t.transcriptToggle}</span>
            {showTranscript ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </button>

          {showTranscript && (
            <div style={{ display: 'grid', gap: '12px', marginTop: '12px' }}>
              {messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    padding: '12px 16px',
                    borderRadius: '14px',
                    background: m.role === 'patient' ? 'var(--memora-warm-accent)' : 'var(--memora-secondary)',
                  }}
                >
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: '4px' }}>
                    {m.role === 'patient' ? t.youLabel : t.memoraLabel}
                  </div>
                  <div className="memora-body">{m.text}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
