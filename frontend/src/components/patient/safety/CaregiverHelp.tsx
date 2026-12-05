import { HeartHandshake, Phone, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../../lib/api/client';
import { AccessibleButton } from '../accessibility/AccessibleButton';
import { usePatientContext } from '../PatientContext';

interface HelpResponse {
  recorded: boolean;
  caregiver_contact_name: string | null;
  caregiver_contact_phone: string | null;
}

export function CaregiverHelp() {
  const { helpOpen, closeHelp, t, preferences, sessionId, token } = usePatientContext();
  const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle');
  const [result, setResult] = useState<HelpResponse | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!helpOpen) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    let cancelled = false;
    if (sessionId) {
      setStatus('sending');
      const qs = token ? `?token=${encodeURIComponent(token)}` : '';
      apiRequest<HelpResponse>(`/api/v1/sessions/${sessionId}/help${qs}`, {
        method: 'POST',
        body: JSON.stringify({ note: 'Patient opened caregiver help' }),
      })
        .then((res) => {
          if (!cancelled) {
            setResult(res);
            setStatus('done');
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResult({
              recorded: false,
              caregiver_contact_name: preferences.caregiver_contact_name || null,
              caregiver_contact_phone: preferences.caregiver_contact_phone || null,
            });
            setStatus('done');
          }
        });
    } else {
      setResult({
        recorded: false,
        caregiver_contact_name: preferences.caregiver_contact_name || null,
        caregiver_contact_phone: preferences.caregiver_contact_phone || null,
      });
      setStatus('done');
    }

    return () => {
      cancelled = true;
      prevFocusRef.current?.focus?.();
    };
  }, [helpOpen, sessionId, token, preferences.caregiver_contact_name, preferences.caregiver_contact_phone]);

  if (!helpOpen) return null;

  const contactName = result?.caregiver_contact_name || preferences.caregiver_contact_name;
  const contactPhone = result?.caregiver_contact_phone || preferences.caregiver_contact_phone;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="memora-help-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: 'rgba(36, 51, 43, 0.55)',
        display: 'grid',
        placeItems: 'center',
        padding: '16px',
      }}
    >
      <div
        className="memora-card"
        style={{
          width: '100%',
          maxWidth: '540px',
          display: 'grid',
          gap: '18px',
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <HeartHandshake size={28} style={{ color: 'var(--memora-primary)' }} aria-hidden="true" />
            <h2 id="memora-help-title" className="memora-h2">
              {t.helpTitle}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeHelp}
            aria-label={t.close}
            style={{
              minWidth: '48px',
              minHeight: '48px',
              borderRadius: '12px',
              border: '1.5px solid var(--memora-border)',
              background: 'var(--memora-surface)',
              cursor: 'pointer',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <p className="memora-body" style={{ margin: 0 }}>
          {t.helpSubtitle}
        </p>

        {status === 'done' && (
          <div
            style={{
              padding: '14px 16px',
              borderRadius: '14px',
              background: result?.recorded ? 'var(--memora-secondary)' : 'var(--memora-warm-accent)',
              border: '1.5px solid var(--memora-border)',
              fontSize: '1.05rem',
            }}
          >
            {result?.recorded ? t.helpRecorded : t.helpNotRecorded}
          </div>
        )}

        {contactPhone ? (
          <a
            href={`tel:${contactPhone}`}
            className="memora-btn memora-btn-primary"
            style={{ width: '100%', textDecoration: 'none' }}
          >
            <Phone size={22} aria-hidden="true" />
            {t.helpCallLabel} {contactName || t.caregiverAccess} ({contactPhone})
          </a>
        ) : (
          <p className="memora-secondary-text" style={{ margin: 0 }}>
            {t.helpNoContactConfigured}
          </p>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'space-between' }}>
          <Link to="/caregiver/dashboard" style={{ textDecoration: 'none' }}>
            <AccessibleButton variant="surface" compact>
              <ShieldCheck size={18} aria-hidden="true" />
              {t.caregiverAccess}
            </AccessibleButton>
          </Link>
          <AccessibleButton variant="secondary" onClick={closeHelp}>
            {t.close}
          </AccessibleButton>
        </div>
      </div>
    </div>
  );
}
