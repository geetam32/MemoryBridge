import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { MemoraLogo } from '../brand/MemoraLogo';

export function TrustFaqFooter() {
  const { language } = useAppContext();
  const t = landingTranslations[language];

  const [openFaqId, setOpenFaqId] = useState<string | null>(t.faq.items[0]?.id ?? null);
  const faqButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleFaqKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = t.faq.items.length;
    if (count === 0) return;

    let targetIndex: number | null = null;
    if (event.key === 'ArrowDown') {
      targetIndex = (index + 1) % count;
    } else if (event.key === 'ArrowUp') {
      targetIndex = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = count - 1;
    }

    if (targetIndex !== null) {
      event.preventDefault();
      faqButtonRefs.current[targetIndex]?.focus();
    }
  };

  return (
    <>
      {/* Privacy, Safety & Trust */}
      <section id="about" className="lp-section" aria-labelledby="lp-trust-heading">
        <div className="lp-container">
          <div className="lp-section-header">
            <p className="lp-section-kicker">{t.trust.eyebrow}</p>
            <h2 id="lp-trust-heading" className="lp-section-title">
              {t.trust.title}
            </h2>
            <p className="lp-section-subtitle">{t.trust.subtitle}</p>
          </div>

          <div className="lp-trust-grid">
            {t.trust.principles.map((principle) => (
              <article key={principle.title} className="lp-trust-card">
                <div className="lp-trust-head">
                  <h3 className="lp-bento-title" style={{ marginBottom: 0 }}>
                    {principle.title}
                  </h3>
                  <span
                    className={
                      principle.status === 'implemented'
                        ? 'lp-status lp-status--implemented'
                        : 'lp-status lp-status--planned'
                    }
                  >
                    {t.preview.statusLabels[principle.status]}
                  </span>
                </div>
                <p className="lp-bento-desc">{principle.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Accessible FAQ Accordion */}
      <section className="lp-section lp-section--warm" aria-labelledby="lp-faq-heading">
        <div className="lp-container lp-faq-layout">
          <div className="lp-how-sticky">
            <p className="lp-section-kicker">{t.faq.eyebrow}</p>
            <h2 id="lp-faq-heading" className="lp-section-title">
              {t.faq.title}
            </h2>
            <p className="lp-section-subtitle">{t.faq.subtitle}</p>
          </div>

          <div className="lp-faq-list">
            {t.faq.items.map((item, index) => {
              const isOpen = openFaqId === item.id;
              const triggerId = `lp-faq-trigger-${item.id}`;
              const panelId = `lp-faq-panel-${item.id}`;

              return (
                <div key={item.id} className="lp-faq-item">
                  <h3 style={{ margin: 0 }}>
                    <button
                      ref={(el) => {
                        faqButtonRefs.current[index] = el;
                      }}
                      id={triggerId}
                      type="button"
                      className="lp-faq-trigger"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      onKeyDown={(e) => handleFaqKeyDown(e, index)}
                    >
                      <span>{item.question}</span>
                      <ChevronDown size={20} className="lp-faq-chevron" aria-hidden="true" />
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    className="lp-faq-panel"
                    hidden={!isOpen}
                  >
                    <p>{item.answer}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Team Spirit / HackOverflow 2K26 Footer */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-grid">
            <div>
              <MemoraLogo variant="dark" size="md" showTagline />
              <p className="lp-footer-desc">
                <strong>{t.teamFooter.teamName}</strong> • {t.teamFooter.eventName}
              </p>
              <p className="lp-footer-desc">{t.teamFooter.teamDescription}</p>
            </div>

            <div>
              <h2 className="lp-footer-heading">{t.teamFooter.navHeading}</h2>
              <ul className="lp-footer-list">
                <li>
                  <a href="#top" className="lp-footer-link">
                    {t.nav.home}
                  </a>
                </li>
                <li>
                  <a href="#preview" className="lp-footer-link">
                    {t.hero.secondaryCta}
                  </a>
                </li>
                <li>
                  <a href="#features" className="lp-footer-link">
                    {t.nav.features}
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="lp-footer-link">
                    {t.nav.howItWorks}
                  </a>
                </li>
                <li>
                  <a href="#about" className="lp-footer-link">
                    {t.nav.about}
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="lp-footer-heading">{t.teamFooter.routesHeading}</h2>
              <ul className="lp-footer-list">
                <li>
                  <Link to="/patient" className="lp-footer-link">
                    {t.nav.patientAccess}
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="lp-footer-link">
                    {t.nav.signIn}
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="lp-footer-link">
                    {t.nav.getStarted}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="lp-footer-bottom">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={16} aria-hidden="true" />
              {t.teamFooter.disclaimer}
            </span>
            <span>{t.teamFooter.copyright}</span>
          </div>
        </div>
      </footer>
    </>
  );
}
