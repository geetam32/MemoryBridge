import { BookHeart, Clock, Compass, HeartHandshake, Users } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';

const CHALLENGE_ICONS = [Users, Clock, Compass, HeartHandshake, BookHeart];

export function ProblemSolutionSection() {
  const { language } = useAppContext();
  const t = landingTranslations[language];

  return (
    <section className="lp-section lp-section--warm" aria-labelledby="lp-problem-heading">
      <div className="lp-container">
        <div className="lp-section-header">
          <p className="lp-eyebrow">{t.problemSolution.eyebrow}</p>
          <h2 id="lp-problem-heading" className="lp-section-title">
            {t.problemSolution.title}
          </h2>
          <p className="lp-section-subtitle">{t.problemSolution.subtitle}</p>
        </div>

        <div className="lp-challenge-grid">
          {t.problemSolution.challenges.map((challenge, idx) => {
            const Icon = CHALLENGE_ICONS[idx % CHALLENGE_ICONS.length];
            return (
              <article key={challenge.title} className="lp-challenge-card">
                <div className="lp-challenge-icon" aria-hidden="true">
                  <Icon size={20} />
                </div>
                <h3 className="lp-challenge-title">{challenge.title}</h3>
                <p className="lp-challenge-desc">{challenge.description}</p>
              </article>
            );
          })}
        </div>

        <div className="lp-positioning-banner">
          <h3 className="lp-positioning-title">{t.problemSolution.positioningTitle}</h3>
          <p className="lp-positioning-body">{t.problemSolution.positioningBody}</p>
        </div>
      </div>
    </section>
  );
}
