import { useAppContext } from '../../app/providers';
import { landingTranslations, type CapabilityStatus } from '../../lib/i18n/landingTranslations';

function statusClass(status: CapabilityStatus): string {
  if (status === 'implemented') return 'lp-status lp-status--implemented';
  if (status === 'prototype') return 'lp-status lp-status--prototype';
  return 'lp-status lp-status--planned';
}

export function FeatureShowcaseSection() {
  const { language } = useAppContext();
  const t = landingTranslations[language];

  return (
    <section id="features" className="lp-section" aria-labelledby="lp-features-heading">
      <div className="lp-container">
        <div className="lp-section-header">
          <p className="lp-eyebrow">{t.features.eyebrow}</p>
          <h2 id="lp-features-heading" className="lp-section-title">
            {t.features.title}
          </h2>
          <p className="lp-section-subtitle">{t.features.subtitle}</p>
        </div>

        <div className="lp-features-grid">
          {t.features.items.map((item) => (
            <article key={item.id} className="lp-feature-card">
              <div className="lp-feature-card-top">
                <span className="lp-feature-tag">{item.tag}</span>
                <span className={statusClass(item.status)}>
                  {t.preview.statusLabels[item.status]}
                </span>
              </div>
              <h3 className="lp-feature-title">{item.title}</h3>
              <p className="lp-feature-desc">{item.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
