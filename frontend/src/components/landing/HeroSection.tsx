import { Link } from 'react-router-dom';
import { ArrowRight, Compass, ShieldCheck } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { HeroMemoryAlbumSvg } from './illustrations/HeroMemoryAlbumSvg';

export function HeroSection() {
  const { language } = useAppContext();
  const t = landingTranslations[language];

  return (
    <section id="top" className="lp-hero" aria-labelledby="lp-hero-heading">
      <div className="lp-container lp-hero-grid">
        <div className="lp-hero-copy">
          <p className="lp-hero-pill">
            <span className="lp-hero-pill-dot" aria-hidden="true" />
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
              <Compass size={18} aria-hidden="true" />
              {t.hero.secondaryCta}
            </a>
          </div>

          <div className="lp-hero-trust-note">
            <ShieldCheck size={20} aria-hidden="true" />
            <span>{t.hero.trustNote}</span>
          </div>
        </div>

        <div className="lp-hero-visual">
          <div className="lp-hero-frame">
            <HeroMemoryAlbumSvg className="lp-hero-svg" />
          </div>
          <div className="lp-hero-caption">
            <span>{t.hero.albumCaption}</span>
            <strong>{t.hero.albumDate}</strong>
          </div>
        </div>
      </div>
    </section>
  );
}
