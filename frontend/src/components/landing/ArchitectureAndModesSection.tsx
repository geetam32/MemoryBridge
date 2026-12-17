import { useAppContext } from '../../app/providers';
import { landingTranslations, type CapabilityStatus } from '../../lib/i18n/landingTranslations';
import { ArchitectureDiagramSvg } from './illustrations/ArchitectureDiagramSvg';
import { InteractionModesSvg } from './illustrations/InteractionModesSvg';

function statusClass(status: CapabilityStatus): string {
  if (status === 'implemented') return 'lp-status lp-status--implemented';
  if (status === 'prototype') return 'lp-status lp-status--prototype';
  return 'lp-status lp-status--planned';
}

export function ArchitectureAndModesSection() {
  const { language } = useAppContext();
  const t = landingTranslations[language];

  return (
    <>
      {/* Architecture Section */}
      <section className="lp-section lp-section--warm" aria-labelledby="lp-arch-heading">
        <div className="lp-container">
          <div className="lp-section-header">
            <div className="lp-preview-eyebrow-row">
              <p className="lp-eyebrow">{t.architecture.eyebrow}</p>
              <span className="lp-status lp-status--planned">{t.architecture.visionBadge}</span>
            </div>
            <h2 id="lp-arch-heading" className="lp-section-title">
              {t.architecture.title}
            </h2>
            <p className="lp-section-subtitle">{t.architecture.subtitle}</p>
          </div>

          <div className="lp-arch-layout">
            <div className="lp-arch-diagram-card">
              <ArchitectureDiagramSvg />
            </div>

            <div>
              <div className="lp-arch-nodes">
                {t.architecture.nodes.map((node) => (
                  <article key={node.id} className="lp-arch-node">
                    <div className="lp-arch-node-head">
                      <h3 className="lp-arch-node-title">{node.title}</h3>
                      <span className={statusClass(node.status)}>
                        {t.preview.statusLabels[node.status]}
                      </span>
                    </div>
                    <p className="lp-arch-node-role">{node.role}</p>
                  </article>
                ))}
              </div>
              <p className="lp-arch-disclaimer">{t.architecture.disclaimer}</p>
            </div>
          </div>
        </div>
      </section>

      {/* How Memora Works (6 Steps) */}
      <section id="how-it-works" className="lp-section" aria-labelledby="lp-how-heading">
        <div className="lp-container">
          <div className="lp-section-header">
            <p className="lp-eyebrow">{t.howItWorks.eyebrow}</p>
            <h2 id="lp-how-heading" className="lp-section-title">
              {t.howItWorks.title}
            </h2>
            <p className="lp-section-subtitle">{t.howItWorks.subtitle}</p>
          </div>

          <div className="lp-steps-grid">
            {t.howItWorks.steps.map((step) => (
              <article key={step.stepNumber} className="lp-step-card">
                <div className="lp-step-head">
                  <span className="lp-step-num" aria-hidden="true">
                    {step.stepNumber}
                  </span>
                  <span className={statusClass(step.status)}>
                    {t.preview.statusLabels[step.status]}
                  </span>
                </div>
                <h3 className="lp-feature-title">{step.title}</h3>
                <p className="lp-feature-desc">{step.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 4 Interaction Modes */}
      <section className="lp-section lp-section--sand" aria-labelledby="lp-modes-heading">
        <div className="lp-container">
          <div className="lp-section-header">
            <p className="lp-eyebrow">{t.modes.eyebrow}</p>
            <h2 id="lp-modes-heading" className="lp-section-title">
              {t.modes.title}
            </h2>
            <p className="lp-section-subtitle">{t.modes.subtitle}</p>
          </div>

          <div className="lp-modes-grid">
            {t.modes.items.map((mode) => (
              <article key={mode.id} className="lp-mode-card">
                <div className="lp-mode-svg-box">
                  <InteractionModesSvg mode={mode.id} />
                </div>
                <div className="lp-feature-card-top">
                  <p className="lp-mode-audience">{mode.audience}</p>
                  <span className={statusClass(mode.status)}>
                    {t.preview.statusLabels[mode.status]}
                  </span>
                </div>
                <h3 className="lp-feature-title">{mode.title}</h3>
                <p className="lp-feature-desc">{mode.description}</p>
              </article>
            ))}
          </div>

          <p className="lp-modes-note">{t.modes.note}</p>
        </div>
      </section>
    </>
  );
}
