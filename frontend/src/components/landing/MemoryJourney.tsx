import { useEffect, useRef, useState } from 'react';
import { Heart, MapPin, PencilLine, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import '../../styles/journey.css';

export function MemoryJourney() {
  const { language } = useAppContext();
  const { howItWorks: story, nav, problemSolution } = landingTranslations[language];
  const [index, setIndex] = useState(0);
  const rail = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const last = story.steps.length - 1;

  useEffect(() => {
    const section = rail.current!;
    const stage = panel.current!;
    let frame = 0;
    function update() {
      frame = 0;
      const distance = section.offsetHeight - stage.offsetHeight;
      if (!distance) return;
      const { top } = section.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, (74 - top) / distance));
      setIndex(Math.round(progress * last));
      stage.style.setProperty('--progress', String(progress));
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(section);
    window.addEventListener('scroll', schedule, { passive: true });
    schedule();
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
    };
  }, [last]);

  function select(step: number) {
    const section = rail.current!;
    const distance = section.offsetHeight - panel.current!.offsetHeight;
    if (distance > 0) {
      window.scrollTo({
        top: scrollY + section.getBoundingClientRect().top - 74 + distance * step / last,
        behavior: 'instant',
      });
    }
    setIndex(step);
  }

  return (
    <section id="how-it-works" className="journey" ref={rail} aria-labelledby="lp-how-heading">
      <div className="journey-panel" ref={panel} data-step={index}>
        <div className="lp-container journey-grid">
          <h2 id="lp-how-heading">{story.title} <em>{story.emphasis}</em></h2>
          <div className="journey-art" aria-hidden="true">
            <svg viewBox="0 0 600 560" className="journey-trail">
              <path d="M-60 455 C70 540 163 369 61 362 C-17 357 26 531 319 391 S536 38 498 76 S572 170 694 27" />
            </svg>
            <div className="journey-pocket">
              <img src="/demo-images/family.png" alt="" loading="lazy" />
              <img src="/demo-images/m12-ferry.png" alt="" loading="lazy" />
            </div>
            <div className="journey-device">
              <Heart fill="currentColor" />
            </div>
            <div className="journey-print">
              <img src="/demo-images/flower-stall.png" alt="" loading="lazy" />
              <div>{index < 2 ? problemSolution.stories[1][0] : story.caption}</div>
            </div>
            <div className="journey-cover"><Heart />{story.album}</div>
            {index === 1 && (
              <>
                <span className="journey-label journey-people"><Users />{language === 'te' ? 'తల్లీకూతుళ్లు' : 'Mother and daughter'}</span>
                <span className="journey-label journey-place"><MapPin />{problemSolution.stories[1][0]}</span>
                <span className="journey-label journey-draft"><Sparkles />{story.draft}</span>
              </>
            )}
            {index === 2 && <PencilLine className="journey-pencil" />}
            {index === 3 && <span className="journey-label journey-seal"><ShieldCheck />{story.approved}</span>}
          </div>
          <div className="journey-copy">
            <div role="group" aria-label={nav.howItWorks} className="journey-steps">
              {story.steps.map((step, i) => (
                <button key={i} type="button" aria-current={index === i ? 'step' : undefined}
                  aria-label={`${i + 1}. ${step.title}`} title={step.title} onClick={() => select(i)}>
                  {String(i + 1).padStart(2, '0')}
                </button>
              ))}
            </div>
            <div aria-live="polite" aria-atomic="true">
              <div className="journey-text" key={index}>
                <h3>{story.steps[index].title}</h3>
                <p>{story.steps[index].description}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
