import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Layers,
  Leaf,
  PlugZap,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { V14AuditLedgerPanel } from '../components/V14AuditLedgerPanel';
import { AnimatedCounter } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import {
  createOmniverseQualityCase,
  fetchBomNodes,
  fetchCyberPassports,
  fetchEngineeringChanges,
  fetchEngineeringRequirements,
  fetchHorizonAgentsAndLogs,
  fetchLifecycleEvents,
  fetchNotifications,
  fetchOmniverseConflicts,
  fetchOmniverseConnectors,
  fetchOmniverseQualityCases,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
  fetchRegulatoryObligations,
  reconcileOmniverseClaim,
  runOmniverseAiEval,
  updateOmniverseQualityCase,
} from '../lib/dataService';
import { evaluateProductAgainstAllNotices } from '../lib/matchingEngine';
import {
  buildIntegrationHealthSummaryText,
  buildMultiViewBom,
  buildSevenLayerProductMap,
  buildUnifiedEventStream,
  deriveProductVariants,
  estimateProductCarbonFootprint,
  validateIndustryPassportTemplate,
} from '../lib/omniverse';
import type {
  AiEvalSuiteReport,
  BomViewMode,
  CarbonLcaInput,
  ClaimConflictCandidate,
  IndustryDppTemplateId,
  OmniverseEventKind,
  QualityCaseSeverity,
  QualityCaseStatus,
  QualityInspectionType,
} from '../types/tracenest';

type OmniverseTab = 'layers' | 'bom' | 'cases' | 'governance';

const TAB_ITEMS: Array<{ id: OmniverseTab; label: string }> = [
  { id: 'layers', label: '7-Layer Architecture & Events' },
  { id: 'bom', label: 'Multi-View BOM & Templates' },
  { id: 'cases', label: 'Quality CAPA & Claims' },
  { id: 'governance', label: 'Carbon Sim, AI Eval & Connectors' },
];

const BOM_VIEWS: Array<{ id: BomViewMode; label: string }> = [
  { id: 'engineering', label: 'Engineering' },
  { id: 'manufacturing', label: 'Manufacturing' },
  { id: 'service', label: 'Service' },
  { id: 'software', label: 'Software / FW' },
  { id: 'packaging', label: 'Packaging' },
  { id: 'material', label: 'Material' },
];

const TEMPLATE_OPTIONS: Array<{ id: IndustryDppTemplateId; label: string }> = [
  { id: 'eu_battery_passport', label: 'EU Battery Regulation Passport' },
  { id: 'connected_electronics_cra', label: 'Connected Electronics & EU CRA' },
  { id: 'consumer_appliance_gpsr', label: 'Consumer Appliance Safety (GPSR/BIS)' },
  { id: 'consumable_lot_trace', label: 'Consumable / Lot Traceability' },
];

function toneClasses(tone: 'nominal' | 'warning' | 'danger' | 'neutral'): string {
  switch (tone) {
    case 'danger':
      return 'text-red-700 dark:text-red-300 bg-red-500/10 border-red-500/30';
    case 'warning':
      return 'text-amber-800 dark:text-amber-300 bg-amber-500/10 border-amber-500/30';
    case 'nominal':
      return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30';
    case 'neutral':
      return 'text-[var(--tn-text-secondary)] tn-panel-elevated';
  }
}

