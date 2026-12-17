import { useState } from 'react';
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
  const [selectedModeIndex, setSelectedModeIndex] = useState(0);

  const activeMode = t.modes.items[selectedModeIndex] ?? t.modes.items[0];

  return (
    <>
      {/* Architecture Section */}
      <section className="lp-section lp-section--warm" aria-labelledby="lp-arch-heading">
        <div className="lp-container">
          <div className="lp-section-header">
            <div className="lp-preview-eyebrow-row">
              <p className="lp-section-kicker" style={{ marginBottom: 0 }}>
                {t.architecture.eyebrow}
              </p>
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

      {/* How Memora Works (6 Sequential Steps on Vertical Rail) */}
      <section id="how-it-works" className="lp-section" aria-labelledby="lp-how-heading">
        <div className="lp-container lp-how-layout">
          <div className="lp-how-sticky">
            <p className="lp-section-kicker">{t.howItWorks.eyebrow}</p>
            <h2 id="lp-how-heading" className="lp-section-title">
              {t.howItWorks.title}
            </h2>
            <p className="lp-section-subtitle">{t.howItWorks.subtitle}</p>
          </div>

          <div className="lp-timeline">
            {t.howItWorks.steps.map((step) => (
              <article key={step.stepNumber} className="lp-timeline-item">
                <span className="lp-timeline-dot" aria-hidden="true">
                  {step.stepNumber}
                </span>
                <div className="lp-timeline-head">
                  <h3 className="lp-timeline-title">{step.title}</h3>
                  <span className={statusClass(step.status)}>
                    {t.preview.statusLabels[step.status]}
                  </span>
                </div>
                <p className="lp-bento-desc">{step.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 4 Interaction Modes — Interactive Selector + Visual Stage */}
      <section className="lp-section lp-section--linen" aria-labelledby="lp-modes-heading">
        <div className="lp-container">
          <div className="lp-section-header">
            <p className="lp-section-kicker">{t.modes.eyebrow}</p>
            <h2 id="lp-modes-heading" className="lp-section-title">
              {t.modes.title}
            </h2>
            <p className="lp-section-subtitle">{t.modes.subtitle}</p>
          </div>

          <div className="lp-modes-layout">
            <div className="lp-modes-list" role="group" aria-label={t.modes.title}>
              {t.modes.items.map((mode, idx) => (
                <button
                  key={mode.id}
                  type="button"
                  className="lp-mode-btn"
                  aria-pressed={selectedModeIndex === idx}
                  onClick={() => setSelectedModeIndex(idx)}
                >
                  <div className="lp-mode-btn-top">
                    <span className="lp-mode-title">{mode.title}</span>
                    <span className={statusClass(mode.status)}>
                      {t.preview.statusLabels[mode.status]}
                    </span>
                  </div>
                  <span className="lp-mode-summary">{mode.audience}</span>
                </button>
              ))}
            </div>

            {activeMode && (
              <div className="lp-mode-visual-card">
                <div className="lp-mode-svg-box">
                  <InteractionModesSvg mode={activeMode.id} />
                </div>
                <div className="lp-bento-top">
                  <span className="lp-bento-tag">{activeMode.audience}</span>
                  <span className={statusClass(activeMode.status)}>
                    {t.preview.statusLabels[activeMode.status]}
                  </span>
                </div>
                <h3 className="lp-bento-title" style={{ marginBottom: 0 }}>
                  {activeMode.title}
                </h3>
                <p className="lp-bento-desc">{activeMode.description}</p>
                <p className="lp-mode-care-note">{t.modes.note}</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
