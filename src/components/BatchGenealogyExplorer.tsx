import { useMemo, useState } from 'react';
import type { BatchGenealogyGraph, BatchGenealogyNode } from '../types/tracenest';

const TIER_ORDER: Array<{ key: BatchGenealogyNode['tier']; label: string }> = [
  { key: 'supplier_lot', label: '1. Supplier Lots' },
  { key: 'material', label: '2. Material Specs' },
  { key: 'bom', label: '3. BOM Structure' },
  { key: 'mfg_batch', label: '4. Mfg Batches' },
  { key: 'product_serial', label: '5. Product Unit' },
  { key: 'field_event', label: '6. Safety / CAPA' },
];

export function BatchGenealogyExplorer({ graph }: { graph: BatchGenealogyGraph }) {
  const [selectedId, setSelectedId] = useState<string | null>(graph.nodes[0]?.id ?? null);

  const activeNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedId) ?? graph.nodes[0] ?? null,
    [graph.nodes, selectedId],
  );

  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeNode) return set;
    set.add(activeNode.id);
    for (const edge of graph.edges) {
      if (edge.from === activeNode.id) set.add(edge.to);
      if (edge.to === activeNode.id) set.add(edge.from);
    }
    return set;
  }, [activeNode, graph.edges]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {TIER_ORDER.map((tier) => {
          const tierNodes = graph.nodes.filter((n) => n.tier === tier.key);
          return (
            <div key={tier.key} className="tn-panel p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                <h3 className="text-xs font-semibold text-[var(--tn-text-secondary)] uppercase tracking-wide">
                  {tier.label}
                </h3>
                <span className="text-xs font-mono text-[var(--tn-text-muted)] tabular-nums">
                  {tierNodes.length}
                </span>
              </div>

              {tierNodes.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-muted)] py-2">
                  No linked records in this tier.
                </p>
              ) : (
                <div className="space-y-2">
                  {tierNodes.map((node) => {
                    const isSelected = activeNode?.id === node.id;
                    const isConnected = connectedIds.has(node.id);
                    const toneBorder =
                      node.tone === 'danger'
                        ? 'border-red-500/40 bg-red-500/10'
                        : node.tone === 'warning'
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60';
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedId(node.id)}
                        className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                          isSelected
                            ? 'border-blue-500 bg-blue-500/15'
                            : isConnected
                              ? 'border-blue-400/50 bg-blue-500/10'
                              : `${toneBorder} hover:border-blue-500/40`
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono font-semibold text-[var(--tn-text-primary)] truncate">
                            {node.code}
                          </span>
                          <span
                            className={`text-[11px] font-medium shrink-0 ${
                              node.tone === 'danger'
                                ? 'text-red-700 dark:text-red-300'
                                : node.tone === 'warning'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {node.tone === 'danger'
                              ? 'Critical'
                              : node.tone === 'warning'
                                ? 'Attention'
                                : 'Linked'}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-[var(--tn-text-primary)] truncate mt-0.5">
                          {node.title}
                        </p>
                        <p className="text-[11px] text-[var(--tn-text-muted)] truncate mt-0.5">
                          {node.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {activeNode && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-mono text-[var(--tn-text-muted)]">
              SELECTED NODE · {activeNode.tier.toUpperCase()} · {activeNode.code}
            </p>
            <p className="text-sm font-semibold text-[var(--tn-text-primary)] mt-0.5">{activeNode.title}</p>
            <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">{activeNode.subtitle}</p>
          </div>
          <div className="text-xs text-[var(--tn-text-secondary)] shrink-0 tabular-nums">
            Direct Genealogy Edges:{' '}
            <strong className="text-[var(--tn-text-primary)]">
              {graph.edges.filter((e) => e.from === activeNode.id || e.to === activeNode.id).length}
            </strong>
          </div>
        </div>
      )}
    </div>
  );
}
