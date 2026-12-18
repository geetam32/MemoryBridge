import { useRef, useState } from 'react';
import { Check, Heart, RotateCcw, ShieldCheck, Sparkles, Sun, X } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { syntheticPreviewData } from './syntheticPreviewData';

const photo = '/demo-images/flower-stall.png';

export function ConnectedDevices() {
  const [calm, setCalm] = useState(false);
  const { language } = useAppContext();
  const { preview, problemSolution } = landingTranslations[language];
  const { caregiver, patient } = preview;
  const draft = syntheticPreviewData[language].approvalDraft;
  const [decision, setDecision] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const approved = decision === 'approved';
  const source = useRef<HTMLImageElement>(null);
  const target = useRef<HTMLImageElement>(null);
  const parcel = useRef<HTMLImageElement>(null);

  function decide(next: typeof decision) {
    const flying = parcel.current;
    flying?.getAnimations?.().forEach(animation => animation.cancel());
    const reduceMotion = calm || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (next === 'approved' && target.current && target.current.getBoundingClientRect().top < 80) {
      target.current.scrollIntoView?.({ block: 'center', behavior: reduceMotion ? 'instant' : 'smooth' });
    }
    if (next === 'approved' && !reduceMotion && flying?.animate && source.current && target.current) {
      // Measure both screens so the same flight works in the stacked mobile layout.
      const from = source.current.getBoundingClientRect();
      const to = target.current.getBoundingClientRect();
      const origin = flying.getBoundingClientRect();
      const x = from.left + from.width / 2 - origin.left - origin.width / 2;
      const y = from.top + from.height / 2 - origin.top - origin.height / 2;
      const endX = to.left + to.width / 2 - origin.left - origin.width / 2;
      const endY = to.top + to.height / 2 - origin.top - origin.height / 2;
      flying.animate([
        { transform: `translate(${x}px,${y}px) scale(.65)`, opacity: 0 },
        { transform: `translate(${(x+endX)/2}px,${(y+endY)/2-65}px) rotate(-12deg) scale(1.25)`, opacity: 1 },
        { transform: `translate(${endX}px,${endY}px) scale(.9)`, opacity: 0 },
      ], { duration: 950, easing: 'ease-in-out' });
    }
    setDecision(next);
  }

  return (
    <div className="bridge-stage" data-approved={approved} data-calm={calm}>
      <svg className="bridge-light" viewBox="0 0 1200 480" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 30 }, (_, i) => (
          <path key={i} d={`M-40 ${180+i*4} C350 ${690-i*10} 425 ${-145+i*13} 650 ${240+i*2} S1090 ${640-i*14} 1250 ${90+i*5}`} />
        ))}
        {approved && Array.from({ length: 8 }, (_, i) => (
          <path key={i} className="bridge-spark" pathLength="100"
            style={{ animationDelay: `${i * 35}ms` }}
            d={`M800 240 Q550 ${60 + 27 * i} 220 240`} />
        ))}
      </svg>
      <div className="bridge-phone">
        <div className="bridge-speaker" />
        <Sun size={26} color="#dd7c0e" />
        <h3>{patient.greetingLabel}</h3>
        <div className="bridge-album">
          <img ref={target} src="/demo-images/family.png" loading="lazy" alt="" />
          {approved && <img className="bridge-arrival" src={photo} alt="" />}
        </div>
        <strong aria-live="polite">{approved ? draft.title : problemSolution.stories[0][0]}</strong>
        <button type="button" aria-pressed={calm} onClick={() => setCalm(!calm)}>
          <Heart size={17} fill={calm ? 'currentColor' : 'none'} />
          {calm ? patient.calmActiveLabel : patient.comfortLabel}
        </button>
        {calm && <p role="status">{patient.calmMessage}</p>}
      </div>
      <div className="bridge-link" aria-hidden="true"><Heart fill="currentColor" /></div>
      <div className="bridge-computer">
        <div className="bridge-toolbar">
          <i /><i /><i /><strong>Memora</strong><ShieldCheck size={19} />
        </div>
        <div className="bridge-workspace">
          <h3>{caregiver.approvalTitle}</h3>
          <div className="bridge-draft">
            <img ref={source} src={photo} loading="lazy" alt="" />
            <div>
              <small><Sparkles size={15} />{approved ? caregiver.approvedStateLabel : caregiver.aiSuggestionBadge}</small>
              <strong>{draft.title}</strong>
              <p>{draft.suggestedCaption}</p>
            </div>
          </div>
          <div className="bridge-actions">
            <button type="button" disabled={approved} onClick={() => decide('approved')}><Check size={17} />{caregiver.approveBtn}</button>
            <button type="button" disabled={decision === 'rejected'} onClick={() => decide('rejected')}><X size={16} />{caregiver.rejectBtn}</button>
            {decision !== 'pending' && <button type="button" onClick={() => decide('pending')}><RotateCcw size={15} />{caregiver.resetBtn}</button>}
          </div>
          <div role="status" className="bridge-status">
            {approved ? preview.delivered : decision === 'pending' ? caregiver.pendingStateLabel :
              <><span>{caregiver.rejectedStateLabel}</span> · {preview.unchanged}</>}
          </div>
        </div>
      </div>
      <img ref={parcel} className="bridge-parcel" src={photo} alt="" loading="lazy" />
    </div>
  );
}
