import { Link } from 'react-router-dom';
import { ArrowRight, AudioLines, CirclePlay, Pause, Play, ShieldCheck } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { useState } from 'react';
import { MemoryButterfly } from './MemoryButterfly';

export function HeroSection() {
  const { language } = useAppContext();
  const [paused, setPaused] = useState(false);
  const motionLabel = language === 'te'
    ? (paused ? 'యానిమేషన్ ప్రారంభించండి' : 'యానిమేషన్ ఆపండి')
    : (paused ? 'Play animation' : 'Pause animation');
  const t = landingTranslations[language];

  return (
    <section id="top" className="lp-hero" aria-labelledby="lp-hero-heading">
      <svg className="lp-current" viewBox="0 0 1440 400" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => (
          <path key={i} d={`M-10 ${240 + i * 4} C400 ${530 - i * 8} 760 ${100 + i * 12} 1080 ${245 + i * 2} Q1320 ${305 - i * 4} 1460 ${5 + i * 7}`} />
        ))}
      </svg>
      <div className="lp-container lp-hero-grid">
        <div className="lp-hero-copy">
          <p className="lp-hero-pill">
            <AudioLines size={21} aria-hidden="true" />
            {t.hero.eyebrow}
          </p>
          <h1 id="lp-hero-heading" className="lp-hero-headline">
            {t.hero.headline}
          </h1>
          <p className="lp-hero-subheadline">{t.hero.subheadline}</p>

          <div className="lp-hero-ctas">
            <Link to="/register" className="lp-btn lp-btn--primary lp-btn--lg">
              {t.hero.primaryCta}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <a href="#preview" className="lp-btn lp-btn--secondary lp-btn--lg">
              <CirclePlay size={18} aria-hidden="true" />
              {t.hero.secondaryCta}
            </a>
          </div>

          <div className="lp-hero-trust-note">
            <ShieldCheck size={20} aria-hidden="true" />
            <span>{t.hero.trustNote}</span>
          </div>
        </div>

        <div className="lp-hero-visual" aria-hidden="true">
          <MemoryButterfly paused={paused} />
        </div>
        <button type="button" className="lp-motion" aria-label={motionLabel}
          title={motionLabel} onClick={() => setPaused(!paused)}>
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
      </div>
    </section>
  );
}
