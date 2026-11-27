import { Accessibility, ArrowRight, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_CONFIG } from '../../app/config';
import { useAppContext } from '../../app/providers';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { LanguageToggle } from '../../components/ui/LanguageToggle';

export function LandingPage() {
  const { t } = useAppContext();

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #ffffff 0%, #f5f3ff 45%, #eefafc 100%)' }}>
      <header className="container" style={{ paddingTop: 'var(--space-6)', paddingBottom: 'var(--space-4)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 700, fontSize: '1.25rem' }}>
            <span
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'var(--color-soft-lavender)',
                color: 'var(--color-accent)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <HeartHandshake size={22} aria-hidden="true" />
            </span>
            <span>{APP_CONFIG.BRAND_NAME}</span>
            {APP_CONFIG.IS_TEMPORARY_NAME ? <Badge tone="lavender">Preview</Badge> : null}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
            <LanguageToggle />
            <Link to="/login">
              <Button variant="secondary">{t.signIn}</Button>
            </Link>
            <Link to="/register">
              <Button variant="primary">{t.register}</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="container" style={{ paddingTop: 'var(--space-10)', paddingBottom: 'var(--space-12)' }}>
        <section
          style={{
            display: 'grid',
            gap: 'var(--space-8)',
            alignItems: 'center',
            marginBottom: 'var(--space-12)',
          }}
        >
          <div style={{ maxWidth: '760px', display: 'grid', gap: 'var(--space-5)' }}>
            <Badge tone="mint">Caregiver-approved • English &amp; Telugu</Badge>
            <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3.1rem)', lineHeight: 1.18, margin: 0 }}>
              {t.heroTitle}
            </h1>
            <p style={{ fontSize: '1.15rem', color: 'var(--color-text-secondary)', margin: 0 }}>
              {t.heroSubtitle}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', paddingTop: 'var(--space-2)' }}>
              <Link to="/caregiver/dashboard">
                <Button size="lg" variant="primary">
                  Open Caregiver Dashboard
                  <ArrowRight size={18} aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/caregiver/sessions">
                <Button size="lg" variant="soft">
                  {t.tryPatientPreview}
                </Button>
              </Link>
            </div>
          </div>
        </section>

        <section className="card-grid grid-3" aria-label="Platform principles">
          <Card tone="cyan">
            <ShieldCheck size={24} color="var(--color-info-text)" aria-hidden="true" />
            <h2 style={{ fontSize: '1.15rem', margin: '12px 0 6px' }}>Caregiver-First Control</h2>
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
              Every AI-suggested caption, category, and memory video stays unverified until a caregiver approves it.
            </p>
          </Card>
          <Card tone="peach">
            <Sparkles size={24} color="var(--color-warning-text)" aria-hidden="true" />
            <h2 style={{ fontSize: '1.15rem', margin: '12px 0 6px' }}>Warm Voice Companion</h2>
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
              Gentle, pressure-free reminiscence in English, Telugu, and Tenglish grounded strictly in approved memories.
            </p>
          </Card>
          <Card tone="mint">
            <Accessibility size={24} color="var(--color-success-text)" aria-hidden="true" />
            <h2 style={{ fontSize: '1.15rem', margin: '12px 0 6px' }}>Accessibility Note</h2>
            <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>{t.accessibilityNote}</p>
          </Card>
        </section>
      </main>
    </div>
  );
}
