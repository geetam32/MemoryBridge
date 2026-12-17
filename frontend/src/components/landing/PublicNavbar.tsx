import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { useAuth } from '../../features/auth/useAuth';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { MemoraLogo } from '../brand/MemoraLogo';

export function PublicNavbar() {
  const { language, setLanguage } = useAppContext();
  const { user } = useAuth();
  const t = landingTranslations[language];

  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!menuOpen) {
      if (wasOpenRef.current) {
        triggerRef.current?.focus();
      }
      wasOpenRef.current = false;
      return;
    }

    wasOpenRef.current = true;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  const navLinks = [
    { href: '#top', label: t.nav.home },
    { href: '#features', label: t.nav.features },
    { href: '#how-it-works', label: t.nav.howItWorks },
    { href: '#about', label: t.nav.about },
  ];

  return (
    <>
      <a href="#main-content" className="lp-skip-link">
        {t.nav.skipToContent}
      </a>

      <header className="lp-nav-header">
        <div className="lp-container lp-nav-bar">
          <a href="#top" className="lp-nav-brand" aria-label="Memora">
            <MemoraLogo variant="light" size="md" />
          </a>

          <nav aria-label="Primary navigation">
            <ul className="lp-nav-links">
              {navLinks.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="lp-nav-link">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="lp-nav-actions">
            <div className="lp-lang-toggle" role="group" aria-label="Language">
              <button
                type="button"
                className="lp-lang-btn"
                aria-pressed={language === 'en'}
                onClick={() => setLanguage('en')}
              >
                English
              </button>
              <button
                type="button"
                className="lp-lang-btn"
                aria-pressed={language === 'te'}
                onClick={() => setLanguage('te')}
              >
                తెలుగు
              </button>
            </div>

            <Link to="/patient" className="lp-btn lp-btn--forest lp-btn--sm">
              {t.nav.patientAccess}
            </Link>

            {user ? (
              <Link to="/caregiver/dashboard" className="lp-btn lp-btn--primary lp-btn--sm">
                {t.nav.dashboardShortcut}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="lp-btn lp-btn--secondary lp-btn--sm">
                  {t.nav.signIn}
                </Link>
                <Link to="/register" className="lp-btn lp-btn--primary lp-btn--sm">
                  {t.nav.getStarted}
                </Link>
              </>
            )}
          </div>

          <button
            ref={triggerRef}
            type="button"
            className="lp-nav-mobile-trigger"
            aria-expanded={menuOpen}
            aria-controls="lp-mobile-drawer"
            aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>

        <div id="lp-mobile-drawer" className="lp-mobile-drawer" hidden={!menuOpen}>
          <nav aria-label="Mobile navigation">
            <ul className="lp-mobile-nav-list">
              {navLinks.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="lp-mobile-nav-link"
                    onClick={() => setMenuOpen(false)}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="lp-mobile-actions">
            <div className="lp-lang-toggle" role="group" aria-label="Language">
              <button
                type="button"
                className="lp-lang-btn"
                aria-pressed={language === 'en'}
                onClick={() => setLanguage('en')}
              >
                English
              </button>
              <button
                type="button"
                className="lp-lang-btn"
                aria-pressed={language === 'te'}
                onClick={() => setLanguage('te')}
              >
                తెలుగు
              </button>
            </div>

            <Link
              to="/patient"
              className="lp-btn lp-btn--forest"
              onClick={() => setMenuOpen(false)}
            >
              {t.nav.patientAccess}
            </Link>

            {user ? (
              <Link
                to="/caregiver/dashboard"
                className="lp-btn lp-btn--primary"
                onClick={() => setMenuOpen(false)}
              >
                {t.nav.dashboardShortcut}
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="lp-btn lp-btn--secondary"
                  onClick={() => setMenuOpen(false)}
                >
                  {t.nav.signIn}
                </Link>
                <Link
                  to="/register"
                  className="lp-btn lp-btn--primary"
                  onClick={() => setMenuOpen(false)}
                >
                  {t.nav.getStarted}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
