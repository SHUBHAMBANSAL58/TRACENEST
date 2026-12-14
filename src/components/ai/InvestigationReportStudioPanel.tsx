import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useInvestigationTray } from '../../lib/investigationTray';
import {
  evaluateHypotheticalScenario,
  formatReportAsCsv,
  formatReportAsMarkdown,
  generateStructuredIntelligenceReport,
  normalizeReportType,
  type IntelligenceReportType,
} from '../../lib/reportStudio';
import { GeometricLoader } from '../StatePrimitives';
import type {
  BomNode,
  EngineeringChangeOrder,
  EvidenceRecord,
  Product,
  ProductLifecycleEvent,
  RecallNotice,
} from '../../types/tracenest';

const REPORT_TYPES: Array<{
  id: IntelligenceReportType;
  label: string;
  description: string;
}> = [
  {
    id: 'portfolio_intelligence',
    label: 'Executive Portfolio',
    description: 'Cross-portfolio safety alerts, identifier readiness, BOM risks, and warranty exposure.',
  },
  {
    id: 'recall_investigation',
    label: 'Recall Investigation',
    description: 'Published notice matches, ambiguous batch gaps, and recommended remedy steps.',
  },
  {
    id: 'data_quality_audit',
    label: 'Data Quality Audit',
    description: 'Serial, model, batch/lot completeness, and SHA-256 evidence verification backlog.',
  },
  {
    id: 'product_provenance',
    label: 'Product Provenance',
    description: 'Single-item BOM, ECO, lifecycle log, and human-verified evidence lineage.',
  },
  {
    id: 'product_comparison',
    label: 'Product Comparison',
    description: 'Side-by-side identifier, warranty, BOM, and safety status comparison without synthetic rankings.',
  },
];

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface InvestigationReportStudioPanelProps {
  products: Product[];
  notices: RecallNotice[];
  evidenceRecords: EvidenceRecord[];
  lifecycleEvents: ProductLifecycleEvent[];
  bomNodes: BomNode[];
  ecos: EngineeringChangeOrder[];
  initialReportType?: string | null;
  initialProductId?: string | null;
  onReportContextChange?: (next: { reportType: IntelligenceReportType; productId?: string }) => void;
  isLoading?: boolean;
}

