import { CheckCircle2, Eye, EyeOff, Pencil, Plus, ShieldOff, Trash2, Upload, UserRound, Users, Video, VideoOff, Volume2 } from 'lucide-react';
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
  useCreateFamilyMemberMutation,
  useDeleteFamilyMemberMutation,
  useFamilyMembersQuery,
  useUpdateFamilyMemberMutation,
  type ApiFamilyMember,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';

export function FamilyManagementPage() {
  const { activePatient, activePatientId, status } = useActivePatient();
  const familyQuery = useFamilyMembersQuery(activePatientId);
  const createFamily = useCreateFamilyMemberMutation(activePatientId);
  const updateFamily = useUpdateFamilyMemberMutation(activePatientId);
  const deleteFamily = useDeleteFamilyMemberMutation(activePatientId);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ApiFamilyMember | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ApiFamilyMember | null>(null);

  const [preferredName, setPreferredName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [introduction, setIntroduction] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactLabel, setContactLabel] = useState('');
  const [contactVerified, setContactVerified] = useState(false);
  const [allowVideoCall, setAllowVideoCall] = useState(false);
  const [allowVoiceMessage, setAllowVoiceMessage] = useState(true);
  const [isVisible, setIsVisible] = useState(true);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [clearPhoto, setClearPhoto] = useState(false);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [clearVoice, setClearVoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading family management..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No active patient profile"
        description="Create a patient profile first before adding family profiles."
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
    setPreferredName('');
    setRelationship('');
    setIntroduction('');
    setContactPhone('');
    setContactEmail('');
    setContactLabel('');
    setContactVerified(false);
    setAllowVideoCall(false);
    setAllowVoiceMessage(true);
    setIsVisible(true);
    setPhotoFile(null);
    setClearPhoto(false);
    setVoiceFile(null);
    setClearVoice(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (m: ApiFamilyMember) => {
    setEditing(m);
    setPreferredName(m.preferred_name);
    setRelationship(m.relationship);
    setIntroduction(m.introduction || '');
    setContactPhone(m.contact_phone || '');
    setContactEmail(m.contact_email || '');
    setContactLabel(m.contact_label || '');
    setContactVerified(Boolean(m.contact_verified));
    setAllowVideoCall(Boolean(m.allow_video_call));
    setAllowVoiceMessage(m.allow_voice_message !== false);
    setIsVisible(m.is_visible);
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
    if (!preferredName.trim() || !relationship.trim()) {
      setFormError('Preferred name and relationship are required.');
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
          `/api/v1/patients/${activePatientId}/family/upload-intent`,
          'photo',
          photoFile,
        );
        photoBucket = uploaded.bucket;
        photoPath = uploaded.path;
      }

      if (voiceFile) {
        const uploaded = await uploadAssetViaIntent(
          `/api/v1/patients/${activePatientId}/family/upload-intent`,
          'voice',
          voiceFile,
        );
        voiceBucket = uploaded.bucket;
        voicePath = uploaded.path;
      }

      const commonPayload = {
        preferred_name: preferredName.trim(),
        relationship: relationship.trim(),
        introduction: introduction.trim(),
        photo_bucket: photoBucket,
        photo_path: photoPath,
        voice_bucket: voiceBucket,
        voice_path: voicePath,
        contact_phone: contactPhone.trim() || undefined,
        contact_email: contactEmail.trim() || undefined,
        contact_label: contactLabel.trim() || undefined,
        contact_verified: contactVerified,
        allow_video_call: allowVideoCall && contactVerified,
        allow_voice_message: allowVoiceMessage,
        is_visible: isVisible,
      };

      if (editing) {
        await updateFamily.mutateAsync({
          memberId: editing.id,
          ...commonPayload,
        });
        setBanner(`Updated ${preferredName.trim()}.`);
      } else {
        await createFamily.mutateAsync(commonPayload);
        setBanner(`Added ${preferredName.trim()} to ${activePatient.display_name}'s Family Connections.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save family profile.');
    } finally {
      setSaving(false);
    }
  };

  const members = familyQuery.data ?? [];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Family Connections & Album"
        subtitle={`Manage approved family members, voice messages, verified contacts, and video calling permissions for ${activePatient.display_name}.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Family Connections' }]}
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus size={18} aria-hidden="true" />
            Add Family Member
          </Button>
        }
      />

      {banner && <SuccessBanner message={banner} />}

      {familyQuery.isLoading ? (
        <AsyncLoadingBlock label="Loading family profiles..." />
      ) : familyQuery.error ? (
        <AsyncErrorBlock
          message={(familyQuery.error as Error).message}
          onRetry={() => familyQuery.refetch()}
        />
      ) : members.length === 0 ? (
        <EmptyState
          icon={<Users size={28} />}
          title="No family members added yet"
          description="Add loved ones with their preferred name, relationship, and a warm introduction. Relationships are never guessed by AI."
          action={
            <Button variant="primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              Add First Family Member
            </Button>
          }
        />
      ) : (
        <div className="cg-grid-2">
          {members.map((m) => (
            <Card key={m.id}>
              <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div
                  style={{
                    width: '72px',
                    height: '72px',
                    borderRadius: '16px',
                    background: 'var(--color-accent-soft)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    overflow: 'hidden',
                  }}
                >
                  {m.photo_url ? (
                    <img
                      src={m.photo_url}
                      alt={m.preferred_name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <UserRound size={32} color="var(--color-accent)" aria-hidden="true" />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: '180px', display: 'grid', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{m.preferred_name}</h2>
                    <Badge tone={m.is_visible ? 'mint' : 'grey'}>
                      {m.is_visible ? 'Visible to patient' : 'Hidden'}
                    </Badge>
                  </div>
                  <div style={{ fontWeight: 600, color: 'var(--color-accent)', fontSize: '0.92rem' }}>
                    {m.relationship}
                  </div>
                  {m.introduction && (
                    <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                      {m.introduction}
                    </p>
                  )}
                  {(m.contact_phone || m.contact_email) && (
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                      Contact: {m.contact_label ? `${m.contact_label} · ` : ''}
                      {[m.contact_phone, m.contact_email].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                    {m.contact_verified ? (
                      <Badge tone="mint">
                        <CheckCircle2 size={12} aria-hidden="true" /> Verified Contact
                      </Badge>
                    ) : (
                      <Badge tone="peach">
                        <ShieldOff size={12} aria-hidden="true" /> Unverified Contact
                      </Badge>
                    )}
                    {m.allow_video_call && m.contact_verified && (
                      <Badge tone="cyan">
                        <Video size={12} aria-hidden="true" /> Video Call Allowed
                      </Badge>
                    )}
                    {m.voice_url && m.allow_voice_message !== false && (
                      <Badge tone="lavender">
                        <Volume2 size={12} aria-hidden="true" /> Voice Message
                      </Badge>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                    <Button size="sm" variant="secondary" onClick={() => openEdit(m)}>
                      <Pencil size={14} aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => updateFamily.mutate({ memberId: m.id, is_visible: !m.is_visible })}
                    >
                      {m.is_visible ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      {m.is_visible ? 'Hide' : 'Show'}
                    </Button>
                    {m.contact_verified && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          updateFamily.mutate({ memberId: m.id, allow_video_call: !m.allow_video_call })
                        }
                      >
                        {m.allow_video_call ? (
                          <VideoOff size={14} aria-hidden="true" />
                        ) : (
                          <Video size={14} aria-hidden="true" />
                        )}
                        {m.allow_video_call ? 'Revoke Call' : 'Allow Call'}
                      </Button>
                    )}
                    <Button size="sm" variant="danger" onClick={() => setConfirmDelete(m)}>
                      <Trash2 size={14} aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Family Member' : 'Add Family Member'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '14px' }}>
          {formError && <AsyncErrorBlock message={formError} />}

          <div>
            <label htmlFor="fam-name" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Preferred Name *
            </label>
            <input
              id="fam-name"
              required
              value={preferredName}
              onChange={(e) => setPreferredName(e.target.value)}
              placeholder="e.g., Ravi"
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>

          <div>
            <label htmlFor="fam-rel" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Relationship to Patient *
            </label>
            <input
              id="fam-rel"
              required
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="e.g., Your son"
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>

          <div>
            <label htmlFor="fam-intro" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Warm Introduction
            </label>
            <textarea
              id="fam-intro"
              rows={3}
              value={introduction}
              onChange={(e) => setIntroduction(e.target.value)}
              placeholder="e.g., Lives in Hyderabad and visits on weekends."
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>

          <div className="cg-grid-2">
            <div>
              <label htmlFor="fam-label" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Contact Label (optional)
              </label>
              <input
                id="fam-label"
                value={contactLabel}
                onChange={(e) => setContactLabel(e.target.value)}
                placeholder="e.g., Call Ravi"
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>
            <div>
              <label htmlFor="fam-phone" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Phone Number (optional)
              </label>
              <input
                id="fam-phone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>
          </div>

          <div>
            <label htmlFor="fam-email" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
              Verified Email (optional)
            </label>
            <input
              id="fam-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="ravi@example.com"
              style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
            />
          </div>

          <div style={{ display: 'grid', gap: '6px' }}>
            <span style={{ fontWeight: 600 }}>Familiar Photograph</span>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--color-border)',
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
            label="Family Voice Message"
            existingUrl={!clearVoice ? editing?.voice_url : null}
            selectedFile={voiceFile}
            onFileChange={(f) => {
              setVoiceFile(f);
              if (f) setClearVoice(false);
            }}
            onClearExisting={() => setClearVoice(true)}
          />

          <div style={{ display: 'grid', gap: '8px', paddingTop: '4px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
              <input
                type="checkbox"
                checked={contactVerified}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setContactVerified(checked);
                  if (!checked) setAllowVideoCall(false);
                }}
              />
              Contact information verified by caregiver
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
              <input
                type="checkbox"
                checked={allowVideoCall && contactVerified}
                disabled={!contactVerified}
                onChange={(e) => setAllowVideoCall(e.target.checked)}
              />
              Allow one-tap video calling (requires verified contact)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
              <input
                type="checkbox"
                checked={allowVoiceMessage}
                onChange={(e) => setAllowVoiceMessage(e.target.checked)}
              />
              Allow patient to listen to voice message
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
              <input type="checkbox" checked={isVisible} onChange={(e) => setIsVisible(e.target.checked)} />
              Visible in patient&apos;s Family Connections
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving || createFamily.isPending || updateFamily.isPending}>
              {saving || createFamily.isPending || updateFamily.isPending ? 'Saving...' : 'Save Family Profile'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(confirmDelete)}
        title="Remove Family Member"
        message={`Remove ${confirmDelete?.preferred_name || 'this person'} from the Family Recognition Album?`}
        confirmLabel="Remove"
        danger
        busy={deleteFamily.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          await deleteFamily.mutateAsync(confirmDelete.id);
          setBanner(`Removed ${confirmDelete.preferred_name}.`);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
