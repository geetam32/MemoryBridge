import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Images, Sparkle, X } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import '../../styles/memory-gallery.css';

const photos = ['family', 'flower-stall', 'm03-wedding', 'm02-school', 'm12-ferry', 'm09-diwali'];

export function ProblemSolutionSection() {
  const { language } = useAppContext();
  const t = landingTranslations[language].problemSolution;
  const scene = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const el = scene.current!;
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let frame = 0;
    function update() {
      frame = 0;
      const { top, height } = el.getBoundingClientRect();
      if (top > innerHeight || top + height < 0) return;
      const progress = (innerHeight - 2 * top - height) / (innerHeight + height);
      el.style.setProperty('--travel', String(progress));
    }
    function scroll() {
      if (!frame && !motion?.matches) frame = requestAnimationFrame(update);
    }
    function move(e: PointerEvent) {
      if (motion?.matches || e.pointerType !== 'mouse') return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--x', String((e.clientX - rect.left) / rect.width - .5));
      el.style.setProperty('--y', String((e.clientY - rect.top) / rect.height - .5));
    }
    function reset() {
      el.style.setProperty('--x', '0');
      el.style.setProperty('--y', '0');
    }
    scroll();
    window.addEventListener('scroll', scroll, { passive: true });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', reset);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scroll);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', reset);
    };
  }, []);

  function open(i: number) {
    setIndex(i);
    dialog.current?.showModal();
  }
  function step(direction: number) {
    setIndex(current => (current + direction + photos.length) % photos.length);
  }

  return (
    <section id="memories" ref={scene} className="mg-scene" aria-labelledby="lp-problem-heading">
      <svg className="mg-sky" aria-hidden="true" viewBox="0 0 1400 850" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 320 }, (_, i) => (
          <circle key={i} cx={(i * 7919) % 1400} cy={(i * i * 31 + i * 137) % 850}
            r={i % 13 === 0 ? 2 : .85} opacity={.15 + (i % 9) / 12} />
        ))}
        {[0, 1, 2].map(i => (
          <ellipse key={i} cx="700" cy="425" rx={795 + i * 12} ry={303 + i * 14}
            transform={`rotate(${-13 + i * 2} 700 425)`} />
        ))}
      </svg>
      <div className="mg-copy">
        <Sparkle aria-hidden="true" size={26} />
        <h2 id="lp-problem-heading">{t.title} <em>{t.emphasis}</em></h2>
        <p>{t.subtitle}</p>
        <button type="button" aria-haspopup="dialog" onClick={() => open(0)}><Images size={19} />{t.explore}</button>
      </div>
      <div className="mg-album">
        {photos.map((photo, i) => (
          <button type="button" key={photo} onClick={() => open(i)} aria-haspopup="dialog">
            <img src={`/demo-images/${photo}.png`} alt="" loading="lazy" decoding="async" />
            <span>{t.stories[i][0]}</span>
          </button>
        ))}
      </div>
      <dialog ref={dialog} className="mg-dialog" aria-labelledby="mg-title"
        onKeyDown={e => {
          if (e.key === 'ArrowLeft') step(-1);
          if (e.key === 'ArrowRight') step(1);
        }}>
        <button className="mg-close" type="button" aria-label={t.close} onClick={() => dialog.current?.close()}><X /></button>
        <img src={`/demo-images/${photos[index]}.png`} alt="" loading="lazy" />
        <div aria-live="polite">
          <h3 id="mg-title">{t.stories[index][0]}</h3>
          <p>{t.stories[index][1]}</p>
        </div>
        <footer>
          <button type="button" aria-label={t.previous} onClick={() => step(-1)}><ArrowLeft /></button>
          {index + 1} / {photos.length}
          <button type="button" aria-label={t.next} onClick={() => step(1)}><ArrowRight /></button>
        </footer>
      </dialog>
    </section>
  );
}
