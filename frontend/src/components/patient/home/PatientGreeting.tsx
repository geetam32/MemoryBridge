import { Calendar, Eye, EyeOff } from 'lucide-react';
import { formatPatientDate } from '../../../lib/i18n/patientTranslations';
import { usePatientContext } from '../PatientContext';

export function PatientGreeting({
  patientName,
  orientationMessage,
}: {
  patientName?: string;
  orientationMessage?: string;
}) {
  const { language, t, showOrientation, toggleOrientation } = usePatientContext();
  const formattedDate = formatPatientDate(language);

  return (
    <section
      aria-label="Greeting"
      style={{
        display: 'grid',
        gap: '10px',
        textAlign: 'center',
        justifyItems: 'center',
        paddingBottom: '8px',
      }}
    >
      <h1 className="memora-h1">
        {patientName ? `${t.greetingHello}, ${patientName}.` : `${t.greetingHello}.`}
      </h1>

      {showOrientation && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 16px',
            borderRadius: '9999px',
            background: 'var(--memora-warm-accent)',
            border: '1px solid var(--memora-border)',
            fontSize: '1.05rem',
            color: 'var(--memora-text-primary)',
            fontWeight: 500,
          }}
        >
          <Calendar size={18} style={{ color: 'var(--memora-primary)' }} aria-hidden="true" />
          <span>{formattedDate}</span>
        </div>
      )}

      {showOrientation && orientationMessage && (
        <p className="memora-body" style={{ margin: 0, color: 'var(--memora-text-secondary)', maxWidth: '640px' }}>
          {orientationMessage}
        </p>
      )}

      <p className="memora-body" style={{ margin: '4px 0 0', color: 'var(--memora-text-secondary)' }}>
        {t.greetingPrompt}
      </p>

      <button
        type="button"
        onClick={toggleOrientation}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--memora-text-secondary)',
          fontSize: '0.92rem',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 10px',
          borderRadius: '8px',
        }}
      >
        {showOrientation ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
        {showOrientation ? t.hideOrientation : t.showOrientation}
      </button>
    </section>
  );
}
