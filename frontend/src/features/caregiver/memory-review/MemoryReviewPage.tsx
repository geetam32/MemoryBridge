import { ArrowLeft, Check, Pencil, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppContext } from '../../../app/providers';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  AsyncStateBar,
  SuccessBanner,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useAsyncState } from '../../../hooks/useAsyncDemo';
import type { MemoryItem } from '../../../types';

export function MemoryReviewPage() {
  const { id } = useParams();
  const { t, memories, updateMemoryStatus } = useAppContext();
  const { status, errorMessage, simulateLoad } = useAsyncState('success');

  const memory = memories.find((m) => m.id === id) || memories[0];
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(memory?.aiSuggestion?.title || memory?.title || '');
  const [draftCaption, setDraftCaption] = useState(
    memory?.aiSuggestion?.caption || memory?.caption || '',
  );
  const [draftCategory, setDraftCategory] = useState<MemoryItem['category']>(
    memory?.aiSuggestion?.category || memory?.category || 'Family',
  );
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  if (!memory) {
    return (
      <EmptyState
        icon={<Sparkles size={24} />}
        title="Memory not found"
        description="This memory record could not be located."
        action={
          <Link to="/caregiver/memories">
            <Button>Back to Memory Library</Button>
          </Link>
        }
      />
    );
  }

  const handleApprove = () => {
    updateMemoryStatus(memory.id, 'approved', {
      title: draftTitle,
      caption: draftCaption,
      category: draftCategory,
    });
    setIsEditing(false);
    setActionMessage('Memory approved! It is now available in the patient experience.');
  };

  const handleReject = () => {
    updateMemoryStatus(memory.id, 'rejected');
    setIsEditing(false);
    setActionMessage('AI suggestion rejected. This item will not be shown to the patient.');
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
        <Link to="/caregiver/memories" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
          <ArrowLeft size={18} aria-hidden="true" />
          Back to {t.navMemories}
        </Link>
        <AsyncStateBar status={status} onSimulate={simulateLoad} />
      </div>

      {actionMessage ? <SuccessBanner message={actionMessage} /> : null}
      {status === 'loading' ? <AsyncLoadingBlock /> : null}
      {status === 'error' ? (
        <AsyncErrorBlock
          message={errorMessage || 'Could not load memory review.'}
          onRetry={() => simulateLoad('success')}
        />
      ) : null}

      {status === 'success' ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 'var(--space-6)',
            alignItems: 'start',
          }}
        >
          {/* Original Media */}
          <Card padding="md" style={{ padding: 0, overflow: 'hidden' }}>
            <img
              src={memory.imageUrl}
              alt={memory.altText}
              style={{ width: '100%', maxHeight: '420px', objectFit: 'cover', display: 'block' }}
            />
            <div style={{ padding: 'var(--space-5)' }}>
              <Badge tone="grey">Original Uploaded Media</Badge>
              <p style={{ marginBottom: 0, color: 'var(--color-text-secondary)', fontSize: '0.92rem' }}>
                Alt text: {memory.altText}
              </p>
            </div>
          </Card>

          {/* Proposed AI Metadata & Caregiver Review Controls */}
          <Card tone="white" style={{ display: 'grid', gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              {memory.approvalStatus === 'pending_review' ? (
                <Badge tone="peach">
                  <Sparkles size={14} aria-hidden="true" />
                  {t.aiUnverifiedBadge}
                </Badge>
              ) : memory.approvalStatus === 'approved' ? (
                <Badge tone="mint">Approved for Patient View</Badge>
              ) : (
                <Badge tone="grey">Rejected</Badge>
              )}
            </div>

            {memory.aiSuggestion?.uncertaintyNote ? (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--color-light-peach)',
                  color: 'var(--color-warning-text)',
                  fontSize: '0.9rem',
                }}
              >
                {memory.aiSuggestion.uncertaintyNote}
              </div>
            ) : null}

            <div style={{ display: 'grid', gap: '12px' }}>
              <div>
                <label htmlFor="rev-title" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Proposed Title
                </label>
                <input
                  id="rev-title"
                  type="text"
                  value={draftTitle}
                  disabled={!isEditing}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border)',
                    background: isEditing ? 'var(--color-white)' : 'var(--color-surface-subtle)',
                  }}
                />
              </div>

              <div>
                <label htmlFor="rev-caption" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Proposed Caption
                </label>
                <textarea
                  id="rev-caption"
                  rows={3}
                  value={draftCaption}
                  disabled={!isEditing}
                  onChange={(e) => setDraftCaption(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border)',
                    background: isEditing ? 'var(--color-white)' : 'var(--color-surface-subtle)',
                  }}
                />
              </div>

              <div>
                <label htmlFor="rev-category" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Category
                </label>
                <select
                  id="rev-category"
                  value={draftCategory}
                  disabled={!isEditing}
                  onChange={(e) => setDraftCategory(e.target.value as MemoryItem['category'])}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border)',
                    background: isEditing ? 'var(--color-white)' : 'var(--color-surface-subtle)',
                  }}
                >
                  <option value="Family">Family</option>
                  <option value="Celebration">Celebration</option>
                  <option value="Travel">Travel</option>
                  <option value="Daily life">Daily life</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '8px' }}>
              <Button variant="primary" onClick={handleApprove}>
                <Check size={16} aria-hidden="true" />
                {t.approve}
              </Button>
              <Button variant="secondary" onClick={() => setIsEditing((prev) => !prev)}>
                <Pencil size={16} aria-hidden="true" />
                {isEditing ? 'Done editing' : t.edit}
              </Button>
              <Button variant="danger" onClick={handleReject}>
                <X size={16} aria-hidden="true" />
                {t.reject}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
