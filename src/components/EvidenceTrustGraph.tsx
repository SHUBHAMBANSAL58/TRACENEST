import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Network,
  ShieldAlert,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useInvestigationTray } from '../lib/investigationTray';
import {
  TRUST_GRAPH_SPRING,
  computeHaloPulseVisuals,
  computeTrustNodeSpringTarget,
  hashPhaseOffset,
  stepSpring1D,
  type Spring1DState,
} from '../lib/graphPhysics';
import type {
  EvidenceTrustGraph as EvidenceTrustGraphModel,
  TrustGraphNode,
  TrustGraphNodeKind,
  TrustGraphVerificationTier,
} from '../lib/v14Dominion';

const KIND_ORDER: TrustGraphNodeKind[] = [
  'product',
  'claim',
  'evidence',
  'component',
  'supplier',
  'notice',
];

const KIND_LABELS: Record<TrustGraphNodeKind, string> = {
  product: 'Products',
  claim: 'Claims & Reqs',
  evidence: 'Evidence & Labs',
  component: 'BOM Nodes',
  supplier: 'Suppliers',
  notice: 'Safety Notices',
};

function tierColorStroke(tier: TrustGraphVerificationTier): string {
  switch (tier) {
    case 'verified':
      return '#10b981';
    case 'unverified':
      return '#f59e0b';
    case 'missing_evidence':
      return '#fb923c';
    case 'risk':
      return '#ef4444';
    case 'informational':
    default:
      return '#38bdf8';
  }
}

function TierTextLabel({ tier }: { tier: TrustGraphVerificationTier }) {
  switch (tier) {
    case 'verified':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          Human / Lab Verified
        </span>
      );
    case 'unverified':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
          Uploaded (Unverified)
        </span>
      );
    case 'missing_evidence':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          Lacks Linked Proof
        </span>
      );
    case 'risk':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-red-700 dark:text-red-300">
          <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
          Active Risk / Expired / Rejected
        </span>
      );
    case 'informational':
    default:
      return (
        <span className="font-mono text-[11px] font-medium text-sky-700 dark:text-cyan-300">
          Catalog Attribution
        </span>
      );
  }
}

interface TrustNodeSpringBody {
  sx: Spring1DState;
  sy: Spring1DState;
  scale: Spring1DState;
  phaseOffset: number;
}

