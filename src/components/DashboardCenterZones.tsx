import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  Camera,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  QrCode,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { PortfolioCompletenessReport, WarrantyWindowStats } from '../lib/omegaVisuals';
import type { IntelligenceReportType } from '../lib/reportStudio';
import type { Product } from '../types/tracenest';
import type { QuickActionDrawerTab } from './DashboardQuickActionDrawer';

export function DashboardQuickActionDeck({
  products,
  compact = false,
  onOpenDrawer,
}: {
  products: Product[];
  compact?: boolean;
  onOpenDrawer: (tab: QuickActionDrawerTab) => void;
}) {
  const missingIdentifierCount = products.filter(
    (p) => !p.serialNumber?.trim() || (!p.batchNumber?.trim() && !p.lotNumber?.trim()),
  ).length;
  const passportReadyCount = products.filter((p) => Boolean(p.passportShareId)).length;
  const reviewCount = products.filter(
    (p) => p.highestMatchStatus === 'confirmed_match' || p.highestMatchStatus === 'potential_match',
  ).length;

  const cards: Array<{
    tab: QuickActionDrawerTab;
    title: string;
    metric: string;
    description: string;
    actionLabel: string;
    icon: typeof Upload;
    accentClass: string;
  }> = [
    {
      tab: 'import',
      title: 'One-Click Product Import',
      metric: `${products.length} item${products.length === 1 ? '' : 's'}`,
      description: 'Paste CSV/JSON rows or run camera QR intake with automatic recall screening.',
      actionLabel: 'Open Import Studio',
      icon: Upload,
      accentClass: 'text-sky-600 dark:text-cyan-300',
    },
    {
      tab: 'passport',
      title: 'Rapid Passport Generation',
      metric: `${passportReadyCount} public QR`,
      description: 'Mint or copy a privacy-sanitized QR Digital Product Passport in one step.',
      actionLabel: 'Generate Passport',
      icon: QrCode,
      accentClass: 'text-violet-600 dark:text-violet-300',
    },
    {
      tab: 'scan',
      title: 'Instant Safety Scan Check',
      metric: `${reviewCount} flagged · ${missingIdentifierCount} gap${missingIdentifierCount === 1 ? '' : 's'}`,
      description: 'Evaluate a batch, model, or serial right now against published recall bulletins.',
      actionLabel: 'Run Safety Check',
      icon: ShieldCheck,
      accentClass: 'text-emerald-600 dark:text-emerald-300',
    },
  ];

  return (
    <section
      aria-label="Quick Action Deck"
      data-testid="dashboard-quick-action-deck"
      className={`tn-panel rounded-2xl ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-4`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Quick Action Deck
            </h2>
          </div>
          <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
            Direct command workflows for intake, QR passport publishing, camera scanning, and safety checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/vault?scanner=1"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            Camera Scanner
          </Link>
          <Link
            to="/vault"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            Vault &amp; Exports
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.tab}
              type="button"
              onClick={() => onOpenDrawer(card.tab)}
              className="tn-panel-interactive rounded-xl p-4 text-left flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Icon className={`w-4 h-4 shrink-0 ${card.accentClass}`} aria-hidden="true" />
                  <span className="text-[11px] font-mono text-[var(--tn-text-muted)] tabular-nums truncate">
                    {card.metric}
                  </span>
                </div>
                <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                  {card.title}
                </h3>
                <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">
                  {card.description}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-cyan-300">
                {card.actionLabel}
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const DOSSIER_SHORTCUTS: Array<{
  type: IntelligenceReportType;
  title: string;
  subtitle: string;
  focusLabel: string;
}> = [
  {
    type: 'portfolio_intelligence',
    title: 'Executive Portfolio Brief',
    subtitle: 'Recall alerts, BOM single-source exposure & warranty risk window',
    focusLabel: 'Leadership',
  },
  {
    type: 'recall_investigation',
    title: 'Recall Investigation Dossier',
    subtitle: 'Confirmed hits, potential label overlaps & remedy checklists',
    focusLabel: 'Safety',
  },
  {
    type: 'data_quality_audit',
    title: 'Data Quality & Evidence Audit',
    subtitle: 'Missing serial/batch/lot slots & SHA-256 verification status',
    focusLabel: 'Audit',
  },
  {
    type: 'product_provenance',
    title: 'Product Provenance Lineage',
    subtitle: 'Item-level BOM tree, ECOs, lifecycle events & documents',
    focusLabel: 'Traceability',
  },
  {
    type: 'product_comparison',
    title: 'Cross-Product Matrix',
    subtitle: 'Side-by-side identifiers & compliance readiness without synthetic scores',
    focusLabel: 'Compare',
  },
];

export function DashboardExecutiveReportsDeck({
  compact = false,
  pinnedTrayCount = 0,
}: {
  compact?: boolean;
  pinnedTrayCount?: number;
}) {
  return (
    <section
      aria-label="Executive Reports Studio Shortcuts"
      data-testid="dashboard-executive-reports"
      className={`tn-panel rounded-2xl ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-4`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Executive Reports &amp; Audit Dossiers
            </h2>
          </div>
          <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
            One-click grounded reports with source citations, Markdown download, and print-ready PDF export.
          </p>
        </div>

        <Link
          to="/intelligence?tab=reports"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
        >
          {pinnedTrayCount > 0 ? `Open Studio (${pinnedTrayCount} pinned)` : 'Open Report Studio'}
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3">
        {DOSSIER_SHORTCUTS.map((dossier) => (
          <Link
            key={dossier.type}
            to={`/intelligence?tab=reports&report=${encodeURIComponent(dossier.type)}`}
            className="tn-panel-interactive rounded-xl p-3.5 flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <div className="space-y-1.5">
              <p className="text-[11px] font-mono text-sky-600 dark:text-cyan-300">
                {dossier.focusLabel} · Dossier
              </p>
              <h3 className="font-display text-xs sm:text-sm font-semibold text-[var(--tn-text-primary)]">
                {dossier.title}
              </h3>
              <p className="text-[11px] text-[var(--tn-text-secondary)] leading-relaxed">
                {dossier.subtitle}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--tn-text-primary)]">
              Open Brief
              <ArrowRight className="w-3 h-3 text-[var(--tn-cyan)]" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function DashboardQualityWarrantyBand({
  products,
  completeness,
  warrantyStats,
  expiringWarranties,
  evidenceCoveragePct,
  reminderDays,
  showCompleteness,
  showWarrantyReminders,
  compact = false,
}: {
  products: Product[];
  completeness: PortfolioCompletenessReport;
  warrantyStats: WarrantyWindowStats;
  expiringWarranties: Product[];
  evidenceCoveragePct: number;
  reminderDays: number;
  showCompleteness: boolean;
  showWarrantyReminders: boolean;
  compact?: boolean;
}) {
  if (!showCompleteness && !showWarrantyReminders) return null;

  const missingIdentifierItems = products
    .filter((p) => !p.serialNumber?.trim() || (!p.batchNumber?.trim() && !p.lotNumber?.trim()))
    .slice(0, 3);

  const total = Math.max(1, completeness.totalProducts);
  const identifierRows = [
    {
      label: 'Model numbers',
      count: completeness.withModelCount,
      pct: Math.round((completeness.withModelCount / total) * 100),
      barClass: 'bg-sky-500',
    },
    {
      label: 'Batch / lot codes',
      count: completeness.withBatchOrLotCount,
      pct: Math.round((completeness.withBatchOrLotCount / total) * 100),
      barClass: 'bg-indigo-500',
    },
    {
      label: 'Serial numbers',
      count: completeness.withSerialCount,
      pct: Math.round((completeness.withSerialCount / total) * 100),
      barClass: 'bg-cyan-500',
    },
    {
      label: 'Asset evidence coverage',
      count: `${evidenceCoveragePct}%`,
      pct: evidenceCoveragePct,
      barClass: 'bg-emerald-500',
    },
  ];

  return (
    <section
      aria-label="Evidence completeness and warranty intelligence"
      data-testid="dashboard-quality-warranty-band"
      className={`grid grid-cols-1 ${
        showCompleteness && showWarrantyReminders ? 'xl:grid-cols-2' : ''
      } ${compact ? 'gap-4' : 'gap-6'}`}
    >
      {showCompleteness && (
        <div className={`tn-panel rounded-2xl ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-4 min-w-0`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Identifier &amp; Evidence Completeness
                </h2>
              </div>
              <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
                Overall portfolio score {completeness.overallScorePct}% across {completeness.totalProducts} registered product(s).
              </p>
            </div>
            <Link
              to="/vault"
              className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline whitespace-nowrap shrink-0"
            >
              Audit Vault
            </Link>
          </div>

          <div className="space-y-2.5">
            {identifierRows.map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--tn-text-secondary)]">{row.label}</span>
                  <span className="font-mono text-[var(--tn-text-primary)] tabular-nums">
                    {typeof row.count === 'number'
                      ? `${row.count}/${completeness.totalProducts} (${row.pct}%)`
                      : row.count}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--tn-surface-elevated)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${row.barClass}`}
                    style={{ width: `${Math.max(4, Math.min(100, row.pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {missingIdentifierItems.length > 0 && (
            <div className="pt-3 border-t border-[var(--tn-border)] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-[var(--tn-text-muted)]">
                <span>ITEMS NEEDING IDENTIFIERS</span>
                <Link
                  to="/intelligence?tab=reports&report=data_quality_audit"
                  className="text-sky-600 dark:text-cyan-300 hover:underline"
                >
                  Data Audit →
                </Link>
              </div>
              <ul className="space-y-1.5">
                {missingIdentifierItems.map((item) => {
                  const missing = [
                    !item.serialNumber?.trim() ? 'serial' : null,
                    !item.batchNumber?.trim() && !item.lotNumber?.trim() ? 'batch/lot' : null,
                  ]
                    .filter(Boolean)
                    .join(' & ');
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg tn-panel-elevated"
                    >
                      <span className="truncate text-[var(--tn-text-primary)] font-medium">
                        {item.name}
                      </span>
                      <Link
                        to={`/vault/${item.id}`}
                        className="text-[11px] font-mono text-amber-600 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0"
                      >
                        Add {missing} →
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {showWarrantyReminders && (
        <div className={`tn-panel rounded-2xl ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-4 min-w-0`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Warranty Intelligence Strip
                </h2>
              </div>
              <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
                {warrantyStats.coveredSharePct}% active or upcoming coverage within {reminderDays}-day horizon.
              </p>
            </div>
            <Link
              to="/warranty"
              className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline whitespace-nowrap shrink-0"
            >
              Warranty OS
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="tn-panel-elevated rounded-xl p-3">
              <p className="text-[11px] text-[var(--tn-text-muted)]">Active</p>
              <p className="font-display text-lg font-bold text-emerald-600 dark:text-emerald-300 tabular-nums mt-0.5">
                {warrantyStats.activeCount}
              </p>
            </div>
            <div className="tn-panel-elevated rounded-xl p-3">
              <p className="text-[11px] text-[var(--tn-text-muted)]">Expiring</p>
              <p className="font-display text-lg font-bold text-amber-600 dark:text-amber-300 tabular-nums mt-0.5">
                {warrantyStats.expiringSoonCount}
              </p>
            </div>
            <div className="tn-panel-elevated rounded-xl p-3">
              <p className="text-[11px] text-[var(--tn-text-muted)]">Expired</p>
              <p className="font-display text-lg font-bold text-red-600 dark:text-red-400 tabular-nums mt-0.5">
                {warrantyStats.expiredCount}
              </p>
            </div>
            <div className="tn-panel-elevated rounded-xl p-3">
              <p className="text-[11px] text-[var(--tn-text-muted)]">Unrecorded</p>
              <p className="font-display text-lg font-bold text-[var(--tn-text-primary)] tabular-nums mt-0.5">
                {warrantyStats.missingCount}
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--tn-border)] space-y-2">
            <p className="text-[11px] font-mono text-[var(--tn-text-muted)] uppercase">
              Upcoming Warranty Windows
            </p>
            {expiringWarranties.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-secondary)]">
                No product warranties expiring within the next {reminderDays} days.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {expiringWarranties.slice(0, 3).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg tn-panel-elevated"
                  >
                    <Link
                      to={`/vault/${item.id}`}
                      className="truncate font-medium text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-300"
                    >
                      {item.name}
                    </Link>
                    <span className="font-mono text-[11px] text-amber-600 dark:text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                      {item.warrantyExpiryDate}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
