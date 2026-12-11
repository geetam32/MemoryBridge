import { LogOut, Shield, UserCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CaregiverThemeToggle } from '../../../components/caregiver/CaregiverThemeToggle';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { LanguageToggle } from '../../../components/ui/LanguageToggle';
import { useAuth } from '../../auth/useAuth';
import { useActivePatient } from '../patient-profile/useActivePatient';

export function SettingsPage() {
  const { user, caregiver, signOut } = useAuth();
  const { activePatient } = useActivePatient();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Settings & Privacy"
        subtitle="Manage your caregiver workspace preferences, privacy controls, and session security."
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Settings' }]}
      />

      <div className="cg-grid-2">
        <Card title="Caregiver Account" subtitle="Authenticated via Supabase Auth.">
          <div style={{ display: 'grid', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>Display Name</div>
              <div style={{ fontWeight: 700 }}>{caregiver?.display_name || 'Caregiver'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>Email</div>
              <div style={{ fontWeight: 600 }}>{user?.email || caregiver?.email || '—'}</div>
            </div>
            <div style={{ paddingTop: '8px' }}>
              <Button variant="danger" onClick={handleSignOut}>
                <LogOut size={16} aria-hidden="true" />
                Sign Out Securely
              </Button>
            </div>
          </div>
        </Card>

        <Card title="Workspace Language & Patient Links">
          <div style={{ display: 'grid', gap: '14px' }}>
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: '6px' }}>
                Caregiver Interface Language
              </div>
              <LanguageToggle />
            </div>

            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: '6px' }}>
                Caregiver Workspace Theme
              </div>
              <CaregiverThemeToggle />
            </div>

            {activePatient && (
              <div style={{ display: 'grid', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                  Active Patient: {activePatient.display_name}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <Link to="/caregiver/patient">
                    <Button size="sm" variant="secondary">
                      <UserCheck size={14} aria-hidden="true" />
                      Patient Customizer &amp; Access
                    </Button>
                  </Link>
                  <Link to="/caregiver/companion">
                    <Button size="sm" variant="secondary">
                      <Shield size={14} aria-hidden="true" />
                      Cloud Speech Consent
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card title="Privacy & Data Protection Policy">
        <ul style={{ margin: 0, paddingLeft: '20px', display: 'grid', gap: '6px', color: 'var(--color-text-secondary)' }}>
          <li>All patient photographs, audio recordings, and generated memory films are stored in private Supabase Storage buckets and served via short-lived 15-minute signed URLs.</li>
          <li>Only caregiver-approved memories and caregiver-approved films are accessible in the patient panel.</li>
          <li>Memora AI is a memory companion and is not a medical treatment, diagnostic tool, or replacement for professional care.</li>
        </ul>
      </Card>
    </div>
  );
}
