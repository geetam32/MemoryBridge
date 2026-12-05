import { Eye, EyeOff, Pencil, Plus, Trash2, UserRound, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmationDialog } from '../../../components/caregiver/ConfirmationDialog';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Modal } from '../../../components/ui/Modal';
import {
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
  const [contactLabel, setContactLabel] = useState('');
  const [isVisible, setIsVisible] = useState(true);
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
    setContactLabel('');
    setIsVisible(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (m: ApiFamilyMember) => {
    setEditing(m);
    setPreferredName(m.preferred_name);
    setRelationship(m.relationship);
    setIntroduction(m.introduction || '');
    setContactPhone(m.contact_phone || '');
    setContactLabel(m.contact_label || '');
    setIsVisible(m.is_visible);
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

    try {
      if (editing) {
        await updateFamily.mutateAsync({
          memberId: editing.id,
          preferred_name: preferredName.trim(),
          relationship: relationship.trim(),
          introduction: introduction.trim(),
          contact_phone: contactPhone.trim() || undefined,
          contact_label: contactLabel.trim() || undefined,
          is_visible: isVisible,
        });
        setBanner(`Updated ${preferredName.trim()}.`);
      } else {
        await createFamily.mutateAsync({
          preferred_name: preferredName.trim(),
          relationship: relationship.trim(),
          introduction: introduction.trim(),
          contact_phone: contactPhone.trim() || undefined,
          contact_label: contactLabel.trim() || undefined,
          is_visible: isVisible,
        });
        setBanner(`Added ${preferredName.trim()} to ${activePatient.display_name}'s Family Album.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save family profile.');
    }
  };

  const members = familyQuery.data ?? [];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Family Recognition Album"
        subtitle={`Caregiver-verified family profiles shown to ${activePatient.display_name} when visible.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Family' }]}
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
                  {m.contact_phone && (
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                      Contact: {m.contact_label ? `${m.contact_label} · ` : ''}{m.contact_phone}
                    </div>
                  )}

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

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
            <input type="checkbox" checked={isVisible} onChange={(e) => setIsVisible(e.target.checked)} />
            Visible in patient&apos;s Family Recognition Album
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={createFamily.isPending || updateFamily.isPending}>
              {createFamily.isPending || updateFamily.isPending ? 'Saving...' : 'Save Family Profile'}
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
