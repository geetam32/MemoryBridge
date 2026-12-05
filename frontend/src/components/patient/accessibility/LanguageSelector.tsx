import { Languages } from 'lucide-react';
import type { PatientLanguage } from '../../../types';
import { usePatientContext } from '../PatientContext';

const LANGUAGES: PatientLanguage[] = ['en', 'te', 'mixed'];

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, t } = usePatientContext();

  return (
    <div
      role="group"
      aria-label={t.languageLabel}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '4px',
        borderRadius: '9999px',
        background: 'var(--memora-warm-accent)',
        border: '1.5px solid var(--memora-border)',
        flexWrap: 'wrap',
      }}
    >
      <Languages
        size={18}
        style={{ marginLeft: '8px', marginRight: '2px', color: 'var(--memora-text-secondary)' }}
        aria-hidden="true"
      />
      {LANGUAGES.map((lang) => {
        const selected = language === lang;
        return (
          <button
            key={lang}
            type="button"
            onClick={() => setLanguage(lang)}
            aria-pressed={selected}
            style={{
              minHeight: compact ? '38px' : '44px',
              padding: compact ? '6px 12px' : '8px 14px',
              borderRadius: '9999px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: compact ? '0.92rem' : '1rem',
              background: selected ? 'var(--memora-primary)' : 'transparent',
              color: selected ? '#FFFFFF' : 'var(--memora-text-primary)',
              transition: 'background-color 150ms ease, color 150ms ease',
            }}
          >
            {t.languageNames[lang]}
          </button>
        );
      })}
    </div>
  );
}
