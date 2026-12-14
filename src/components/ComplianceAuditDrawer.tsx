import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Filter, RefreshCw, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchComplianceAuditLogs } from '../lib/dataService';
import type { ComplianceAuditEventType } from '../types/tracenest';

const EVENT_TYPE_LABELS: Record<ComplianceAuditEventType, string> = {
  batch_import: 'Batch Import',
  product_created: 'Product Registered',
  product_modified: 'Product Modified',
  product_deleted: 'Product Deleted',
  recall_check: 'Recall Check',
  alert_dispatched: 'Alert Dispatched',
};

function badgeClass(type: ComplianceAuditEventType): string {
  switch (type) {
    case 'batch_import':
      return 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30';
    case 'recall_check':
      return 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30';
    case 'alert_dispatched':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case 'product_deleted':
      return 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30';
    default:
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
  }
}

export function ComplianceAuditDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user, apiFetch } = useAuth();
  const [eventFilter, setEventFilter] = useState<'all' | ComplianceAuditEventType>('all');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const auditQuery = useQuery({
    queryKey: ['compliance-audit', user?.uid],
    queryFn: () => fetchComplianceAuditLogs(user!, apiFetch),
    enabled: Boolean(user && open),
  });

  const entries = auditQuery.data || [];
  const filtered = useMemo(
    () =>
      eventFilter === 'all'
        ? entries
        : entries.filter((entry) => entry.eventType === eventFilter),
    [entries, eventFilter],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Compliance Audit Trail Drawer"
    >
      <div className="tn-panel w-full max-w-lg h-full flex flex-col border-l border-cyan-500/35 shadow-2xl">
        <div className="p-5 border-b border-[var(--tn-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-[var(--tn-cyan)]">
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Compliance Audit Trail
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Chronological timestamps for batch imports, edits, and recall checks.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close compliance audit drawer"
            className="p-1.5 rounded-lg text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] tn-panel-elevated"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[var(--tn-border)] flex flex-wrap items-center justify-between gap-2 bg-[var(--tn-surface-elevated)]">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-[var(--tn-text-muted)]" aria-hidden="true" />
            <select
              aria-label="Filter audit events by type"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value as 'all' | ComplianceAuditEventType)}
              className="tn-input px-2.5 py-1 text-xs rounded-lg"
            >
              <option value="all">All Event Types ({entries.length})</option>
              {(Object.keys(EVENT_TYPE_LABELS) as ComplianceAuditEventType[]).map((key) => (
                <option key={key} value={key}>
                  {EVENT_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => auditQuery.refetch()}
            disabled={auditQuery.isFetching}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium tn-panel rounded-lg text-[var(--tn-text-primary)] hover:border-cyan-400/50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${auditQuery.isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {auditQuery.isLoading ? (
            <p className="text-xs text-[var(--tn-text-muted)] py-8 text-center">
              Loading audit log entries...
            </p>
          ) : filtered.length === 0 ? (
            <div className="p-6 rounded-xl tn-panel-elevated text-center space-y-1">
              <p className="text-xs font-semibold text-[var(--tn-text-primary)]">No audit events recorded yet</p>
              <p className="text-[11px] text-[var(--tn-text-muted)]">
                Inventory batch imports, modifications, recall evaluations, and alert dispatches appear here automatically.
              </p>
            </div>
          ) : (
            filtered.map((entry) => (
              <article key={entry.id} className="p-3.5 rounded-xl tn-panel-elevated space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-semibold uppercase rounded border ${badgeClass(
                      entry.eventType,
                    )}`}
                  >
                    {EVENT_TYPE_LABELS[entry.eventType]}
                  </span>
                  <time
                    dateTime={entry.timestamp}
                    className="font-mono text-[10px] text-[var(--tn-text-muted)] tabular-nums"
                  >
                    {entry.timestamp.slice(0, 19).replace('T', ' ')} UTC
                  </time>
                </div>

                <p className="text-[var(--tn-text-primary)] leading-relaxed">{entry.summary}</p>

                <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-[var(--tn-text-muted)]">
                  {entry.actorLabel && <span>Actor: {entry.actorLabel}</span>}
                  {entry.productName && <span>Asset: {entry.productName}</span>}
                  {entry.batchOrLot && <span>Batch/Lot: {entry.batchOrLot}</span>}
                  {entry.itemCount !== undefined && <span>Count: {entry.itemCount}</span>}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
