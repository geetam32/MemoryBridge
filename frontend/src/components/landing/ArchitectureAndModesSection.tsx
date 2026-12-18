import { useRef, useState } from 'react';
import { AudioLines, HandHeart, Pause, Play, UserRound, UsersRound } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { MemoryNetwork } from './MemoryNetwork';
import { VoiceRibbon } from './VoiceRibbon';
import { voiceLevels } from './voiceLevels';
import '../../styles/voice-preview.css';

const samples = {
  en: { label: 'English', lang: 'en-IN', text: 'Amma, shall we go to the flower market on Sunday?' },
  te: { label: 'తెలుగు', lang: 'te', text: 'అమ్మా, ఆదివారం పూల సంతకు వెళ్దామా?' },
  mix: { label: 'Tenglish', lang: 'te-Latn', text: 'Amma, Sunday flower market ki veldama?' },
};
const languages = ['en', 'te', 'mix'] as const;
type Sample = typeof languages[number];
const icons = [UserRound, AudioLines, UsersRound, HandHeart];

function VoicePreview() {
  const { language } = useAppContext();
  const { modes } = landingTranslations[language];
  const [sample, setSample] = useState<Sample>('te');
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const phrase = samples[sample];
  const translation = samples[sample === 'te' ? 'en' : sample === 'en' ? 'te' : language];

  function toggle() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) {
      player.pause();
      return;
    }
    setError(false);
    player.play().catch(reason => {
      if (reason.name !== 'AbortError' && player === audio.current) setError(true);
    });
  }

  return (
    <>
      <div className="voice-languages" role="group" aria-label={modes.language}>
        {languages.map(code => (
          <button key={code} type="button" lang={samples[code].lang} aria-pressed={sample === code}
            onClick={() => {
              if (sample === code) return;
              audio.current?.pause();
              setPlaying(false);
              setError(false);
              setSample(code);
            }}>
            {samples[code].label}
          </button>
        ))}
      </div>
      <div className="voice-wave">
        <audio ref={audio} key={sample} src={`/voice-preview/sample-${sample}.mp3`} preload="none"
          onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
        <VoiceRibbon audio={audio} levels={voiceLevels[sample]} />
        <button className="voice-play" type="button" aria-label={playing ? modes.pause : modes.play} onClick={toggle}>
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
      </div>
      <div className="voice-transcript" aria-live="polite">
        <p lang={phrase.lang} key={sample}>“{phrase.text}”</p>
        <p lang={translation.lang}>{translation.text}</p>
        <small>{error ? modes.error : modes.sample}</small>
      </div>
    </>
  );
}

export function ArchitectureAndModesSection() {
  const { language } = useAppContext();
  const { modes, preview } = landingTranslations[language];
  const [selected, setSelected] = useState(0);
  const mode = modes.items[selected];

  return (
    <>
      <MemoryNetwork />
      <section id="voices" className="voice-section" aria-labelledby="lp-modes-heading">
        <h2 id="lp-modes-heading">{modes.title} <em>{modes.emphasis}</em></h2>
        <VoicePreview />
        <div className="voice-modes lp-container">
          <h3>{modes.eyebrow}</h3>
          <div role="group" aria-label={modes.eyebrow} className="voice-mode-options">
            {modes.items.map((item, i) => {
              const Icon = icons[i];
              return (
                <button key={item.id} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}>
                  <Icon size={21} aria-hidden="true" />{item.title}
                </button>
              );
            })}
          </div>
          <div className="voice-mode-info" aria-live="polite">
            <strong>{mode.audience}</strong>
            <span className={`lp-status lp-status--${mode.status}`}>{preview.statusLabels[mode.status]}</span>
            <p>{mode.description}</p>
          </div>
          <small>{modes.note}</small>
        </div>
      </section>
    </>
  );
}
