import {
  Check,
  Monitor,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  Smartphone,
  Tablet,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useAppContext } from '../../../app/providers';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  SuccessBanner,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Modal } from '../../../components/ui/Modal';
import {
  useGrantPatientAccessMutation,
  usePatientAccessQuery,
  useUpdatePatientAccessMutation,
} from '../../../lib/api/hooks';
import { patientTranslations } from '../../../lib/i18n/patientTranslations';
import type { ApiPatient, InterfaceMode, PatientLanguage, SpeechSpeed, TextScale } from '../../../types';
import {
  useCreatePatientMutation,
  usePatientsQuery,
  useUpdatePatientMutation,
} from './usePatients';

const basicSchema = z.object({
  display_name: z.string().trim().min(1, 'Patient name is required.').max(120),
  preferred_language: z.enum(['en', 'te', 'mixed']),
  notes: z.string().max(500),
});

export function PatientProfilePage() {
  const { selectedPatientId, setSelectedPatientId } = useAppContext();
  const { data: patients, isLoading, isError, error, refetch } = usePatientsQuery();
  const createMutation = useCreatePatientMutation();
  const updateMutation = useUpdatePatientMutation();

  const activePatient =
    (patients ?? []).find((p) => p.id === selectedPatientId) ?? (patients ?? [])[0] ?? null;

  const accessQuery = usePatientAccessQuery(activePatient?.id ?? null);
  const grantAccess = useGrantPatientAccessMutation(activePatient?.id ?? null);
  const updateAccess = useUpdatePatientAccessMutation(activePatient?.id ?? null);

  // Basic Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<ApiPatient | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<PatientLanguage>('en');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Customizer state for activePatient
  const [custLang, setCustLang] = useState<PatientLanguage>('en');
  const [interfaceMode, setInterfaceMode] = useState<InterfaceMode>('independent');
  const [textScale, setTextScale] = useState<TextScale>('normal');
  const [speechSpeed, setSpeechSpeed] = useState<SpeechSpeed>('normal');
  const [highContrast, setHighContrast] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [showOrientation, setShowOrientation] = useState(true);
  const [orientationMessage, setOrientationMessage] = useState('');
  const [enableFamilyAlbum, setEnableFamilyAlbum] = useState(true);
  const [enableGuidedJourney, setEnableGuidedJourney] = useState(true);
  const [assistedActivity, setAssistedActivity] = useState<'memories' | 'talk' | 'family' | 'journey'>('memories');
  const [caregiverContactName, setCaregiverContactName] = useState('');
  const [caregiverContactPhone, setCaregiverContactPhone] = useState('');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  // Collaboration form
  const [inviteCaregiverId, setInviteCaregiverId] = useState('');
  const [inviteRole, setInviteRole] = useState<'family' | 'owner'>('family');
  const [accessError, setAccessError] = useState<string | null>(null);

  const syncCustomizerFromPatient = (p: ApiPatient) => {
    const prefs = p.accessibility_preferences || {};
    setCustLang(p.preferred_language || 'en');
    setInterfaceMode(prefs.interface_mode || 'independent');
    setTextScale(prefs.text_scale || (prefs.large_text ? 'large' : 'normal'));
    setSpeechSpeed(prefs.speech_speed || 'normal');
    setHighContrast(Boolean(prefs.high_contrast));
    setReducedMotion(Boolean(prefs.reduced_motion));
    setShowOrientation(prefs.show_orientation ?? true);
    setOrientationMessage(prefs.orientation_message || '');
    setEnableFamilyAlbum(prefs.enable_family_album ?? true);
    setEnableGuidedJourney(prefs.enable_guided_journey ?? true);
    setAssistedActivity(prefs.assisted_activity || 'memories');
    setCaregiverContactName(prefs.caregiver_contact_name || '');
    setCaregiverContactPhone(prefs.caregiver_contact_phone || '');
  };

  useEffect(() => {
    if (activePatient) {
      syncCustomizerFromPatient(activePatient);
    }
  }, [activePatient?.id]);

  const openCreate = () => {
    setEditingPatient(null);
    setDisplayName('');
    setPreferredLanguage('en');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: ApiPatient) => {
    setEditingPatient(p);
    setDisplayName(p.display_name);
    setPreferredLanguage(p.preferred_language);
    setNotes(p.accessibility_preferences?.notes || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveBasic = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = basicSchema.safeParse({
      display_name: displayName,
      preferred_language: preferredLanguage,
      notes,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Please check the form fields.');
      return;
    }

    try {
      if (editingPatient) {
        await updateMutation.mutateAsync({
          id: editingPatient.id,
          payload: {
            display_name: parsed.data.display_name,
            preferred_language: parsed.data.preferred_language,
            accessibility_preferences: {
              ...editingPatient.accessibility_preferences,
              notes: parsed.data.notes,
            },
          },
        });
        setSuccessMessage('Patient profile updated.');
      } else {
        const created = await createMutation.mutateAsync({
          display_name: parsed.data.display_name,
          preferred_language: parsed.data.preferred_language,
          accessibility_preferences: {
            large_text: false,
            high_contrast: false,
            reduced_motion: false,
            notes: parsed.data.notes,
            interface_mode: 'independent',
            text_scale: 'normal',
            speech_speed: 'normal',
            show_orientation: true,
            enable_family_album: true,
            enable_guided_journey: true,
          },
        });
        setSelectedPatientId(created.id);
        setSuccessMessage('Patient profile created.');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save patient profile.');
    }
  };

  const handleSaveCustomizer = async () => {
    if (!activePatient) return;
    try {
      await updateMutation.mutateAsync({
        id: activePatient.id,
        payload: {
          preferred_language: custLang,
          accessibility_preferences: {
            ...activePatient.accessibility_preferences,
            large_text: textScale !== 'normal',
            high_contrast: highContrast,
            reduced_motion: reducedMotion,
            notes: activePatient.accessibility_preferences?.notes || '',
            interface_mode: interfaceMode,
            text_scale: textScale,
            speech_speed: speechSpeed,
            show_orientation: showOrientation,
            orientation_message: orientationMessage,
            enable_family_album: enableFamilyAlbum,
            enable_guided_journey: enableGuidedJourney,
            assisted_activity: assistedActivity,
            caregiver_contact_name: caregiverContactName,
            caregiver_contact_phone: caregiverContactPhone,
          },
        },
      });
      setSuccessMessage(`Saved patient panel customization for ${activePatient.display_name}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save customization.');
    }
  };

  const handleRestoreDefaults = () => {
    setCustLang('en');
    setInterfaceMode('independent');
    setTextScale('normal');
    setSpeechSpeed('normal');
    setHighContrast(false);
    setReducedMotion(false);
    setShowOrientation(true);
    setOrientationMessage('');
    setEnableFamilyAlbum(true);
    setEnableGuidedJourney(true);
    setAssistedActivity('memories');
  };

  const handleGrantAccess = async (e: FormEvent) => {
    e.preventDefault();
    setAccessError(null);
    if (!inviteCaregiverId.trim()) return;
    try {
      await grantAccess.mutateAsync({ caregiver_id: inviteCaregiverId.trim(), role: inviteRole });
      setInviteCaregiverId('');
      setSuccessMessage('Caregiver access granted.');
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : 'Could not grant access. Verify the caregiver UUID.');
    }
  };

  const previewT = patientTranslations[custLang];
  const previewWidth = previewDevice === 'mobile' ? '340px' : previewDevice === 'tablet' ? '540px' : '100%';

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Patients & Panel Customizer"
        subtitle="Manage patient profiles, personalize the patient experience, and control caregiver access."
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Patients' }]}
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus size={18} aria-hidden="true" />
            New Patient Profile
          </Button>
        }
      />

      {successMessage && <SuccessBanner message={successMessage} />}
      {formError && !modalOpen && <AsyncErrorBlock message={formError} />}

      {isLoading ? (
        <AsyncLoadingBlock />
      ) : isError ? (
        <AsyncErrorBlock
          message={error instanceof Error ? error.message : 'Failed to load patient profiles.'}
          onRetry={() => refetch()}
        />
      ) : !patients || patients.length === 0 ? (
        <EmptyState
          icon={<UserPlus size={24} />}
          title="Create your first patient profile"
          description="Add a patient profile to configure language, accessibility, and approved memories."
          action={
            <Button variant="primary" onClick={openCreate}>
              <Plus size={18} aria-hidden="true" />
              Create Patient Profile
            </Button>
          }
        />
      ) : (
        <>
          <div className="cg-grid-2">
            {patients.map((patient) => {
              const isSelected = activePatient?.id === patient.id;
              return (
                <Card key={patient.id} tone={isSelected ? 'lavender' : 'white'}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{patient.display_name}</h2>
                        {isSelected && <Badge tone="mint">Active</Badge>}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                        <Badge tone="cyan">Lang: {patient.preferred_language.toUpperCase()}</Badge>
                        <Badge tone="peach">
                          Mode: {patient.accessibility_preferences?.interface_mode || 'independent'}
                        </Badge>
                        {patient.accessibility_preferences?.high_contrast && <Badge tone="mint">High contrast</Badge>}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {!isSelected && (
                        <Button variant="secondary" size="sm" onClick={() => setSelectedPatientId(patient.id)}>
                          <Check size={14} aria-hidden="true" />
                          Set Active
                        </Button>
                      )}
                      <Button variant="secondary" size="sm" onClick={() => openEdit(patient)}>
                        <Pencil size={14} aria-hidden="true" />
                        Edit
                      </Button>
                    </div>
                  </div>
                  {patient.accessibility_preferences?.notes && (
                    <p style={{ marginBottom: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                      {patient.accessibility_preferences.notes}
                    </p>
                  )}
                </Card>
              );
            })}
          </div>

          {activePatient && (
            <div className="cg-grid-2" style={{ alignItems: 'start' }}>
              <Card
                title={`Patient Panel Customizer — ${activePatient.display_name}`}
                subtitle="Configure interface complexity, typography, and safety contacts."
              >
                <div style={{ display: 'grid', gap: '14px' }}>
                  <div className="cg-grid-2">
                    <div>
                      <label htmlFor="cust-lang" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                        Preferred Language
                      </label>
                      <select
                        id="cust-lang"
                        value={custLang}
                        onChange={(e) => setCustLang(e.target.value as PatientLanguage)}
                        style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                      >
                        <option value="en">English (en)</option>
                        <option value="te">Telugu (te)</option>
                        <option value="mixed">Tenglish (mixed)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="cust-mode" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                        Interface Mode
                      </label>
                      <select
                        id="cust-mode"
                        value={interfaceMode}
                        onChange={(e) => setInterfaceMode(e.target.value as InterfaceMode)}
                        style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                      >
                        <option value="independent">Independent</option>
                        <option value="simplified">Simplified</option>
                        <option value="assisted">Assisted (1 activity)</option>
                      </select>
                    </div>
                  </div>

                  {interfaceMode === 'assisted' && (
                    <div>
                      <label htmlFor="cust-assisted" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                        Assisted Primary Activity
                      </label>
                      <select
                        id="cust-assisted"
                        value={assistedActivity}
                        onChange={(e) => setAssistedActivity(e.target.value as 'memories' | 'talk' | 'family' | 'journey')}
                        style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                      >
                        <option value="memories">My Memories</option>
                        <option value="talk">Let&apos;s Talk</option>
                        <option value="family">My Family</option>
                        <option value="journey">Guided Memory Journey</option>
                      </select>
                    </div>
                  )}

                  <div className="cg-grid-2">
                    <div>
                      <label htmlFor="cust-scale" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                        Text Scale
                      </label>
                      <select
                        id="cust-scale"
                        value={textScale}
                        onChange={(e) => setTextScale(e.target.value as TextScale)}
                        style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                      >
                        <option value="normal">Normal</option>
                        <option value="large">Large</option>
                        <option value="extra_large">Extra Large</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="cust-speed" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                        Speech Speed
                      </label>
                      <select
                        id="cust-speed"
                        value={speechSpeed}
                        onChange={(e) => setSpeechSpeed(e.target.value as SpeechSpeed)}
                        style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                      >
                        <option value="normal">Normal</option>
                        <option value="gentle">Gentle</option>
                        <option value="slow">Slow</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gap: '8px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} />
                      High contrast mode
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input type="checkbox" checked={reducedMotion} onChange={(e) => setReducedMotion(e.target.checked)} />
                      Reduced motion
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input type="checkbox" checked={showOrientation} onChange={(e) => setShowOrientation(e.target.checked)} />
                      Show daily orientation (day &amp; date)
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input type="checkbox" checked={enableFamilyAlbum} onChange={(e) => setEnableFamilyAlbum(e.target.checked)} />
                      Enable Family Recognition Album
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input type="checkbox" checked={enableGuidedJourney} onChange={(e) => setEnableGuidedJourney(e.target.checked)} />
                      Enable Guided Memory Journey
                    </label>
                  </div>

                  <div className="cg-grid-2">
                    <div>
                      <label htmlFor="cust-cg-name" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                        Caregiver Contact Name
                      </label>
                      <input
                        id="cust-cg-name"
                        value={caregiverContactName}
                        onChange={(e) => setCaregiverContactName(e.target.value)}
                        style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                      />
                    </div>
                    <div>
                      <label htmlFor="cust-cg-phone" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                        Caregiver Contact Phone
                      </label>
                      <input
                        id="cust-cg-phone"
                        type="tel"
                        value={caregiverContactPhone}
                        onChange={(e) => setCaregiverContactPhone(e.target.value)}
                        style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '6px' }}>
                    <Button variant="primary" onClick={handleSaveCustomizer} disabled={updateMutation.isPending}>
                      {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
                    </Button>
                    <Button variant="secondary" onClick={() => syncCustomizerFromPatient(activePatient)}>
                      Cancel Unsaved
                    </Button>
                    <Button variant="ghost" onClick={handleRestoreDefaults}>
                      <RotateCcw size={15} aria-hidden="true" />
                      Restore Defaults
                    </Button>
                  </div>
                </div>
              </Card>

              {/* Safe Non-Interactive Live Preview */}
              <Card
                title="Safe Patient Panel Preview"
                subtitle="Visual simulation only — no sessions, microphone, or alerts are triggered."
                actions={
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <Button size="sm" variant={previewDevice === 'desktop' ? 'primary' : 'secondary'} onClick={() => setPreviewDevice('desktop')} aria-label="Desktop preview">
                      <Monitor size={15} />
                    </Button>
                    <Button size="sm" variant={previewDevice === 'tablet' ? 'primary' : 'secondary'} onClick={() => setPreviewDevice('tablet')} aria-label="Tablet preview">
                      <Tablet size={15} />
                    </Button>
                    <Button size="sm" variant={previewDevice === 'mobile' ? 'primary' : 'secondary'} onClick={() => setPreviewDevice('mobile')} aria-label="Mobile preview">
                      <Smartphone size={15} />
                    </Button>
                  </div>
                }
              >
                <div
                  style={{
                    width: previewWidth,
                    maxWidth: '100%',
                    margin: '0 auto',
                    padding: '18px',
                    borderRadius: '18px',
                    border: `2px solid ${highContrast ? '#855221' : 'var(--color-border)'}`,
                    background: highContrast ? '#FFFFFF' : '#FFF9EF',
                    color: '#382C20',
                    display: 'grid',
                    gap: '14px',
                    textAlign: 'center',
                    fontSize: textScale === 'extra_large' ? '1.18rem' : textScale === 'large' ? '1.08rem' : '0.98rem',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '1.35em' }}>
                    {previewT.greetingHello}, {activePatient.display_name}.
                  </div>
                  {showOrientation && (
                    <div style={{ fontSize: '0.9em', padding: '6px 12px', borderRadius: '9999px', background: '#EAD2A8', justifySelf: 'center' }}>
                      {new Date().toLocaleDateString(custLang === 'te' ? 'te-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </div>
                  )}
                  <div style={{ fontSize: '0.95em', color: '#675747' }}>{previewT.greetingPrompt}</div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: previewDevice === 'mobile' || interfaceMode === 'assisted' ? '1fr' : 'repeat(2, 1fr)',
                      gap: '10px',
                    }}
                  >
                    {(interfaceMode !== 'assisted' || assistedActivity === 'memories') && (
                      <div style={{ padding: '14px', borderRadius: '14px', background: '#F3E5CC', border: '1px solid #DDCBB1', fontWeight: 700 }}>
                        {previewT.myMemoriesTitle}
                      </div>
                    )}
                    {(interfaceMode !== 'assisted' || assistedActivity === 'talk') && (
                      <div style={{ padding: '14px', borderRadius: '14px', background: '#EAD2A8', border: '1px solid #DDCBB1', fontWeight: 700 }}>
                        {previewT.letsTalkTitle}
                      </div>
                    )}
                    {interfaceMode === 'independent' && enableFamilyAlbum && (
                      <div style={{ padding: '14px', borderRadius: '14px', background: '#FFFFFF', border: '1px solid #DDCBB1', fontWeight: 700 }}>
                        {previewT.myFamilyTitle}
                      </div>
                    )}
                    {interfaceMode === 'independent' && enableGuidedJourney && (
                      <div style={{ padding: '14px', borderRadius: '14px', background: '#FFFFFF', border: '1px solid #DDCBB1', fontWeight: 700 }}>
                        {previewT.guidedJourneyTitle}
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          )}

          {/* Caregiver Collaboration Panel */}
          {activePatient && (
            <Card
              title="Authorized Caregivers & Collaboration"
              subtitle="Owner-only actions (memory & video approval) require the Owner role."
            >
              {accessError && <AsyncErrorBlock message={accessError} />}
              <div style={{ display: 'grid', gap: '12px' }}>
                {(accessQuery.data ?? []).map((a) => (
                  <div
                    key={a.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 14px',
                      borderRadius: '12px',
                      background: 'var(--color-canvas)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Shield size={16} color="var(--color-accent)" aria-hidden="true" />
                      <span style={{ fontFamily: 'monospace', fontSize: '0.88rem' }}>{a.caregiver_id}</span>
                      <Badge tone={a.role === 'owner' ? 'mint' : 'cyan'}>{a.role}</Badge>
                      <Badge tone={a.status === 'active' ? 'mint' : 'grey'}>{a.status}</Badge>
                    </div>
                    {a.role !== 'owner' && (
                      <Button
                        size="sm"
                        variant={a.status === 'active' ? 'danger' : 'secondary'}
                        onClick={() =>
                          updateAccess.mutate({
                            accessId: a.id,
                            status: a.status === 'active' ? 'revoked' : 'active',
                          })
                        }
                      >
                        {a.status === 'active' ? 'Revoke' : 'Restore'}
                      </Button>
                    )}
                  </div>
                ))}

                <form onSubmit={handleGrantAccess} style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '6px' }}>
                  <input
                    value={inviteCaregiverId}
                    onChange={(e) => setInviteCaregiverId(e.target.value)}
                    placeholder="Authorized caregiver User UUID"
                    aria-label="Caregiver User UUID"
                    style={{ flex: 1, minWidth: '220px', padding: '9px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'family' | 'owner')}
                    aria-label="Caregiver role"
                    style={{ padding: '9px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                  >
                    <option value="family">Family Caregiver</option>
                    <option value="owner">Owner</option>
                  </select>
                  <Button type="submit" variant="secondary" disabled={grantAccess.isPending}>
                    <Users size={15} aria-hidden="true" />
                    Grant Access
                  </Button>
                </form>
              </div>
            </Card>
          )}
        </>
      )}

      <Modal
        open={modalOpen}
        title={editingPatient ? 'Edit Patient Profile' : 'Create Patient Profile'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSaveBasic} style={{ display: 'grid', gap: '14px' }}>
          {formError && <AsyncErrorBlock message={formError} />}
          <div>
            <label htmlFor="pat-name" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
              Patient Display Name *
            </label>
            <input
              id="pat-name"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Lakshmi Narayana"
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>
          <div>
            <label htmlFor="pat-lang" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
              Preferred Language
            </label>
            <select
              id="pat-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as PatientLanguage)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            >
              <option value="en">English (en)</option>
              <option value="te">Telugu (te)</option>
              <option value="mixed">Tenglish / Mixed (mixed)</option>
            </select>
          </div>
          <div>
            <label htmlFor="pat-notes" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
              Caregiver Notes
            </label>
            <textarea
              id="pat-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={createMutation.isPending || updateMutation.isPending}>
              {createMutation.isPending || updateMutation.isPending ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
