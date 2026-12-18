import { useState } from 'react';
import { MemoraLogo } from '../../components/brand/MemoraLogo';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  SelectInput,
  Skeleton,
  SuccessBanner,
  TextArea,
  TextInput,
} from '../../components/ui';

const COLOR_TOKENS = [
  { name: '--color-canvas', label: 'Canvas' },
  { name: '--color-surface', label: 'Surface' },
  { name: '--color-accent', label: 'Accent' },
  { name: '--color-on-accent', label: 'On Accent' },
  { name: '--color-text-primary', label: 'Text Primary' },
  { name: '--color-text-secondary', label: 'Text Secondary' },
  { name: '--color-border', label: 'Border' },
  { name: '--color-success-bg', label: 'Success Bg' },
  { name: '--color-warning-bg', label: 'Warning Bg' },
  { name: '--color-danger-bg', label: 'Danger Bg' },
  { name: '--color-skeleton-base', label: 'Skeleton Base' },
];

export function DesignSystemPreviewPage() {
  const [caregiverTheme, setCaregiverTheme] = useState<'day' | 'night'>('day');
  const [patientScale, setPatientScale] = useState<'default' | 'large' | 'extra-large'>('default');
  const [patientHighContrast, setPatientHighContrast] = useState(false);
  const [patientReducedMotion, setPatientReducedMotion] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [nestedModalOpen, setNestedModalOpen] = useState(false);

  const [nameValue, setNameValue] = useState('Lakshmi Devi (Synthetic)');
  const [roleValue, setRoleValue] = useState('family');
  const [noteValue, setNoteValue] = useState('Morning walk in the courtyard garden.');
  const [showError, setShowError] = useState(false);

  const patientClasses = [
    'memora-patient-shell',
    patientScale === 'large' ? 'memora-scale-large' : '',
    patientScale === 'extra-large' ? 'memora-scale-extra-large' : '',
    patientHighContrast ? 'memora-high-contrast' : '',
    patientReducedMotion ? 'memora-reduced-motion' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className="cg-shell"
      data-caregiver-theme={caregiverTheme}
      style={{ flexDirection: 'column', padding: 'var(--space-8) var(--space-6)' }}
    >
      <main className="container" style={{ display: 'grid', gap: 'var(--space-8)' }}>
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-4)',
            borderBottom: '1px solid var(--color-border)',
            paddingBottom: 'var(--space-4)',
          }}
        >
          <div>
            <MemoraLogo variant={caregiverTheme === 'night' ? 'dark' : 'light'} size="lg" showTagline />
            <h1 style={{ margin: 'var(--space-3) 0 0' }}>Memora Design System Preview (Dev Only)</h1>
            <p style={{ margin: 'var(--space-1) 0 0', color: 'var(--color-text-secondary)' }}>
              Direction B: Refined Golden Memories — Synthetic data only.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
            <Button
              variant={caregiverTheme === 'day' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setCaregiverTheme('day')}
            >
              Caregiver Day
            </Button>
            <Button
              variant={caregiverTheme === 'night' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setCaregiverTheme('night')}
            >
              Caregiver Night
            </Button>
          </div>
        </header>

        {/* Brand Marks */}
        <Card title="Brand Marks" subtitle="Light, dark, and icon-only vector marks">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-6)', alignItems: 'center' }}>
            <div style={{ padding: '16px', borderRadius: 'var(--radius-md)', background: '#fff9ef' }}>
              <MemoraLogo variant="light" size="md" showTagline />
            </div>
            <div style={{ padding: '16px', borderRadius: 'var(--radius-md)', background: '#111315' }}>
              <MemoraLogo variant="dark" size="md" showTagline />
            </div>
            <MemoraLogo variant="icon-only" size="sm" />
            <MemoraLogo variant="icon-only" size="md" />
            <MemoraLogo variant="icon-only" size="lg" />
          </div>
        </Card>

        {/* Color Tokens */}
        <Card title="Color Tokens" subtitle={`Active Caregiver Theme: ${caregiverTheme}`}>
          <div className="cg-grid-4">
            {COLOR_TOKENS.map((token) => (
              <div
                key={token.name}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 'var(--space-3)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-3)',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: 'var(--radius-sm)',
                    background: `var(${token.name})`,
                    border: '1px solid var(--color-border)',
                    flexShrink: 0,
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{token.label}</div>
                  <code style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                    {token.name}
                  </code>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Typography */}
        <Card title="Typography (English & Telugu)" subtitle="Fraunces display + Plus Jakarta Sans / Noto Sans Telugu">
          <div className="cg-grid-2">
            <div>
              <h2 style={{ margin: '0 0 8px' }}>Golden Memories Companion</h2>
              <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
                Warm, predictable, high-contrast typography designed for effortless reading.
              </p>
            </div>
            <div lang="te">
              <h2 style={{ margin: '0 0 8px' }}>నమస్కారం, లక్ష్మీ గారు</h2>
              <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
                కుటుంబ జ్ఞాపకాలు మరియు రోజువారీ సహాయం కోసం ప్రశాంతమైన వేదిక.
              </p>
            </div>
          </div>
        </Card>

        {/* Buttons & Badges */}
        <Card title="Buttons & Badges" subtitle="All variants, sizes, and states">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="soft">Soft</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="primary" disabled>Disabled</Button>
            <Button variant="primary" loading>Saving...</Button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'center' }}>
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
            <Button size="xl">XL Touch</Button>
            <Badge variant="approved">Approved</Badge>
            <Badge variant="pending">Pending Review</Badge>
            <Badge variant="rejected">Archived</Badge>
          </div>
        </Card>

        {/* Cards */}
        <Card title="Card Tones" subtitle="Theme-aware surface gradients">
          <div className="cg-grid-3">
            {(['white', 'lavender', 'cyan', 'mint', 'peach', 'grey'] as const).map((tone) => (
              <Card key={tone} tone={tone} title={`Tone: ${tone}`}>
                <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
                  Synthetic memory card preview for {tone} surface.
                </p>
              </Card>
            ))}
          </div>
        </Card>

        {/* Form Primitives */}
        <Card
          title="Form Primitives"
          subtitle="Accessible labels, help text, validation errors, and keyboard focus"
          actions={
            <Button size="sm" variant="secondary" onClick={() => setShowError((prev) => !prev)}>
              {showError ? 'Hide Error State' : 'Show Error State'}
            </Button>
          }
        >
          <div className="cg-grid-2">
            <TextInput
              label="Loved One's Preferred Name"
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              helpText="Shown in patient greetings and voice prompts."
              error={showError ? 'Please enter a preferred name.' : undefined}
              required
            />
            <SelectInput
              label="Relationship"
              value={roleValue}
              onChange={(e) => setRoleValue(e.target.value)}
              helpText="Used to organize family album captions."
              options={[
                { value: 'family', label: 'Family Member' },
                { value: 'caregiver', label: 'Primary Caregiver' },
                { value: 'friend', label: 'Close Friend' },
              ]}
            />
            <TextArea
              label="Memory Story Note"
              value={noteValue}
              onChange={(e) => setNoteValue(e.target.value)}
              helpText="Keep sentences calm, concrete, and familiar."
              error={showError ? 'Story note must be at least 10 characters.' : undefined}
            />
            <TextInput
              label="Read-only Companion Code"
              value="MEM-2026-DEMO"
              disabled
              helpText="Disabled field example."
              onChange={() => {}}
            />
          </div>
        </Card>

        {/* Modals */}
        <Card title="Modal & Nested Dialog" subtitle="Focus trap, Escape handling, and focus restoration">
          <Button onClick={() => setModalOpen(true)}>Open Primary Modal</Button>
          <Modal open={modalOpen} title="Primary Dialog" onClose={() => setModalOpen(false)}>
            <p style={{ marginTop: 0 }}>
              Tab cycles strictly inside this dialog. Pressing Escape closes only the topmost dialog.
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <Button onClick={() => setNestedModalOpen(true)}>Open Nested Modal</Button>
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Close
              </Button>
            </div>
            <Modal
              open={nestedModalOpen}
              title="Nested Confirmation"
              onClose={() => setNestedModalOpen(false)}
            >
              <p style={{ marginTop: 0 }}>
                Pressing Escape here closes only this nested dialog and restores focus.
              </p>
              <Button onClick={() => setNestedModalOpen(false)}>Got it</Button>
            </Modal>
          </Modal>
        </Card>

        {/* Async States */}
        <Card title="Loading, Empty, Error & Success States">
          <div style={{ display: 'grid', gap: 'var(--space-4)' }}>
            <AsyncLoadingBlock label="Loading synthetic memories..." />
            <Skeleton height="28px" width="55%" />
            <EmptyState
              title="No synthetic memories yet"
              description="Approved family stories will appear here once reviewed by a caregiver."
              action={<Button size="sm">Add Synthetic Memory</Button>}
            />
            <AsyncErrorBlock
              message="Unable to reach preview endpoint (synthetic error)."
              onRetry={() => {}}
            />
            <SuccessBanner message="Preferences saved cleanly." />
          </div>
        </Card>

        {/* Patient Accessibility & Theme Isolation Preview */}
        <Card
          title="Patient Shell Isolation & Accessibility Preview"
          subtitle="Even inside Caregiver Night Mode, .memora-patient-shell stays warm, high-contrast, and calm"
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
            {(['default', 'large', 'extra-large'] as const).map((scale) => (
              <Button
                key={scale}
                size="sm"
                variant={patientScale === scale ? 'primary' : 'secondary'}
                onClick={() => setPatientScale(scale)}
              >
                Scale: {scale}
              </Button>
            ))}
            <Button
              size="sm"
              variant={patientHighContrast ? 'primary' : 'secondary'}
              onClick={() => setPatientHighContrast((v) => !v)}
            >
              High Contrast: {patientHighContrast ? 'On' : 'Off'}
            </Button>
            <Button
              size="sm"
              variant={patientReducedMotion ? 'primary' : 'secondary'}
              onClick={() => setPatientReducedMotion((v) => !v)}
            >
              Reduced Motion: {patientReducedMotion ? 'On' : 'Off'}
            </Button>
          </div>

          <div
            className={patientClasses}
            style={{
              minHeight: 'auto',
              padding: 'var(--space-6)',
              borderRadius: 'var(--radius-lg)',
              border: '2px solid var(--memora-border)',
            }}
          >
            <h2 className="memora-h2">Good Morning, Lakshmi (నమస్కారం)</h2>
            <p className="memora-body">
              This patient surface uses isolated --memora-* tokens and never inherits caregiver night mode.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
              <button type="button" className="memora-btn memora-btn-primary">
                My Memories
              </button>
              <button type="button" className="memora-btn memora-btn-secondary">
                I Need Help
              </button>
            </div>
            <div style={{ marginTop: 'var(--space-4)' }}>
              <Skeleton height="18px" width="60%" />
            </div>
          </div>
        </Card>
      </main>
    </div>
  );
}
