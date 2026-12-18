import { Mic, Square, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';

interface AudioRecorderInputProps {
  label: string;
  existingUrl?: string | null;
  selectedFile: File | null;
  onFileChange: (file: File | null) => void;
  onClearExisting?: () => void;
}

export function AudioRecorderInput({
  label,
  existingUrl,
  selectedFile,
  onFileChange,
  onClearExisting,
}: AudioRecorderInputProps) {
  const [recording, setRecording] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startRecording = async () => {
    setRecordError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecordError('Microphone recording is not supported in this browser. You can upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `voice-message-${Date.now()}.${ext}`, { type });
        onFileChange(file);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setRecording(false);
      };

      recorder.start();
      setRecording(true);
    } catch {
      setRecordError('Microphone permission was declined or unavailable. You can still upload an audio file.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const activeAudioUrl = previewUrl || existingUrl || null;

  return (
    <div style={{ display: 'grid', gap: '10px' }}>
      <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>{label}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        {!recording ? (
          <Button type="button" variant="secondary" size="sm" onClick={startRecording}>
            <Mic size={16} aria-hidden="true" />
            Record Voice
          </Button>
        ) : (
          <Button type="button" variant="danger" size="sm" onClick={stopRecording}>
            <Square size={14} aria-hidden="true" />
            Stop Recording
          </Button>
        )}

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '7px 14px',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            color: 'var(--color-text-primary)',
            fontSize: '0.875rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <Upload size={15} aria-hidden="true" />
          Upload Audio
          <input
            type="file"
            accept="audio/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              if (file) onFileChange(file);
            }}
          />
        </label>

        {(selectedFile || existingUrl) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onFileChange(null);
              onClearExisting?.();
            }}
          >
            <Trash2 size={14} aria-hidden="true" />
            Remove
          </Button>
        )}
      </div>

      {recordError && (
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--danger-fg, #b42318)' }}>{recordError}</p>
      )}

      {activeAudioUrl && (
        <audio controls src={activeAudioUrl} style={{ width: '100%', height: '38px' }}>
          Your browser does not support audio playback.
        </audio>
      )}
    </div>
  );
}