export function InvestigationReportStudioPanel({
  products,
  notices,
  evidenceRecords,
  lifecycleEvents,
  bomNodes,
  ecos,
  initialReportType,
  initialProductId,
  onReportContextChange,
  isLoading = false,
}: InvestigationReportStudioPanelProps) {
  const { items: trayItems, unpinItem } = useInvestigationTray();
  const [scopeToTray, setScopeToTray] = useState(true);
  const [reportType, setReportType] = useState<IntelligenceReportType>(() =>
    normalizeReportType(initialReportType),
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    () => initialProductId || products[0]?.id || '',
  );
  const [comparisonIds, setComparisonIds] = useState<string[]>(() =>
    products.slice(0, 3).map((p) => p.id),
  );
  const [generatedAtOverride, setGeneratedAtOverride] = useState<string>(() =>
    new Date().toISOString(),
  );
  const [copiedMd, setCopiedMd] = useState(false);

  // Hydrate URL query parameters cleanly when navigating via deep links
  useEffect(() => {
    if (initialReportType) {
      setReportType(normalizeReportType(initialReportType));
    }
  }, [initialReportType]);

  useEffect(() => {
    if (initialProductId && products.some((p) => p.id === initialProductId)) {
      setSelectedProductId(initialProductId);
    }
  }, [initialProductId, products]);

  // Hypothetical What-If Scenario Lab state
  const [targetSupplierName, setTargetSupplierName] = useState('');
  const [recallBatchExpansionPct, setRecallBatchExpansionPct] = useState(15);
  const [identifierBackfillPct, setIdentifierBackfillPct] = useState(75);

  const effectiveSelectedProductId =
    products.some((p) => p.id === selectedProductId) ? selectedProductId : products[0]?.id || '';

  const effectiveComparisonIds = useMemo(() => {
    const valid = comparisonIds.filter((id) => products.some((p) => p.id === id));
    return valid.length >= 2 ? valid : products.slice(0, Math.min(3, products.length)).map((p) => p.id);
  }, [comparisonIds, products]);

  const activePinnedTrayItems = scopeToTray ? trayItems : [];

  const report = useMemo(
    () =>
      generateStructuredIntelligenceReport({
        reportType,
        products,
        notices,
        evidenceRecords,
        lifecycleEvents,
        bomNodes,
        ecos,
        selectedProductId: effectiveSelectedProductId,
        comparisonProductIds: effectiveComparisonIds,
        pinnedTrayItems: activePinnedTrayItems,
        nowIso: generatedAtOverride,
      }),
    [
      reportType,
      products,
      notices,
      evidenceRecords,
      lifecycleEvents,
      bomNodes,
      ecos,
      effectiveSelectedProductId,
      effectiveComparisonIds,
      activePinnedTrayItems,
      generatedAtOverride,
    ],
  );

  const markdownOutput = useMemo(() => formatReportAsMarkdown(report), [report]);
  const csvOutput = useMemo(() => formatReportAsCsv(report), [report]);

  const scenarioResult = useMemo(
    () =>
      evaluateHypotheticalScenario({
        products,
        bomNodes,
        input: {
          targetSupplierName,
          simulateRecallBatchExpansionPct: recallBatchExpansionPct,
          simulateIdentifierBackfillPct: identifierBackfillPct,
        },
      }),
    [products, bomNodes, targetSupplierName, recallBatchExpansionPct, identifierBackfillPct],
  );

  const uniqueBomSuppliers = useMemo(() => {
    const names = new Set<string>();
    for (const node of bomNodes) {
      const clean = (node.supplierName || '').trim();
      if (clean && clean !== 'Unspecified') names.add(clean);
    }
    return Array.from(names).slice(0, 6);
  }, [bomNodes]);

  const toggleComparisonProduct = (productId: string) => {
    setComparisonIds((prev) => {
      if (prev.includes(productId)) {
        return prev.length > 2 ? prev.filter((id) => id !== productId) : prev;
      }
      return prev.length >= 4 ? [...prev.slice(1), productId] : [...prev, productId];
    });
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdownOutput);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // Clipboard blocked in some headless contexts; offer download instead
    }
  };

  const handleSelectReportType = (nextType: IntelligenceReportType) => {
    setReportType(nextType);
    onReportContextChange?.({
      reportType: nextType,
      productId: nextType === 'product_provenance' ? effectiveSelectedProductId : undefined,
    });
  };

  const handleSelectProduct = (nextProductId: string) => {
    setSelectedProductId(nextProductId);
    onReportContextChange?.({
      reportType,
      productId: nextProductId || undefined,
    });
  };

  if (isLoading) {
    return (
      <div className="tn-panel p-8">
        <GeometricLoader
          variant="ai"
          label="Assembling Report Studio Records"
          sublabel="Loading Vault items, BOM nodes, ECO logs, and evidence hashes..."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Structured Investigation Report Studio */}
      <section className="tn-panel p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--tn-border)] pb-4">
          <div className="flex items-start gap-2.5">
            <FileText className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Structured Investigation Report Studio
              </h2>
              <p className="text-xs text-[var(--tn-text-secondary)]">
                Deterministic intelligence dossiers synthesized strictly from recorded Vault, Notice, BOM, ECO, and Evidence records with exact source IDs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              onClick={() => setGeneratedAtOverride(new Date().toISOString())}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh Snapshot
            </button>
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated hover:border-cyan-400/40 text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap"
            >
              {copiedMd ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copiedMd ? 'Copied Markdown' : 'Copy Markdown'}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(`${report.reportId}.md`, markdownOutput, 'text/markdown;charset=utf-8')
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated hover:border-cyan-400/40 text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export .md
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(`${report.reportId}.csv`, csvOutput, 'text/csv;charset=utf-8')
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated hover:border-cyan-400/40 text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              Export .csv
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `${report.reportId}.json`,
                  JSON.stringify(report, null, 2),
                  'application/json;charset=utf-8',
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated hover:border-cyan-400/40 text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export .json
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated hover:border-cyan-400/40 text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Print / PDF
            </button>
          </div>
        </div>

        {/* Deep-link alias context notice when routed from supply chain or safety shortcuts */}
        {initialReportType &&
          initialReportType !== reportType && (
            <div className="p-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 text-xs text-[var(--tn-text-secondary)]">
              Deep-linked from <span className="font-mono text-[var(--tn-text-primary)]">{initialReportType}</span> — displaying grounded{' '}
              <span className="font-semibold text-[var(--tn-text-primary)]">
                {REPORT_TYPES.find((r) => r.id === reportType)?.label}
              </span>{' '}
              metrics including single-source BOM &amp; supplier exposure.
            </div>
          )}

        {/* Investigation Tray Dossier Scoping Bar */}
        <div className="p-3.5 rounded-xl tn-panel-elevated border border-[var(--tn-border)] flex flex-col gap-2.5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <BookmarkCheck className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[var(--tn-text-primary)]">
                Investigation Tray Scope
              </span>
              <span className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums">
                ({trayItems.length} pinned)
              </span>
            </div>
            {trayItems.length > 0 ? (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--tn-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={scopeToTray}
                  onChange={(e) => setScopeToTray(e.target.checked)}
                  className="rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                />
                <span>Scope report &amp; citations to pinned entities</span>
              </label>
            ) : (
              <span className="text-[11px] text-[var(--tn-text-muted)]">
                Pin products, recalls, or suppliers from any module to scope exported dossiers.
              </span>
            )}
          </div>

          {trayItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {trayItems.map((item) => (
                <div
                  key={item.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 text-[11px] text-[var(--tn-text-primary)]"
                >
                  <span className="font-mono uppercase text-[10px] text-cyan-600 dark:text-cyan-300">
                    {item.kind}
                  </span>
                  <span className="font-medium truncate max-w-[180px]">{item.label}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.label} from pinned tray`}
                    onClick={() => unpinItem(item.id)}
                    className="p-0.5 text-[var(--tn-text-muted)] hover:text-red-500 transition-colors"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Report Type Selector */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5 print:hidden">
          {REPORT_TYPES.map((rt) => {
            const active = reportType === rt.id;
            return (
              <button
                key={rt.id}
                type="button"
                onClick={() => handleSelectReportType(rt.id)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  active
                    ? 'border-cyan-500/60 bg-cyan-500/10 text-[var(--tn-text-primary)]'
                    : 'border-[var(--tn-border)] tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <p className="text-xs font-semibold">{rt.label}</p>
                <p className="text-[11px] text-[var(--tn-text-muted)] mt-1 leading-snug">
                  {rt.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Conditional Target Selector */}
        {reportType === 'product_provenance' && products.length > 0 && (
          <div className="p-3.5 rounded-xl tn-panel-elevated flex flex-wrap items-center gap-3">
            <label
              htmlFor="report-provenance-product"
              className="text-xs font-medium text-[var(--tn-text-secondary)]"
            >
              Target Vault Product:
            </label>
            <select
              id="report-provenance-product"
              value={effectiveSelectedProductId}
              onChange={(e) => handleSelectProduct(e.target.value)}
              className="tn-input px-3 py-1.5 text-xs max-w-sm"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.brand} · {p.name} ({p.modelNumber || 'No Model'})
                </option>
              ))}
            </select>
          </div>
        )}

        {reportType === 'product_comparison' && products.length > 0 && (
          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-2">
            <p className="text-xs font-medium text-[var(--tn-text-secondary)]">
              Select 2–4 Products to Compare Side-by-Side:
            </p>
            <div className="flex flex-wrap gap-2">
              {products.map((p) => {
                const checked = effectiveComparisonIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                      checked
                        ? 'border-cyan-500/50 bg-cyan-500/10 text-[var(--tn-text-primary)]'
                        : 'border-[var(--tn-border)] text-[var(--tn-text-muted)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleComparisonProduct(p.id)}
                      className="rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      {p.brand} {p.name}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Rendered Structured Dossier */}
        <article className="tn-panel-elevated rounded-xl p-5 space-y-5 border border-[var(--tn-border)]">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--tn-border)] pb-3">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-cyan-500">
                {report.reportId}
              </p>
              <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mt-0.5">
                {report.title}
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[var(--tn-text-muted)]">
              Generated {new Date(report.generatedAt).toLocaleString()}
            </span>
          </div>

          <p className="text-sm text-[var(--tn-text-primary)] leading-relaxed">
            {report.executiveSummary}
          </p>

          <div className="grid lg:grid-cols-2 gap-5">
            {/* Verified Facts */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-mono uppercase tracking-wider text-[var(--tn-text-muted)]">
                Verified Facts ({report.verifiedFacts.length})
              </h4>
              {report.verifiedFacts.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-muted)]">No records in scope.</p>
              ) : (
                <div className="space-y-2">
                  {report.verifiedFacts.map((fact, idx) => (
                    <div
                      key={`${fact.label}-${idx}`}
                      className="p-2.5 rounded-lg border border-[var(--tn-border)] bg-white/50 dark:bg-slate-950/40 flex flex-col gap-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--tn-text-primary)]">
                          {fact.label}
                        </span>
                        <span className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400 truncate max-w-[200px]">
                          {fact.sourceRef}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--tn-text-secondary)]">{fact.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Missing Data Gaps & Next Steps */}
            <div className="space-y-4">
              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase tracking-wider text-amber-500">
                  Disclosed Data Gaps ({report.missingDataGaps.length})
                </h4>
                <ul className="space-y-1.5 text-xs text-[var(--tn-text-secondary)]">
                  {report.missingDataGaps.length === 0 ? (
                    <li className="p-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/5 text-emerald-600 dark:text-emerald-300">
                      No identifier or coverage gaps detected in this scope.
                    </li>
                  ) : (
                    report.missingDataGaps.map((gap, i) => (
                      <li
                        key={i}
                        className="p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 text-[var(--tn-text-primary)]"
                      >
                        {gap}
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase tracking-wider text-[var(--tn-text-muted)]">
                  Advisory Next Steps
                </h4>
                <ul className="space-y-1.5 text-xs text-[var(--tn-text-secondary)] list-disc list-inside">
                  {report.recommendedNextSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-lg border border-cyan-500/20 bg-cyan-500/5 text-[11px] text-[var(--tn-text-secondary)]">
            <strong className="text-[var(--tn-text-primary)]">Provenance Guarantee:</strong>{' '}
            {report.honestGuarantee}
          </div>
        </article>
      </section>

      {/* Hypothetical What-If Scenario & Stress-Test Lab */}
      <section className="tn-panel p-6 space-y-5 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--tn-border)] pb-4">
          <div className="flex items-start gap-2.5">
            <FlaskConical className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                  Hypothetical Scenario Lab
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300">
                  Hypothetical What-If Simulation
                </span>
              </div>
              <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                Stress-test hypothetical supplier disruptions, identifier backfill campaigns, and batch recall expansions against live Vault &amp; BOM baselines.
              </p>
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{scenarioResult.disclaimer}</span>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl tn-panel-elevated space-y-2">
            <label
              htmlFor="scenario-supplier-input"
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--tn-text-primary)]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              Simulated Supplier Disruption
            </label>
            <input
              id="scenario-supplier-input"
              type="text"
              value={targetSupplierName}
              onChange={(e) => setTargetSupplierName(e.target.value)}
              placeholder="e.g. Shenzhen CellTech (optional)"
              className="tn-input px-3 py-1.5 text-xs w-full"
            />
            {uniqueBomSuppliers.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {uniqueBomSuppliers.map((sup) => (
                  <button
                    key={sup}
                    type="button"
                    onClick={() => setTargetSupplierName(sup)}
                    className="px-2 py-0.5 text-[10px] rounded border border-[var(--tn-border)] text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
                  >
                    {sup}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl tn-panel-elevated space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="scenario-recall-expansion"
                className="text-xs font-medium text-[var(--tn-text-primary)]"
              >
                Recall Batch Expansion
              </label>
              <span className="text-xs font-mono font-semibold text-amber-500">
                +{recallBatchExpansionPct}%
              </span>
            </div>
            <input
              id="scenario-recall-expansion"
              type="range"
              min={0}
              max={100}
              step={5}
              value={recallBatchExpansionPct}
              onChange={(e) => setRecallBatchExpansionPct(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
            <p className="text-[11px] text-[var(--tn-text-muted)]">
              Models additional unaffected products requiring batch check if a manufacturer expands recall lot ranges.
            </p>
          </div>

          <div className="p-4 rounded-xl tn-panel-elevated space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="scenario-identifier-backfill"
                className="text-xs font-medium text-[var(--tn-text-primary)]"
              >
                Identifier Backfill Campaign
              </label>
              <span className="text-xs font-mono font-semibold text-emerald-500">
                {identifierBackfillPct}%
              </span>
            </div>
            <input
              id="scenario-identifier-backfill"
              type="range"
              min={0}
              max={100}
              step={5}
              value={identifierBackfillPct}
              onChange={(e) => setIdentifierBackfillPct(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <p className="text-[11px] text-[var(--tn-text-muted)]">
              Simulates scanning missing serial and lot codes across registered Vault units.
            </p>
          </div>
        </div>

        {/* Baseline vs Projected Metrics */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl tn-panel-elevated border border-[var(--tn-border)]">
            <p className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)]">
              BOM Nodes At Risk
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono text-[var(--tn-text-secondary)]">
                {scenarioResult.baselineAffectedBomCount}
              </span>
              <span className="text-xs text-[var(--tn-text-muted)]">→</span>
              <span className="text-2xl font-bold font-mono text-amber-500">
                {scenarioResult.projectedDisruptedBomCount}
              </span>
            </div>
            <p className="text-[11px] text-[var(--tn-text-muted)] mt-1">
              Baseline single-source/EOL vs simulated supplier shock
            </p>
          </div>

          <div className="p-4 rounded-xl tn-panel-elevated border border-[var(--tn-border)]">
            <p className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)]">
              Ambiguous Vault Items
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono text-[var(--tn-text-secondary)]">
                {scenarioResult.baselineAmbiguousProducts}
              </span>
              <span className="text-xs text-[var(--tn-text-muted)]">→</span>
              <span className="text-2xl font-bold font-mono text-emerald-500">
                {scenarioResult.projectedAmbiguousProductsAfterBackfill}
              </span>
            </div>
            <p className="text-[11px] text-[var(--tn-text-muted)] mt-1">
              Units missing serial or batch codes after backfill
            </p>
          </div>

          <div className="p-4 rounded-xl tn-panel-elevated border border-[var(--tn-border)]">
            <p className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)]">
              Candidate Recall Scope
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono text-[var(--tn-text-secondary)]">
                {scenarioResult.baselineRecallExposedCount}
              </span>
              <span className="text-xs text-[var(--tn-text-muted)]">→</span>
              <span className="text-2xl font-bold font-mono text-rose-500">
                {scenarioResult.projectedRecallExposedCount}
              </span>
            </div>
            <p className="text-[11px] text-[var(--tn-text-muted)] mt-1">
              Baseline exposed vs hypothetical expanded lot window
            </p>
          </div>
        </div>

        <ul className="space-y-1.5 text-xs text-[var(--tn-text-secondary)]">
          {scenarioResult.impactNotes.map((note, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="text-amber-500 font-mono" aria-hidden="true">
                ·
              </span>
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
