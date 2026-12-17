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
          <p className="lp-section-kicker">{t.features.eyebrow}</p>
          <h2 id="lp-features-heading" className="lp-section-title">
            {t.features.title}
          </h2>
          <p className="lp-section-subtitle">{t.features.subtitle}</p>
        </div>

        <div className="lp-bento-grid">
          {t.features.items.map((item, index) => {
            const cardModifier =
              index === 0
                ? ' lp-bento-card--lead'
                : index === 3
                  ? ' lp-bento-card--forest'
                  : '';

            return (
              <article key={item.id} className={`lp-bento-card${cardModifier}`}>
                <div className="lp-bento-top">
                  <span className="lp-bento-tag">{item.tag}</span>
                  <span className={statusClass(item.status)}>
                    {t.preview.statusLabels[item.status]}
                  </span>
                </div>
                <div>
                  <h3 className="lp-bento-title">{item.title}</h3>
                  <p className="lp-bento-desc">{item.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
