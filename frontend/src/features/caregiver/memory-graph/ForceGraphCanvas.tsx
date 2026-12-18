import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ENTITY_CATEGORY_META,
  type GraphEdge,
  type GraphNode,
  type GraphTheme,
} from './memoryGraphTypes';

interface SimNode {
  id: string;
  raw: GraphNode;
  radius: number;
  color: string;
  shape: 'circle' | 'diamond' | 'square' | 'hexagon' | 'triangle';
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx?: number | null;
  fy?: number | null;
}

interface SimLink {
  id: string;
  source: SimNode;
  target: SimNode;
  raw: GraphEdge;
}

interface ForceGraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  theme: GraphTheme;
  selectedNodeId: string | null;
  highlightedNodeIds?: Set<string>;
  showEdgeLabels: boolean;
  curvedEdges: boolean;
  reducedMotion?: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onFocusNode: (nodeId: string) => void;
  onCanvasReady?: (actions: { fitToScreen: () => void; exportPng: () => void }) => void;
}

const THEME_TOKENS = {
  dark: {
    bg: '#10131C',
    surface: '#191E2B',
    grid: '#1D2333',
    edge: '#41495D',
    label: '#EDE9E1',
    selection: '#EAD2A8',
    mutedEdge: 'rgba(65, 73, 93, 0.28)',
  },
  light: {
    bg: '#FFF9EF',
    surface: '#FFFFFF',
    grid: '#E8DFD2',
    edge: '#B9A68C',
    label: '#382C20',
    selection: '#855221',
    mutedEdge: 'rgba(185, 166, 140, 0.25)',
  },
};

function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: SimNode['shape'],
  x: number,
  y: number,
  r: number,
) {
  ctx.beginPath();
  if (shape === 'diamond') {
    ctx.moveTo(x, y - r * 1.15);
    ctx.lineTo(x + r * 1.15, y);
    ctx.lineTo(x, y + r * 1.15);
    ctx.lineTo(x - r * 1.15, y);
    ctx.closePath();
  } else if (shape === 'square') {
    const s = r * 0.92;
    ctx.roundRect(x - s, y - s, s * 2, s * 2, 4);
  } else if (shape === 'hexagon') {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = x + r * 1.08 * Math.cos(a);
      const py = y + r * 1.08 * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'triangle') {
    ctx.moveTo(x, y - r * 1.15);
    ctx.lineTo(x + r * 1.05, y + r * 0.9);
    ctx.lineTo(x - r * 1.05, y + r * 0.9);
    ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

function stepForcePhysics(nodes: SimNode[], links: SimLink[], alpha: number) {
  const repulsion = 7200;
  const springLen = 170;
  const springK = 0.05;
  const centerK = 0.012;
  const damping = 0.76;

  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = Math.max(40, dx * dx + dy * dy);
      const dist = Math.sqrt(distSq);
      const force = (repulsion / distSq) * alpha;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      a.vx -= fx;
      a.vy -= fy;
      b.vx += fx;
      b.vy += fy;

      const minDist = a.radius + b.radius + 54;
      if (dist < minDist) {
        const push = (minDist - dist) * 0.35;
        const px = (dx / dist) * push;
        const py = (dy / dist) * push;
        a.vx -= px;
        a.vy -= py;
        b.vx += px;
        b.vy += py;
      }
    }
  }

  for (const l of links) {
    const s = l.source;
    const t = l.target;
    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const diff = (dist - springLen) * springK * alpha;
    const fx = (dx / dist) * diff;
    const fy = (dy / dist) * diff;
    s.vx += fx;
    s.vy += fy;
    t.vx -= fx;
    t.vy -= fy;
  }

  for (const n of nodes) {
    if (n.fx != null && n.fy != null) {
      n.x = n.fx;
      n.y = n.fy;
      n.vx = 0;
      n.vy = 0;
      continue;
    }
    n.vx = (n.vx - n.x * centerK * alpha) * damping;
    n.vy = (n.vy - n.y * centerK * alpha) * damping;
    n.x += n.vx;
    n.y += n.vy;
  }
}

