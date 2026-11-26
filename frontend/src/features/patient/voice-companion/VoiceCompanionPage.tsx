import { ArrowLeft, Mic, Pause, Play, Send, Square, Volume2, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AsyncErrorBlock, AsyncLoadingBlock } from '../../../components/ui/AsyncStateBar';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { apiRequest } from '../../../lib/api/client';

interface ConversationTurnResponse {
  transcript: string;
  response_text: string;
  referenced_memory_ids: string[];
  is_uncertain: boolean;
  language: 'en' | 'te' | 'mixed';
  audio_base64: string | null;
  audio_mime_type: string | null;
}

interface ChatItem {
  id: string;
  role: 'patient' | 'companion';
  text: string;
  audioUrl?: string;
}

export function VoiceCompanionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const [language, setLanguage] = useState<'en' | 'te' | 'mixed'>('en');
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const playAudioUrl = (url: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onplay = () => setIsPlaying(true);
    audio.onpause = () => setIsPlaying(false);
    audio.onended = () => setIsPlaying(false);
    audio.play().catch(() => {});
  };

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
    }
  };

  const sendTurn = async (opts: { audioBlob?: Blob; text?: string }) => {
    if (!sessionId) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append('session_id', sessionId);
      form.append('language', language);
      form.append('synthesize_speech', 'true');
      if (opts.text) form.append('text', opts.text);
      if (opts.audioBlob) form.append('audio', opts.audioBlob, 'utterance.webm');

      const res = await apiRequest<ConversationTurnResponse>(`/api/v1/conversation/turn${tokenQs}`, {
        method: 'POST',
        body: form,
      });

      let audioUrl: string | undefined;
      if (res.audio_base64 && res.audio_mime_type) {
        audioUrl = `data:${res.audio_mime_type};base64,${res.audio_base64}`;
      }

      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-p`, role: 'patient', text: res.transcript },
        { id: `${Date.now()}-c`, role: 'companion', text: res.response_text, audioUrl },
      ]);

      if (audioUrl) {
        playAudioUrl(audioUrl);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reach companion. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    cancelledRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (!cancelledRef.current && chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          sendTurn({ audioBlob: blob });
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorMsg('Microphone permission is required for voice input, or you can type below.');
    }
  };

  const stopAndSendRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const msg = textInput.trim();
    setTextInput('');
    sendTurn({ text: msg });
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-5)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <Link to={`/experience/${sessionId}${tokenQs}`}>
          <Button variant="soft" size="lg">
            <ArrowLeft size={20} aria-hidden="true" /> Back
          </Button>
        </Link>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {(['en', 'te', 'mixed'] as const).map((lang) => (
            <Button
              key={lang}
              variant={language === lang ? 'primary' : 'soft'}
              size="lg"
              onClick={() => setLanguage(lang)}
            >
              {lang === 'en' ? 'English' : lang === 'te' ? 'తెలుగు (Telugu)' : 'Tenglish'}
            </Button>
          ))}
        </div>
      </div>

      {errorMsg && <AsyncErrorBlock message={errorMsg} />}

      <Card>
        <div style={{ display: 'grid', gap: 'var(--space-5)' }}>
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ margin: 0, fontSize: '1.8rem' }}>Reminiscence Companion</h1>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '1.05rem', marginTop: '6px' }}>
              Press to speak or type below. Only caregiver-approved memories are shared.
            </p>
          </div>

          {/* Push-to-Talk Controls (never continuous listening) */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
            {!recording ? (
              <Button variant="primary" size="xl" onClick={startRecording} disabled={sending}>
                <Mic size={24} aria-hidden="true" /> Tap to Speak
              </Button>
            ) : (
              <>
                <Button variant="primary" size="xl" onClick={stopAndSendRecording}>
                  <Square size={22} aria-hidden="true" /> Recording... Tap to Send
                </Button>
                <Button variant="danger" size="xl" onClick={cancelRecording}>
                  <X size={22} aria-hidden="true" /> Cancel
                </Button>
              </>
            )}

            {isPlaying && (
              <Button variant="soft" size="xl" onClick={stopPlayback}>
                <Pause size={22} aria-hidden="true" /> Stop Audio
              </Button>
            )}
          </div>

          {sending && <AsyncLoadingBlock label="Listening and preparing a gentle response..." />}

          {/* Conversation History */}
          {messages.length > 0 && (
            <div style={{ display: 'grid', gap: '12px', maxHeight: '360px', overflowY: 'auto', padding: '4px' }}>
              {messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    padding: '14px 18px',
                    borderRadius: 'var(--radius-lg)',
                    background: m.role === 'patient' ? 'var(--color-pastel-cyan)' : 'var(--color-soft-lavender)',
                    justifySelf: m.role === 'patient' ? 'end' : 'start',
                    maxWidth: '85%',
                  }}
                >
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                    {m.role === 'patient' ? 'You' : 'Companion'}
                  </div>
                  <div style={{ fontSize: '1.15rem', lineHeight: 1.55 }}>{m.text}</div>
                  {m.audioUrl && (
                    <div style={{ marginTop: '8px' }}>
                      <Button variant="ghost" size="sm" onClick={() => playAudioUrl(m.audioUrl!)}>
                        <Volume2 size={16} aria-hidden="true" /> <Play size={14} aria-hidden="true" /> Replay Voice
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Text Fallback */}
          <form onSubmit={handleTextSubmit} style={{ display: 'flex', gap: '10px' }}>
            <input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Or type your message here..."
              aria-label="Type your message"
              style={{
                flex: 1,
                padding: '14px 16px',
                fontSize: '1.1rem',
                borderRadius: 'var(--radius-md)',
                border: '2px solid var(--color-light-grey)',
              }}
            />
            <Button type="submit" variant="primary" size="lg" disabled={sending}>
              <Send size={20} aria-hidden="true" /> Send
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
