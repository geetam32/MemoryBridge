import { Images, Plus, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import { Modal } from '../../../components/ui/Modal';
import { useAsyncState } from '../../../hooks/useAsyncDemo';

const CATEGORIES = ['All', 'Family', 'Celebration', 'Travel', 'Daily life'] as const;

export function MemoryLibraryPage() {
  const { t, selectedPatient, memories } = useAppContext();
  const { status, errorMessage, simulateLoad } = useAsyncState('success');
  const [categoryFilter, setCategoryFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  const filteredMemories = memories.filter((m) => {
    const matchesPatient = m.patientId === selectedPatient.id;
    const matchesCategory = categoryFilter === 'All' || m.category === categoryFilter;
    return matchesPatient && matchesCategory;
  });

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
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>{t.navMemories}</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-secondary)' }}>
            Private library for {selectedPatient.displayName}. Only approved memories appear in
            patient mode.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
          <AsyncStateBar status={status} onSimulate={simulateLoad} />
          <Button variant="primary" onClick={() => setUploadOpen(true)}>
            <Plus size={18} aria-hidden="true" />
            Upload memory
          </Button>
        </div>
      </div>

      {uploadSuccess ? (
        <SuccessBanner message="Sample upload queued! AI suggestions will appear as unverified for your review." />
      ) : null}

      {/* Category Filter Pills */}
      <div role="group" aria-label="Filter memories by category" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {CATEGORIES.map((category) => (
          <Button
            key={category}
            size="sm"
            variant={categoryFilter === category ? 'primary' : 'secondary'}
            onClick={() => setCategoryFilter(category)}
            aria-pressed={categoryFilter === category}
          >
            {category}
          </Button>
        ))}
      </div>

      {status === 'loading' ? <AsyncLoadingBlock /> : null}
      {status === 'error' ? (
        <AsyncErrorBlock
          message={errorMessage || 'Unable to load memory library.'}
          onRetry={() => simulateLoad('success')}
        />
      ) : null}

      {status === 'empty' || (status === 'success' && filteredMemories.length === 0) ? (
        <EmptyState
          icon={<Images size={24} />}
          title="No memories in this view"
          description="Try another category filter or upload a new family photo or story."
          action={<Button onClick={() => setCategoryFilter('All')}>Reset filters</Button>}
        />
      ) : null}

      {status === 'success' && filteredMemories.length > 0 ? (
        <div className="card-grid grid-3">
          {filteredMemories.map((memory) => (
            <Card key={memory.id} style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <img
                src={memory.imageUrl}
                alt={memory.altText}
                style={{ width: '100%', height: '190px', objectFit: 'cover', display: 'block' }}
              />
              <div style={{ padding: 'var(--space-5)', display: 'grid', gap: '10px', flex: 1 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  <Badge tone="cyan">{memory.category}</Badge>
                  {memory.approvalStatus === 'pending_review' ? (
                    <Badge tone="peach">
                      <Sparkles size={12} aria-hidden="true" />
                      {t.aiUnverifiedBadge}
                    </Badge>
                  ) : (
                    <Badge tone="mint">Approved</Badge>
                  )}
                </div>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{memory.title}</h2>
                <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.92rem' }}>
                  {memory.caption}
                </p>
                <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
                  <Link to={`/caregiver/memories/${memory.id}`}>
                    <Button variant="secondary" size="sm" style={{ width: '100%' }}>
                      {memory.approvalStatus === 'pending_review' ? 'Review AI suggestion' : 'View details'}
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      <Modal open={uploadOpen} title="Upload Personal Memory" onClose={() => setUploadOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setUploadOpen(false);
            setUploadSuccess(true);
          }}
          style={{ display: 'grid', gap: 'var(--space-4)' }}
        >
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
            Uploaded media stays private. Any AI-generated title or caption will be marked as
            unverified until you approve it.
          </p>
          <div>
            <label htmlFor="upload-title" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
              Optional caregiver note
            </label>
            <input
              id="upload-title"
              type="text"
              placeholder="e.g., Family picnic at the park"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--color-border)',
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Simulate Upload
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