export function ForceGraphCanvas({
  nodes,
  edges,
  theme,
  selectedNodeId,
  highlightedNodeIds,
  showEdgeLabels,
  curvedEdges,
  reducedMotion = false,
  onSelectNode,
  onFocusNode,
  onCanvasReady,
}: ForceGraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const alphaRef = useRef<number>(1.0);
  const simNodesRef = useRef<SimNode[]>([]);
  const simLinksRef = useRef<SimLink[]>([]);

  // Viewport transform
  const transformRef = useRef({ x: 0, y: 0, k: 1 });
  const dragRef = useRef<{
    type: 'node' | 'pan' | null;
    node: SimNode | null;
    startX: number;
    startY: number;
    moved: boolean;
  }>({ type: null, node: null, startX: 0, startY: 0, moved: false });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const tokens = THEME_TOKENS[theme];

  const fitToScreen = useCallback(() => {
    const canvas = canvasRef.current;
    const sNodes = simNodesRef.current;
    if (!canvas || sNodes.length === 0) return;

    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const n of sNodes) {
      if (typeof n.x !== 'number' || typeof n.y !== 'number') continue;
      minX = Math.min(minX, n.x - 40);
      maxX = Math.max(maxX, n.x + 40);
      minY = Math.min(minY, n.y - 40);
      maxY = Math.max(maxY, n.y + 40);
    }
    if (!Number.isFinite(minX)) return;

    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;
    const gw = Math.max(100, maxX - minX);
    const gh = Math.max(100, maxY - minY);
    const k = Math.min(1.8, Math.max(0.25, Math.min(w / gw, h / gh) * 0.85));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    transformRef.current = { x: w / 2 - cx * k, y: h / 2 - cy * k, k };
  }, []);

  const exportPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `memora-knowledge-graph-${Date.now()}.png`;
    a.click();
  }, []);

  useEffect(() => {
    onCanvasReady?.({ fitToScreen, exportPng });
  }, [onCanvasReady, fitToScreen, exportPng]);

  // Initialize force simulation when nodes/edges change
  useEffect(() => {
    const prevById = new Map(simNodesRef.current.map((n) => [n.id, n]));
    const sNodes: SimNode[] = nodes.map((n, idx) => {
      const meta = ENTITY_CATEGORY_META[n.entity_type] || {
        label: n.entity_type,
        color: '#94A3B8',
        shape: 'circle' as const,
      };
      const prev = prevById.get(n.id);
      const radius = n.entity_type === 'patient' ? 18 : Math.min(18, 8 + Math.sqrt(n.degree || 0) * 2.5);
      return {
        id: n.id,
        raw: n,
        radius,
        color: meta.color,
        shape: meta.shape,
        x: prev?.x ?? Math.cos(idx * 0.7) * (180 + idx * 10),
        y: prev?.y ?? Math.sin(idx * 0.7) * (180 + idx * 10),
        vx: 0,
        vy: 0,
      };
    });

    const nodeMap = new Map(sNodes.map((n) => [n.id, n]));
    const sLinks: SimLink[] = edges
      .filter((e) => nodeMap.has(e.source_node_id) && nodeMap.has(e.target_node_id))
      .map((e) => ({
        id: e.id,
        source: nodeMap.get(e.source_node_id)!,
        target: nodeMap.get(e.target_node_id)!,
        raw: e,
      }));

    simNodesRef.current = sNodes;
    simLinksRef.current = sLinks;

    // Warm-start layout so nodes open cleanly separated without overlapping
    for (let step = 0; step < 120; step++) {
      stepForcePhysics(sNodes, sLinks, Math.max(0.2, 1 - step / 120));
    }
    alphaRef.current = reducedMotion ? 0 : 0.25;

    setTimeout(() => fitToScreen(), 120);
  }, [nodes, edges, reducedMotion, fitToScreen]);

  // Render loop
  useEffect(() => {
    let rafId = 0;
    const render = () => {
      if (alphaRef.current > 0.01 && !reducedMotion) {
        stepForcePhysics(simNodesRef.current, simLinksRef.current, alphaRef.current);
        alphaRef.current *= 0.985;
      }
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const dpr = window.devicePixelRatio || 1;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          // Background
          ctx.fillStyle = tokens.bg;
          ctx.fillRect(0, 0, w, h);

          // Subtle grid
          const { x: tx, y: ty, k } = transformRef.current;
          ctx.strokeStyle = tokens.grid;
          ctx.lineWidth = 1;
          const step = 48 * k;
          if (step >= 18) {
            const ox = ((tx % step) + step) % step;
            const oy = ((ty % step) + step) % step;
            ctx.beginPath();
            for (let gx = ox; gx < w; gx += step) {
              ctx.moveTo(gx, 0);
              ctx.lineTo(gx, h);
            }
            for (let gy = oy; gy < h; gy += step) {
              ctx.moveTo(0, gy);
              ctx.lineTo(w, gy);
            }
            ctx.stroke();
          }

          ctx.translate(tx, ty);
          ctx.scale(k, k);

          const activeId = hoveredId || selectedNodeId;
          const connectedToActive = new Set<string>();
          if (activeId) {
            connectedToActive.add(activeId);
            for (const l of simLinksRef.current) {
              const s = (l.source as SimNode).id;
              const t = (l.target as SimNode).id;
              if (s === activeId) connectedToActive.add(t);
              if (t === activeId) connectedToActive.add(s);
            }
          }

          // Draw edges
          for (const l of simLinksRef.current) {
            const s = l.source as SimNode;
            const t = l.target as SimNode;
            if (typeof s.x !== 'number' || typeof s.y !== 'number' || typeof t.x !== 'number' || typeof t.y !== 'number') {
              continue;
            }
            const isActiveEdge = activeId && (s.id === activeId || t.id === activeId);
            ctx.strokeStyle = isActiveEdge ? tokens.selection : activeId ? tokens.mutedEdge : tokens.edge;
            ctx.lineWidth = isActiveEdge ? 2 / k : 1.1 / k;
            if (l.raw.verification_status === 'pending') {
              ctx.setLineDash([4 / k, 4 / k]);
            } else {
              ctx.setLineDash([]);
            }

            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            if (curvedEdges) {
              const mx = (s.x + t.x) / 2 - (t.y - s.y) * 0.12;
              const my = (s.y + t.y) / 2 + (t.x - s.x) * 0.12;
              ctx.quadraticCurveTo(mx, my, t.x, t.y);
            } else {
              ctx.lineTo(t.x, t.y);
            }
            ctx.stroke();

            if ((showEdgeLabels || isActiveEdge) && k > 0.55) {
              ctx.save();
              ctx.setLineDash([]);
              ctx.font = `${Math.max(9, 10 / k)}px sans-serif`;
              ctx.fillStyle = tokens.label;
              ctx.textAlign = 'center';
              ctx.fillText(l.raw.relationship_type.replace(/_/g, ' '), (s.x + t.x) / 2, (s.y + t.y) / 2 - 4 / k);
              ctx.restore();
            }
          }
          ctx.setLineDash([]);

          // Draw nodes
          for (const n of simNodesRef.current) {
            if (typeof n.x !== 'number' || typeof n.y !== 'number') continue;
            const isSelected = n.id === selectedNodeId;
            const isSearchHit = highlightedNodeIds?.has(n.id);
            const isDimmed =
              (activeId && !connectedToActive.has(n.id)) ||
              (highlightedNodeIds && highlightedNodeIds.size > 0 && !isSearchHit);

            ctx.save();
            ctx.globalAlpha = isDimmed ? 0.25 : 1.0;

            drawShape(ctx, n.shape, n.x, n.y, n.radius);
            ctx.fillStyle = n.color;
            ctx.fill();

            if (isSelected || isSearchHit) {
              ctx.lineWidth = 3 / k;
              ctx.strokeStyle = tokens.selection;
              ctx.stroke();
            } else if (n.raw.verification_status === 'pending') {
              ctx.lineWidth = 1.8 / k;
              ctx.setLineDash([3 / k, 2 / k]);
              ctx.strokeStyle = tokens.label;
              ctx.stroke();
              ctx.setLineDash([]);
            }

            // Label (level-of-detail with clean pill backdrop; hide raw media filenames unless zoomed/active)
            const isMediaLeaf = ['photograph', 'video', 'audio'].includes(n.raw.entity_type);
            const showLabel =
              isSelected ||
              n.id === hoveredId ||
              isSearchHit ||
              n.raw.entity_type === 'patient' ||
              (!isMediaLeaf && k > 0.52) ||
              (isMediaLeaf && k > 1.05);

            if (showLabel) {
              const labelText = n.raw.name.length > 22 ? `${n.raw.name.slice(0, 20)}…` : n.raw.name;
              const fontSize = Math.max(10, 12 / Math.sqrt(k));
              ctx.font = `${isSelected ? '600 ' : ''}${fontSize}px sans-serif`;
              const textW = ctx.measureText(labelText).width;
              const ly = n.y + n.radius + 14 / Math.sqrt(k);
              const padX = 5 / Math.sqrt(k);
              const padY = 2.5 / Math.sqrt(k);

              ctx.fillStyle = theme === 'dark' ? 'rgba(16, 19, 28, 0.82)' : 'rgba(255, 249, 239, 0.88)';
              ctx.beginPath();
              ctx.roundRect(
                n.x - textW / 2 - padX,
                ly - fontSize + padY,
                textW + padX * 2,
                fontSize + padY * 1.5,
                4 / Math.sqrt(k),
              );
              ctx.fill();

              ctx.fillStyle = tokens.label;
              ctx.textAlign = 'center';
              ctx.fillText(labelText, n.x, ly);
            }
            ctx.restore();
          }

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [tokens, selectedNodeId, hoveredId, highlightedNodeIds, showEdgeLabels, curvedEdges, reducedMotion]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const { x, y, k } = transformRef.current;
    return {
      x: (clientX - rect.left - x) / k,
      y: (clientY - rect.top - y) / k,
    };
  };

  const findNodeAt = (wx: number, wy: number): SimNode | null => {
    for (let i = simNodesRef.current.length - 1; i >= 0; i--) {
      const n = simNodesRef.current[i];
      if (typeof n.x !== 'number' || typeof n.y !== 'number') continue;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= (n.radius + 6) * (n.radius + 6)) {
        return n;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(x, y);
    if (hit) {
      dragRef.current = { type: 'node', node: hit, startX: e.clientX, startY: e.clientY, moved: false };
      hit.fx = hit.x;
      hit.fy = hit.y;
      alphaRef.current = Math.max(alphaRef.current, 0.35);
    } else {
      dragRef.current = { type: 'pan', node: null, startX: e.clientX, startY: e.clientY, moved: false };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (d.type === 'node' && d.node) {
      d.moved = true;
      const { x, y } = screenToWorld(e.clientX, e.clientY);
      d.node.fx = x;
      d.node.fy = y;
    } else if (d.type === 'pan') {
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;
      transformRef.current.x += dx;
      transformRef.current.y += dy;
      d.startX = e.clientX;
      d.startY = e.clientY;
    } else {
      const { x, y } = screenToWorld(e.clientX, e.clientY);
      const hit = findNodeAt(x, y);
      setHoveredId(hit?.id ?? null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (d.type === 'node' && d.node) {
      d.node.fx = null;
      d.node.fy = null;
      if (!d.moved) {
        onSelectNode(d.node.id);
      }
    } else if (d.type === 'pan' && !d.moved) {
      const { x, y } = screenToWorld(e.clientX, e.clientY);
      const hit = findNodeAt(x, y);
      onSelectNode(hit?.id ?? null);
    }
    dragRef.current = { type: null, node: null, startX: 0, startY: 0, moved: false };
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(x, y);
    if (hit) {
      onFocusNode(hit.id);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const oldK = transformRef.current.k;
    const newK = Math.min(3.5, Math.max(0.2, oldK * factor));
    transformRef.current.x = mx - ((mx - transformRef.current.x) / oldK) * newK;
    transformRef.current.y = my - ((my - transformRef.current.y) / oldK) * newK;
    transformRef.current.k = newK;
  };

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: '520px',
        overflow: 'hidden',
        borderRadius: 'var(--radius-lg)',
        background: tokens.bg,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-label="Interactive Memory Knowledge Graph"
        style={{ width: '100%', height: '100%', display: 'block', cursor: hoveredId ? 'pointer' : 'grab', touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
      />

      {/* Compact Legend */}
      <div
        style={{
          position: 'absolute',
          bottom: '12px',
          left: '12px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          padding: '8px 12px',
          borderRadius: '12px',
          background: theme === 'dark' ? 'rgba(25, 30, 43, 0.88)' : 'rgba(255, 249, 239, 0.92)',
          border: `1px solid ${tokens.edge}`,
          color: tokens.label,
          fontSize: '0.75rem',
          maxWidth: '72%',
          pointerEvents: 'none',
        }}
      >
        {['patient', 'person', 'memory', 'event', 'place', 'photograph', 'life_period'].map((key) => {
          const meta = ENTITY_CATEGORY_META[key];
          return (
            <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '9px', height: '9px', borderRadius: '99px', background: meta.color }} />
              {meta.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
