import { useEffect } from 'react';
import { useAppContext } from '../../app/providers';
import { ArchitectureAndModesSection } from '../../components/landing/ArchitectureAndModesSection';
import { FeatureShowcaseSection } from '../../components/landing/FeatureShowcaseSection';
import { HeroSection } from '../../components/landing/HeroSection';
import { InteractivePreviewSection } from '../../components/landing/InteractivePreviewSection';
import { ProblemSolutionSection } from '../../components/landing/ProblemSolutionSection';
import { PublicNavbar } from '../../components/landing/PublicNavbar';
import { TrustFaqFooter } from '../../components/landing/TrustFaqFooter';
import '../../styles/landing.css';

export function LandingPage() {
  const { language } = useAppContext();

  useEffect(() => {
    const previousLang = document.documentElement.lang;
    document.documentElement.lang = language;
    return () => {
      document.documentElement.lang = previousLang || 'en';
    };
  }, [language]);

  return (
    <div className="lp-root" data-lang={language}>
      <PublicNavbar />
      <main id="main-content">
        <HeroSection />
        <ProblemSolutionSection />
        <InteractivePreviewSection />
        <FeatureShowcaseSection />
        <ArchitectureAndModesSection />
        <TrustFaqFooter />
      </main>
    </div>
  );
}
