import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, BookmarkCheck, GitBranch, Network, X } from 'lucide-react';
import { resolveTrayEntityFromGalaxyNode, traceGalaxyNeighborhoodPath } from '../lib/apexReality';
import { useInvestigationTray } from '../lib/investigationTray';
import type { KnowledgeGraphEdge, KnowledgeGraphNode } from '../lib/lifecycle';
import type { Product } from '../types/tracenest';
import { GeometricLoader } from './StatePrimitives';

const KnowledgeGalaxy3D = lazy(() =>
  import('./KnowledgeGalaxy3D').then((m) => ({ default: m.KnowledgeGalaxy3D })),
);

export function ProductGalaxyModal({
  open,
  onClose,
  graph,
  products,
}: {
  open: boolean;
  onClose: () => void;
  graph: { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] };
  products: Product[];
}) {
  const { isPinned, pinItem, unpinItem } = useInvestigationTray();
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [traceActive, setTraceActive] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (!selectedNodeId && graph.nodes.length > 0) {
      setSelectedNodeId(graph.nodes[0].id);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, graph.nodes, selectedNodeId]);

  if (!open) return null;

  const selectedNode =
    graph.nodes.find((n) => n.id === selectedNodeId) || graph.nodes[0] || null;
  const connectedEdges = selectedNode
    ? graph.edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
    : [];
  const tracedPath =
    traceActive && selectedNode
      ? traceGalaxyNeighborhoodPath(graph.edges, selectedNode.id, 2)
      : { nodeIds: [], edgeIds: [] };
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));

  const modalNode = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-label="3D Product Galaxy Interactive Explorer"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] tn-panel rounded-2xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--tn-border)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Network className="w-5 h-5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--tn-text-primary)] truncate">
                3D Product Galaxy Explorer
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)] truncate">
                {graph.nodes.length} entities · {graph.edges.length} safety &amp; supply links · Click any geometry to inspect
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/insights"
              onClick={onClose}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] rounded-lg hover:border-[var(--tn-border-strong)]"
            >
              Full Analytics &amp; Shortest Path
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 3D Product Galaxy modal"
              className="p-2 rounded-lg tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-9 min-w-0">
            <Suspense
              fallback={
                <div className="h-[430px] rounded-xl border border-[var(--tn-border)] bg-[#060b18] flex items-center justify-center">
                  <GeometricLoader variant="scene" label="Initializing 3D Product Galaxy..." />
                </div>
              }
            >
              <KnowledgeGalaxy3D
                graph={graph}
                products={products}
                selectedNodeId={selectedNode?.id || null}
                onSelectNode={setSelectedNodeId}
                highlightedPathNodeIds={tracedPath.nodeIds}
                highlightedPathEdgeIds={tracedPath.edgeIds}
              />
            </Suspense>
          </div>

          <aside className="lg:col-span-3 tn-panel-elevated rounded-xl p-4 space-y-4">
            {selectedNode ? (
              <>
                <div>
                  <p className="font-mono text-[10px] uppercase text-[var(--tn-cyan)]">
                    {selectedNode.type}
                  </p>
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)] mt-0.5">
                    {selectedNode.label}
                  </h3>
                  {selectedNode.sublabel && (
                    <p className="text-xs text-[var(--tn-text-secondary)] mt-1">
                      {selectedNode.sublabel}
                    </p>
                  )}
                </div>

                {(() => {
                  const trayEntity = resolveTrayEntityFromGalaxyNode(selectedNode);
                  const pinned = isPinned(trayEntity.id);
                  return (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => (pinned ? unpinItem(trayEntity.id) : pinItem(trayEntity))}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          pinned
                            ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                            : 'tn-panel border-[var(--tn-border)] text-[var(--tn-text-primary)] hover:border-cyan-400/40'
                        }`}
                      >
                        {pinned ? (
                          <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {pinned ? 'Pinned to Tray' : 'Pin to Tray'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTraceActive((v) => !v)}
                        aria-pressed={traceActive}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          traceActive
                            ? 'bg-blue-600 text-white border-blue-500'
                            : 'tn-panel border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                        }`}
                      >
                        <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                        {traceActive ? 'Tracing 2-Hop' : 'Trace Path'}
                      </button>
                    </div>
                  );
                })()}

                <div className="pt-3 border-t border-[var(--tn-border)] space-y-2">
                  <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
                    Connected Links ({connectedEdges.length})
                  </p>
                  <ul className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
                    {connectedEdges.map((edge) => {
                      const peerId =
                        edge.source === selectedNode.id ? edge.target : edge.source;
                      const peer = nodeById.get(peerId);
                      return (
                        <li key={edge.id} className="p-2 rounded-lg tn-panel space-y-0.5">
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(peerId)}
                            className="text-left font-medium text-sky-600 dark:text-cyan-300 hover:underline block truncate w-full"
                          >
                            {peer?.label || peerId}
                          </button>
                          <p className="font-mono text-[10px] text-[var(--tn-text-muted)]">
                            {edge.relation}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {selectedNode.type === 'product' && (
                  <Link
                    to={`/vault/${selectedNode.id.replace('prod:', '')}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline"
                  >
                    Open Product Passport
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                )}
                {selectedNode.type === 'notice' && (
                  <Link
                    to={`/radar/${selectedNode.id.replace('notice:', '')}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline"
                  >
                    Inspect Recall Notice
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                )}
                {selectedNode.type === 'evidence' && (
                  <Link
                    to="/supply-chain?tab=evidence"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline"
                  >
                    Open Evidence Vault
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                )}
              </>
            ) : (
              <p className="text-xs text-[var(--tn-text-muted)]">
                Select any node in the 3D Product Galaxy to inspect safety, evidence, and supplier relationships.
              </p>
            )}
          </aside>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
