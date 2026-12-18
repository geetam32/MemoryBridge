import { ArrowRight, ArrowUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../../app/providers';
import { useAuth } from '../../features/auth/useAuth';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { MemoryButterfly } from './MemoryButterfly';
import '../../styles/about-footer.css';

export function AboutFooter() {
  const { language } = useAppContext();
  const { user } = useAuth();
  const { teamFooter: about, nav } = landingTranslations[language];
  const destination = user ? '/caregiver/dashboard' : '/register';
  const action = user ? nav.dashboardShortcut : nav.getStarted;

  return (
    <footer id="about" className="about-footer">
      <div className="about-finale">
        <svg className="about-light" viewBox="0 0 1440 560" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: 44 }, (_, i) => (
            <path key={i} d={`M-10 ${80+i*6} C340 ${570-i*6} 430 ${90+i*3} 720 250 S1150 ${440-i*9} 1450 ${100+i*6}`} />
          ))}
        </svg>
        <div className="about-butterfly"><MemoryButterfly paused={false} finale /></div>
        <h2>{about.title} <em>{about.emphasis}</em></h2>
        <p>{about.story}</p>
        <Link className="about-start" to={destination}>{action}<ArrowRight size={20} /></Link>
      </div>
      <div className="lp-container">
        <div className="about-columns">
          <div className="about-team">
            <h3>{nav.about} Memora</h3>
            <p>{about.teamDescription}</p>
            <p>{about.teamTitle} <strong>{about.teamName}</strong> · {about.eventName}</p>
          </div>
          <div>
            <h3>{about.navHeading}</h3>
            <a href="#features">{nav.features}</a>
            <a href="#how-it-works">{nav.howItWorks}</a>
            <a href="#privacy">{about.privacy}</a>
            <a href="#faq">{about.faq}</a>
          </div>
          <div>
            <h3>{about.routesHeading}</h3>
            <Link to="/patient">{nav.patientAccess}</Link>
            {!user && <Link to="/login">{nav.signIn}</Link>}
            <Link to={destination}>{action}</Link>
          </div>
          <a className="about-top" href="#top" aria-label={about.back} title={about.back}><ArrowUp /></a>
        </div>
        <svg className="about-wordmark" viewBox="0 0 1200 205" aria-hidden="true">
          <defs>
            <linearGradient id="about-ink">
              <stop stopColor="#8abaff" /><stop offset=".48" stopColor="#c7adff" /><stop offset="1" stopColor="#ffb9da" />
            </linearGradient>
          </defs>
          <text x="0" y="184" textLength="1190" lengthAdjust="spacingAndGlyphs" fill="url(#about-ink)">MEMORA</text>
        </svg>
        <div className="about-legal">
          <span>{about.copyright}</span>
          <span>{about.disclaimer}</span>
        </div>
      </div>
    </footer>
  );
}
