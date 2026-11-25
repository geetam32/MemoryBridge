import { Pencil, Plus, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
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
import type { ApiPatient } from '../../../types';
import { useAppContext } from '../../../app/providers';
import { useAuth } from '../../auth/useAuth';
import {
  useCreatePatientMutation,
  usePatientsQuery,
  useUpdatePatientMutation,
} from './usePatients';

const patientSchema = z.object({
  display_name: z.string().trim().min(1, 'Patient name is required.').max(120),
  preferred_language: z.enum(['en', 'te', 'mixed']),
  accessibility_preferences: z.object({
    large_text: z.boolean(),
    high_contrast: z.boolean(),
    reduced_motion: z.boolean(),
    notes: z.string().max(500),
  }),
});

export function PatientProfilePage() {
  const { user } = useAuth();
  const { patients: samplePatients } = useAppContext();
  const { data: apiPatients, isLoading, isError, error, refetch } = usePatientsQuery();
  const createMutation = useCreatePatientMutation();
  const updateMutation = useUpdatePatientMutation();

  const patients: ApiPatient[] | undefined = user
    ? apiPatients
    : samplePatients.map((p) => ({
        id: p.id,
        display_name: p.displayName,
        preferred_language: p.preferredLanguage,
        accessibility_preferences: {
          large_text: true,
          high_contrast: false,
          reduced_motion: false,
          notes: p.accessibilityNotes,
        },
        created_by: 'preview',
        created_at: '',
        updated_at: '',
      }));

  const [createOpen, setCreateOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<ApiPatient | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'te' | 'mixed'>('en');
  const [largeText, setLargeText] = useState(true);
  const [highContrast, setHighContrast] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const resetForm = (patient?: ApiPatient) => {
    setFormError(null);
    if (patient) {
      setDisplayName(patient.display_name);
      setPreferredLanguage(patient.preferred_language);
      setLargeText(Boolean(patient.accessibility_preferences?.large_text));
      setHighContrast(Boolean(patient.accessibility_preferences?.high_contrast));
      setReducedMotion(Boolean(patient.accessibility_preferences?.reduced_motion));
      setNotes(patient.accessibility_preferences?.notes || '');
    } else {
      setDisplayName('');
      setPreferredLanguage('en');
      setLargeText(true);
      setHighContrast(false);
      setReducedMotion(false);
      setNotes('');
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = patientSchema.safeParse({
      display_name: displayName,
      preferred_language: preferredLanguage,
      accessibility_preferences: {
        large_text: largeText,
        high_contrast: highContrast,
        reduced_motion: reducedMotion,
        notes,
      },
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Please check the form fields.');
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      setCreateOpen(false);
      setSuccessMessage('Patient profile created.');
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create patient.');
    }
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPatient) return;

    const parsed = patientSchema.safeParse({
      display_name: displayName,
      preferred_language: preferredLanguage,
      accessibility_preferences: {
        large_text: largeText,
        high_contrast: highContrast,
        reduced_motion: reducedMotion,
        notes,
      },
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Please check the form fields.');
      return;
    }

    try {
      await updateMutation.mutateAsync({ id: editingPatient.id, payload: parsed.data });
      setEditingPatient(null);
      setSuccessMessage('Patient preferences updated.');
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update patient.');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>Patient Profiles &amp; Preferences</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-secondary)' }}>
            Create and manage authorised patient profiles, language, and accessibility settings.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            resetForm();
            setCreateOpen(true);
          }}
        >
          <Plus size={18} aria-hidden="true" />
          New Patient Profile
        </Button>
      </div>

      {successMessage ? <SuccessBanner message={successMessage} /> : null}

      {isLoading ? <AsyncLoadingBlock /> : null}

      {isError ? (
        <AsyncErrorBlock
          message={error instanceof Error ? error.message : 'Failed to load patient profiles.'}
          onRetry={() => refetch()}
        />
      ) : null}

      {!isLoading && !isError && (!patients || patients.length === 0) ? (
        <EmptyState
          icon={<UserPlus size={24} />}
          title="Create your first patient profile"
          description="You do not have any patient profiles yet. Add one to configure language and accessibility preferences."
          action={
            <Button
              variant="primary"
              onClick={() => {
                resetForm();
                setCreateOpen(true);
              }}
            >
              <Plus size={18} aria-hidden="true" />
              Create Patient Profile
            </Button>
          }
        />
      ) : null}

      {!isLoading && !isError && patients && patients.length > 0 ? (
        <div className="card-grid grid-2">
          {patients.map((patient) => (
            <Card key={patient.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: '0 0 6px', fontSize: '1.2rem' }}>{patient.display_name}</h2>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    <Badge tone="cyan">Language: {patient.preferred_language}</Badge>
                    {patient.accessibility_preferences?.large_text ? (
                      <Badge tone="lavender">Large text</Badge>
                    ) : null}
                    {patient.accessibility_preferences?.high_contrast ? (
                      <Badge tone="mint">High contrast</Badge>
                    ) : null}
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    resetForm(patient);
                    setEditingPatient(patient);
                  }}
                >
                  <Pencil size={15} aria-hidden="true" />
                  Edit
                </Button>
              </div>
              {patient.accessibility_preferences?.notes ? (
                <p style={{ marginBottom: 0, color: 'var(--color-text-secondary)' }}>
                  {patient.accessibility_preferences.notes}
                </p>
              ) : null}
            </Card>
          ))}
        </div>
      ) : null}

      <Modal
        open={createOpen || Boolean(editingPatient)}
        title={editingPatient ? 'Edit Patient Profile' : 'Create Patient Profile'}
        onClose={() => {
          setCreateOpen(false);
          setEditingPatient(null);
        }}
      >
        <form
          onSubmit={editingPatient ? handleUpdate : handleCreate}
          style={{ display: 'grid', gap: 'var(--space-4)' }}
        >
          {formError ? (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--color-danger-bg)',
                color: 'var(--color-danger)',
                fontSize: '0.9rem',
              }}
            >
              {formError}
            </div>
          ) : null}

          <div>
            <label htmlFor="pat-name" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
              Patient Display Name
            </label>
            <input
              id="pat-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Lakshmi Narayana"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--color-border)',
              }}
            />
          </div>

          <div>
            <label htmlFor="pat-lang" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
              Preferred Language
            </label>
            <select
              id="pat-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'te' | 'mixed')}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--color-border)',
              }}
            >
              <option value="en">English (en)</option>
              <option value="te">Telugu (te)</option>
              <option value="mixed">Tenglish / Mixed (mixed)</option>
            </select>
          </div>

          <fieldset style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: '12px' }}>
            <legend style={{ fontWeight: 600, padding: '0 6px' }}>Accessibility Preferences</legend>
            <div style={{ display: 'grid', gap: '8px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" checked={largeText} onChange={(e) => setLargeText(e.target.checked)} />
                Large text
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} />
                High contrast
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" checked={reducedMotion} onChange={(e) => setReducedMotion(e.target.checked)} />
                Reduced motion
              </label>
            </div>
          </fieldset>

          <div>
            <label htmlFor="pat-notes" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
              Comfort &amp; Accessibility Notes
            </label>
            <textarea
              id="pat-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--color-border)',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button
              variant="secondary"
              onClick={() => {
                setCreateOpen(false);
                setEditingPatient(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {createMutation.isPending || updateMutation.isPending ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
