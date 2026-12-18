import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { hubs, NetworkTree } from './NetworkTree';
import '../../styles/network.css';

export function MemoryNetwork() {
  const { language } = useAppContext();
  const { architecture: network, preview } = landingTranslations[language];
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  function reveal(index: number) {
    setActive(index);
    requestAnimationFrame(() => {
      const detail = document.getElementById(`network-${network.nodes[index].id}`);
      if (!detail || detail.hidden || detail.getBoundingClientRect().bottom <= innerHeight) return;
      detail.scrollIntoView({
        block: 'nearest',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    });
  }

  return (
    <section id="network" className="memory-network" aria-labelledby="lp-arch-heading">
      <div className="lp-container network-grid">
        <div className="network-intro">
          <h2 id="lp-arch-heading">{network.title} <em>{network.emphasis}</em></h2>
          <p>{network.subtitle}</p>
        </div>
        <div className="network-art">
          <div className="network-ground" />
          <NetworkTree active={active} paused={paused} />
          {network.nodes.map((node, i) => (
            <button type="button" key={node.id} className="network-hub"
              aria-label={node.title} title={node.title} aria-pressed={i === active}
              aria-controls={`network-${node.id}`} onClick={() => reveal(i)}
              style={{ left: `${hubs[i][0] / 7}%`, top: `${hubs[i][1] / 7}%` }}>
              {i + 1}
            </button>
          ))}
          <button type="button" className="network-pause" aria-label={paused ? network.play : network.pause}
            onClick={() => setPaused(!paused)}>
            {paused ? <Play size={17} /> : <Pause size={17} />}
          </button>
        </div>
        <div className="network-index">
          {network.nodes.map((node, i) => (
            <div key={node.id} className="network-entry">
              <h3>
                <button type="button" aria-expanded={active === i} aria-controls={`network-${node.id}`}
                  onClick={() => reveal(i)}>
                  <span className="network-number">{i + 1}</span>
                  {node.title}
                  <span className="network-state" data-state={node.status}>{preview.statusLabels[node.status]}</span>
                </button>
              </h3>
              <p id={`network-${node.id}`} hidden={active !== i}>{node.role}</p>
            </div>
          ))}
          <span className="network-reader" role="status">
            {network.nodes[active].title}. {preview.statusLabels[network.nodes[active].status]}. {network.nodes[active].role}
          </span>
        </div>
      </div>
    </section>
  );
}
