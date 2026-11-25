import { Headphones, Images, MessageCircleHeart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../../../app/providers';

export function PatientExperiencePage() {
  const { t, selectedPatient } = useAppContext();

  const choices = [
    {
      to: '/experience/demo/memory',
      label: t.viewMemories,
      subtitle: 'Look through approved family photos',
      icon: Images,
      background: 'var(--color-pastel-cyan)',
      iconBg: '#ffffff',
    },
    {
      to: '/experience/demo/memory?mode=listen',
      label: t.listen,
      subtitle: 'Hear a gentle family story',
      icon: Headphones,
      background: 'var(--color-mint)',
      iconBg: '#ffffff',
    },
    {
      to: '/experience/demo/talk',
      label: t.talk,
      subtitle: 'Speak in English, Telugu, or Tenglish',
      icon: MessageCircleHeart,
      background: 'var(--color-soft-lavender)',
      iconBg: '#ffffff',
    },
  ];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-8)', textAlign: 'center' }}>
      <div>
        <h1 style={{ fontSize: 'clamp(1.85rem, 3.5vw, 2.5rem)', margin: '0 0 8px' }}>
          Hello, {selectedPatient.displayName}
        </h1>
        <p style={{ fontSize: '1.3rem', margin: 0, color: 'var(--color-text-secondary)' }}>
          {t.patientWelcome}
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 'var(--space-6)',
        }}
      >
        {choices.map((choice) => {
          const Icon = choice.icon;
          return (
            <Link
              key={choice.label}
              to={choice.to}
              style={{
                textDecoration: 'none',
                background: choice.background,
                color: 'var(--color-text-primary)',
                borderRadius: 'var(--radius-xl)',
                padding: 'var(--space-8) var(--space-6)',
                minHeight: '220px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '14px',
                boxShadow: 'var(--shadow-md)',
                border: '2px solid rgba(30, 41, 59, 0.12)',
                transition: 'transform var(--transition-fast)',
              }}
            >
              <span
                style={{
                  width: '68px',
                  height: '68px',
                  borderRadius: 'var(--radius-pill)',
                  background: choice.iconBg,
                  color: 'var(--color-accent)',
                  display: 'grid',
                  placeItems: 'center',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <Icon size={34} aria-hidden="true" />
              </span>
              <span style={{ fontSize: '1.5rem', fontWeight: 700 }}>{choice.label}</span>
              <span style={{ fontSize: '1.05rem', color: 'var(--color-text-secondary)' }}>
                {choice.subtitle}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
