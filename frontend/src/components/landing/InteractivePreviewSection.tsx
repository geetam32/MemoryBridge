import { useAppContext } from '../../app/providers';
import { landingTranslations } from '../../lib/i18n/landingTranslations';
import { ConnectedDevices } from './ConnectedDevices';
import '../../styles/connected-preview.css';

export function InteractivePreviewSection() {
  const { language } = useAppContext();
  const { preview } = landingTranslations[language];

  return (
    <section id="preview" className="bridge-preview" aria-labelledby="lp-preview-heading">
      <div className="lp-container">
        <div className="bridge-intro">
          <h2 id="lp-preview-heading">{preview.title} <em>{preview.emphasis}</em></h2>
          <p>{preview.subtitle}</p>
        </div>
        <ConnectedDevices />
        <p className="bridge-disclaimer">{preview.demoBadge}</p>
      </div>
    </section>
  );
}
