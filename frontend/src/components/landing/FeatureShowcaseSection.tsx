import { useState, type CSSProperties } from 'react';
import {
  ArrowLeft, ArrowRight, AudioLines, BookOpen, CalendarClock, Clapperboard,
  HeartHandshake, Image, List, Network, Orbit, Pause, Play, Sparkles, Users,
} from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { MemorySphere } from './MemorySphere';
import '../../styles/universe.css';

const objects = [
  [Image, '#ffafd7'], [Users, '#ffab91'], [Network, '#6beaff'], [Clapperboard, '#dfaaff'],
  [AudioLines, '#63f1db'], [AudioLines, '#fe86e7'], [CalendarClock, '#ffce84'],
  [Sparkles, '#95ccff'], [BookOpen, '#c9abff'], [HeartHandshake, '#ff90c0'],
] as const;

export function FeatureShowcaseSection() {
  const { language } = useAppContext();
  const { features, preview } = landingTranslations[language];
  const [turn, setTurn] = useState(0);
  const [list, setList] = useState(false);
  const [paused, setPaused] = useState(false);
  const count = features.items.length;
  const selected = ((turn % count) + count) % count;
  const current = features.items[selected];

  function select(index: number) {
    const distance = (index - selected + count) % count;
    setTurn(turn + (distance > count / 2 ? distance - count : distance));
  }

  function description(item: typeof current) {
    return (
      <div className="universe-story" key={item.id}>
        <span className="universe-status" data-status={item.status}>
          {preview.statusLabels[item.status]}
        </span>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
    );
  }

  return (
    <section id="features" className="universe" aria-labelledby="lp-features-heading">
      <div className="lp-container universe-layout" data-list={list}>
        <h2 id="lp-features-heading">{features.title} <em>{features.emphasis}</em></h2>
        <div className="universe-switch">
          <button type="button" onClick={() => setList(!list)}>
            {list ? <><Orbit size={18} />{features.orbit}</> : <><List size={18} />{features.list}</>}
          </button>
          {!list && (
            <button className="universe-motion" type="button" aria-label={paused ? features.play : features.pause}
              onClick={() => setPaused(!paused)}>
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
          )}
        </div>
        {list ? <div className="universe-list">{features.items.map(description)}</div> : (
          <>
            <div className="universe-space" role="group" aria-label={features.orbit}>
              <div className="universe-core"><MemorySphere paused={paused} /></div>
              {features.items.map((item, i) => {
                const [Icon, color] = objects[i];
                const angle = (i - turn) * 360 / count - 18;
                return (
                  <button key={item.id} type="button" className="universe-object"
                    data-id={item.id} aria-label={item.title} title={item.title}
                    aria-pressed={i === selected} onClick={() => select(i)}
                    style={{ '--angle': `${angle}deg`, '--tint': color } as CSSProperties}>
                    <span><Icon aria-hidden="true" /></span>
                  </button>
                );
              })}
            </div>
            <div className="universe-detail">
              <div aria-live="polite" aria-atomic="true">{description(current)}</div>
              <div className="universe-nav">
                <button type="button" aria-label={features.previous} onClick={() => setTurn(turn - 1)}><ArrowLeft /></button>
                <span>{String(selected + 1).padStart(2, '0')} / {count}</span>
                <button type="button" aria-label={features.next} onClick={() => setTurn(turn + 1)}><ArrowRight /></button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
