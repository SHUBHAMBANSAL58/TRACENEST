import { lazy, Suspense, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Box, CheckCircle2, Network, X } from 'lucide-react';
import { AnalyticsExportActions, type AnalyticsExportResult } from '../components/AnalyticsExportActions';
import { AppShell } from '../components/AppShell';
import { AnimatedCounter, GeometricLoader } from '../components/StatePrimitives';
import { MatchStatusSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  fetchBomNodes,
  fetchCyberPassports,
  fetchEvidenceRecords,
  fetchLifecycleEvents,
  fetchNotifications,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
  fetchRegulatoryDocuments,
  fetchRegulatoryObligations,
  fetchTitanWorkspace,
} from '../lib/dataService';
import { describeGraphEdgeRelation } from '../lib/apexReality';
import {
  buildProductKnowledgeGraph,
  findShortestKnowledgePath,
  type KnowledgeGraphNode,
} from '../lib/lifecycle';

const KnowledgeGalaxy3D = lazy(() =>
  import('../components/KnowledgeGalaxy3D').then((m) => ({ default: m.KnowledgeGalaxy3D })),
);

interface PositionedNode extends KnowledgeGraphNode {
  x: number;
  y: number;
}

export function SafetyInsightsPage() {
  const { user, apiFetch } = useAuth();
  const { isDark } = useTheme();
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [graphViewMode, setGraphViewMode] = useState<'3d' | '2d'>('3d');
  const [pathSourceId, setPathSourceId] = useState('');
  const [pathTargetId, setPathTargetId] = useState('');
  const [exportNotice, setExportNotice] = useState<AnalyticsExportResult | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const bomQuery = useQuery({
    queryKey: ['engineering-bom', user?.uid, 'all'],
    queryFn: () => fetchBomNodes(user!, apiFetch),
    enabled: Boolean(user),
  });

  const lifecycleQuery = useQuery({
    queryKey: ['lifecycle-events', user?.uid, 'all'],
    queryFn: () => fetchLifecycleEvents(user!, apiFetch),
    enabled: Boolean(user),
  });

  const titanQuery = useQuery({
    queryKey: ['titan-workspace', user?.uid, 'all'],
    queryFn: () => (user?.authMode === 'firebase' ? null : fetchTitanWorkspace(undefined, apiFetch)),
    enabled: Boolean(user),
  });

  const evidenceQuery = useQuery({
    queryKey: ['evidence-records', user?.uid, 'all'],
    queryFn: () => fetchEvidenceRecords(user!, apiFetch),
    enabled: Boolean(user),
  });

  const cyberPassportsQuery = useQuery({
    queryKey: ['cyber-passports', user?.uid],
    queryFn: () => fetchCyberPassports(user!, apiFetch),
    enabled: Boolean(user),
  });

  const regDocsQuery = useQuery({
    queryKey: ['regulatory-documents', user?.uid, user?.role],
    queryFn: () => fetchRegulatoryDocuments(user, apiFetch),
    enabled: Boolean(user),
  });

  const regObligationsQuery = useQuery({
    queryKey: ['regulatory-obligations', user?.uid],
    queryFn: () => fetchRegulatoryObligations(user!, apiFetch),
    enabled: Boolean(user),
  });

  const products = productsQuery.data || [];
  const notices = (noticesQuery.data || []).filter((n) => n.status === 'published');
  const notifications = notificationsQuery.data || [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const categoryMap = new Map<string, number>();
  for (const p of products) {
    categoryMap.set(p.category, (categoryMap.get(p.category) || 0) + 1);
  }
  const categoryData = Array.from(categoryMap.entries()).map(([category, count]) => ({
    category,
    count,
  }));

  const warrantyYearMap = new Map<string, number>();
  let missingWarrantyCount = 0;
  for (const p of products) {
    if (!p.warrantyExpiryDate) {
      missingWarrantyCount += 1;
    } else {
      const year = p.warrantyExpiryDate.slice(0, 4);
      warrantyYearMap.set(year, (warrantyYearMap.get(year) || 0) + 1);
    }
  }
  const warrantyData = Array.from(warrantyYearMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, count]) => ({ year, count }));

  const missingIdentifierCount = products.filter(
    (p) => !p.modelNumber && !p.batchNumber && !p.lotNumber && !p.serialNumber,
  ).length;

  const graph = useMemo(
    () =>
      buildProductKnowledgeGraph(products, notices, {
        bomNodes: bomQuery.data || [],
        materials: titanQuery.data?.materials || [],
        lifecycleEvents: lifecycleQuery.data || [],
        evidenceRecords: evidenceQuery.data?.records || [],
        cyberPassports: cyberPassportsQuery.data || [],
        regulatoryDocuments: regDocsQuery.data || [],
        obligations: regObligationsQuery.data || [],
      }),
    [
      products,
      notices,
      bomQuery.data,
      titanQuery.data?.materials,
      lifecycleQuery.data,
      evidenceQuery.data?.records,
      cyberPassportsQuery.data,
      regDocsQuery.data,
      regObligationsQuery.data,
    ],
  );

  const shortestPath = useMemo(() => {
    if (!pathSourceId || !pathTargetId) return null;
    return findShortestKnowledgePath(graph, pathSourceId, pathTargetId);
  }, [graph, pathSourceId, pathTargetId]);

  const { positionedNodes, svgHeight } = useMemo(() => {
    const columns: Record<KnowledgeGraphNode['type'], number> = {
      product: 110,
      passport: 110,
      brand: 330,
      manufacturer: 330,
      component: 330,
      lifecycle: 330,
      maintenance: 330,
      material: 560,
      supplier: 560,
      evidence: 560,
      notice: 560,
      regulation: 770,
      authority: 770,
    };

    const grouped: Record<string, KnowledgeGraphNode[]> = {
      col1: [],
      col2: [],
      col3: [],
      col4: [],
    };
    for (const node of graph.nodes) {
      if (node.type === 'product' || node.type === 'passport') grouped.col1.push(node);
      else if (
        node.type === 'brand' ||
        node.type === 'manufacturer' ||
        node.type === 'component' ||
        node.type === 'lifecycle' ||
        node.type === 'maintenance'
      ) {
        grouped.col2.push(node);
      } else if (
        node.type === 'notice' ||
        node.type === 'material' ||
        node.type === 'supplier' ||
        node.type === 'evidence'
      ) {
        grouped.col3.push(node);
      } else {
        grouped.col4.push(node);
      }
    }

    const maxColCount = Math.max(
      grouped.col1.length,
      grouped.col2.length,
      grouped.col3.length,
      grouped.col4.length,
      1,
    );
    const height = Math.max(420, maxColCount * 54 + 48);

    const result: PositionedNode[] = [];
    const placeColumn = (nodes: KnowledgeGraphNode[], fixedX?: number) => {
      const usableHeight = height - 32;
      const step = usableHeight / (nodes.length + 1);
      nodes.forEach((node, idx) => {
        result.push({
          ...node,
          x: fixedX ?? columns[node.type],
          y: Math.round(28 + step * (idx + 1)),
        });
      });
    };

    placeColumn(grouped.col1, 115);
    placeColumn(grouped.col2, 340);
    placeColumn(grouped.col3, 565);
    placeColumn(grouped.col4, 775);

    return { positionedNodes: result, svgHeight: height };
  }, [graph.nodes]);

  const nodeById = useMemo(
    () => new Map(positionedNodes.map((n) => [n.id, n])),
    [positionedNodes],
  );

  const selectedNode =
    positionedNodes.find((n) => n.id === selectedNodeId) || positionedNodes[0] || null;
  const selectedEdges = selectedNode
    ? graph.edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
    : [];

  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#475569';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#cbd5e1',
    borderRadius: '10px',
    color: isDark ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
  };

  return (
    <AppShell
      title="Safety Insights & Knowledge Graph"
      breadcrumb="TRACENEST / Safety Insights"
      unreadCount={unreadCount}
    >
      <div className="tn-panel rounded-xl p-4 sm:p-5 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-[var(--tn-text-primary)]">
            Recall &amp; Inventory Analytics Reporting
          </p>
          <p className="text-xs text-[var(--tn-text-secondary)]">
            Export category recall exposure, warranty horizons, issuing authority metrics, and your product safety ledger directly to PDF or CSV.
          </p>
        </div>
        <AnalyticsExportActions
          products={products}
          notices={notices}
          warrantyReminderDays={user?.warrantyReminderDays ?? 30}
          onExported={setExportNotice}
        />
      </div>

      {exportNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Exported {exportNotice.format.toUpperCase()} analytics report ({exportNotice.productCount} products, {exportNotice.noticeCount} notices) to{' '}
              <span className="font-mono">{exportNotice.filename}</span>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            aria-label="Dismiss analytics export confirmation"
            className="p-1 rounded-md hover:bg-emerald-500/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="tn-panel p-5">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Total Tracked Products</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            <AnimatedCounter value={products.length} />
          </p>
        </div>
        <div className="tn-panel p-5">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Missing Identifier Records</p>
          <p className="font-display text-2xl font-bold text-amber-600 dark:text-amber-300 tabular-nums">
            <AnimatedCounter value={missingIdentifierCount} />
          </p>
          <p className="text-xs text-[var(--tn-text-muted)] mt-1">
            Products lacking model, batch, and serial
          </p>
        </div>
        <div className="tn-panel p-5">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Missing Warranty Dates</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            <AnimatedCounter value={missingWarrantyCount} />
          </p>
          <p className="text-xs text-[var(--tn-text-muted)] mt-1">
            Products without warranty expiry recorded
          </p>
        </div>
      </div>

      {/* Interactive Product Knowledge Galaxy (3D) + 2D Graph */}
      <section className="tn-panel p-6 mb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
          <div className="flex items-start gap-2.5">
            <Network className="w-5 h-5 text-blue-600 dark:text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Product Knowledge Galaxy &amp; Relational Map
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
                Interactive 3D relational topology linking Vault products, brands, manufacturers, verified notices, and regulatory authorities.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
              {graph.nodes.length} nodes · {graph.edges.length} links
            </span>
            <div className="inline-flex items-center p-1 rounded-xl tn-panel-elevated">
              <button
                type="button"
                onClick={() => setGraphViewMode('3d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  graphViewMode === '3d'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <Box className="w-3.5 h-3.5" aria-hidden="true" />
                3D Galaxy
              </button>
              <button
                type="button"
                onClick={() => setGraphViewMode('2d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  graphViewMode === '2d'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <Network className="w-3.5 h-3.5" aria-hidden="true" />
                2D Graph
              </button>
            </div>
          </div>
        </div>

        {positionedNodes.length === 0 ? (
          <p className="text-sm text-[var(--tn-text-muted)] py-8 text-center">
            Register products in My Vault to generate your live Knowledge Graph.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              {graphViewMode === '3d' ? (
                <Suspense
                  fallback={
                    <div className="h-[460px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950/60 flex items-center justify-center">
                      <GeometricLoader
                        variant="scene"
                        label="Initializing 3D Knowledge Galaxy"
                        sublabel="Mapping orbital clusters and notice links..."
                      />
                    </div>
                  }
                >
                  <KnowledgeGalaxy3D
                    graph={graph}
                    products={products}
                    selectedNodeId={selectedNode?.id || null}
                    onSelectNode={setSelectedNodeId}
                    highlightedPathNodeIds={shortestPath?.nodeIds || []}
                    highlightedPathEdgeIds={shortestPath?.edgeIds || []}
                  />
                </Suspense>
              ) : (
                <div className="tn-panel-elevated rounded-xl p-3 overflow-x-auto">
                  <svg
                    viewBox={`0 0 890 ${svgHeight}`}
                    className="w-full min-w-[640px] h-auto"
                    role="img"
                    aria-label="Product knowledge graph connecting products, brands, manufacturers, notices, and authorities"
                  >
                    <text
                      x="115"
                      y="20"
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold"
                    >
                      PRODUCTS &amp; PASSPORTS
                    </text>
                    <text
                      x="340"
                      y="20"
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold"
                    >
                      BOM, BRANDS &amp; LIFECYCLE
                    </text>
                    <text
                      x="565"
                      y="20"
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold"
                    >
                      EVIDENCE, SUPPLY &amp; NOTICES
                    </text>
                    <text
                      x="775"
                      y="20"
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold"
                    >
                      REGULATIONS &amp; AUTHORITIES
                    </text>

                    {graph.edges.map((edge) => {
                      const src = nodeById.get(edge.source);
                      const tgt = nodeById.get(edge.target);
                      if (!src || !tgt) return null;
                      const inPath = shortestPath?.edgeIds.includes(edge.id) ?? false;
                      const isHighlighted =
                        inPath ||
                        (selectedNode && (edge.source === selectedNode.id || edge.target === selectedNode.id));
                      const strokeColor = inPath
                        ? '#35dfff'
                        : edge.relation === 'CONFIRMED_MATCH'
                          ? '#ef4444'
                          : edge.relation === 'POTENTIAL_MATCH'
                            ? '#f59e0b'
                            : isHighlighted
                              ? '#38bdf8'
                              : isDark
                                ? '#334155'
                                : '#cbd5e1';
                      return (
                        <line
                          key={edge.id}
                          x1={src.x}
                          y1={src.y}
                          x2={tgt.x}
                          y2={tgt.y}
                          stroke={strokeColor}
                          strokeWidth={inPath ? 2.8 : isHighlighted ? 2.2 : 1.3}
                          strokeDasharray={edge.relation === 'POTENTIAL_MATCH' ? '4 3' : undefined}
                        />
                      );
                    })}

                    {positionedNodes.map((node) => {
                      const active = selectedNode?.id === node.id;
                      const inPath = shortestPath?.nodeIds.includes(node.id) ?? false;
                      const fill = isDark
                        ? node.type === 'notice'
                          ? node.matchStatus === 'confirmed_match'
                            ? '#3b151f'
                            : '#332712'
                          : node.type === 'product'
                            ? '#132445'
                            : '#141d31'
                        : node.type === 'notice'
                          ? node.matchStatus === 'confirmed_match'
                            ? '#fef2f2'
                            : '#fffbeb'
                          : node.type === 'product'
                            ? '#eff6ff'
                            : '#ffffff';
                      const stroke = active || inPath
                        ? '#38bdf8'
                        : node.type === 'notice'
                          ? '#ef4444'
                          : isDark
                            ? '#334155'
                            : '#94a3b8';

                      return (
                        <g
                          key={node.id}
                          transform={`translate(${node.x}, ${node.y})`}
                          onClick={() => setSelectedNodeId(node.id)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={-84}
                            y={-18}
                            width={168}
                            height={36}
                            rx={8}
                            fill={fill}
                            stroke={stroke}
                            strokeWidth={active || inPath ? 2.2 : 1.2}
                          />
                          <text
                            x={0}
                            y={-2}
                            textAnchor="middle"
                            className="fill-slate-900 dark:fill-slate-100 text-[10px] font-semibold"
                          >
                            {node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label}
                          </text>
                          <text
                            x={0}
                            y={11}
                            textAnchor="middle"
                            className="fill-slate-500 dark:fill-slate-400 text-[9px] uppercase"
                          >
                            {node.type}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </div>

            {/* Selected Node & Shortest-Path Inspection Panel */}
            <aside className="lg:col-span-4 tn-panel-elevated rounded-xl p-5 space-y-5">
              {/* Shortest-Path Trace */}
              <div className="space-y-2.5 pb-4 border-b border-[var(--tn-border)]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
                    Shortest-Path Ontology Trace
                  </p>
                  {(pathSourceId || pathTargetId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPathSourceId('');
                        setPathTargetId('');
                      }}
                      className="text-[11px] font-mono text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 text-xs">
                  <div>
                    <label htmlFor="graph-path-source" className="block text-[11px] text-[var(--tn-text-muted)] mb-1">
                      Source Entity
                    </label>
                    <select
                      id="graph-path-source"
                      value={pathSourceId}
                      onChange={(e) => setPathSourceId(e.target.value)}
                      className="tn-input w-full px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Select start node...</option>
                      {graph.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          [{n.type}] {n.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="graph-path-target" className="block text-[11px] text-[var(--tn-text-muted)] mb-1">
                      Target Entity
                    </label>
                    <select
                      id="graph-path-target"
                      value={pathTargetId}
                      onChange={(e) => setPathTargetId(e.target.value)}
                      className="tn-input w-full px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Select destination node...</option>
                      {graph.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          [{n.type}] {n.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {pathSourceId && pathTargetId && (
                  <div className="p-2.5 rounded-lg tn-panel text-xs space-y-1.5">
                    {shortestPath ? (
                      <>
                        <p className="font-mono text-[11px] text-sky-600 dark:text-cyan-300 tabular-nums">
                          Path Distance: {shortestPath.distance} hop(s)
                        </p>
                        <div className="space-y-1">
                          {shortestPath.nodeIds.map((nid, idx) => {
                            const n = nodeById.get(nid);
                            const edgeId = shortestPath.edgeIds[idx];
                            const edge = graph.edges.find((e) => e.id === edgeId);
                            return (
                              <div key={`${nid}-${idx}`} className="text-[11px]">
                                <span className="font-semibold text-[var(--tn-text-primary)]">
                                  {n?.label || nid}
                                </span>
                                {edge && (
                                  <span className="font-mono text-[10px] text-[var(--tn-text-muted)] block pl-2">
                                    ↳ {edge.relation}
                                    {edge.confidence ? ` (${Math.round(edge.confidence * 100)}%)` : ''}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <p className="text-[11px] text-[var(--tn-text-muted)]">
                        No connected ontology path exists between the selected entities.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {selectedNode ? (
                <>
                  <div>
                    <p className="text-xs font-mono uppercase text-[var(--tn-text-muted)] mb-1">
                      {selectedNode.type} node
                    </p>
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      {selectedNode.label}
                    </h3>
                    {selectedNode.sublabel && (
                      <p className="text-xs text-[var(--tn-text-secondary)] mt-1">{selectedNode.sublabel}</p>
                    )}
                    {selectedNode.matchStatus && (
                      <div className="mt-2">
                        <MatchStatusSignal status={selectedNode.matchStatus} />
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[var(--tn-border)] space-y-2">
                    <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
                      Connected Relationships ({selectedEdges.length})
                    </p>
                    <ul className="space-y-1.5 text-xs">
                      {selectedEdges.map((e) => {
                        const peerId = e.source === selectedNode.id ? e.target : e.source;
                        const peer = nodeById.get(peerId);
                        const edgeActive = selectedEdgeId === e.id;
                        const relInfo = describeGraphEdgeRelation(e.relation);
                        return (
                          <li
                            key={e.id}
                            className={`p-2 rounded-lg tn-panel space-y-1 transition-colors ${
                              edgeActive ? 'border-[var(--tn-cyan)]/60' : ''
                            }`}
                          >
                            <div className="flex justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedNodeId(peerId);
                                  setSelectedEdgeId(e.id);
                                }}
                                className="text-left font-medium text-blue-600 dark:text-cyan-300 hover:underline truncate"
                              >
                                {peer?.label || peerId}
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedEdgeId(edgeActive ? null : e.id)}
                                className="font-mono text-[11px] text-[var(--tn-text-muted)] hover:text-[var(--tn-cyan)] shrink-0"
                                title="Inspect relationship provenance"
                              >
                                {e.relation}
                              </button>
                            </div>
                            {(e.confidence !== undefined || e.provenance) && (
                              <p className="font-mono text-[10px] text-[var(--tn-text-muted)] tabular-nums">
                                {e.confidence !== undefined ? `${Math.round(e.confidence * 100)}% confidence` : ''}
                                {e.confidence !== undefined && e.provenance ? ' · ' : ''}
                                {e.provenance || ''}
                              </p>
                            )}
                            {edgeActive && (
                              <div className="pt-1 border-t border-[var(--tn-border)] text-[11px] text-[var(--tn-text-secondary)]">
                                <p className="font-semibold text-[var(--tn-text-primary)]">{relInfo.title}</p>
                                <p>{relInfo.summary}</p>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {selectedNode.type === 'product' && (
                    <Link
                      to={`/vault/${selectedNode.id.replace('prod:', '')}`}
                      className="inline-block text-xs font-medium text-blue-600 dark:text-cyan-300 hover:underline"
                    >
                      Open Product Passport →
                    </Link>
                  )}
                  {selectedNode.type === 'notice' && (
                    <Link
                      to={`/radar/${selectedNode.id.replace('notice:', '')}`}
                      className="inline-block text-xs font-medium text-blue-600 dark:text-cyan-300 hover:underline"
                    >
                      Open Recall Notice →
                    </Link>
                  )}
                </>
              ) : (
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Click any node in the graph or 3D galaxy to inspect relationships.
                </p>
              )}
            </aside>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        <section className="tn-panel p-6">
          <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-1">
            Product Category Distribution
          </h2>
          <p className="text-xs text-[var(--tn-text-muted)] mb-5">
            Derived strictly from your registered Vault inventory.
          </p>
          {categoryData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[var(--tn-text-muted)]">
              No product records available yet.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: tickColor }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill={isDark ? '#43d9ff' : '#2563eb'} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="tn-panel p-6">
          <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-1">
            Warranty Expiry Timeline
          </h2>
          <p className="text-xs text-[var(--tn-text-muted)] mb-5">
            {missingWarrantyCount > 0
              ? `${missingWarrantyCount} product(s) excluded due to unrecorded warranty expiry dates.`
              : 'All registered products have warranty expiry dates recorded.'}
          </p>
          {warrantyData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[var(--tn-text-muted)]">
              No warranty expiry dates recorded yet.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={warrantyData} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: tickColor }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill={isDark ? '#32d6a0' : '#0f172a'} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Registration & Match History Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="tn-panel p-6">
          <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-4">
            Product Registration &amp; Match Log
          </h2>
          {products.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">No registration history yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[var(--tn-text-muted)]">
                    <th className="py-2 pr-3 font-medium">Product</th>
                    <th className="py-2 pr-3 font-medium">Registered</th>
                    <th className="py-2 font-medium">Safety Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-medium text-[var(--tn-text-primary)]">{p.name}</td>
                      <td className="py-2.5 pr-3 font-mono text-[var(--tn-text-muted)] tabular-nums">
                        {p.createdAt.slice(0, 10)}
                      </td>
                      <td className="py-2.5">
                        <MatchStatusSignal status={p.highestMatchStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="tn-panel p-6">
          <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-4">
            Notification &amp; Notice Update History
          </h2>
          {notifications.length === 0 && notices.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">
              No notifications or notice updates recorded.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="p-3 rounded-xl tn-panel-elevated"
                >
                  <div className="flex justify-between gap-2 mb-1">
                    <span className="font-semibold text-[var(--tn-text-primary)]">{n.title}</span>
                    <span className="font-mono text-[var(--tn-text-muted)] tabular-nums">
                      {n.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-[var(--tn-text-secondary)]">
                    Channel: {n.deliveryChannel} · Status: {n.deliveryStatus}
                  </p>
                </div>
              ))}
              {notices.slice(0, 3).map((notice) => (
                <div
                  key={notice.id}
                  className="p-3 rounded-xl tn-panel-elevated"
                >
                  <div className="flex justify-between gap-2 mb-1">
                    <span className="font-medium text-[var(--tn-text-primary)]">{notice.noticeCode}</span>
                    <span className="font-mono text-[var(--tn-text-muted)] tabular-nums">
                      {notice.updatedAt.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-[var(--tn-text-secondary)]">{notice.title}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
