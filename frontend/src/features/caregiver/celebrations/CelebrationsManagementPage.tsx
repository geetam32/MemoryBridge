import { CalendarHeart, Cake, Heart, Pencil, Plus, Sparkles, Trash2, Upload, Volume2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
  const [clearPhoto, setClearPhoto] = useState(false);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [clearVoice, setClearVoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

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
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <label style={{ display: 'grid', gap: '6px' }}>
              <span className="memora-label">Event Type</span>
              <select
                className="memora-input"
                value={eventType}
                onChange={(e) => setEventType(e.target.value as CelebrationEventType)}
              >
                <option value="birthday">Birthday</option>
                <option value="anniversary">Anniversary</option>
                <option value="other">Other Special Day</option>
              </select>
            </label>

            <label style={{ display: 'grid', gap: '6px' }}>
              <span className="memora-label">Date</span>
              <input
                type="date"
                className="memora-input"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </label>
          </div>

          {eventType === 'other' && (
            <label style={{ display: 'grid', gap: '6px' }}>
              <span className="memora-label">Event Name</span>
              <input
                className="memora-input"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="e.g., Retirement Day, Housewarming"
                required
              />
            </label>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <label style={{ display: 'grid', gap: '6px' }}>
              <span className="memora-label">Person's Name</span>
              <input
                className="memora-input"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder="e.g., Anu"
                required
              />
            </label>

            <label style={{ display: 'grid', gap: '6px' }}>
              <span className="memora-label">Relationship</span>
              <input
                className="memora-input"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g., Daughter"
                required
              />
            </label>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isRecurringAnnual}
              onChange={(e) => setIsRecurringAnnual(e.target.checked)}
            />
            <span>Repeat every year (annual reminder)</span>
          </label>

          <label style={{ display: 'grid', gap: '6px' }}>
            <span className="memora-label">Reminder Preference</span>
            <select
              className="memora-input"
              value={reminderPreference}
              onChange={(e) => setReminderPreference(e.target.value as ReminderPreference)}
            >
              <option value="on_day_with_voice">On the day + gentle voice announcement</option>
              <option value="on_day_banner">On the day (visual card only)</option>
              <option value="week_before_and_day">Upcoming week + on the day with voice</option>
              <option value="muted">Paused (hidden from patient)</option>
            </select>
          </label>

          <div style={{ display: 'grid', gap: '6px' }}>
            <span className="memora-label">Familiar Photograph (optional)</span>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-surface)',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Upload size={15} aria-hidden="true" />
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
                  Remove Photo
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

          <label style={{ display: 'grid', gap: '6px' }}>
            <span className="memora-label">Warm Note (optional)</span>
            <textarea
              className="memora-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Wishing you a joyful day!"
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isApproved}
              onChange={(e) => setIsApproved(e.target.checked)}
            />
            <span>Approved to show on Patient Dashboard</span>
          </label>

          {formError && <AsyncErrorBlock message={formError} />}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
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