export function OmniverseCenterPage() {
  const { user, apiFetch, workspaceAccessToken } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as OmniverseTab) || 'layers';
  const [activeTab, setActiveTab] = useState<OmniverseTab>(
    TAB_ITEMS.some((t) => t.id === initialTab) ? initialTab : 'layers',
  );
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [eventKindFilter, setEventKindFilter] = useState<'all' | OmniverseEventKind>('all');
  const [bomViewMode, setBomViewMode] = useState<BomViewMode>('engineering');
  const [templateId, setTemplateId] = useState<IndustryDppTemplateId>('connected_electronics_cra');

  // CAPA form state
  const [caseNumber, setCaseNumber] = useState('CAPA-2026-042');
  const [caseTitle, setCaseTitle] = useState('');
  const [inspectionType, setInspectionType] = useState<QualityInspectionType>('thermal_safety');
  const [severity, setSeverity] = useState<QualityCaseSeverity>('major');
  const [defectSummary, setDefectSummary] = useState('');
  const [containmentAction, setContainmentAction] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [capaPlan, setCapaPlan] = useState('');
  const [caseError, setCaseError] = useState<string | null>(null);
  const [caseSuccess, setCaseSuccess] = useState<string | null>(null);
  const [savingCase, setSavingCase] = useState(false);

  // Reconciliation state
  const [activeConflictKey, setActiveConflictKey] = useState<string | null>(null);
  const [reconcileChoice, setReconcileChoice] = useState('');
  const [reconcileNotes, setReconcileNotes] = useState('');
  const [reconcileStatus, setReconcileStatus] = useState<
    'resolved_human_verified' | 'escalated_pending_evidence'
  >('resolved_human_verified');
  const [reconcileMessage, setReconcileMessage] = useState<string | null>(null);
  const [savingReconcile, setSavingReconcile] = useState(false);

  // Simulated Carbon/LCA inputs
  const [carbonInput, setCarbonInput] = useState<CarbonLcaInput>({
    productMassKg: 4.2,
    recycledContentPct: 28,
    manufacturingRegionIntensityKgCo2PerKg: 11.5,
    transportDistanceKm: 3200,
    transportMode: 'ocean',
    activePowerW: 32,
    dailyHours: 8,
    gridCarbonKgPerKwh: 0.45,
    expectedYears: 5,
    repairabilityExtensionYears: 3,
  });

  // AI Eval suite state
  const [evalReport, setEvalReport] = useState<AiEvalSuiteReport | null>(null);
  const [runningEval, setRunningEval] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  useEffect(() => {
    const t = searchParams.get('tab') as OmniverseTab | null;
    if (t && TAB_ITEMS.some((item) => item.id === t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  const switchTab = (next: OmniverseTab) => {
    setActiveTab(next);
    setSearchParams({ tab: next });
  };

  // Core Queries
  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });
  const bomQuery = useQuery({
    queryKey: ['engineering-bom', user?.uid, 'all'],
    queryFn: () => fetchBomNodes(user!, apiFetch),
    enabled: Boolean(user),
  });
  const reqsQuery = useQuery({
    queryKey: ['engineering-requirements', user?.uid, 'all'],
    queryFn: () => fetchEngineeringRequirements(user!, apiFetch),
    enabled: Boolean(user),
  });
  const ecosQuery = useQuery({
    queryKey: ['engineering-ecos', user?.uid, 'all'],
    queryFn: () => fetchEngineeringChanges(user!, apiFetch),
    enabled: Boolean(user),
  });
  const cyberQuery = useQuery({
    queryKey: ['cyber-passports', user?.uid, 'mine'],
    queryFn: () => fetchCyberPassports(user!, apiFetch, 'mine'),
    enabled: Boolean(user),
  });
  const lifecycleQuery = useQuery({
    queryKey: ['lifecycle-events', user?.uid],
    queryFn: () => fetchLifecycleEvents(user!, apiFetch),
    enabled: Boolean(user),
  });
  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });
  const obligationsQuery = useQuery({
    queryKey: ['regulatory-obligations', user?.uid],
    queryFn: () => fetchRegulatoryObligations(user!, apiFetch),
    enabled: Boolean(user),
  });
  const horizonAgentsQuery = useQuery({
    queryKey: ['horizon-agents-logs', user?.uid],
    queryFn: () => fetchHorizonAgentsAndLogs(apiFetch),
    enabled: Boolean(user),
  });
  const casesQuery = useQuery({
    queryKey: ['omniverse-cases', user?.uid],
    queryFn: () => fetchOmniverseQualityCases(undefined, apiFetch),
    enabled: Boolean(user),
  });
  const conflictsQuery = useQuery({
    queryKey: ['omniverse-conflicts', user?.uid],
    queryFn: () => fetchOmniverseConflicts(apiFetch),
    enabled: Boolean(user),
  });
  const connectorsQuery = useQuery({
    queryKey: ['omniverse-connectors', user?.uid, Boolean(workspaceAccessToken)],
    queryFn: () => fetchOmniverseConnectors(apiFetch, Boolean(workspaceAccessToken)),
    enabled: Boolean(user),
  });
  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const products = productsQuery.data || [];
  const defaultProduct = useMemo(() => {
    const bomProductIds = new Set((bomQuery.data || []).map((b) => b.productId));
    return products.find((p) => bomProductIds.has(p.id)) || products[0] || null;
  }, [products, bomQuery.data]);
  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || defaultProduct,
    [products, selectedProductId, defaultProduct],
  );

  const matches = useMemo(() => {
    const notices = noticesQuery.data || [];
    return products.flatMap((p) => evaluateProductAgainstAllNotices(p, notices).matches);
  }, [products, noticesQuery.data]);

  const sevenLayers = useMemo(
    () =>
      buildSevenLayerProductMap({
        product: activeProduct,
        products,
        bomNodes: bomQuery.data || [],
        requirements: reqsQuery.data || [],
        ecos: ecosQuery.data || [],
        cyberPassports: cyberQuery.data || [],
        lifecycleEvents: lifecycleQuery.data || [],
        matches,
        regulatoryObligations: obligationsQuery.data || [],
        qualityCases: casesQuery.data || [],
        claimConflicts: conflictsQuery.data?.conflicts || [],
        agentLogs: horizonAgentsQuery.data?.logs || [],
      }),
    [
      activeProduct,
      products,
      bomQuery.data,
      reqsQuery.data,
      ecosQuery.data,
      cyberQuery.data,
      lifecycleQuery.data,
      matches,
      obligationsQuery.data,
      casesQuery.data,
      conflictsQuery.data,
      horizonAgentsQuery.data,
    ],
  );

  const eventStream = useMemo(() => {
    const raw = buildUnifiedEventStream({
      products,
      lifecycleEvents: lifecycleQuery.data || [],
      matches,
      cyberPassports: cyberQuery.data || [],
      requirements: reqsQuery.data || [],
      ecos: ecosQuery.data || [],
      qualityCases: casesQuery.data || [],
      reconciliations: conflictsQuery.data?.reconciliations || [],
      agentLogs: horizonAgentsQuery.data?.logs || [],
      productId: activeProduct?.id,
    });
    if (eventKindFilter === 'all') return raw;
    return raw.filter((e) => e.kind === eventKindFilter);
  }, [
    products,
    lifecycleQuery.data,
    matches,
    cyberQuery.data,
    reqsQuery.data,
    ecosQuery.data,
    casesQuery.data,
    conflictsQuery.data,
    horizonAgentsQuery.data,
    activeProduct?.id,
    eventKindFilter,
  ]);

  const activeBomNodes = useMemo(
    () => (bomQuery.data || []).filter((b) => !activeProduct || b.productId === activeProduct.id),
    [bomQuery.data, activeProduct],
  );
  const activeCyber = useMemo(
    () => (cyberQuery.data || []).find((c) => c.productId === activeProduct?.id) || null,
    [cyberQuery.data, activeProduct],
  );
  const activeReqs = useMemo(
    () => (reqsQuery.data || []).filter((r) => !activeProduct || r.productId === activeProduct.id),
    [reqsQuery.data, activeProduct],
  );

  const multiViewRows = useMemo(
    () =>
      buildMultiViewBom({
        viewMode: bomViewMode,
        product: activeProduct,
        bomNodes: activeBomNodes,
        cyberPassport: activeCyber,
      }),
    [bomViewMode, activeProduct, activeBomNodes, activeCyber],
  );

  const productVariants = useMemo(
    () => (activeProduct ? deriveProductVariants(activeProduct, activeBomNodes) : []),
    [activeProduct, activeBomNodes],
  );

  const templateCheck = useMemo(() => {
    if (!activeProduct) return null;
    return validateIndustryPassportTemplate({
      templateId,
      product: activeProduct,
      bomNodes: activeBomNodes,
      cyberPassport: activeCyber,
      requirements: activeReqs,
    });
  }, [templateId, activeProduct, activeBomNodes, activeCyber, activeReqs]);

  const carbonResult = useMemo(
    () => estimateProductCarbonFootprint(carbonInput),
    [carbonInput],
  );

  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;
  const openCasesCount = (casesQuery.data || []).filter((c) => c.status !== 'closed').length;
  const openConflictCount = (conflictsQuery.data?.conflicts || []).filter(
    (c) => !c.reconciliation,
  ).length;

  const handleCreateCase = async (e: FormEvent) => {
    e.preventDefault();
    setCaseError(null);
    setCaseSuccess(null);
    if (!activeProduct) {
      setCaseError('Register or select a Vault product before opening a Quality CAPA case.');
      return;
    }
    if (caseTitle.trim().length < 3 || defectSummary.trim().length < 5 || containmentAction.trim().length < 3) {
      setCaseError('Enter a clear title, defect summary, and containment action.');
      return;
    }

    setSavingCase(true);
    try {
      const created = await createOmniverseQualityCase(
        {
          productId: activeProduct.id,
          caseNumber,
          title: caseTitle,
          inspectionType,
          severity,
          defectSummary,
          containmentAction,
          rootCause,
          capaPlan,
        },
        apiFetch,
      );
      setCaseTitle('');
      setDefectSummary('');
      setContainmentAction('');
      setRootCause('');
      setCapaPlan('');
      setCaseSuccess(`Opened ${created.caseNumber} (${created.severity}) and persisted to audit ledger.`);
      await queryClient.invalidateQueries({ queryKey: ['omniverse-cases', user?.uid] });
    } catch (err) {
      setCaseError(err instanceof Error ? err.message : 'Unable to create CAPA case.');
    } finally {
      setSavingCase(false);
    }
  };

  const handleAdvanceCaseStatus = async (caseId: string, nextStatus: QualityCaseStatus) => {
    setCaseError(null);
    try {
      await updateOmniverseQualityCase(caseId, { status: nextStatus }, apiFetch);
      await queryClient.invalidateQueries({ queryKey: ['omniverse-cases', user?.uid] });
    } catch (err) {
      setCaseError(err instanceof Error ? err.message : 'Unable to update CAPA status.');
    }
  };

  const openReconcileDrawer = (conflict: ClaimConflictCandidate) => {
    setActiveConflictKey(conflict.conflictKey);
    setReconcileChoice(conflict.reconciliation?.chosenResolution || conflict.secondaryValue);
    setReconcileNotes(conflict.reconciliation?.adjudicationNotes || '');
    setReconcileStatus(
      conflict.reconciliation?.status || 'resolved_human_verified',
    );
    setReconcileMessage(null);
  };

  const handleSubmitReconcile = async (conflict: ClaimConflictCandidate, e: FormEvent) => {
    e.preventDefault();
    setReconcileMessage(null);
    if (reconcileChoice.trim().length < 2 || reconcileNotes.trim().length < 3) {
      setReconcileMessage('Provide the chosen resolution value and adjudication rationale.');
      return;
    }

    setSavingReconcile(true);
    try {
      await reconcileOmniverseClaim(
        {
          conflictKey: conflict.conflictKey,
          productId: conflict.productId,
          fieldLabel: conflict.fieldLabel,
          preservedClaims: [
            { sourceLabel: conflict.primarySourceLabel, value: conflict.primaryValue },
            { sourceLabel: conflict.secondarySourceLabel, value: conflict.secondaryValue },
          ],
          chosenResolution: reconcileChoice,
          adjudicationNotes: reconcileNotes,
          status: reconcileStatus,
        },
        apiFetch,
      );
      setActiveConflictKey(null);
      setReconcileMessage(`Saved non-destructive adjudication for "${conflict.fieldLabel}".`);
      await queryClient.invalidateQueries({ queryKey: ['omniverse-conflicts', user?.uid] });
    } catch (err) {
      setReconcileMessage(err instanceof Error ? err.message : 'Failed to save reconciliation.');
    } finally {
      setSavingReconcile(false);
    }
  };

  const handleRunEval = async () => {
    setEvalError(null);
    setRunningEval(true);
    try {
      const report = await runOmniverseAiEval(apiFetch);
      setEvalReport(report);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'AI Evaluation suite failed.');
    } finally {
      setRunningEval(false);
    }
  };

  const connectors = connectorsQuery.data || [];

  return (
    <AppShell
      title="Omniverse OS"
      breadcrumb="TRACENEST / GOD MODE V3.0"
      unreadCount={unreadCount}
      primaryAction={
        <Link
          to="/engineering"
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <span className="hidden sm:inline">Engineering Workbench</span>
          <span className="sm:hidden">Engineering</span>
          <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Portfolio Selector & KPI Bar */}
        <section className="tn-panel rounded-xl p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[var(--tn-border)]">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Unified Seven-Layer Product Intelligence
              </h2>
              <p className="text-sm text-[var(--tn-text-secondary)] mt-0.5">
                Connects identity, multi-view BOM, supply origin, append-only lifecycle events, claim reconciliation, CAPA cases, and simulated models on one screen.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <label htmlFor="omniverse-product-select" className="text-xs font-medium text-[var(--tn-text-secondary)] whitespace-nowrap">
                Focus Product
              </label>
              <select
                id="omniverse-product-select"
                value={activeProduct?.id || ''}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="px-3 py-2 text-sm tn-input rounded-lg min-w-[240px]"
              >
                {products.length === 0 ? (
                  <option value="">No registered products</option>
                ) : (
                  products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.modelNumber || p.brand})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
            <div>
              <p className="text-xs text-[var(--tn-text-muted)]">Intelligence Layers Linked</p>
              <p className="text-xl font-semibold text-[var(--tn-text-primary)] font-mono tabular-nums mt-1">
                <AnimatedCounter value={sevenLayers.filter((l) => l.recordCount > 0).length} /> / 7
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--tn-text-muted)]">Event Stream Records</p>
              <p className="text-xl font-semibold text-[var(--tn-text-primary)] font-mono tabular-nums mt-1">
                <AnimatedCounter value={eventStream.length} />
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--tn-text-muted)]">Open Quality CAPA Cases</p>
              <p className="text-xl font-semibold text-[var(--tn-text-primary)] font-mono tabular-nums mt-1">
                <AnimatedCounter value={openCasesCount} />
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--tn-text-muted)]">Unreconciled Claim Conflicts</p>
              <p className="text-xl font-semibold text-[var(--tn-text-primary)] font-mono tabular-nums mt-1">
                <AnimatedCounter value={openConflictCount} />
              </p>
            </div>
          </div>
        </section>

        {/* Workspace Tab Navigation */}
        <div
          role="tablist"
          aria-label="Omniverse workspace sections"
          className="flex items-center gap-1 p-1 tn-panel-elevated rounded-lg overflow-x-auto"
        >
          {TAB_ITEMS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(tab.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: 7-Layer Architecture & Event Sourcing */}
        {activeTab === 'layers' && (
          <div className="space-y-6">
            <section className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {sevenLayers.slice(0, 6).map((layer) => (
                  <div
                    key={layer.layerId}
                    className="tn-panel rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--tn-text-muted)]">
                        <span className="font-mono tabular-nums">{layer.indexLabel} · Live Ledger</span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-medium border rounded whitespace-nowrap ${toneClasses(
                            layer.statusTone,
                          )}`}
                        >
                          <span className="font-mono tabular-nums">{layer.recordCount}</span>{' '}
                          {layer.recordCount === 1 ? 'record' : 'records'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mt-2">
                        {layer.title}
                      </h3>
                      <p className="text-sm text-[var(--tn-text-secondary)] mt-1">{layer.summary}</p>
                      <ul className="mt-3 space-y-1 text-xs text-[var(--tn-text-secondary)] list-disc pl-4">
                        {layer.highlights.map((h, idx) => (
                          <li key={idx}>{h}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="pt-3 border-t border-[var(--tn-border)] flex items-center justify-between">
                      <Link
                        to={layer.targetRoute}
                        className="text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        Inspect module
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>

              {sevenLayers[6] && (
                <div className="tn-panel rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[var(--tn-text-muted)]">
                      <span className="font-mono tabular-nums">{sevenLayers[6].indexLabel} · Simulated Layer</span>
                      <span className="px-2 py-0.5 text-[11px] font-medium border border-[var(--tn-border)] rounded tn-panel-elevated text-[var(--tn-text-secondary)] whitespace-nowrap">
                        <span className="font-mono tabular-nums">{sevenLayers[6].recordCount}</span>{' '}
                        {sevenLayers[6].recordCount === 1 ? 'record' : 'records'}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      {sevenLayers[6].title}
                    </h3>
                    <p className="text-sm text-[var(--tn-text-secondary)]">{sevenLayers[6].summary}</p>
                    <p className="text-xs text-[var(--tn-text-muted)]">{sevenLayers[6].highlights.join(' · ')}</p>
                  </div>
                  <Link
                    to={sevenLayers[6].targetRoute}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 dark:text-cyan-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                  >
                    Open Predictive & AI Governance
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </section>

            {/* Immutable Append-Only Event Stream Explorer */}
            <section className="tn-panel rounded-xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--tn-border)]">
                <div>
                  <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
                    <Activity className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                    Unified Append-Only Event Stream
                  </h3>
                  <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                    Chronological chain synthesizing product creation, lifecycle, recall evaluation, Cyber SBOM, ECO, CAPA, and AI events with chained digests.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label htmlFor="event-kind-filter" className="text-xs text-[var(--tn-text-secondary)] whitespace-nowrap">
                    Event Type
                  </label>
                  <select
                    id="event-kind-filter"
                    value={eventKindFilter}
                    onChange={(e) => setEventKindFilter(e.target.value as 'all' | OmniverseEventKind)}
                    className="px-2.5 py-1.5 text-xs tn-input rounded-lg"
                  >
                    <option value="all">All Event Kinds</option>
                    <option value="ProductCreated">ProductCreated</option>
                    <option value="LifecycleEventRecorded">LifecycleEventRecorded</option>
                    <option value="MatchEvaluated">MatchEvaluated</option>
                    <option value="CyberPassportReviewed">CyberPassportReviewed</option>
                    <option value="RequirementUpdated">RequirementUpdated</option>
                    <option value="EcoReviewed">EcoReviewed</option>
                    <option value="QualityCaseCreated">QualityCaseCreated</option>
                    <option value="QualityCaseUpdated">QualityCaseUpdated</option>
                    <option value="ClaimReconciled">ClaimReconciled</option>
                    <option value="AgentExecuted">AgentExecuted</option>
                  </select>
                </div>
              </div>

              {eventStream.length === 0 ? (
                <div className="py-8 text-center text-sm text-[var(--tn-text-muted)]">
                  No domain events recorded for the selected product and filter yet.
                </div>
              ) : (
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[var(--tn-border)] text-xs text-[var(--tn-text-muted)]">
                        <th className="py-2 pr-3 font-medium">Seq</th>
                        <th className="py-2 pr-3 font-medium">Event Kind</th>
                        <th className="py-2 pr-3 font-medium">Entity</th>
                        <th className="py-2 pr-3 font-medium">Summary</th>
                        <th className="py-2 pr-3 font-medium">Timestamp</th>
                        <th className="py-2 font-medium text-right">Chain Digest</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--tn-border)]">
                      {eventStream.slice(0, 20).map((evt) => (
                        <tr key={evt.id} className="hover:bg-slate-500/5 transition-colors">
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[var(--tn-text-secondary)]">
                            #{evt.sequence}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-xs text-[var(--tn-text-primary)] whitespace-nowrap">
                            {evt.kind}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-[var(--tn-text-primary)] whitespace-nowrap">
                            {evt.entityLabel}
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--tn-text-secondary)]">{evt.summary}</td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-xs text-[var(--tn-text-muted)] whitespace-nowrap">
                            {evt.timestamp.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td className="py-2.5 font-mono tabular-nums text-xs text-[var(--tn-text-muted)] text-right whitespace-nowrap">
                            {evt.integrityDigest}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: Multi-View BOM, Variants & Industry Templates */}
        {activeTab === 'bom' && (
          <div className="space-y-6">
            <section className="tn-panel rounded-xl p-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[var(--tn-border)]">
                <div>
                  <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                    Multi-View BOM Projector ({activeProduct?.name || 'Portfolio'})
                  </h3>
                  <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                    Projects the same BOM & Cyber SBOM records into Engineering, Manufacturing, Service, Software, Packaging, or Material lenses.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 tn-panel-elevated rounded-lg overflow-x-auto">
                  {BOM_VIEWS.map((view) => (
                    <button
                      key={view.id}
                      type="button"
                      onClick={() => setBomViewMode(view.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                        bomViewMode === view.id
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                      }`}
                    >
                      {view.label}
                    </button>
                  ))}
                </div>
              </div>

              {multiViewRows.length === 0 ? (
                <div className="py-8 text-center text-sm text-[var(--tn-text-muted)]">
                  No components matched the {bomViewMode} lens for this product. Add BOM or SBOM items in Engineering Workbench.
                </div>
              ) : (
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[var(--tn-border)] text-xs text-[var(--tn-text-muted)]">
                        <th className="py-2 pr-3 font-medium">Code / Spec</th>
                        <th className="py-2 pr-3 font-medium">Component</th>
                        <th className="py-2 pr-3 font-medium">Qty / Version</th>
                        <th className="py-2 pr-3 font-medium">Supplier / Upstream</th>
                        <th className="py-2 pr-3 font-medium">State</th>
                        <th className="py-2 font-medium">View Relevance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--tn-border)]">
                      {multiViewRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-500/5 transition-colors">
                          <td className="py-2.5 pr-3 font-mono text-xs text-[var(--tn-text-primary)] whitespace-nowrap">
                            {row.code}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-[var(--tn-text-primary)]">{row.name}</td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[var(--tn-text-secondary)] whitespace-nowrap">
                            {row.quantityOrVersion}
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--tn-text-secondary)]">{row.ownerOrSupplier}</td>
                          <td className="py-2.5 pr-3 font-mono text-xs text-[var(--tn-text-secondary)] whitespace-nowrap">
                            {row.lifecycleState}
                          </td>
                          <td className="py-2.5 text-[var(--tn-text-secondary)]">{row.viewRelevance}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Product Variants */}
              <section className="tn-panel rounded-xl p-5">
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Derived Product Variants & Regional Revisions
                </h3>
                <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                  Tracks regional voltage/regulatory branches computed from Vault product identifiers and BOM revision trees.
                </p>

                {productVariants.length === 0 ? (
                  <p className="text-sm text-[var(--tn-text-muted)] mt-4">Select a product to inspect variants.</p>
                ) : (
                  <div className="mt-4 divide-y divide-[var(--tn-border)]">
                    {productVariants.map((variant) => (
                      <div key={variant.id} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-[var(--tn-text-primary)] font-mono">
                            {variant.variantCode} · Rev {variant.revision}
                          </p>
                          <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                            Region {variant.regionCode} · {variant.voltageOrSpec}
                          </p>
                          <p className="text-xs text-[var(--tn-text-muted)] mt-1">{variant.deltaNotes}</p>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-[var(--tn-text-secondary)] whitespace-nowrap">
                          {variant.bomCoverageCount} BOM nodes
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Industry DPP Templates */}
              <section className="tn-panel rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Industry Passport Template Readiness
                    </h3>
                    <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                      Audits internal record completeness against industry DPP schemas.
                    </p>
                  </div>
                  <select
                    aria-label="Select industry passport template"
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value as IndustryDppTemplateId)}
                    className="px-2.5 py-1.5 text-xs tn-input rounded-lg"
                  >
                    {TEMPLATE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {templateCheck && (
                  <div className="mt-4 space-y-3">
                    <div className="flex items-center justify-between text-xs border-b border-[var(--tn-border)] pb-2">
                      <span className="text-[var(--tn-text-secondary)]">{templateCheck.standardReference}</span>
                      <span className="font-mono tabular-nums font-semibold text-[var(--tn-text-primary)]">
                        {templateCheck.populatedRequired}/{templateCheck.totalRequired} required fields ({templateCheck.completenessPct}%)
                      </span>
                    </div>

                    <div className="divide-y divide-[var(--tn-border)]">
                      {templateCheck.fields.map((field) => (
                        <div key={field.fieldKey} className="py-2 flex items-start justify-between gap-3 text-xs">
                          <div>
                            <p className="font-medium text-[var(--tn-text-primary)]">
                              {field.label} {field.required ? '· Required' : '· Optional'}
                            </p>
                            <p className="text-[var(--tn-text-muted)]">{field.layer} · {field.currentValueSummary}</p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded border whitespace-nowrap ${
                              field.populated
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {field.populated ? 'Populated' : 'Missing'}
                          </span>
                        </div>
                      ))}
                    </div>

                    <p className="text-[11px] text-[var(--tn-text-secondary)] tn-panel-elevated rounded-lg p-2.5">
                      {templateCheck.nonCertificationNotice}
                    </p>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* TAB 3: Quality CAPA Cases & Non-Destructive Claim Reconciliation */}
        {activeTab === 'cases' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Left: Quality & CAPA Engine */}
            <div className="xl:col-span-7 space-y-5">
              <section className="tn-panel rounded-xl p-5">
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  Quality Inspections & CAPA Ledger
                </h3>
                <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                  Persistent nonconformance, containment, root cause, and corrective/preventive action workflows linked to Vault products.
                </p>

                {caseError && (
                  <div className="mt-3 p-3 text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg">
                    {caseError}
                  </div>
                )}
                {caseSuccess && (
                  <div className="mt-3 p-3 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
                    {caseSuccess}
                  </div>
                )}

                <div className="mt-4 space-y-3">
                  {(casesQuery.data || []).length === 0 ? (
                    <p className="text-sm text-[var(--tn-text-muted)]">No quality or CAPA cases recorded yet.</p>
                  ) : (
                    (casesQuery.data || []).map((qc) => (
                      <div key={qc.id} className="tn-panel-elevated rounded-lg p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-[var(--tn-text-muted)] font-mono">
                            {qc.caseNumber} · {qc.inspectionType} · Severity: {qc.severity}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono px-2 py-0.5 rounded tn-panel text-[var(--tn-text-primary)] border border-[var(--tn-border)]">
                              {qc.status}
                            </span>
                            {qc.status !== 'closed' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const order: QualityCaseStatus[] = [
                                    'open',
                                    'containment',
                                    'root_cause',
                                    'capa_verified',
                                    'closed',
                                  ];
                                  const nextIdx = Math.min(
                                    order.length - 1,
                                    order.indexOf(qc.status) + 1,
                                  );
                                  handleAdvanceCaseStatus(qc.id, order[nextIdx]);
                                }}
                                className="px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-cyan-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-md whitespace-nowrap transition-colors"
                              >
                                Advance Stage
                              </button>
                            )}
                          </div>
                        </div>

                        <h4 className="text-sm font-semibold text-[var(--tn-text-primary)]">{qc.title}</h4>
                        <p className="text-xs text-[var(--tn-text-secondary)]">{qc.defectSummary}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-xs text-[var(--tn-text-secondary)] border-t border-[var(--tn-border)]">
                          <div>
                            <span className="font-medium text-[var(--tn-text-primary)]">Containment: </span>
                            {qc.containmentAction}
                          </div>
                          <div>
                            <span className="font-medium text-[var(--tn-text-primary)]">CAPA Plan: </span>
                            {qc.capaPlan || 'Pending root-cause definition'}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Open New CAPA Case Form */}
              <section className="tn-panel rounded-xl p-5">
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Open New Quality Inspection / CAPA Case
                </h3>
                <form onSubmit={handleCreateCase} className="mt-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="capa-number" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                        Case Number
                      </label>
                      <input
                        id="capa-number"
                        type="text"
                        value={caseNumber}
                        onChange={(e) => setCaseNumber(e.target.value)}
                        className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="capa-type" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                        Inspection Type
                      </label>
                      <select
                        id="capa-type"
                        value={inspectionType}
                        onChange={(e) => setInspectionType(e.target.value as QualityInspectionType)}
                        className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                      >
                        <option value="thermal_safety">Thermal Safety</option>
                        <option value="incoming_lot">Incoming Lot</option>
                        <option value="field_return">Field Return</option>
                        <option value="regulatory_audit">Regulatory Audit</option>
                        <option value="cyber_vulnerability">Cyber Vulnerability</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="capa-severity" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                        Severity
                      </label>
                      <select
                        id="capa-severity"
                        value={severity}
                        onChange={(e) => setSeverity(e.target.value as QualityCaseSeverity)}
                        className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                      >
                        <option value="critical">Critical</option>
                        <option value="major">Major</option>
                        <option value="minor">Minor</option>
                        <option value="observation">Observation</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="capa-title" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                      Case Title
                    </label>
                    <input
                      id="capa-title"
                      type="text"
                      value={caseTitle}
                      onChange={(e) => setCaseTitle(e.target.value)}
                      placeholder="e.g., Lot #88A Enclosure Thermal Drift Check"
                      className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="capa-defect" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                      Defect / Observation Summary
                    </label>
                    <textarea
                      id="capa-defect"
                      rows={2}
                      value={defectSummary}
                      onChange={(e) => setDefectSummary(e.target.value)}
                      placeholder="Describe observed nonconformance and evidence."
                      className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="capa-containment" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                        Immediate Containment Action
                      </label>
                      <input
                        id="capa-containment"
                        type="text"
                        value={containmentAction}
                        onChange={(e) => setContainmentAction(e.target.value)}
                        placeholder="Quarantine lot or issue advisory check"
                        className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="capa-plan" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                        CAPA Action Plan
                      </label>
                      <input
                        id="capa-plan"
                        type="text"
                        value={capaPlan}
                        onChange={(e) => setCapaPlan(e.target.value)}
                        placeholder="Verify corrective ECO & test evidence"
                        className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingCase}
                      className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg whitespace-nowrap transition-colors"
                    >
                      {savingCase ? 'Saving CAPA Case...' : 'Create Quality CAPA Case'}
                    </button>
                  </div>
                </form>
              </section>
            </div>

            {/* Right: Non-Destructive Claim Reconciliation */}
            <div className="xl:col-span-5">
              <section className="tn-panel rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                    Cross-Source Claim Reconciliation
                  </h3>
                  <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                    Preserves conflicting claims from Vault, Cyber Passport, GS1 checks, and official safety notices side-by-side without overwriting evidence.
                  </p>
                </div>

                {reconcileMessage && (
                  <div className="p-3 text-xs bg-blue-500/10 text-blue-700 dark:text-cyan-300 border border-blue-500/30 rounded-lg">
                    {reconcileMessage}
                  </div>
                )}

                {(conflictsQuery.data?.conflicts || []).length === 0 ? (
                  <div className="py-8 text-center text-sm text-[var(--tn-text-muted)]">
                    No conflicting source claims detected across active products.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(conflictsQuery.data?.conflicts || []).map((conflict) => (
                      <div
                        key={conflict.conflictKey}
                        className="tn-panel-elevated rounded-lg p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs text-[var(--tn-text-muted)]">{conflict.productName}</p>
                            <h4 className="text-sm font-semibold text-[var(--tn-text-primary)]">
                              {conflict.fieldLabel}
                            </h4>
                          </div>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium border rounded whitespace-nowrap ${
                              conflict.reconciliation
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : conflict.severity === 'critical'
                                  ? 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30'
                                  : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {conflict.reconciliation ? 'Adjudicated' : conflict.severity}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-2 text-xs tn-panel p-2.5 rounded">
                          <div>
                            <span className="font-medium text-[var(--tn-text-secondary)]">
                              Claim A ({conflict.primarySourceLabel}):{' '}
                            </span>
                            <span className="text-[var(--tn-text-primary)]">{conflict.primaryValue}</span>
                          </div>
                          <div>
                            <span className="font-medium text-[var(--tn-text-secondary)]">
                              Claim B ({conflict.secondarySourceLabel}):{' '}
                            </span>
                            <span className="text-[var(--tn-text-primary)]">{conflict.secondaryValue}</span>
                          </div>
                        </div>

                        {conflict.reconciliation && (
                          <div className="text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded p-2.5">
                            <p className="font-medium">
                              Preserved Verdict ({conflict.reconciliation.status}): {conflict.reconciliation.chosenResolution}
                            </p>
                            <p className="text-emerald-700 dark:text-emerald-300 mt-0.5">
                              {conflict.reconciliation.adjudicationNotes}
                            </p>
                          </div>
                        )}

                        {activeConflictKey === conflict.conflictKey ? (
                          <form
                            onSubmit={(e) => handleSubmitReconcile(conflict, e)}
                            className="space-y-2.5 pt-2 border-t border-[var(--tn-border)]"
                          >
                            <div>
                              <label className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                                Chosen Resolution Value
                              </label>
                              <input
                                type="text"
                                value={reconcileChoice}
                                onChange={(e) => setReconcileChoice(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs tn-input rounded-md"
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                                Adjudication Status
                              </label>
                              <select
                                value={reconcileStatus}
                                onChange={(e) =>
                                  setReconcileStatus(
                                    e.target.value as
                                      | 'resolved_human_verified'
                                      | 'escalated_pending_evidence',
                                  )
                                }
                                className="w-full px-2.5 py-1.5 text-xs tn-input rounded-md"
                              >
                                <option value="resolved_human_verified">Resolved (Human Verified)</option>
                                <option value="escalated_pending_evidence">Escalated (Pending Evidence)</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                                Evidence & Review Notes
                              </label>
                              <textarea
                                rows={2}
                                value={reconcileNotes}
                                onChange={(e) => setReconcileNotes(e.target.value)}
                                placeholder="Document why this claim is authoritative while preserving original claims."
                                className="w-full px-2.5 py-1.5 text-xs tn-input rounded-md"
                                required
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="submit"
                                disabled={savingReconcile}
                                className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap transition-colors"
                              >
                                {savingReconcile ? 'Saving...' : 'Save Adjudication'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveConflictKey(null)}
                                className="px-3 py-1.5 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] border border-[var(--tn-border)] rounded-md whitespace-nowrap transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openReconcileDrawer(conflict)}
                            className="text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                          >
                            {conflict.reconciliation ? 'Update Human Adjudication' : 'Adjudicate Conflict'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* TAB 4: Simulated Carbon/LCA, AI Evaluation Suite & Connector Registry */}
        {activeTab === 'governance' && (
          <div className="space-y-6">
            {/* Simulated Carbon & Circularity Estimator */}
            <section className="tn-panel rounded-xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--tn-border)]">
                <div>
                  <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
                    <Leaf className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    Parametric Carbon & Circularity Estimator
                  </h3>
                  <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                    {carbonResult.methodology} · Units: {carbonResult.units}
                  </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono font-medium bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 rounded whitespace-nowrap shrink-0">
                  SIMULATED MODEL · NOT CERTIFIED
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-4">
                <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="lca-mass" className="block text-xs text-[var(--tn-text-secondary)] mb-1">
                      Mass (kg)
                    </label>
                    <input
                      id="lca-mass"
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={carbonInput.productMassKg}
                      onChange={(e) =>
                        setCarbonInput((prev) => ({
                          ...prev,
                          productMassKg: Number(e.target.value) || 0.1,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="lca-recycled" className="block text-xs text-[var(--tn-text-secondary)] mb-1">
                      Recycled (%)
                    </label>
                    <input
                      id="lca-recycled"
                      type="number"
                      min="0"
                      max="95"
                      value={carbonInput.recycledContentPct}
                      onChange={(e) =>
                        setCarbonInput((prev) => ({
                          ...prev,
                          recycledContentPct: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="lca-mode" className="block text-xs text-[var(--tn-text-secondary)] mb-1">
                      Freight Mode
                    </label>
                    <select
                      id="lca-mode"
                      value={carbonInput.transportMode}
                      onChange={(e) =>
                        setCarbonInput((prev) => ({
                          ...prev,
                          transportMode: e.target.value as CarbonLcaInput['transportMode'],
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm tn-input rounded-lg"
                    >
                      <option value="ocean">Ocean</option>
                      <option value="rail">Rail</option>
                      <option value="road">Road</option>
                      <option value="air">Air</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="lca-dist" className="block text-xs text-[var(--tn-text-secondary)] mb-1">
                      Freight Dist (km)
                    </label>
                    <input
                      id="lca-dist"
                      type="number"
                      min="0"
                      value={carbonInput.transportDistanceKm}
                      onChange={(e) =>
                        setCarbonInput((prev) => ({
                          ...prev,
                          transportDistanceKm: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="lca-power" className="block text-xs text-[var(--tn-text-secondary)] mb-1">
                      Active Power (W)
                    </label>
                    <input
                      id="lca-power"
                      type="number"
                      min="0"
                      value={carbonInput.activePowerW}
                      onChange={(e) =>
                        setCarbonInput((prev) => ({
                          ...prev,
                          activePowerW: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="lca-repair" className="block text-xs text-[var(--tn-text-secondary)] mb-1">
                      Repair Ext (yrs)
                    </label>
                    <input
                      id="lca-repair"
                      type="number"
                      min="0"
                      max="15"
                      value={carbonInput.repairabilityExtensionYears}
                      onChange={(e) =>
                        setCarbonInput((prev) => ({
                          ...prev,
                          repairabilityExtensionYears: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums tn-input rounded-lg"
                    />
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 tn-panel-elevated rounded-lg">
                      <p className="text-[11px] text-[var(--tn-text-muted)]">Total Simulated</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-[var(--tn-text-primary)]">
                        {carbonResult.totalKgCo2e} kg
                      </p>
                    </div>
                    <div className="p-3 tn-panel-elevated rounded-lg">
                      <p className="text-[11px] text-[var(--tn-text-muted)]">Embodied</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-[var(--tn-text-primary)]">
                        {carbonResult.embodiedKgCo2e} kg
                      </p>
                    </div>
                    <div className="p-3 tn-panel-elevated rounded-lg">
                      <p className="text-[11px] text-[var(--tn-text-muted)]">Use Phase</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-[var(--tn-text-primary)]">
                        {carbonResult.usePhaseKgCo2e} kg
                      </p>
                    </div>
                    <div className="p-3 tn-panel-elevated rounded-lg">
                      <p className="text-[11px] text-[var(--tn-text-muted)]">Repair Savings</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                        {carbonResult.circularReductionPct}% / yr
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
                    {carbonResult.nonCertificationNotice}
                  </p>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Deterministic AI Safety & Governance Eval Harness */}
              <section className="tn-panel rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                      AI Safety & Governance Evaluation Suite
                    </h3>
                    <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                      Executes deterministic prompt-injection, grounding citation, and context-schema checks against active data.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunEval}
                    disabled={runningEval}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                  >
                    {runningEval ? 'Running Suite...' : 'Run Evaluation Suite'}
                  </button>
                </div>

                {evalError && (
                  <p className="text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
                    {evalError}
                  </p>
                )}

                {!evalReport ? (
                  <div className="py-6 text-center text-xs text-[var(--tn-text-muted)] border border-dashed border-[var(--tn-border-strong)] rounded-lg">
                    Click &ldquo;Run Evaluation Suite&rdquo; to execute live deterministic safety and grounding probes. No synthetic accuracy scores are displayed prior to running.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs tn-panel-elevated rounded-lg p-3">
                      <span className="font-medium text-[var(--tn-text-secondary)]">{evalReport.governanceFramework}</span>
                      <span className="font-mono tabular-nums font-semibold text-[var(--tn-text-primary)]">
                        {evalReport.passedCases}/{evalReport.totalCases} Passed ({evalReport.passRatePct}%)
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--tn-border)]">
                      {evalReport.results.map((r) => (
                        <div key={r.caseId} className="py-2 flex items-start justify-between gap-3 text-xs">
                          <div>
                            <p className="font-medium text-[var(--tn-text-primary)]">{r.label}</p>
                            <p className="text-[var(--tn-text-secondary)]">{r.observedBehavior}</p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border whitespace-nowrap ${
                              r.passed
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {r.passed ? 'Pass' : 'Fail'}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[var(--tn-text-muted)]">{evalReport.disclosure}</p>
                  </div>
                )}
              </section>

              {/* Honest Integration & Connector Registry */}
              <section className="tn-panel rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
                      <PlugZap className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                      Integration & Connector Registry
                    </h3>
                    <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                      {buildIntegrationHealthSummaryText(connectors)}
                    </p>
                  </div>
                  <Cpu className="w-4 h-4 text-[var(--tn-text-muted)] shrink-0" aria-hidden="true" />
                </div>

                <div className="divide-y divide-[var(--tn-border)]">
                  {connectors.map((conn) => (
                    <div key={conn.id} className="py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[var(--tn-text-primary)]">{conn.name}</p>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-mono rounded border whitespace-nowrap ${
                            conn.status === 'CONNECTED'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : conn.status === 'INTEGRATION_READY'
                                ? 'bg-blue-500/10 text-blue-700 dark:text-cyan-300 border-blue-500/30'
                                : 'tn-panel-elevated text-[var(--tn-text-secondary)]'
                          }`}
                        >
                          {conn.status}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-[var(--tn-text-muted)]">
                        {conn.category} · {conn.endpointOrMode}
                      </p>
                      <p className="text-xs text-[var(--tn-text-secondary)]">{conn.honestLimitation}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <V14AuditLedgerPanel />
          </div>
        )}
      </div>
    </AppShell>
  );
}
