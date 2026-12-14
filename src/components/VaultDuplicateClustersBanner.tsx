import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronDown, ChevronUp, GitCompare, Layers } from 'lucide-react';
import type { VaultDuplicateReport } from '../lib/v14Dominion';

export function VaultDuplicateClustersBanner({
  report,
  onCompareCluster,
}: {
  report: VaultDuplicateReport;
  onCompareCluster: (productIds: string[]) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  if (report.totalProductsScanned === 0) {
    return null;
  }

  if (report.clusterCount === 0) {
    return (
      <div className="tn-panel rounded-xl px-4 py-2.5 mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--tn-text-secondary)]">
        <div className="flex items-center gap-2">
          <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="font-medium text-[var(--tn-text-primary)]">Product Atlas Hygiene</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {report.totalProductsScanned} item(s) scanned · 0 duplicate GTIN/serial/model collisions detected
          </span>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Product Atlas Duplicate Cluster Detection"
      className="tn-panel rounded-xl p-4 mb-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            <h2 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
              Duplicate &amp; Collision Cluster Detection
            </h2>
            <p className="text-xs text-[var(--tn-text-secondary)] font-mono tabular-nums">
              {report.clusterCount} cluster(s) · {report.exactCollisionCount} exact ID collision(s) ·{' '}
              {report.candidateDuplicateCount} candidate duplicate(s) across {report.affectedProductCount} item(s)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated hover:border-cyan-400/50 text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0 transition-colors"
        >
          <span>{expanded ? 'Hide Clusters' : 'Inspect Clusters'}</span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="pt-3 border-t border-[var(--tn-border)] divide-y divide-[var(--tn-border)]">
          {report.clusters.map((cluster) => (
            <div key={cluster.id} className="py-3 first:pt-0 last:pb-0 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--tn-text-primary)]">
                      {cluster.matchKeyLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        cluster.severity === 'exact_collision'
                          ? 'font-mono font-semibold text-red-600 dark:text-red-400'
                          : 'font-mono font-semibold text-amber-600 dark:text-amber-400'
                      }
                    >
                      {cluster.severity === 'exact_collision' ? 'Exact Identifier Collision' : 'Candidate Duplicate'}
                    </span>
                  </div>
                  <p className="text-[var(--tn-text-secondary)]">{cluster.explanation}</p>
                  <p className="text-[11px] text-[var(--tn-text-muted)]">{cluster.recommendedAction}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onCompareCluster(cluster.productIds.slice(0, 3))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                >
                  <GitCompare className="w-3.5 h-3.5" aria-hidden="true" />
                  Compare Cluster
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--tn-text-muted)]">
                {cluster.products.map((p) => (
                  <Link
                    key={p.id}
                    to={`/vault/${p.id}`}
                    className="text-sky-600 dark:text-cyan-400 hover:underline"
                  >
                    {p.name} ({p.serialNumber || p.batchNumber || p.modelNumber || 'No Serial'})
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
