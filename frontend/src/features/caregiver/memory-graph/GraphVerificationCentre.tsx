import { Check, CheckCheck, Sparkles, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import type { GraphSuggestion } from './memoryGraphTypes';

interface GraphVerificationCentreProps {
  suggestions: GraphSuggestion[];
  loading: boolean;
  onApprove: (id: string) => Promise<unknown>;
  onReject: (id: string) => Promise<unknown>;
  onBulkApprove: (ids: string[]) => Promise<unknown>;
  onRunAnalysis: () => Promise<unknown>;
  onDetectDuplicates: () => Promise<unknown>;
  onSuggestConnections: () => Promise<unknown>;
  busy?: boolean;
}

export function GraphVerificationCentre({
  suggestions,
  loading,
  onApprove,
  onReject,
  onBulkApprove,
  onRunAnalysis,
  onDetectDuplicates,
  onSuggestConnections,
  busy = false,
}: GraphVerificationCentreProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulk = async () => {
    if (selectedIds.size === 0) return;
    await onBulkApprove(Array.from(selectedIds));
    setSelectedIds(new Set());
  };

  return (
    <section
      aria-label="Memory Verification Centre"
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-lg)',
        padding: '16px',
        display: 'grid',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem' }}>AI Verification Centre</h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
            Only caregiver-verified entities and relationships are used in patient-facing experiences.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Button size="sm" variant="secondary" onClick={onRunAnalysis} disabled={busy}>
            <Sparkles size={14} /> Extract Entities
          </Button>
          <Button size="sm" variant="secondary" onClick={onSuggestConnections} disabled={busy}>
            Suggest Links
          </Button>
          <Button size="sm" variant="secondary" onClick={onDetectDuplicates} disabled={busy}>
            <Users size={14} /> Find Duplicates
          </Button>
          {selectedIds.size > 0 && (
            <Button size="sm" variant="primary" onClick={handleBulk} disabled={busy}>
              <CheckCheck size={14} /> Approve Selected ({selectedIds.size})
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>Loading suggestions...</p>
      ) : suggestions.length === 0 ? (
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
          No pending AI suggestions. Click "Extract Entities" or "Suggest Links" to analyse memories.
        </p>
      ) : (
        <div style={{ display: 'grid', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
          {suggestions.map((s) => {
            const p = s.suggested_payload || {};
            const ev = s.evidence_json || {};
            let title = String(p.name || p.question || s.suggestion_type);
            if (s.suggestion_type === 'relationship') {
              title = `${String(p.source_name || '?')} → ${String(p.relationship_type || 'RELATED_TO')} → ${String(p.target_name || '?')}`;
            } else if (s.suggestion_type === 'duplicate') {
              title = `Merge "${String(p.duplicate_name || '?')}" into "${String(p.primary_name || '?')}"`;
            }

            return (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-surface-subtle)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1, minWidth: '220px' }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.has(s.id)}
                    onChange={() => toggleSelect(s.id)}
                    aria-label={`Select suggestion ${title}`}
                    style={{ marginTop: '4px' }}
                  />
                  <div style={{ display: 'grid', gap: '4px' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <Badge variant="pending">{s.suggestion_type}</Badge>
                      <strong style={{ fontSize: '0.9rem' }}>{title}</strong>
                      <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                        Confidence: {Math.round((s.confidence_score || 0) * 100)}%
                      </span>
                    </div>
                    {(Boolean(ev.evidence_text) || Boolean(ev.memory_title)) && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                        {ev.memory_title ? `Source: ${String(ev.memory_title)} — ` : ''}
                        {ev.evidence_text ? String(ev.evidence_text) : ''}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '6px' }}>
                  <Button size="sm" variant="primary" onClick={() => onApprove(s.id)} disabled={busy}>
                    <Check size={14} /> Approve
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onReject(s.id)} disabled={busy}>
                    <X size={14} /> Reject
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
