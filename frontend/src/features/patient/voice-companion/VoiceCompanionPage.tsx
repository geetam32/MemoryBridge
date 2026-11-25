import { ArrowLeft, Mic, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../../../app/providers';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  AsyncStateBar,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useAsyncState } from '../../../hooks/useAsyncDemo';

export function VoiceCompanionPage() {
  const { t, language } = useAppContext();
  const { status, errorMessage, simulateLoad } = useAsyncState('success');
  const [isListening, setIsListening] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [caption, setCaption] = useState(
    language === 'te'
      ? 'నమస్కారం! మనం ఈరోజు విజయవాడ ఇంటి పెరట్లో టీ తాగిన జ్ఞాపకం గురించి మాట్లాడుకుందామా?'
      : 'Hello! Would you like to talk about the evening tea in the Vijayawada courtyard, or look at a coastal walk photo?',
  );

  const handleToggleTalk = () => {
    if (isListening) {
      setIsListening(false);
      setCaption(
        language === 'te'
          ? 'మీరు చెప్పింది చాలా బాగుంది. ఆ సాయంత్రం గురించి ఇంకేమైనా గుర్తుందా?'
          : 'That sounds lovely. Take your time—would you like to hear more about that afternoon?',
      );
    } else {
      setIsListening(true);
    }
  };

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    setCaption(`You shared: "${textInput.trim()}". Thank you for sharing that warm memory.`);
    setTextInput('');
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px' }}>
        <Link to="/experience/demo" style={{ textDecoration: 'none' }}>
          <Button variant="secondary" size="lg">
            <ArrowLeft size={20} aria-hidden="true" />
            {t.backHome}
          </Button>
        </Link>
        <AsyncStateBar status={status} onSimulate={simulateLoad} />
      </div>

      {status === 'loading' ? <AsyncLoadingBlock /> : null}
      {status === 'error' ? (
        <AsyncErrorBlock
          message={errorMessage || 'Voice companion is temporarily unavailable.'}
          onRetry={() => simulateLoad('success')}
        />
      ) : null}
      {status === 'empty' ? (
        <EmptyState
          icon={<Mic size={24} />}
          title="No conversation turns yet"
          description="Tap the large Talk button below or type a message whenever you are ready."
        />
      ) : null}

      {status === 'success' ? (
        <Card padding="lg" style={{ display: 'grid', gap: 'var(--space-6)', textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Badge tone="cyan">Grounded in approved memories • English / Telugu / Tenglish</Badge>
          </div>

          {/* Caption Area */}
          <div
            role="region"
            aria-live="polite"
            aria-label="Companion caption"
            style={{
              background: 'var(--color-pastel-cyan)',
              padding: 'var(--space-6)',
              borderRadius: 'var(--radius-lg)',
              fontSize: '1.35rem',
              lineHeight: 1.5,
              color: 'var(--color-text-primary)',
            }}
          >
            {isListening ? t.listeningNow : caption}
          </div>

          {/* Big Push-to-Talk Button */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Button
              size="xl"
              variant={isListening ? 'danger' : 'primary'}
              onClick={handleToggleTalk}
              aria-pressed={isListening}
              style={{
                minWidth: '280px',
                minHeight: '88px',
                borderRadius: 'var(--radius-pill)',
                fontSize: '1.35rem',
              }}
            >
              <Mic size={28} aria-hidden="true" />
              {isListening ? 'Tap to Finish Speaking' : t.pushToTalk}
            </Button>
          </div>

          {/* Text Fallback */}
          <form
            onSubmit={handleTextSubmit}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              maxWidth: '640px',
              width: '100%',
              margin: '0 auto',
            }}
          >
            <label htmlFor="voice-text-fallback" className="sr-only">
              {t.textFallbackPlaceholder}
            </label>
            <input
              id="voice-text-fallback"
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={t.textFallbackPlaceholder}
              style={{
                flex: 1,
                minWidth: '220px',
                padding: '14px 16px',
                fontSize: '1.1rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-border)',
              }}
            />
            <Button type="submit" size="lg" variant="secondary">
              <Send size={18} aria-hidden="true" />
              {t.send}
            </Button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
