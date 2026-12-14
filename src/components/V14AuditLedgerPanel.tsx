import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, PlugZap, SlidersHorizontal } from 'lucide-react';
import { fetchNotificationIntegrationsStatus } from '../lib/dataService';
import { DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS } from '../lib/integrations';
import {
  buildV14ImplementationLedger,
  type V14CapabilityTier,
  type V14LedgerStatus,
} from '../lib/v14Dominion';

function tierLabel(tier: V14CapabilityTier): string {
  switch (tier) {
    case 'REAL_PRODUCTION':
      return 'Production Logic';
    case 'SIMULATED_MODEL':
      return 'Simulated Model';
    case 'OPTIONAL_INTEGRATION':
      return 'Optional Channel';
  }
}

function statusClass(status: V14LedgerStatus): string {
  switch (status) {
    case 'TESTED':
    case 'CONFIGURED':
    case 'IMPLEMENTED':
      return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30';
    case 'NOT_CONFIGURED':
      return 'text-amber-800 dark:text-amber-300 bg-amber-500/10 border-amber-500/30';
    case 'DEFERRED':
    default:
      return 'text-[var(--tn-text-secondary)] tn-panel-elevated';
  }
}

export function V14AuditLedgerPanel() {
  const [tierFilter, setTierFilter] = useState<'all' | V14CapabilityTier>('all');

  const integrationsQuery = useQuery({
    queryKey: ['notification-integrations-status'],
    queryFn: fetchNotificationIntegrationsStatus,
    staleTime: 60_000,
  });

  const integrations =
    integrationsQuery.data || DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS;

  const entries = useMemo(
    () => buildV14ImplementationLedger(integrations),
    [integrations],
  );

  const visibleEntries = useMemo(
    () =>
      tierFilter === 'all'
        ? entries
        : entries.filter((e) => e.capabilityTier === tierFilter),
    [entries, tierFilter],
  );

  const testedCount = entries.filter((e) => e.status === 'TESTED').length;
  const unconfiguredCount = entries.filter(
    (e) => e.status === 'NOT_CONFIGURED',
  ).length;

  return (
    <section className="tn-panel rounded-xl p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[var(--tn-border)]">
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            V14.0 Live Implementation Audit &amp; Capability Ledger
          </h3>
          <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
            Verified module inventory classifying working production pipelines, explicit parametric simulators, and optional integration channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[var(--tn-text-secondary)]">
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {testedCount} tested modules
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
            <PlugZap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {unconfiguredCount} optional not configured
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter implementation ledger">
          <button
            type="button"
            onClick={() => setTierFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
              tierFilter === 'all'
                ? 'bg-blue-600 text-white'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            All ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => setTierFilter('REAL_PRODUCTION')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
              tierFilter === 'REAL_PRODUCTION'
                ? 'bg-blue-600 text-white'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            Production Logic
          </button>
          <button
            type="button"
            onClick={() => setTierFilter('SIMULATED_MODEL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
              tierFilter === 'SIMULATED_MODEL'
                ? 'bg-blue-600 text-white'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            Simulated Models
          </button>
          <button
            type="button"
            onClick={() => setTierFilter('OPTIONAL_INTEGRATION')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
              tierFilter === 'OPTIONAL_INTEGRATION'
                ? 'bg-blue-600 text-white'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            Optional Channels
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--tn-text-muted)]">
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          Twilio: {integrations.twilio.status} · Resend: {integrations.resend.status} · SMTP: {integrations.smtp.status}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
              <th className="py-2 pr-3 font-medium">ID</th>
              <th className="py-2 pr-3 font-medium">Module &amp; Route</th>
              <th className="py-2 pr-3 font-medium">Tier</th>
              <th className="py-2 pr-3 font-medium">Status</th>
              <th className="py-2 pr-3 font-medium">Test Coverage</th>
              <th className="py-2 font-medium">Honest Scope &amp; Limitations</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--tn-border)]">
            {visibleEntries.map((item) => (
              <tr key={item.id} className="hover:bg-slate-500/5 transition-colors">
                <td className="py-2.5 pr-3 font-mono text-[var(--tn-text-muted)] whitespace-nowrap">
                  {item.id}
                </td>
                <td className="py-2.5 pr-3">
                  <Link
                    to={item.route}
                    className="font-semibold text-[var(--tn-text-primary)] hover:text-blue-600 dark:hover:text-cyan-400"
                  >
                    {item.moduleName}
                  </Link>
                  <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">{item.route}</p>
                </td>
                <td className="py-2.5 pr-3 text-[var(--tn-text-secondary)] whitespace-nowrap">
                  {tierLabel(item.capabilityTier)}
                </td>
                <td className="py-2.5 pr-3 whitespace-nowrap">
                  <span className={`px-2 py-0.5 text-[11px] font-mono rounded border ${statusClass(item.status)}`}>
                    {item.status.replace('_', ' ')}
                  </span>
                </td>
                <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--tn-text-secondary)]">
                  {item.testSuite}
                </td>
                <td className="py-2.5 text-[var(--tn-text-secondary)] max-w-md">
                  {item.honestLimitations}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
