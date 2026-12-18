import {
  CheckCircle2,
  Film,
  HelpCircle,
  Images,
  Mic,
  Send,
  Sparkles,
  Square,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../../../lib/api/client';
import type { VoiceNavigationCandidate, VoiceNavigationResult } from '../../../types';
import { AccessibleButton } from '../accessibility/AccessibleButton';
import { usePatientContext, withSessionToken } from '../PatientContext';
import { PatientErrorState } from '../shared/PatientStates';

export function VoiceNavigationBar() {
  const {
    t,
    language,
    preferences,
    sessionId,
    token,
    voiceContext,
    lastVoiceResult,
    setLastVoiceResult,
    executeVoiceResult,
    registerCleanup,
  } = usePatientContext();

  const navigate = useNavigate();

  const [listening, setListening] = useState(false);
  const [requestingMic, setRequestingMic] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [textCommand, setTextCommand] = useState('');
  const [muted, setMuted] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cancelledRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const spokenRequestIdRef = useRef<string | null>(null);

  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const stopConfirmationAudio = () => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  };

  const stopMic = () => {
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
    setListening(false);
  };

  useEffect(() => {
    const unregister = registerCleanup('voice-nav-bar', () => {
      cancelledRef.current = true;
      stopMic();
      stopConfirmationAudio();
    });
    return () => {
      unregister();
      stopMic();
      stopConfirmationAudio();
    };
  }, [registerCleanup]);

  const speakConfirmation = (res: VoiceNavigationResult) => {
    if (spokenRequestIdRef.current === res.request_id) return;
    spokenRequestIdRef.current = res.request_id;
    if (muted || !res.confirmation_text.trim()) return;
    // Avoid talking over a family voice recording or video that immediately auto-plays
    if (res.action.action_type === 'play_audio' || res.action.action_type === 'play_video') {
      return;
    }
    stopConfirmationAudio();
    const rate = preferences.speech_speed === 'slow' ? 0.85 : preferences.speech_speed === 'gentle' ? 0.92 : 1.0;

    if (res.audio_base64 && res.audio_mime_type) {
      const audio = new Audio(`data:${res.audio_mime_type};base64,${res.audio_base64}`);
      audio.playbackRate = rate;
      ttsAudioRef.current = audio;
      audio.play().catch(() => {});
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utter = new SpeechSynthesisUtterance(res.confirmation_text);
        utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
        utter.rate = rate;
        window.speechSynthesis.speak(utter);
      } catch {
        // Non-blocking fallback
      }
    }
  };

  useEffect(() => {
    if (!sessionId || !lastVoiceResult) return;
    speakConfirmation(lastVoiceResult);
  }, [sessionId, lastVoiceResult?.request_id]);

  if (!sessionId) return null;

  const submitCommand = async (opts: { text?: string; audioBlob?: Blob }) => {
    if (!sessionId || processing) return;
    setProcessing(true);
    setErrorMsg(null);
    stopConfirmationAudio();

    try {
      const form = new FormData();
      form.append('language', language);
      // Keep navigation non-blocking (<500ms); speakConfirmation handles instant voice confirmation
      form.append('synthesize_speech', 'false');
      form.append('context_json', JSON.stringify(voiceContext));
      if (opts.text) form.append('text', opts.text);
      if (opts.audioBlob) form.append('audio', opts.audioBlob, 'command.webm');

      const res = await apiRequest<VoiceNavigationResult>(
        `/api/v1/sessions/${sessionId}/voice-navigate${tokenQs}`,
        {
          method: 'POST',
          body: form,
        },
      );

      executeVoiceResult(res);
      speakConfirmation(res);
    } catch (err) {
      setErrorMsg(err instanceof Error && err.message ? err.message : t.connectionErrorDesc);
    } finally {
      setProcessing(false);
    }
  };

  const startVoiceCapture = async () => {
    if (listening || processing || requestingMic) return;
    setErrorMsg(null);
    setMicDenied(false);
    cancelledRef.current = false;
    stopConfirmationAudio();
    setRequestingMic(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        setListening(false);
        if (!cancelledRef.current && chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          submitCommand({ audioBlob: blob });
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setListening(true);
    } catch {
      setMicDenied(true);
    } finally {
      setRequestingMic(false);
    }
  };

  const stopAndSendCapture = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelCapture = () => {
    cancelledRef.current = true;
    stopMic();
  };

  const handleSubmitText = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = textCommand.trim();
    if (!cleaned) return;
    setTextCommand('');
    submitCommand({ text: cleaned });
  };

  const handleCandidateSelect = (candidate: VoiceNavigationCandidate) => {
    setLastVoiceResult(null);
    navigate(withSessionToken(candidate.route, token));
  };

  const quickCommands = [
    {
      label: t.voiceNavQuickFamily,
      command: language === 'te' ? 'నా కుటుంబం ఫోటోలు చూపించు' : language === 'mixed' ? 'Na family photos chupinchu' : 'Show my family photos',
      icon: <Images size={18} aria-hidden="true" />,
    },
    {
      label: t.voiceNavQuickWedding,
      command: language === 'te' ? 'నా పెళ్లి జ్ఞాపకాలు చూపించు' : language === 'mixed' ? 'Na pelli memories chupinchu' : 'Show my wedding memories',
      icon: <Sparkles size={18} aria-hidden="true" />,
    },
    {
      label: t.voiceNavQuickVideo,
      command: language === 'te' ? 'వీడియో ప్లే చేయి' : language === 'mixed' ? 'Video play cheyi' : 'Play the memory video',
      icon: <Film size={18} aria-hidden="true" />,
    },
  ];

  return (
    <section
      aria-label={t.voiceNavPrompt}
      style={{ display: 'grid', gap: '14px', marginBottom: '22px' }}
    >
      <div
        className="memora-card"
        style={{
          padding: '16px 20px',
          background: 'var(--memora-surface)',
          display: 'grid',
          gap: '12px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {listening ? (
              <>
                <AccessibleButton variant="primary" compact onClick={stopAndSendCapture}>
                  <Square size={18} aria-hidden="true" />
                  {t.stopListening}
                </AccessibleButton>
                <AccessibleButton variant="danger" compact onClick={cancelCapture}>
                  <X size={18} aria-hidden="true" />
                  {t.cancelSpeech}
                </AccessibleButton>
                <span className="memora-secondary-text" style={{ fontWeight: 700, color: 'var(--memora-primary)' }}>
                  {t.voiceNavListening}
                </span>
              </>
            ) : (
              <AccessibleButton
                variant="primary"
                compact
                disabled={processing || requestingMic}
                onClick={startVoiceCapture}
              >
                <Mic size={20} aria-hidden="true" />
                {processing ? t.voiceNavProcessing : requestingMic ? t.orbRequestingPermission : t.voiceNavSpeakBtn}
              </AccessibleButton>
            )}

            <span className="memora-secondary-text memora-hide-mobile">
              {listening ? '' : processing ? '' : t.voiceNavPrompt}
            </span>
          </div>

          <AccessibleButton
            variant={muted ? 'warm' : 'surface'}
            compact
            aria-pressed={muted}
            onClick={() => {
              if (!muted) stopConfirmationAudio();
              setMuted((m) => !m);
            }}
          >
            {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
            {muted ? t.unmuteAudio : t.muteAudio}
          </AccessibleButton>
        </div>

        {/* Text Command Fallback + Quick Taps */}
        <form
          onSubmit={handleSubmitText}
          style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}
        >
          <input
            value={textCommand}
            onChange={(e) => setTextCommand(e.target.value)}
            placeholder={t.voiceNavTypePlaceholder}
            aria-label={t.voiceNavTypePlaceholder}
            style={{
              flex: 1,
              minWidth: '220px',
              minHeight: '48px',
              padding: '10px 14px',
              fontSize: '1.05rem',
              borderRadius: '14px',
              border: '1.5px solid var(--memora-border)',
              background: 'var(--memora-bg)',
            }}
          />
          <AccessibleButton
            type="submit"
            variant="secondary"
            compact
            disabled={processing || !textCommand.trim()}
          >
            <Send size={18} aria-hidden="true" />
            {t.send}
          </AccessibleButton>
        </form>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {quickCommands.map((qc) => (
            <AccessibleButton
              key={qc.label}
              variant="warm"
              compact
              disabled={processing || listening}
              onClick={() => submitCommand({ text: qc.command })}
            >
              {qc.icon}
              {qc.label}
            </AccessibleButton>
          ))}
        </div>
      </div>

      {micDenied && (
        <PatientErrorState
          title={t.micDeniedTitle}
          description={t.micDeniedDesc}
          onRetry={startVoiceCapture}
        />
      )}

      {errorMsg && !micDenied && (
        <PatientErrorState
          title={t.connectionErrorTitle}
          description={errorMsg}
          onRetry={() => setErrorMsg(null)}
        />
      )}

      {/* Visual Confirmation & Disambiguation Banner */}
      {lastVoiceResult && (
        <div
          role="status"
          aria-live="polite"
          className="memora-card"
          style={{
            padding: '16px 20px',
            background:
              lastVoiceResult.status === 'ambiguous'
                ? 'var(--memora-warm-accent)'
                : 'var(--memora-secondary)',
            display: 'grid',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div style={{ display: 'grid', gap: '4px' }}>
              {lastVoiceResult.transcript && (
                <div className="memora-secondary-text" style={{ fontWeight: 600 }}>
                  {t.voiceNavHeardLabel}: “{lastVoiceResult.transcript}”
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {lastVoiceResult.status === 'ambiguous' ? (
                  <HelpCircle size={20} style={{ color: 'var(--memora-primary)', flexShrink: 0 }} aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={20} style={{ color: 'var(--memora-primary)', flexShrink: 0 }} aria-hidden="true" />
                )}
                <span className="memora-body" style={{ fontWeight: 600 }}>
                  {lastVoiceResult.confirmation_text}
                </span>
              </div>
            </div>

            <AccessibleButton
              variant="surface"
              compact
              aria-label={t.voiceNavDismiss}
              onClick={() => setLastVoiceResult(null)}
            >
              <X size={18} aria-hidden="true" />
            </AccessibleButton>
          </div>

          {lastVoiceResult.candidates.length > 0 && (
            <div style={{ display: 'grid', gap: '10px' }}>
              <div className="memora-secondary-text" style={{ fontWeight: 700 }}>
                {t.voiceNavClarifyTitle}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                {lastVoiceResult.candidates.map((cand) => (
                  <AccessibleButton
                    key={cand.id}
                    variant="primary"
                    compact
                    onClick={() => handleCandidateSelect(cand)}
                  >
                    <UserRound size={18} aria-hidden="true" />
                    <span>
                      {cand.label}
                      {cand.subtitle ? ` (${cand.subtitle})` : ''}
                    </span>
                  </AccessibleButton>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
