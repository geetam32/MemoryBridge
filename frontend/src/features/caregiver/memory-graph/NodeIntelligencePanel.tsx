import { CheckCircle2, Film, Focus, Link2, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ENTITY_CATEGORY_META, type GraphNodeDetail } from './memoryGraphTypes';

interface NodeIntelligencePanelProps {
  detail: GraphNodeDetail | undefined;
  loading: boolean;
  onClose: () => void;
  onFocusNode: (nodeId: string) => void;
  onUpdateNode: (nodeId: string, updates: Record<string, unknown>) => Promise<unknown>;
  onDeleteNode: (nodeId: string) => Promise<unknown>;
  onGenerateVideo: (nodeId: string, title: string) => Promise<unknown>;
  onSelectNode: (nodeId: string) => void;
}

export function NodeIntelligencePanel({
  detail,
  loading,
  onClose,
  onFocusNode,
  onUpdateNode,
  onDeleteNode,
  onGenerateVideo,
  onSelectNode,
}: NodeIntelligencePanelProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (loading) {
    return (
      <aside className="mg-side-panel" aria-label="Entity intelligence details">
        <p style={{ color: 'var(--color-text-secondary)' }}>Loading entity details...</p>
      </aside>
    );
  }

  if (!detail) return null;
  const { node, connected_nodes, sources, associated_memories } = detail;
  const meta = ENTITY_CATEGORY_META[node.entity_type] || { label: node.entity_type, color: '#94A3B8' };

  const startEdit = () => {
    setName(node.name);
    setDescription(node.description || '');
    setEditing(true);
  };

  const saveEdit = async () => {
    await onUpdateNode(node.id, { name: name.trim() || node.name, description: description.trim() });
    setEditing(false);
    setStatusMsg('Entity updated.');
  };

  const verifyNow = async () => {
    await onUpdateNode(node.id, { verification_status: 'verified' });
    setStatusMsg('Marked as verified.');
  };

  const handleVideo = async () => {
    await onGenerateVideo(node.id, `${node.name} Memories`);
    setStatusMsg('FFmpeg memory film queued in AI Film Studio.');
  };

  return (
    <aside className="mg-side-panel" aria-label="Entity intelligence details">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            style={{
              width: '14px',
              height: '14px',
              borderRadius: '999px',
              background: meta.color,
              flexShrink: 0,
            }}
          />
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{node.name}</h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>{meta.label}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close entity panel"
          style={{
            background: 'transparent',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            padding: '4px',
            cursor: 'pointer',
          }}
        >
          <X size={16} />
        </button>
      </div>

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        <Badge variant={node.verification_status === 'verified' ? 'approved' : 'pending'}>
          {node.verification_status}
        </Badge>
        <Badge tone="cyan">{node.degree} connections</Badge>
      </div>

      {statusMsg && (
        <div style={{ fontSize: '0.82rem', color: 'var(--color-success-text)', background: 'var(--color-success-bg)', padding: '6px 10px', borderRadius: '8px' }}>
          {statusMsg}
        </div>
      )}

      {editing ? (
        <div style={{ display: 'grid', gap: '8px' }}>
          <input
            className="cg-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Entity name"
          />
          <textarea
            className="cg-input"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-label="Entity description"
          />
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button size="sm" variant="primary" onClick={saveEdit}>Save</Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
          {node.description || 'No description added yet.'}
        </p>
      )}

      {node.alternative_names?.length > 0 && (
        <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
          <strong>Also known as:</strong> {node.alternative_names.join(', ')}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        <Button size="sm" variant="secondary" onClick={() => onFocusNode(node.id)}>
          <Focus size={14} /> Focus
        </Button>
        <Button size="sm" variant="secondary" onClick={startEdit}>
          <Pencil size={14} /> Edit
        </Button>
        {node.verification_status !== 'verified' && (
          <Button size="sm" variant="primary" onClick={verifyNow}>
            <CheckCircle2 size={14} /> Verify
          </Button>
        )}
        {associated_memories.length > 0 && (
          <Button size="sm" variant="secondary" onClick={handleVideo}>
            <Film size={14} /> Memory Film
          </Button>
        )}
        {node.entity_type !== 'patient' && (
          <Button size="sm" variant="ghost" onClick={() => onDeleteNode(node.id)}>
            <Trash2 size={14} />
          </Button>
        )}
      </div>

      <div>
        <h4 style={{ margin: '0 0 6px', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Link2 size={14} /> Connected Entities ({connected_nodes.length})
        </h4>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {connected_nodes.map((cn) => (
            <button
              key={cn.id}
              type="button"
              onClick={() => onSelectNode(cn.id)}
              style={{
                border: '1px solid var(--color-border)',
                background: 'var(--color-surface-subtle)',
                borderRadius: '999px',
                padding: '4px 10px',
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              {cn.name}
            </button>
          ))}
          {connected_nodes.length === 0 && (
            <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>No connected entities yet.</span>
          )}
        </div>
      </div>

      <div>
        <h4 style={{ margin: '0 0 6px', fontSize: '0.88rem' }}>
          Associated Memories ({associated_memories.length})
        </h4>
        <div style={{ display: 'grid', gap: '6px' }}>
          {associated_memories.map((m) => (
            <Link
              key={m.id}
              to={`/caregiver/memories/${m.id}`}
              style={{
                display: 'block',
                padding: '8px 10px',
                borderRadius: '10px',
                border: '1px solid var(--color-border)',
                textDecoration: 'none',
                color: 'var(--color-text-primary)',
                fontSize: '0.85rem',
              }}
            >
              <strong>{m.title}</strong>
              {m.event_date && (
                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{m.event_date}</div>
              )}
            </Link>
          ))}
          {associated_memories.length === 0 && (
            <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>No linked memories yet.</span>
          )}
        </div>
      </div>

      {sources.length > 0 && (
        <div>
          <h4 style={{ margin: '0 0 6px', fontSize: '0.88rem' }}>Provenance & Sources</h4>
          <div style={{ display: 'grid', gap: '4px', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
            {sources.slice(0, 4).map((s) => (
              <div key={s.id} style={{ padding: '6px', background: 'var(--color-surface-subtle)', borderRadius: '8px' }}>
                [{s.source_type}] {s.evidence_text || 'Linked record'}
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
