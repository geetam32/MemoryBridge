import {
  Download,
  Maximize2,
  Minimize2,
  Moon,
  Network,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { AsyncErrorBlock, AsyncLoadingBlock } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { APP_CONFIG } from '../../../app/config';
import { supabase } from '../../../lib/supabase/client';
import { useActivePatient } from '../patient-profile/useActivePatient';
import { ForceGraphCanvas } from './ForceGraphCanvas';
import { GraphVerificationCentre } from './GraphVerificationCentre';
import {
  ENTITY_CATEGORY_META,
  RELATIONSHIP_TYPES,
  type GraphMode,
  type GraphTheme,
  type GraphVerificationStatus,
} from './memoryGraphTypes';
import { NodeIntelligencePanel } from './NodeIntelligencePanel';
import {
  useGraphCommunitiesQuery,
  useGraphMutations,
  useGraphNodeDetailQuery,
  useGraphSuggestionsQuery,
  useGraphSummaryQuery,
  useMemoryGraphQuery,
} from './useMemoryGraph';

const MODES: Array<{ value: GraphMode; label: string }> = [
  { value: 'complete', label: 'Complete Graph' },
  { value: 'family', label: 'Family Network' },
  { value: 'life_journey', label: 'Life Journey' },
  { value: 'places', label: 'Place Explorer' },
  { value: 'events', label: 'Event Explorer' },
  { value: 'connections', label: 'Memory Connections' },
  { value: 'focus', label: 'Focus Mode' },
  { value: 'communities', label: 'Community View' },
];

export function MemoryGraphPage() {
  const { activePatient, activePatientId, patients = [], setSelectedPatientId, status } = useActivePatient();

  const [mode, setMode] = useState<GraphMode>('complete');
  const [theme, setTheme] = useState<GraphTheme>('dark');
  const [statusFilter, setStatusFilter] = useState<GraphVerificationStatus | ''>('');
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [focusDepth, setFocusDepth] = useState<number>(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIds, setHighlightedIds] = useState<Set<string> | undefined>(undefined);
  const [showEdgeLabels, setShowEdgeLabels] = useState(false);
  const [curvedEdges, setCurvedEdges] = useState(true);
  const [showVerification, setShowVerification] = useState(false);
  const [showAddNode, setShowAddNode] = useState(false);
  const [showAddEdge, setShowAddEdge] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // New entity / edge form state
  const [newNodeType, setNewNodeType] = useState('person');
  const [newNodeName, setNewNodeName] = useState('');
  const [newNodeDesc, setNewNodeDesc] = useState('');
  const [edgeSourceId, setEdgeSourceId] = useState('');
  const [edgeTargetId, setEdgeTargetId] = useState('');
  const [edgeType, setEdgeType] = useState('RELATED_TO');
  const [edgeInverse, setEdgeInverse] = useState(true);

  const canvasActionsRef = useRef<{ fitToScreen: () => void; exportPng: () => void } | null>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  const graphQuery = useMemoryGraphQuery(activePatientId, {
    mode,
    verificationStatus: statusFilter,
    focusNodeId,
    depth: focusDepth,
  });
  const summaryQuery = useGraphSummaryQuery(activePatientId);
  const suggestionsQuery = useGraphSuggestionsQuery(activePatientId, 'pending');
  const communitiesQuery = useGraphCommunitiesQuery(activePatientId, mode === 'communities');
  const nodeDetailQuery = useGraphNodeDetailQuery(selectedNodeId);
  const mutations = useGraphMutations(activePatientId);

  const nodes = graphQuery.data?.nodes ?? [];
  const edges = graphQuery.data?.edges ?? [];
  const summary = summaryQuery.data;

  const handleCanvasReady = useCallback((actions: { fitToScreen: () => void; exportPng: () => void }) => {
    canvasActionsRef.current = actions;
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setHighlightedIds(undefined);
      return;
    }
    const res = await mutations.searchGraph.mutateAsync({ query: searchQuery.trim() });
    setHighlightedIds(new Set(res.nodes.map((n) => n.id)));
  };

  const handleFocusNode = (nodeId: string) => {
    setFocusNodeId(nodeId);
    setMode('focus');
    setSelectedNodeId(nodeId);
  };

  const handleResetView = () => {
    setMode('complete');
    setFocusNodeId(null);
    setStatusFilter('');
    setSearchQuery('');
    setHighlightedIds(undefined);
    canvasActionsRef.current?.fitToScreen();
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && workspaceRef.current) {
      workspaceRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleExportFile = async (fmt: 'json' | 'csv' | 'graphml' | 'timeline') => {
    if (!activePatientId) return;
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${APP_CONFIG.API_BASE_URL}/api/v1/memory-graph/${activePatientId}/export?fmt=${fmt}`, {
      headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `memora-graph-${activePatientId.slice(0, 8)}.${fmt === 'timeline' ? 'json' : fmt}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNodeName.trim()) return;
    await mutations.createNode.mutateAsync({
      entity_type: newNodeType,
      name: newNodeName.trim(),
      description: newNodeDesc.trim(),
      verification_status: 'verified',
    });
    setNewNodeName('');
    setNewNodeDesc('');
    setShowAddNode(false);
  };

  const handleCreateEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edgeSourceId || !edgeTargetId || edgeSourceId === edgeTargetId) return;
    await mutations.createEdge.mutateAsync({
      source_node_id: edgeSourceId,
      target_node_id: edgeTargetId,
      relationship_type: edgeType,
      create_inverse: edgeInverse,
    });
    setShowAddEdge(false);
  };

  const pendingCount = suggestionsQuery.data?.length ?? summary?.counts.pending_suggestions ?? 0;

  const reducedMotion = useMemo(
    () => Boolean(activePatient?.accessibility_preferences?.reduced_motion),
    [activePatient],
  );

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading Memory Knowledge Graph..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No active patient profile"
        description="Select or create a patient profile to explore their Memory Knowledge Graph."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patients</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div ref={workspaceRef} style={{ display: 'grid', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Memory Knowledge Graph"
        subtitle="Connecting People, Places, Moments and Stories."
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Memory Graph' }]}
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            {patients.length > 1 && (
              <select
                className="cg-input"
                aria-label="Select patient"
                value={activePatientId}
                onChange={(e) => {
                  setSelectedPatientId(e.target.value);
                  setSelectedNodeId(null);
                  setFocusNodeId(null);
                }}
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => mutations.backfill.mutate()}
              disabled={mutations.backfill.isPending}
            >
              <RefreshCw size={14} /> Sync Memories
            </Button>
            <Button
              size="sm"
              variant={showVerification ? 'primary' : 'secondary'}
              onClick={() => setShowVerification((v) => !v)}
            >
              <Sparkles size={14} /> AI Suggestions {pendingCount > 0 ? `(${pendingCount})` : ''}
            </Button>
          </div>
        }
      />

      {/* Memory Intelligence Coverage Strip (Non-Clinical Data Organisation Metrics) */}
      {summary && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: '10px',
          }}
        >
          {[
            { label: 'Memories', value: summary.counts.total_memories },
            { label: 'People', value: summary.counts.total_people },
            { label: 'Places', value: summary.counts.total_places },
            { label: 'Events', value: summary.counts.total_events },
            { label: 'Relationships', value: summary.counts.total_relationships },
            { label: 'Verified Entities', value: summary.counts.verified_entities },
            { label: 'Connected %', value: `${summary.coverage.pct_connected_memories}%` },
            { label: 'Dated %', value: `${summary.coverage.pct_with_known_date}%` },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '14px',
                padding: '10px 14px',
              }}
            >
              <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{stat.label}</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI Verification Centre (Collapsible) */}
      {showVerification && (
        <GraphVerificationCentre
          suggestions={suggestionsQuery.data ?? []}
          loading={suggestionsQuery.isLoading}
          busy={
            mutations.approveSuggestion.isPending ||
            mutations.rejectSuggestion.isPending ||
            mutations.analyseAll.isPending
          }
          onApprove={(id) => mutations.approveSuggestion.mutateAsync({ suggestionId: id })}
          onReject={(id) => mutations.rejectSuggestion.mutateAsync({ suggestionId: id })}
          onBulkApprove={(ids) => mutations.bulkApprove.mutateAsync(ids)}
          onRunAnalysis={() => mutations.analyseAll.mutateAsync()}
          onDetectDuplicates={() => mutations.detectDuplicates.mutateAsync()}
          onSuggestConnections={() => mutations.suggestConnections.mutateAsync()}
        />
      )}

      {/* Graph Toolbar */}
      <div
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-lg)',
          padding: '12px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '6px', flex: '1 1 240px', maxWidth: '340px' }}>
          <input
            className="cg-input"
            placeholder="Search people, places, memories..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Global graph search"
          />
          <Button size="sm" variant="secondary" type="submit" aria-label="Search graph">
            <Search size={14} />
          </Button>
        </form>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="cg-input"
            aria-label="Graph visualization mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as GraphMode)}
          >
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          {mode === 'focus' && (
            <select
              className="cg-input"
              aria-label="Focus depth"
              value={focusDepth}
              onChange={(e) => setFocusDepth(Number(e.target.value))}
            >
              <option value={1}>1-hop</option>
              <option value={2}>2-hop</option>
              <option value={3}>3-hop</option>
            </select>
          )}

          <select
            className="cg-input"
            aria-label="Verification status filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as GraphVerificationStatus | '')}
          >
            <option value="">All Statuses</option>
            <option value="verified">Verified Only</option>
            <option value="pending">Pending Only</option>
          </select>

          <Button size="sm" variant="secondary" onClick={() => setShowAddNode((v) => !v)}>
            <Plus size={14} /> Entity
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setShowAddEdge((v) => !v)}>
            <Plus size={14} /> Link
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setShowEdgeLabels((v) => !v)}>
            {showEdgeLabels ? 'Hide Labels' : 'Edge Labels'}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setCurvedEdges((v) => !v)}>
            {curvedEdges ? 'Straight' : 'Curved'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label="Toggle graph theme"
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </Button>
          <Button size="sm" variant="secondary" onClick={handleResetView} aria-label="Reset graph view">
            <RotateCcw size={14} />
          </Button>
          <Button size="sm" variant="secondary" onClick={toggleFullscreen} aria-label="Toggle fullscreen">
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </Button>
          <select
            className="cg-input"
            aria-label="Export graph"
            value=""
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'png') canvasActionsRef.current?.exportPng();
              else if (v) handleExportFile(v as 'json' | 'csv' | 'graphml' | 'timeline');
            }}
          >
            <option value="">Export...</option>
            <option value="json">JSON</option>
            <option value="csv">CSV</option>
            <option value="graphml">GraphML</option>
            <option value="timeline">Life Journey JSON</option>
            <option value="png">Graph PNG</option>
          </select>
        </div>
      </div>

      {/* Inline Add Entity / Add Relationship forms */}
      {showAddNode && (
        <form
          onSubmit={handleCreateNode}
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: '14px',
            padding: '12px',
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <select className="cg-input" value={newNodeType} onChange={(e) => setNewNodeType(e.target.value)}>
            {Object.entries(ENTITY_CATEGORY_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <input
            className="cg-input"
            placeholder="Entity name"
            value={newNodeName}
            onChange={(e) => setNewNodeName(e.target.value)}
            required
          />
          <input
            className="cg-input"
            placeholder="Short description (optional)"
            value={newNodeDesc}
            onChange={(e) => setNewNodeDesc(e.target.value)}
            style={{ flex: 1, minWidth: '180px' }}
          />
          <Button size="sm" variant="primary" type="submit" disabled={mutations.createNode.isPending}>
            Add Entity
          </Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => setShowAddNode(false)}>
            Cancel
          </Button>
        </form>
      )}

      {showAddEdge && (
        <form
          onSubmit={handleCreateEdge}
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: '14px',
            padding: '12px',
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <select className="cg-input" value={edgeSourceId} onChange={(e) => setEdgeSourceId(e.target.value)} required>
            <option value="">Source entity...</option>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.entity_type})
              </option>
            ))}
          </select>
          <select className="cg-input" value={edgeType} onChange={(e) => setEdgeType(e.target.value)}>
            {RELATIONSHIP_TYPES.map((rt) => (
              <option key={rt} value={rt}>
                {rt}
              </option>
            ))}
          </select>
          <select className="cg-input" value={edgeTargetId} onChange={(e) => setEdgeTargetId(e.target.value)} required>
            <option value="">Target entity...</option>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.entity_type})
              </option>
            ))}
          </select>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.82rem' }}>
            <input type="checkbox" checked={edgeInverse} onChange={(e) => setEdgeInverse(e.target.checked)} />
            Create inverse
          </label>
          <Button size="sm" variant="primary" type="submit" disabled={mutations.createEdge.isPending}>
            Add Relationship
          </Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => setShowAddEdge(false)}>
            Cancel
          </Button>
        </form>
      )}

      {graphQuery.error && (
        <AsyncErrorBlock message={(graphQuery.error as Error).message} onRetry={() => graphQuery.refetch()} />
      )}

      {/* Community View Suggestions */}
      {mode === 'communities' && communitiesQuery.data && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
          {communitiesQuery.data.communities.map((c) => (
            <div
              key={c.cluster_id}
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '14px',
                padding: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                <strong style={{ fontSize: '0.92rem' }}>{c.suggested_name}</strong>
                <Badge tone="cyan">{c.node_count} nodes</Badge>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '4px' }}>
                AI-suggested cluster
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '8px' }}>
                {c.nodes.slice(0, 6).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setSelectedNodeId(n.id)}
                    style={{
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-surface-subtle)',
                      borderRadius: '999px',
                      padding: '2px 8px',
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                    }}
                  >
                    {n.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main Graph + Side Intelligence Panel */}
      {graphQuery.isLoading ? (
        <AsyncLoadingBlock label="Building Memory Knowledge Graph..." />
      ) : nodes.length === 0 ? (
        <EmptyState
          icon={<Network size={28} />}
          title="No graph entities yet"
          description="Sync existing memories and family profiles to populate the Memory Knowledge Graph."
          action={
            <Button variant="primary" onClick={() => mutations.backfill.mutate()} disabled={mutations.backfill.isPending}>
              <Download size={16} /> Populate Knowledge Graph
            </Button>
          }
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: selectedNodeId ? 'minmax(0, 1fr) 340px' : 'minmax(0, 1fr)',
            gap: '16px',
            alignItems: 'stretch',
            minHeight: '540px',
          }}
          className="mg-workspace-grid"
        >
          <ForceGraphCanvas
            nodes={nodes}
            edges={edges}
            theme={theme}
            selectedNodeId={selectedNodeId}
            highlightedNodeIds={highlightedIds}
            showEdgeLabels={showEdgeLabels}
            curvedEdges={curvedEdges}
            reducedMotion={reducedMotion}
            onSelectNode={setSelectedNodeId}
            onFocusNode={handleFocusNode}
            onCanvasReady={handleCanvasReady}
          />

          {selectedNodeId && (
            <NodeIntelligencePanel
              detail={nodeDetailQuery.data}
              loading={nodeDetailQuery.isLoading}
              onClose={() => setSelectedNodeId(null)}
              onFocusNode={handleFocusNode}
              onSelectNode={setSelectedNodeId}
              onUpdateNode={(nodeId, updates) => mutations.updateNode.mutateAsync({ nodeId, updates })}
              onDeleteNode={async (nodeId) => {
                await mutations.deleteNode.mutateAsync(nodeId);
                setSelectedNodeId(null);
              }}
              onGenerateVideo={(nodeId, title) =>
                mutations.generateVideoFromNode.mutateAsync({ node_id: nodeId, title })
              }
            />
          )}
        </div>
      )}
    </div>
  );
}