export function EvidenceTrustGraph({
  graph,
  title = 'Evidence Trust & Provenance Graph',
}: {
  graph: EvidenceTrustGraphModel;
  title?: string;
}) {
  const { reducedMotion } = useTheme();
  const { isPinned, pinItem, unpinItem } = useInvestigationTray();
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    graph.nodes[0]?.id ?? null,
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<'all' | TrustGraphNodeKind>('all');
  const [pulseEnabled, setPulseEnabled] = useState(true);
  const [traceChain, setTraceChain] = useState(false);

  const layout = useMemo(() => {
    const visibleKinds = KIND_ORDER.filter((kind) =>
      graph.nodes.some((n) => n.kind === kind),
    );
    const colCount = Math.max(1, visibleKinds.length);
    const width = Math.max(760, colCount * 190);
    const positions = new Map<string, { x: number; y: number }>();

    let maxPerCol = 1;
    visibleKinds.forEach((kind, colIdx) => {
      const colNodes = graph.nodes.filter((n) => n.kind === kind);
      maxPerCol = Math.max(maxPerCol, colNodes.length);
      const x = 95 + colIdx * ((width - 190) / Math.max(1, colCount - 1));
      colNodes.forEach((node, rowIdx) => {
        const y = 64 + rowIdx * 76;
        positions.set(node.id, { x: Number.isFinite(x) ? x : width / 2, y });
      });
    });

    const height = Math.max(240, maxPerCol * 76 + 52);
    return { width, height, visibleKinds, positions };
  }, [graph.nodes]);

  const activeNode: TrustGraphNode | undefined = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) || graph.nodes[0],
    [graph.nodes, selectedNodeId],
  );

  const focusNodeId = hoveredNodeId || activeNode?.id || null;

  const neighborIds = useMemo(() => {
    const set = new Set<string>();
    if (!focusNodeId) return set;
    for (const edge of graph.edges) {
      if (edge.sourceId === focusNodeId) set.add(edge.targetId);
      if (edge.targetId === focusNodeId) set.add(edge.sourceId);
    }
    return set;
  }, [graph.edges, focusNodeId]);

  const connectedEdges = useMemo(() => {
    if (!activeNode) return [];
    return graph.edges.filter(
      (e) => e.sourceId === activeNode.id || e.targetId === activeNode.id,
    );
  }, [graph.edges, activeNode]);

  const filteredNodes = useMemo(
    () =>
      kindFilter === 'all'
        ? graph.nodes
        : graph.nodes.filter((n) => n.kind === kindFilter),
    [graph.nodes, kindFilter],
  );

  // Direct SVG element refs for zero-React-re-render 60fps spring + pulse physics
  const nodeGroupRefs = useRef(new Map<string, SVGGElement>());
  const nodeHaloRefs = useRef(new Map<string, SVGRectElement>());
  const edgeLineRefs = useRef(new Map<string, SVGLineElement>());
  const springBodiesRef = useRef(new Map<string, TrustNodeSpringBody>());

  const focusNodeIdRef = useRef<string | null>(focusNodeId);
  focusNodeIdRef.current = focusNodeId;
  const hoveredNodeIdRef = useRef<string | null>(hoveredNodeId);
  hoveredNodeIdRef.current = hoveredNodeId;
  const activeNodeIdRef = useRef<string | null>(activeNode?.id ?? null);
  activeNodeIdRef.current = activeNode?.id ?? null;
  const neighborIdsRef = useRef<Set<string>>(neighborIds);
  neighborIdsRef.current = neighborIds;
  const pulseActiveRef = useRef<boolean>(pulseEnabled && !reducedMotion);
  pulseActiveRef.current = pulseEnabled && !reducedMotion;
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  // Initialize / synchronize spring bodies when graph layout changes
  useEffect(() => {
    const bodies = springBodiesRef.current;
    const nextIds = new Set<string>();
    for (let i = 0; i < graph.nodes.length; i += 1) {
      const node = graph.nodes[i];
      const base = layout.positions.get(node.id);
      if (!base) continue;
      nextIds.add(node.id);
      if (!bodies.has(node.id)) {
        const startOffsetY = reducedMotion ? 0 : ((i % 3) - 1) * 8;
        bodies.set(node.id, {
          sx: { value: base.x, velocity: 0 },
          sy: { value: base.y + startOffsetY, velocity: reducedMotion ? 0 : 28 },
          scale: { value: reducedMotion ? 1 : 0.94, velocity: 0 },
          phaseOffset: hashPhaseOffset(node.id),
        });
      }
    }
    for (const id of Array.from(bodies.keys())) {
      if (!nextIds.has(id)) bodies.delete(id);
    }
  }, [graph.nodes, layout.positions, reducedMotion]);

  // Physics + smooth pulse animation frame loop (direct SVG DOM updates)
  useEffect(() => {
    if (graph.nodes.length === 0) return;

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const timeSec = now * 0.001;
      const rm = reducedMotionRef.current;
      const pulseOn = pulseActiveRef.current;
      const focusId = focusNodeIdRef.current;
      const hoverId = hoveredNodeIdRef.current;
      const selId = activeNodeIdRef.current;
      const neighbors = neighborIdsRef.current;
      const focusBasePos = focusId ? layout.positions.get(focusId) ?? null : null;

      let anySpringMoving = false;
      const currentPositions = new Map<string, { x: number; y: number }>();

      for (const node of graph.nodes) {
        const base = layout.positions.get(node.id);
        const body = springBodiesRef.current.get(node.id);
        if (!base || !body) continue;

        const isSel = node.id === selId;
        const isHov = node.id === hoverId;
        const isNbr = neighbors.has(node.id);

        const targetPos = computeTrustNodeSpringTarget({
          baseX: base.x,
          baseY: base.y,
          nodeId: node.id,
          focusNodeId: focusId,
          focusNodeBasePos: focusBasePos,
          isNeighbor: isNbr,
          isHovered: isHov,
          reducedMotion: rm,
        });

        const nextX = stepSpring1D(body.sx, targetPos.x, dt, TRUST_GRAPH_SPRING, rm);
        const nextY = stepSpring1D(body.sy, targetPos.y, dt, TRUST_GRAPH_SPRING, rm);
        const targetScale = isSel ? 1.045 : isHov ? 1.035 : isNbr ? 1.015 : 1.0;
        const nextScale = stepSpring1D(body.scale, targetScale, dt, TRUST_GRAPH_SPRING, rm);

        body.sx = nextX;
        body.sy = nextY;
        body.scale = nextScale;
        if (!nextX.settled || !nextY.settled || !nextScale.settled) {
          anySpringMoving = true;
        }

        currentPositions.set(node.id, { x: nextX.value, y: nextY.value });

        const groupEl = nodeGroupRefs.current.get(node.id);
        if (groupEl) {
          const dx = nextX.value - base.x;
          const dy = nextY.value - base.y;
          groupEl.setAttribute(
            'transform',
            `translate(${dx.toFixed(2)}, ${dy.toFixed(2)}) scale(${nextScale.value.toFixed(4)})`,
          );
        }

        const haloEl = nodeHaloRefs.current.get(node.id);
        if (haloEl) {
          const isRisk = node.trustTier === 'risk' || node.trustTier === 'missing_evidence';
          const isVerified = node.trustTier === 'verified';
          const visuals = computeHaloPulseVisuals({
            isSelected: isSel,
            isHovered: isHov,
            isRiskNode: isRisk,
            isVerifiedNode: isVerified,
            isNeighbor: !selId || isNbr || isSel,
            timeSec,
            phaseOffset: body.phaseOffset,
            reducedMotion: !pulseOn,
          });
          const expand = (visuals.haloScale - 1) * 26;
          haloEl.setAttribute('x', (-78 - expand * 0.65).toFixed(2));
          haloEl.setAttribute('y', (-22 - expand * 0.45).toFixed(2));
          haloEl.setAttribute('width', (156 + expand * 1.3).toFixed(2));
          haloEl.setAttribute('height', (44 + expand * 0.9).toFixed(2));
          haloEl.setAttribute('stroke-opacity', visuals.haloOpacity.toFixed(3));
        }
      }

      for (const edge of graph.edges) {
        const lineEl = edgeLineRefs.current.get(edge.id);
        if (!lineEl) continue;
        const srcPos = currentPositions.get(edge.sourceId);
        const dstPos = currentPositions.get(edge.targetId);
        if (!srcPos || !dstPos) continue;
        lineEl.setAttribute('x1', srcPos.x.toFixed(2));
        lineEl.setAttribute('y1', srcPos.y.toFixed(2));
        lineEl.setAttribute('x2', dstPos.x.toFixed(2));
        lineEl.setAttribute('y2', dstPos.y.toFixed(2));
      }

      if (!disposed && !document.hidden && (anySpringMoving || pulseOn)) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, [graph.nodes, graph.edges, layout.positions, focusNodeId, hoveredNodeId, selectedNodeId, pulseEnabled, reducedMotion]);

  return (
    <section
      className="tn-panel rounded-xl p-6 space-y-4"
      data-testid="evidence-trust-graph"
      data-spring-physics={reducedMotion ? 'reduced-motion' : 'active'}
      data-node-pulse={pulseEnabled && !reducedMotion ? 'active' : 'paused'}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Network className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              {title}
            </h3>
          </div>
          <p className="text-xs text-[var(--tn-text-secondary)]">{graph.honestTrustBanner}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[var(--tn-text-secondary)]">
          <span>{graph.counts.totalNodes} nodes</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 dark:text-emerald-300">
            {graph.counts.verifiedEvidenceCount} verified
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-700 dark:text-amber-300">
            {graph.counts.unverifiedEvidenceCount} unverified
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-red-700 dark:text-red-300">
            {graph.counts.riskFlagCount} risk flags
          </span>
          <button
            type="button"
            onClick={() => setPulseEnabled((v) => !v)}
            disabled={reducedMotion}
            aria-pressed={pulseEnabled && !reducedMotion}
            title={reducedMotion ? 'Paused by Reduced Motion setting' : 'Toggle Trust Network pulse animation'}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-sans font-medium rounded-lg transition-colors whitespace-nowrap disabled:opacity-45 ${
              pulseEnabled && !reducedMotion
                ? 'bg-sky-500/15 text-sky-700 dark:text-cyan-300 border border-sky-500/30'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)]'
            }`}
          >
            <Activity className="w-3 h-3" aria-hidden="true" />
            Pulse
          </button>
        </div>
      </div>

      {/* Node Kind Segmented Filter */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter trust graph node types">
        <button
          type="button"
          onClick={() => setKindFilter('all')}
          className={`px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
            kindFilter === 'all'
              ? 'bg-blue-600 text-white'
              : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
          }`}
        >
          All ({graph.nodes.length})
        </button>
        {layout.visibleKinds.map((kind) => {
          const count = graph.nodes.filter((n) => n.kind === kind).length;
          return (
            <button
              key={kind}
              type="button"
              onClick={() => setKindFilter(kind)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                kindFilter === kind
                  ? 'bg-blue-600 text-white'
                  : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              {KIND_LABELS[kind]} ({count})
            </button>
          );
        })}
      </div>

      {graph.nodes.length === 0 ? (
        <p className="text-xs text-[var(--tn-text-muted)] py-6 text-center">
          No linked product claims, evidence documents, BOM parts, or recall notices recorded yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Interactive SVG Relationship Topology with Spring Physics & Pulse Halos */}
          <div className="xl:col-span-8 border border-[var(--tn-border)] rounded-xl bg-slate-950/85 dark:bg-slate-950/90 p-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              className="w-full min-w-[640px] h-auto"
              role="img"
              aria-label={`Evidence trust graph for ${graph.scopeLabel}`}
            >
              {/* Column headers */}
              {layout.visibleKinds.map((kind, colIdx) => {
                const colCount = layout.visibleKinds.length;
                const x = 95 + colIdx * ((layout.width - 190) / Math.max(1, colCount - 1));
                return (
                  <text
                    key={kind}
                    x={Number.isFinite(x) ? x : layout.width / 2}
                    y={24}
                    textAnchor="middle"
                    className="fill-slate-400 text-[11px] font-mono"
                  >
                    {KIND_LABELS[kind]}
                  </text>
                );
              })}

              {/* Edges */}
              {graph.edges.map((edge) => {
                const src = layout.positions.get(edge.sourceId);
                const dst = layout.positions.get(edge.targetId);
                if (!src || !dst) return null;
                const highlighted =
                  activeNode &&
                  (edge.sourceId === activeNode.id || edge.targetId === activeNode.id);
                const dimmed =
                  kindFilter !== 'all' &&
                  !filteredNodes.some((n) => n.id === edge.sourceId || n.id === edge.targetId);
                return (
                  <line
                    key={edge.id}
                    ref={(el) => {
                      if (el) edgeLineRefs.current.set(edge.id, el);
                      else edgeLineRefs.current.delete(edge.id);
                    }}
                    x1={src.x}
                    y1={src.y}
                    x2={dst.x}
                    y2={dst.y}
                    stroke={tierColorStroke(edge.trustTier)}
                    strokeWidth={highlighted ? 2.4 : 1.3}
                    strokeOpacity={dimmed ? 0.14 : highlighted ? 0.95 : 0.45}
                    strokeDasharray={
                      edge.relationship === 'lacks_evidence' || edge.trustTier === 'unverified'
                        ? '5 4'
                        : undefined
                    }
                  />
                );
              })}

              {/* Visual Spring-Animated Nodes & Harmonic Pulse Halos */}
              <g pointerEvents="none">
                {graph.nodes.map((node) => {
                  const pos = layout.positions.get(node.id);
                  if (!pos) return null;
                  const isSelected = activeNode?.id === node.id;
                  const isHovered = hoveredNodeId === node.id;
                  const hiddenByFilter = kindFilter !== 'all' && node.kind !== kindFilter;
                  const stroke = tierColorStroke(node.trustTier);
                  const shortLabel =
                    node.label.length > 21 ? `${node.label.slice(0, 20)}…` : node.label;

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      opacity={hiddenByFilter ? 0.25 : 1}
                    >
                      <g
                        ref={(el) => {
                          if (el) nodeGroupRefs.current.set(node.id, el);
                          else nodeGroupRefs.current.delete(node.id);
                        }}
                      >
                        {/* Harmonic Pulse Outer Ring */}
                        <rect
                          ref={(el) => {
                            if (el) nodeHaloRefs.current.set(node.id, el);
                            else nodeHaloRefs.current.delete(node.id);
                          }}
                          x={-82}
                          y={-26}
                          width={164}
                          height={52}
                          rx={11}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isSelected ? 1.8 : 1.1}
                          strokeOpacity={isSelected ? 0.65 : isHovered ? 0.5 : 0.25}
                        />
                        <rect
                          x={-78}
                          y={-22}
                          width={156}
                          height={44}
                          rx={8}
                          fill={isSelected ? '#1e293b' : isHovered ? '#162235' : '#0f172a'}
                          stroke={stroke}
                          strokeWidth={isSelected ? 2.2 : isHovered ? 1.7 : 1.2}
                        />
                        <text
                          x={0}
                          y={-3}
                          textAnchor="middle"
                          className="fill-slate-100 text-[11px] font-medium"
                        >
                          {shortLabel}
                        </text>
                        <text
                          x={0}
                          y={13}
                          textAnchor="middle"
                          className="fill-slate-400 text-[9px] font-mono"
                        >
                          {node.trustTier === 'verified'
                            ? 'VERIFIED'
                            : node.trustTier === 'unverified'
                              ? 'UNVERIFIED'
                              : node.trustTier === 'missing_evidence'
                                ? 'LACKS PROOF'
                                : node.trustTier === 'risk'
                                  ? 'RISK / ALERT'
                                  : node.kind.toUpperCase()}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>

              {/* Stationary Accessible Interactive Hit Targets */}
              <g>
                {graph.nodes.map((node) => {
                  const pos = layout.positions.get(node.id);
                  if (!pos) return null;
                  const isSelected = activeNode?.id === node.id;
                  return (
                    <rect
                      key={`hit-${node.id}`}
                      x={pos.x - 78}
                      y={pos.y - 22}
                      width={156}
                      height={44}
                      rx={8}
                      fill="transparent"
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.label} (${KIND_LABELS[node.kind]})`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedNodeId(node.id)}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId((prev) => (prev === node.id ? null : prev))}
                      onFocus={() => setHoveredNodeId(node.id)}
                      onBlur={() => setHoveredNodeId((prev) => (prev === node.id ? null : prev))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedNodeId(node.id);
                        }
                      }}
                      className="cursor-pointer outline-none focus-visible:stroke-cyan-400 focus-visible:stroke-2"
                    />
                  );
                })}
              </g>
            </svg>
          </div>

          {/* Selected Node & Connected Provenance Inspector */}
          <div className="xl:col-span-4 space-y-3">
            {activeNode && (
              <div className="border border-[var(--tn-border)] rounded-xl p-4 space-y-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                      {KIND_LABELS[activeNode.kind]}
                    </span>
                    <TierTextLabel tier={activeNode.trustTier} />
                  </div>
                  <h4 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    {activeNode.label}
                  </h4>
                  <p className="font-mono text-[11px] text-[var(--tn-text-secondary)]">
                    {activeNode.sublabel}
                  </p>
                </div>

                <div className="pt-2 border-t border-[var(--tn-border)] space-y-1">
                  <p className="text-[11px] text-[var(--tn-text-muted)]">
                    Provenance: <span className="text-[var(--tn-text-primary)]">{activeNode.provenanceLabel}</span>
                  </p>
                  <p className="text-[var(--tn-text-secondary)] leading-relaxed">{activeNode.detail}</p>
                </div>

                <div className="pt-2 border-t border-[var(--tn-border)] space-y-1.5">
                  <p className="font-semibold text-[var(--tn-text-primary)]">
                    Connected Graph Links ({connectedEdges.length})
                  </p>
                  {connectedEdges.length === 0 ? (
                    <p className="text-[11px] text-[var(--tn-text-muted)]">No adjacent edges linked to this node.</p>
                  ) : (
                    <ul className="space-y-1 max-h-40 overflow-y-auto">
                      {connectedEdges.map((edge) => {
                        const peerId =
                          edge.sourceId === activeNode.id ? edge.targetId : edge.sourceId;
                        const peer = graph.nodes.find((n) => n.id === peerId);
                        if (!peer) return null;
                        return (
                          <li key={edge.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedNodeId(peer.id)}
                              className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--tn-surface-elevated)] flex items-center justify-between gap-2 transition-colors"
                            >
                              <span className="truncate text-[var(--tn-text-primary)]">{peer.label}</span>
                              <span className="font-mono text-[10px] text-[var(--tn-text-muted)] shrink-0">
                                {edge.label}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="pt-2 border-t border-[var(--tn-border)] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const trayId = `trust:${activeNode.id}`;
                      if (isPinned(trayId)) {
                        unpinItem(trayId);
                      } else {
                        const kind =
                          activeNode.kind === 'supplier'
                            ? 'supplier'
                            : activeNode.kind === 'evidence'
                              ? 'evidence'
                              : activeNode.kind === 'notice'
                                ? 'notice'
                                : activeNode.kind === 'component'
                                  ? 'component'
                                  : 'product';
                        pinItem({
                          id: trayId,
                          kind,
                          label: activeNode.label,
                          sublabel: `${KIND_LABELS[activeNode.kind]} · ${activeNode.trustTier}`,
                          to: activeNode.targetRoute || '/supply-chain?tab=evidence',
                        });
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      isPinned(`trust:${activeNode.id}`)
                        ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                        : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-primary)] hover:border-cyan-400/40'
                    }`}
                  >
                    {isPinned(`trust:${activeNode.id}`) ? (
                      <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {isPinned(`trust:${activeNode.id}`) ? 'Pinned' : 'Pin to Tray'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTraceChain((v) => !v)}
                    aria-pressed={traceChain}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      traceChain
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                    }`}
                  >
                    <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                    {traceChain ? 'Hide Chain' : 'Inspect Claim Chain'}
                  </button>
                  {activeNode.targetRoute && (
                    <Link
                      to={activeNode.targetRoute}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline ml-auto"
                    >
                      Open Module
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </Link>
                  )}
                </div>

                {traceChain && (
                  <div className="pt-2 border-t border-[var(--tn-border)] space-y-1.5 bg-[var(--tn-surface-elevated)] rounded-lg p-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--tn-cyan)]">
                      Provenance Chain ({connectedEdges.length} direct link{connectedEdges.length === 1 ? '' : 's'})
                    </p>
                    <p className="text-[11px] text-[var(--tn-text-secondary)]">
                      {activeNode.label} ({KIND_LABELS[activeNode.kind]}) →{' '}
                      {connectedEdges.length > 0
                        ? connectedEdges
                            .map((e) => {
                              const peerId = e.sourceId === activeNode.id ? e.targetId : e.sourceId;
                              const peer = graph.nodes.find((n) => n.id === peerId);
                              return peer ? `${peer.label} [${e.label}]` : e.label;
                            })
                            .slice(0, 4)
                            .join(' · ')
                        : 'No linked evidence or source nodes recorded yet.'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
