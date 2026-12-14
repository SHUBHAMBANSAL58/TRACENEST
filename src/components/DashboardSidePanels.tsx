import { Link } from 'react-router-dom';
import {
  ArrowRight,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
import { GeometricLoader } from './StatePrimitives';
import { MatchStatusSignal } from './StatusSignals';
import type { DashboardLayoutPrefs } from '../lib/omegaVisuals';
import type { NotificationItem, PortfolioDataQualitySummary, Product } from '../types/tracenest';

interface PortfolioCompletenessView {
  totalProducts: number;
  overallScorePct: number;
  withModelCount: number;
  withBatchOrLotCount: number;
  withSerialCount: number;
  withWarrantyCount: number;
  categoryBreakdown: Array<{
    category: string;
    count: number;
    sharePct: number;
  }>;
}

interface WarrantyStatsView {
  activeCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  missingCount: number;
}

export function DashboardLeftSidePanel({
  collapsed,
  onToggleCollapse,
  density,
  showSafetyAlerts,
  notifications,
  notificationsLoading,
  confirmedCount,
  potentialCount,
  portfolioQuality,
  supplierRiskCount,
  openEcoCount,
  pendingApprovalCount,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  density: DashboardLayoutPrefs['density'];
  showSafetyAlerts: boolean;
  notifications: NotificationItem[];
  notificationsLoading: boolean;
  confirmedCount: number;
  potentialCount: number;
  portfolioQuality: PortfolioDataQualitySummary;
  supplierRiskCount: number;
  openEcoCount: number;
  pendingApprovalCount: number;
}) {
  const flaggedCount = confirmedCount + potentialCount;
  const bodyId = 'dashboard-left-panel-body';

  if (collapsed) {
    return (
      <aside
        id="dashboard-left-panel"
        aria-label="Safety intelligence side panel"
        data-testid="dashboard-left-panel"
        data-collapsed="true"
        className="order-2 xl:order-1 min-w-0"
      >
        {/* Desktop docked rail */}
        <div className="hidden xl:flex flex-col items-center justify-between py-4 px-1.5 tn-panel rounded-2xl min-h-[260px] sticky top-20">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={false}
            aria-controls={bodyId}
            aria-label="Expand safety side panel"
            title="Expand Safety & Triage Rail"
            className="p-2 rounded-lg tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:border-cyan-400/50 transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
          </button>

          <span
            className="font-mono text-[11px] tracking-widest uppercase text-[var(--tn-text-muted)] select-none"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Safety Rail
          </span>

          <div className="flex flex-col items-center gap-1 text-center font-mono tabular-nums">
            <span className="text-xs font-bold text-[var(--tn-text-primary)]">
              {notifications.length}
            </span>
            <span className="text-[10px] text-[var(--tn-text-muted)]">Alerts</span>
          </div>
        </div>

        {/* Mobile / tablet collapsed header bar */}
        <div className="xl:hidden tn-panel rounded-xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <span className="font-display text-sm font-semibold text-[var(--tn-text-primary)] truncate">
              Safety &amp; Triage Rail
            </span>
            <span className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums shrink-0">
              {notifications.length} alert(s)
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={false}
            aria-controls={bodyId}
            aria-label="Expand safety side panel"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0"
          >
            <PanelLeftOpen className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            Expand
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      id="dashboard-left-panel"
      aria-label="Safety intelligence side panel"
      data-testid="dashboard-left-panel"
      data-collapsed="false"
      className="order-2 xl:order-1 min-w-0"
    >
      <div
        className={`tn-panel rounded-2xl ${
          density === 'compact' ? 'p-4 space-y-4' : 'p-5 space-y-5'
        } xl:sticky xl:top-20`}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--tn-border)]">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-[var(--tn-text-primary)] truncate">
                Safety &amp; Triage Rail
              </h2>
              <p className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums">
                {flaggedCount} flagged · {notifications.length} alert(s)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={true}
            aria-controls={bodyId}
            aria-label="Collapse safety side panel"
            title="Collapse Safety & Triage Rail"
            className="p-1.5 rounded-lg tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:border-cyan-400/50 transition-colors shrink-0"
          >
            <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div id={bodyId} className={density === 'compact' ? 'space-y-4' : 'space-y-5'}>
          {showSafetyAlerts && (
            <section aria-label="Active safety intelligence">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-mono uppercase tracking-wide text-[var(--tn-text-muted)]">
                  Active Safety Alerts
                </h3>
                <Link
                  to="/notifications"
                  className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline whitespace-nowrap shrink-0"
                >
                  View All
                </Link>
              </div>

              {notificationsLoading ? (
                <GeometricLoader variant="skeleton" label="Loading safety intelligence..." />
              ) : notifications.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">
                  No verified recall alerts have been triggered for your current Vault items.
                </p>
              ) : (
                <div className="divide-y divide-[var(--tn-border)]">
                  {notifications.slice(0, 4).map((notif) => (
                    <div key={notif.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <MatchStatusSignal status={notif.matchStatus} pulseHighRisk />
                        <span className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums">
                          {notif.createdAt.slice(0, 10)}
                        </span>
                      </div>
                      <Link
                        to={`/vault/${notif.productId}`}
                        className="text-xs font-semibold text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-300 transition-colors block leading-snug"
                      >
                        {notif.title}
                      </Link>
                      <p className="text-[11px] text-[var(--tn-text-secondary)] line-clamp-2 leading-relaxed">
                        {notif.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Compact Operational Triage Summary */}
          <section
            aria-label="Operational triage checkpoints"
            className="pt-4 border-t border-[var(--tn-border)] space-y-2.5"
          >
            <h3 className="text-xs font-mono uppercase tracking-wide text-[var(--tn-text-muted)]">
              Operational Triage
            </h3>
            <div className="divide-y divide-[var(--tn-border)] text-xs">
              <Link
                to="/intelligence"
                className="py-2 flex items-center justify-between gap-2 text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] transition-colors"
              >
                <span className="truncate">Data QA &amp; Maint.</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--tn-text-primary)] whitespace-nowrap shrink-0">
                  {portfolioQuality.overdueMaintenanceCount} due · {portfolioQuality.dataQualityIssueCount} flags
                </span>
              </Link>
              <Link
                to="/supply-chain"
                className="py-2 flex items-center justify-between gap-2 text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] transition-colors"
              >
                <span className="truncate">Supply Risk &amp; ECOs</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--tn-text-primary)] whitespace-nowrap shrink-0">
                  {supplierRiskCount} risk · {openEcoCount} ECO
                </span>
              </Link>
              <Link
                to="/horizon"
                className="py-2 flex items-center justify-between gap-2 text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] transition-colors"
              >
                <span className="truncate">Gate Approvals</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--tn-text-primary)] whitespace-nowrap shrink-0">
                  {pendingApprovalCount}
                </span>
              </Link>
            </div>
          </section>
        </div>
      </div>
    </aside>
  );
}

export function DashboardRightSidePanel({
  collapsed,
  onToggleCollapse,
  density,
  products,
  showCategorySplit,
  showCompleteness,
  showWarrantyReminders,
  completeness,
  warrantyStats,
  expiringWarranties,
  reminderDays,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  density: DashboardLayoutPrefs['density'];
  products: Product[];
  showCategorySplit: boolean;
  showCompleteness: boolean;
  showWarrantyReminders: boolean;
  completeness: PortfolioCompletenessView;
  warrantyStats: WarrantyStatsView;
  expiringWarranties: Product[];
  reminderDays: number;
}) {
  const bodyId = 'dashboard-right-panel-body';

  if (collapsed) {
    return (
      <aside
        id="dashboard-right-panel"
        aria-label="Portfolio and warranty side panel"
        data-testid="dashboard-right-panel"
        data-collapsed="true"
        className="order-3 min-w-0"
      >
        {/* Desktop docked rail */}
        <div className="hidden xl:flex flex-col items-center justify-between py-4 px-1.5 tn-panel rounded-2xl min-h-[260px] sticky top-20">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={false}
            aria-controls={bodyId}
            aria-label="Expand portfolio side panel"
            title="Expand Portfolio & Warranty Panel"
            className="p-2 rounded-lg tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:border-cyan-400/50 transition-colors"
          >
            <PanelRightOpen className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
          </button>

          <span
            className="font-mono text-[11px] tracking-widest uppercase text-[var(--tn-text-muted)] select-none"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Portfolio Rail
          </span>

          <div className="flex flex-col items-center gap-1 text-center font-mono tabular-nums">
            <span className="text-xs font-bold text-[var(--tn-text-primary)]">
              {completeness.overallScorePct}%
            </span>
            <span className="text-[10px] text-[var(--tn-text-muted)]">IDs</span>
          </div>
        </div>

        {/* Mobile / tablet collapsed header bar */}
        <div className="xl:hidden tn-panel rounded-xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <WalletCards className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <span className="font-display text-sm font-semibold text-[var(--tn-text-primary)] truncate">
              Portfolio &amp; Warranty
            </span>
            <span className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums shrink-0">
              {completeness.overallScorePct}% IDs
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={false}
            aria-controls={bodyId}
            aria-label="Expand portfolio side panel"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0"
          >
            <PanelRightOpen className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            Expand
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      id="dashboard-right-panel"
      aria-label="Portfolio and warranty side panel"
      data-testid="dashboard-right-panel"
      data-collapsed="false"
      className="order-3 min-w-0"
    >
      <div
        className={`tn-panel rounded-2xl ${
          density === 'compact' ? 'p-4 space-y-4' : 'p-5 space-y-5'
        } xl:sticky xl:top-20`}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--tn-border)]">
          <div className="flex items-center gap-2 min-w-0">
            <WalletCards className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-[var(--tn-text-primary)] truncate">
                Portfolio &amp; Warranty
              </h2>
              <p className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums">
                {completeness.overallScorePct}% ID coverage · {expiringWarranties.length} due
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={true}
            aria-controls={bodyId}
            aria-label="Collapse portfolio side panel"
            title="Collapse Portfolio & Warranty Panel"
            className="p-1.5 rounded-lg tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:border-cyan-400/50 transition-colors shrink-0"
          >
            <PanelRightClose className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div id={bodyId} className={density === 'compact' ? 'space-y-4' : 'space-y-5'}>
          {showCategorySplit && (
            <section aria-label="Portfolio category and coverage split">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-mono uppercase tracking-wide text-[var(--tn-text-muted)]">
                  Category &amp; Coverage
                </h3>
                <Link
                  to="/insights"
                  className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline whitespace-nowrap shrink-0"
                >
                  Full Analytics
                </Link>
              </div>

              {products.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-secondary)]">
                  Register products to inspect portfolio category concentration and warranty windows.
                </p>
              ) : (
                <div className="space-y-3.5">
                  <div className="space-y-2.5 text-xs">
                    {completeness.categoryBreakdown.slice(0, 4).map((cat) => (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[var(--tn-text-secondary)] truncate">{cat.category}</span>
                          <span className="font-mono text-[var(--tn-text-primary)] tabular-nums shrink-0">
                            {cat.count} ({cat.sharePct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                            style={{ width: `${cat.sharePct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[var(--tn-border)] grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="py-1.5">
                      <p className="font-mono text-base font-bold text-emerald-600 dark:text-emerald-300 tabular-nums">
                        {warrantyStats.activeCount}
                      </p>
                      <p className="text-[11px] text-[var(--tn-text-muted)]">Active</p>
                    </div>
                    <div className="py-1.5 border-x border-[var(--tn-border)]">
                      <p className="font-mono text-base font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                        {warrantyStats.expiringSoonCount}
                      </p>
                      <p className="text-[11px] text-[var(--tn-text-muted)]">Expiring</p>
                    </div>
                    <div className="py-1.5">
                      <p className="font-mono text-base font-bold text-[var(--tn-text-secondary)] tabular-nums">
                        {warrantyStats.expiredCount + warrantyStats.missingCount}
                      </p>
                      <p className="text-[11px] text-[var(--tn-text-muted)]">None/Past</p>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {showCompleteness && (
            <section
              aria-label="Portfolio data completeness"
              className="pt-4 border-t border-[var(--tn-border)]"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-mono uppercase tracking-wide text-[var(--tn-text-muted)]">
                  Data Completeness
                </h3>
                <span className="font-mono text-xs font-semibold text-sky-600 dark:text-cyan-300 tabular-nums">
                  {completeness.overallScorePct}%
                </span>
              </div>

              {products.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-secondary)]">
                  Add products to inspect model, batch, serial, and warranty data completeness.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {[
                    { label: 'Model Identifier', count: completeness.withModelCount },
                    { label: 'Batch / Lot Code', count: completeness.withBatchOrLotCount },
                    { label: 'Serial Number', count: completeness.withSerialCount },
                    { label: 'Warranty Expiry', count: completeness.withWarrantyCount },
                  ].map((row) => {
                    const pct = Math.round((row.count / Math.max(1, completeness.totalProducts)) * 100);
                    return (
                      <div key={row.label} className="space-y-1">
                        <div className="flex items-center justify-between font-mono tabular-nums">
                          <span className="text-[var(--tn-text-secondary)] font-sans">{row.label}</span>
                          <span className="text-[var(--tn-text-primary)]">
                            {row.count}/{completeness.totalProducts} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {showWarrantyReminders && (
            <section
              aria-label="Warranty reminders"
              className="pt-4 border-t border-[var(--tn-border)]"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-mono uppercase tracking-wide text-[var(--tn-text-muted)]">
                  Warranty Reminders
                </h3>
                {expiringWarranties.length > 0 && (
                  <span className="text-[11px] font-mono font-semibold text-amber-700 dark:text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                    {expiringWarranties.length} due ≤{reminderDays}d
                  </span>
                )}
              </div>

              {expiringWarranties.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-secondary)]">
                  No registered warranties expire within the next {reminderDays} days.
                </p>
              ) : (
                <div className="divide-y divide-[var(--tn-border)]">
                  {expiringWarranties.map((item) => (
                    <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/vault/${item.id}`}
                          className="text-xs font-medium text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-300 block truncate"
                        >
                          {item.name}
                        </Link>
                        <p className="text-[11px] text-[var(--tn-text-muted)] font-mono tabular-nums">
                          Expires {item.warrantyExpiryDate}
                        </p>
                      </div>
                      <Link
                        to={`/vault/${item.id}`}
                        className="text-xs font-medium text-sky-600 dark:text-cyan-300 inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                      >
                        Inspect
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </aside>
  );
}
