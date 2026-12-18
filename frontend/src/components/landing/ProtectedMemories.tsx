import { useRef } from 'react';
import { ArrowUpRight, HandHeart, LockKeyhole, Mic, ShieldCheck, X } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { GlassMemory } from './GlassMemory';
import '../../styles/protected-memories.css';

export function ProtectedMemories() {
  const { language } = useAppContext();
  const { trust, preview } = landingTranslations[language];
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <section id="privacy" className="privacy" aria-labelledby="lp-trust-heading">
      <div className="lp-container privacy-layout">
        <h2 id="lp-trust-heading">{trust.title} <em>{trust.emphasis}</em></h2>
        <div className="privacy-art" aria-hidden="true">
          <div className="privacy-shadow" />
          <div className="privacy-bead" />
          <div className="privacy-bead" />
          <div className="privacy-bead" />
          <GlassMemory />
          <div className="privacy-lock"><LockKeyhole /></div>
        </div>
        <div className="privacy-copy">
          <ul>
            <li><ShieldCheck />{trust.review}</li>
            <li><Mic />{trust.consent}</li>
            <li><HandHeart />{trust.control}</li>
          </ul>
          <button className="privacy-open" type="button" aria-haspopup="dialog"
            onClick={() => dialog.current?.showModal()}>
            {trust.open}<ArrowUpRight size={20} />
          </button>
        </div>
      </div>
      <dialog className="privacy-dialog" ref={dialog} aria-labelledby="privacy-title">
        <div className="privacy-bar">
          <h3 id="privacy-title">{trust.eyebrow}</h3>
          <button type="button" aria-label={trust.close} onClick={() => dialog.current?.close()}><X /></button>
        </div>
        {trust.principles.map(item => (
          <article key={item.title}>
            <h4>{item.title}</h4>
            <span className={`lp-status lp-status--${item.status}`}>{preview.statusLabels[item.status]}</span>
            <p>{item.description}</p>
          </article>
        ))}
      </dialog>
    </section>
  );
}
