import { Languages } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { Button } from './Button';

export function LanguageToggle() {
  const { language, setLanguage, t } = useAppContext();

  return (
    <div
      role="group"
      aria-label={t.languageLabel}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px',
        borderRadius: 'var(--radius-pill)',
        background: 'var(--color-light-grey)',
      }}
    >
      <Languages size={16} style={{ marginLeft: '8px', color: 'var(--color-text-secondary)' }} aria-hidden="true" />
      <Button
        size="sm"
        variant={language === 'en' ? 'primary' : 'ghost'}
        onClick={() => setLanguage('en')}
        aria-pressed={language === 'en'}
        style={{ borderRadius: 'var(--radius-pill)', padding: '5px 12px' }}
      >
        English
      </Button>
      <Button
        size="sm"
        variant={language === 'te' ? 'primary' : 'ghost'}
        onClick={() => setLanguage('te')}
        aria-pressed={language === 'te'}
        style={{ borderRadius: 'var(--radius-pill)', padding: '5px 12px' }}
      >
        తెలుగు
      </Button>
    </div>
  );
}
