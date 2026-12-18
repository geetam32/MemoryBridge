import { CalendarHeart, Cake, Heart, ImagePlus, Pencil, Plus, Sparkles, Trash2, Volume2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AudioRecorderInput } from '../../../components/caregiver/AudioRecorderInput';
import { ConfirmationDialog } from '../../../components/caregiver/ConfirmationDialog';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Modal } from '../../../components/ui/Modal';
import { SelectInput } from '../../../components/ui/SelectInput';
import { TextArea } from '../../../components/ui/TextArea';
import { TextInput } from '../../../components/ui/TextInput';
import {
  uploadAssetViaIntent,
  useCelebrationsQuery,
  useCreateCelebrationMutation,
  useDeleteCelebrationMutation,
  useUpdateCelebrationMutation,
} from '../../../lib/api/hooks';
import type { CelebrationEventType, FamilyCelebration, ReminderPreference } from '../../../types';
import { useActivePatient } from '../patient-profile/useActivePatient';

const REMINDER_LABELS: Record<ReminderPreference, string> = {
  on_day_with_voice: 'On the day + gentle voice announcement',
  on_day_banner: 'On the day (visual card only)',
  week_before_and_day: 'Upcoming week + on the day with voice',
  muted: 'Paused (hidden from patient)',
};

function EventTypeIcon({ type }: { type: CelebrationEventType }) {
  if (type === 'birthday') return <Cake size={20} aria-hidden="true" />;
  if (type === 'anniversary') return <Heart size={20} aria-hidden="true" />;
  return <Sparkles size={20} aria-hidden="true" />;
}

