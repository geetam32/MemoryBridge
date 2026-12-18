import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { MemoryButterfly } from './MemoryButterfly';
import { ProtectedMemories } from './ProtectedMemories';
import { AboutFooter } from './AboutFooter';

export function TrustFaqFooter() {
  const { language } = useAppContext();
  const t = landingTranslations[language];

  const [openFaqId, setOpenFaqId] = useState<string | null>(t.faq.items[0]?.id ?? null);
  const faqButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [flutter, setFlutter] = useState(false);
  useEffect(() => {
    if (!openFaqId) {
      setFlutter(false);
      return;
    }
    setFlutter(true);
    const timer = window.setTimeout(() => setFlutter(false), 1800);
    return () => window.clearTimeout(timer);
  }, [openFaqId]);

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
      <ProtectedMemories />

      <section id="faq" className="lp-faq" aria-labelledby="lp-faq-heading">
        <div className="lp-container lp-faq-layout">
          <div className="lp-faq-intro">
            <h2 id="lp-faq-heading">{t.faq.title} <em>{t.faq.emphasis}</em></h2>
            <div className="lp-faq-art" aria-hidden="true">
              <svg viewBox="0 0 450 200" fill="none">
                <path d="M-100 128 C-5 10 89 181 168 130 C219 97 170 47 146 92 C119 48 72 100 142 138 C207 173 234 136 313 70"
                  stroke="currentColor" strokeDasharray="3 8" strokeLinecap="round" strokeWidth="2" />
              </svg>
              <div className="lp-faq-butterfly" data-flutter={flutter}>
                <MemoryButterfly paused={!flutter} />
              </div>
            </div>
          </div>

          <div className="lp-faq-list">
            {t.faq.items.map((item, index) => {
              const isOpen = openFaqId === item.id;
              const triggerId = `lp-faq-trigger-${item.id}`;
              const panelId = `lp-faq-panel-${item.id}`;

              return (
                <div key={item.id} className="lp-faq-item">
                  <h3>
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
                      <span className="lp-faq-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      <span>{item.question}</span>
                      <span className="lp-faq-plus" aria-hidden="true" />
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    className="lp-faq-panel"
                    aria-hidden={!isOpen}
                  >
                    <div><p>{item.answer}</p></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <AboutFooter />
    </>
  );
}