export function CelebrationsManagementPage() {
  const { activePatient, activePatientId, status } = useActivePatient();
  const celebrationsQuery = useCelebrationsQuery(activePatientId);
  const createCelebration = useCreateCelebrationMutation(activePatientId);
  const updateCelebration = useUpdateCelebrationMutation(activePatientId);
  const deleteCelebration = useDeleteCelebrationMutation(activePatientId);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FamilyCelebration | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FamilyCelebration | null>(null);

  const [eventType, setEventType] = useState<CelebrationEventType>('birthday');
  const [customLabel, setCustomLabel] = useState('');
  const [personName, setPersonName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [isRecurringAnnual, setIsRecurringAnnual] = useState(true);
  const [reminderPreference, setReminderPreference] = useState<ReminderPreference>('on_day_with_voice');
  const [notes, setNotes] = useState('');
  const [isApproved, setIsApproved] = useState(true);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [clearPhoto, setClearPhoto] = useState(false);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [clearVoice, setClearVoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading family celebrations..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No active patient profile"
        description="Create a patient profile first before adding birthday and anniversary reminders."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Create Patient Profile</Button>
          </Link>
        }
      />
    );
  }

  const openCreate = () => {
    setEditing(null);
    setEventType('birthday');
    setCustomLabel('');
    setPersonName('');
    setRelationship('');
    setEventDate('');
    setIsRecurringAnnual(true);
    setReminderPreference('on_day_with_voice');
    setNotes('');
    setIsApproved(true);
    setPhotoFile(null);
    setClearPhoto(false);
    setVoiceFile(null);
    setClearVoice(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: FamilyCelebration) => {
    setEditing(item);
    setEventType(item.event_type);
    setCustomLabel(item.custom_event_label || '');
    setPersonName(item.person_name);
    setRelationship(item.relationship);
    setEventDate(item.event_date.slice(0, 10));
    setIsRecurringAnnual(item.is_recurring_annual);
    setReminderPreference(item.reminder_preference);
    setNotes(item.notes || '');
    setIsApproved(item.is_approved);
    setPhotoFile(null);
    setClearPhoto(false);
    setVoiceFile(null);
    setClearVoice(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!personName.trim() || !relationship.trim() || !eventDate) {
      setFormError("Person's name, relationship, and date are required.");
      return;
    }
    if (eventType === 'other' && !customLabel.trim()) {
      setFormError('Please enter a label for this special event.');
      return;
    }

    setSaving(true);
    try {
      let photoBucket = clearPhoto ? null : editing?.photo_bucket ?? null;
      let photoPath = clearPhoto ? null : editing?.photo_path ?? null;
      let voiceBucket = clearVoice ? null : editing?.voice_bucket ?? null;
      let voicePath = clearVoice ? null : editing?.voice_path ?? null;

      if (photoFile) {
        const uploaded = await uploadAssetViaIntent(
          `/api/v1/patients/${activePatientId}/celebrations/upload-intent`,
          'photo',
          photoFile,
        );
        photoBucket = uploaded.bucket;
        photoPath = uploaded.path;
      }

      if (voiceFile) {
        const uploaded = await uploadAssetViaIntent(
          `/api/v1/patients/${activePatientId}/celebrations/upload-intent`,
          'voice',
          voiceFile,
        );
        voiceBucket = uploaded.bucket;
        voicePath = uploaded.path;
      }

      const payload = {
        event_type: eventType,
        custom_event_label: eventType === 'other' ? customLabel.trim() : null,
        person_name: personName.trim(),
        relationship: relationship.trim(),
        event_date: eventDate,
        is_recurring_annual: isRecurringAnnual,
        photo_bucket: photoBucket,
        photo_path: photoPath,
        voice_bucket: voiceBucket,
        voice_path: voicePath,
        reminder_preference: reminderPreference,
        notes: notes.trim(),
        is_approved: isApproved,
      };

      if (editing) {
        await updateCelebration.mutateAsync({ celebrationId: editing.id, ...payload });
        setBanner(`Updated celebration for ${personName.trim()}.`);
      } else {
        await createCelebration.mutateAsync(payload);
        setBanner(`Added ${personName.trim()}'s celebration for ${activePatient.display_name}.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save celebration.');
    } finally {
      setSaving(false);
    }
  };

  const items = celebrationsQuery.data ?? [];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Family Celebrations"
        subtitle={`Birthdays, anniversaries, and special days shown warmly to ${activePatient.display_name}.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Family Celebrations' }]}
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus size={18} aria-hidden="true" />
            Add Celebration
          </Button>
        }
      />

      {banner && <SuccessBanner message={banner} />}

      {celebrationsQuery.isLoading ? (
        <AsyncLoadingBlock label="Loading celebrations..." />
      ) : celebrationsQuery.error ? (
        <AsyncErrorBlock
          message={(celebrationsQuery.error as Error).message}
          onRetry={() => celebrationsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CalendarHeart size={28} />}
          title="No family celebrations added yet"
          description="Add birthdays and anniversaries with a familiar photograph and an optional warm voice message from family."
          action={
            <Button variant="primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              Add First Celebration
            </Button>
          }
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
            gap: 'var(--space-4)',
          }}
        >
          {items.map((item) => (
            <Card key={item.id} style={{ display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                {item.photo_url ? (
                  <img
                    src={item.photo_url}
                    alt={`${item.person_name} (${item.relationship})`}
                    style={{
                      width: '68px',
                      height: '68px',
                      borderRadius: '14px',
                      objectFit: 'cover',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '68px',
                      height: '68px',
                      borderRadius: '14px',
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <EventTypeIcon type={item.event_type} />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{item.person_name}</div>
                  <div className="memora-muted" style={{ fontSize: '0.9rem' }}>
                    {item.relationship} •{' '}
                    {item.event_type === 'other'
                      ? item.custom_event_label || 'Special Day'
                      : item.event_type === 'birthday'
                        ? 'Birthday'
                        : 'Anniversary'}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                    {item.is_today ? (
                      <Badge tone="mint">Today!</Badge>
                    ) : item.days_until > 0 ? (
                      <Badge tone="cyan">In {item.days_until} day{item.days_until === 1 ? '' : 's'}</Badge>
                    ) : (
                      <Badge tone="grey">Past</Badge>
                    )}
                    {item.is_recurring_annual && <Badge tone="grey">Annual</Badge>}
                    {item.voice_url && (
                      <Badge tone="lavender">
                        <Volume2 size={12} aria-hidden="true" /> Voice message
                      </Badge>
                    )}
                    {!item.is_approved && <Badge tone="peach">Unapproved</Badge>}
                  </div>
                </div>
              </div>

              <div className="memora-muted" style={{ fontSize: '0.88rem' }}>
                <div>Date: {item.event_date.slice(0, 10)}</div>
                <div>Reminder: {REMINDER_LABELS[item.reminder_preference]}</div>
                {item.last_delivered_at && (
                  <div>Last shown to patient: {new Date(item.last_delivered_at).toLocaleDateString()}</div>
                )}
              </div>

              {item.notes && <p style={{ margin: 0, fontSize: '0.92rem' }}>{item.notes}</p>}

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <Button variant="secondary" size="sm" onClick={() => openEdit(item)}>
                  <Pencil size={14} aria-hidden="true" />
                  Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => setConfirmDelete(item)}>
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.person_name}'s Celebration` : 'Add Family Celebration'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '18px' }}>
          {/* Section 1: Event Type Pill Selector */}
          <div style={{ display: 'grid', gap: '8px' }}>
            <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>
              Event Type
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              {(
                [
                  { value: 'birthday', label: 'Birthday', icon: Cake },
                  { value: 'anniversary', label: 'Anniversary', icon: Heart },
                  { value: 'other', label: 'Special Day', icon: Sparkles },
                ] as const
              ).map(({ value, label, icon: Icon }) => {
                const active = eventType === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setEventType(value)}
                    aria-pressed={active}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md, 12px)',
                      border: active
                        ? '1.5px solid var(--color-accent)'
                        : '1px solid var(--color-border)',
                      background: active ? 'var(--color-accent-soft)' : 'var(--color-surface)',
                      color: active ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                      fontWeight: active ? 700 : 600,
                      fontSize: '0.9rem',
                      cursor: 'pointer',
                      transition: 'all 140ms ease',
                    }}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {eventType === 'other' && (
            <TextInput
              label="Special Event Name"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="e.g., Retirement Day, Housewarming"
              required
            />
          )}

          {/* Section 2: Person & Date */}
          <div className="cg-grid-2">
            <TextInput
              label="Person's Name"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="e.g., Anu"
              required
            />
            <TextInput
              label="Relationship"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="e.g., Daughter"
              required
            />
          </div>

          <div className="cg-grid-2" style={{ alignItems: 'end' }}>
            <TextInput
              label="Celebration Date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              required
            />

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 14px',
                borderRadius: 'var(--radius-md, 12px)',
                border: '1px solid var(--color-border)',
                background: 'var(--color-bg-subtle, var(--color-surface))',
                cursor: 'pointer',
                fontSize: '0.9rem',
                fontWeight: 500,
                minHeight: '42px',
              }}
            >
              <input
                type="checkbox"
                checked={isRecurringAnnual}
                onChange={(e) => setIsRecurringAnnual(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: 'var(--color-accent)' }}
              />
              <span>Repeat every year</span>
            </label>
          </div>

          {/* Section 3: Media (Photo & Voice) */}
          <div
            style={{
              display: 'grid',
              gap: '14px',
              padding: '14px',
              borderRadius: 'var(--radius-lg, 16px)',
              border: '1px solid var(--color-border)',
              background: 'var(--color-bg-subtle, rgba(0,0,0,0.015))',
            }}
          >
            <div style={{ display: 'grid', gap: '8px' }}>
              <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                Familiar Photograph (optional)
              </span>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                {(photoPreviewUrl || (editing?.photo_url && !clearPhoto)) && (
                  <img
                    src={photoPreviewUrl || editing?.photo_url || ''}
                    alt="Celebration preview"
                    style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '12px',
                      objectFit: 'cover',
                      border: '1px solid var(--color-border)',
                    }}
                  />
                )}
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '9px 14px',
                    borderRadius: 'var(--radius-md, 12px)',
                    border: '1px dashed var(--color-border)',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text-primary)',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <ImagePlus size={16} aria-hidden="true" />
                  {photoFile ? photoFile.name : 'Choose Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      if (f) {
                        setPhotoFile(f);
                        setClearPhoto(false);
                      }
                    }}
                  />
                </label>
                {(photoFile || (editing?.photo_url && !clearPhoto)) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setPhotoFile(null);
                      setClearPhoto(true);
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>

            <AudioRecorderInput
              label="Optional Family Voice Message"
              existingUrl={!clearVoice ? editing?.voice_url : null}
              selectedFile={voiceFile}
              onFileChange={(f) => {
                setVoiceFile(f);
                if (f) setClearVoice(false);
              }}
              onClearExisting={() => setClearVoice(true)}
            />
          </div>

          {/* Section 4: Reminder & Approval */}
          <SelectInput
            label="Reminder Preference"
            value={reminderPreference}
            onChange={(e) => setReminderPreference(e.target.value as ReminderPreference)}
            options={[
              { value: 'on_day_with_voice', label: 'On the day + gentle voice announcement' },
              { value: 'on_day_banner', label: 'On the day (visual card only)' },
              { value: 'week_before_and_day', label: 'Upcoming week + on the day with voice' },
              { value: 'muted', label: 'Paused (hidden from patient)' },
            ]}
          />

          <TextArea
            label="Warm Note (optional)"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Wishing you a joyful day!"
          />

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: 'var(--radius-md, 12px)',
              border: '1px solid var(--color-border)',
              background: isApproved ? 'var(--color-mint, #ecfdf5)' : 'var(--color-surface)',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.9rem',
            }}
          >
            <input
              type="checkbox"
              checked={isApproved}
              onChange={(e) => setIsApproved(e.target.checked)}
              style={{ width: '16px', height: '16px', accentColor: 'var(--color-accent)' }}
            />
            <span>Approved to show on Patient Dashboard</span>
          </label>

          {formError && <AsyncErrorBlock message={formError} />}

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px',
              paddingTop: '8px',
              borderTop: '1px solid var(--color-border)',
            }}
          >
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Celebration'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(confirmDelete)}
        title="Delete celebration?"
        message={`Remove ${confirmDelete?.person_name ?? 'this'}'s celebration reminder?`}
        confirmLabel="Delete"
        danger
        busy={deleteCelebration.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          await deleteCelebration.mutateAsync(confirmDelete.id);
          setBanner(`Removed ${confirmDelete.person_name}'s celebration.`);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
