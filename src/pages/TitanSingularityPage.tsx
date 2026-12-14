import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FlaskConical,
  Layers,
  Recycle,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { BatchGenealogyExplorer } from '../components/BatchGenealogyExplorer';
import { MaterialSankeyDiagram } from '../components/MaterialSankeyDiagram';
import { NexusOrchestratorPanel } from '../components/NexusOrchestratorPanel';
import { AnimatedCounter, EmptyCommandState, GeometricLoader } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import {
  completeTitanWorkInstruction,
  createTitanLabReport,
  createTitanMaterial,
  decideNexusProposal,
  fetchTitanWorkspace,
  orchestrateNexusBrain,
  reviewTitanMaterial,
} from '../lib/dataService';
import {
  auditCalibrationValidity,
  buildBatchGenealogyTree,
  buildBitemporalFactTimeline,
  buildEvidenceAssuranceCases,
  buildMaterialFlowSankeyData,
  buildQualityDefectPareto,
  buildRequirementVerificationMatrix,
  computeLifecycleTcoComparison,
  evaluateSparePartsCompatibility,
  getCanonicalSchemaRegistry,
  serializeProductJsonLd,
} from '../lib/titanSingularity';
import type { MaterialDeclaration, NexusProposalDomain } from '../types/tracenest';

type TitanTabId =
  | 'genealogy'
  | 'verification'
  | 'materials'
  | 'service'
  | 'assurance'
  | 'nexus';

const TABS: Array<{ id: TitanTabId; label: string; icon: typeof Layers }> = [
  { id: 'genealogy', label: 'Genealogy & Batches', icon: Layers },
  { id: 'verification', label: 'Requirements, Lab & Quality', icon: FlaskConical },
  { id: 'materials', label: 'Materials & Sankey Flow', icon: Recycle },
  { id: 'service', label: 'Service, Spares & TCO Twin', icon: Wrench },
  { id: 'assurance', label: 'Assurance, Trust & Schemas', icon: ShieldCheck },
  { id: 'nexus', label: 'NEXUS Brain & Approvals', icon: Sparkles },
];

export function TitanSingularityPage() {
  const { user, apiFetch } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab') as TitanTabId | null;
  const activeTab: TitanTabId = TABS.some((t) => t.id === tabParam) ? tabParam! : 'genealogy';
  const urlProductId = searchParams.get('productId') || '';

  const [selectedProductId, setSelectedProductId] = useState<string>(urlProductId);

  const workspaceQuery = useQuery({
    queryKey: ['titan-workspace', user?.uid],
    queryFn: () => fetchTitanWorkspace(undefined, apiFetch),
    enabled: Boolean(user),
  });

  const products = workspaceQuery.data?.products ?? [];

  useEffect(() => {
    if (products.length === 0) return;
    if (!selectedProductId || !products.some((p) => p.id === selectedProductId)) {
      const preferred =
        products.find((p) => p.id === 'prod_demo_purifier') ?? products[0];
      setSelectedProductId(preferred.id);
    }
  }, [products, selectedProductId]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? products[0] ?? null,
    [products, selectedProductId],
  );

  // Scoped derivations for active product
  const scopedBom = useMemo(
    () => (workspaceQuery.data?.bomNodes ?? []).filter((b) => !activeProduct || b.productId === activeProduct.id),
    [workspaceQuery.data?.bomNodes, activeProduct],
  );
  const scopedReqs = useMemo(
    () => (workspaceQuery.data?.requirements ?? []).filter((r) => !activeProduct || r.productId === activeProduct.id),
    [workspaceQuery.data?.requirements, activeProduct],
  );
  const scopedMats = useMemo(
    () => (workspaceQuery.data?.materials ?? []).filter((m) => !activeProduct || m.productId === activeProduct.id),
    [workspaceQuery.data?.materials, activeProduct],
  );
  const scopedLabs = useMemo(
    () => (workspaceQuery.data?.testLabReports ?? []).filter((l) => !activeProduct || l.productId === activeProduct.id),
    [workspaceQuery.data?.testLabReports, activeProduct],
  );
  const scopedBatches = useMemo(
    () => (workspaceQuery.data?.manufacturingBatches ?? []).filter((b) => !activeProduct || b.productId === activeProduct.id),
    [workspaceQuery.data?.manufacturingBatches, activeProduct],
  );
  const scopedSpares = useMemo(
    () => (workspaceQuery.data?.spareParts ?? []).filter((s) => !activeProduct || s.productId === activeProduct.id),
    [workspaceQuery.data?.spareParts, activeProduct],
  );
  const scopedInstructions = useMemo(
    () => (workspaceQuery.data?.workInstructions ?? []).filter((w) => !activeProduct || w.productId === activeProduct.id),
    [workspaceQuery.data?.workInstructions, activeProduct],
  );
  const scopedProposals = useMemo(
    () => (workspaceQuery.data?.nexusProposals ?? []).filter((p) => !activeProduct || p.productId === activeProduct.id),
    [workspaceQuery.data?.nexusProposals, activeProduct],
  );

  const genealogyGraph = useMemo(() => {
    if (!activeProduct || !workspaceQuery.data) return null;
    return buildBatchGenealogyTree({
      product: activeProduct,
      materials: workspaceQuery.data.materials,
      bomNodes: workspaceQuery.data.bomNodes,
      batches: workspaceQuery.data.manufacturingBatches,
      matches: workspaceQuery.data.matches,
      qualityCases: workspaceQuery.data.qualityCases,
    });
  }, [activeProduct, workspaceQuery.data]);

  const verificationMatrix = useMemo(() => {
    if (!workspaceQuery.data) return [];
    return buildRequirementVerificationMatrix({
      requirements: workspaceQuery.data.requirements,
      labReports: workspaceQuery.data.testLabReports,
      productId: activeProduct?.id,
    });
  }, [workspaceQuery.data, activeProduct]);

  const paretoBins = useMemo(() => {
    if (!workspaceQuery.data) return [];
    return buildQualityDefectPareto({
      qualityCases: workspaceQuery.data.qualityCases,
      labReports: workspaceQuery.data.testLabReports,
    });
  }, [workspaceQuery.data]);

  const sankeyData = useMemo(() => {
    if (!activeProduct || !workspaceQuery.data) return null;
    return buildMaterialFlowSankeyData({
      productId: activeProduct.id,
      materials: workspaceQuery.data.materials,
      bomNodes: workspaceQuery.data.bomNodes,
    });
  }, [activeProduct, workspaceQuery.data]);

  const sparePartsSplit = useMemo(() => {
    if (!workspaceQuery.data) return { oemApproved: [], unverifiedCandidates: [] };
    return evaluateSparePartsCompatibility(workspaceQuery.data.spareParts, activeProduct?.id);
  }, [workspaceQuery.data, activeProduct]);

  // Interactive TCO Twin state
  const [tcoHorizonYears, setTcoHorizonYears] = useState(5);
  const [tcoUnitPriceUsd, setTcoUnitPriceUsd] = useState(160);
  const [tcoAnnualMaintUsd, setTcoAnnualMaintUsd] = useState(28);
  const [tcoRepairLaborUsd, setTcoRepairLaborUsd] = useState(24);

  const tcoComparison = useMemo(() => {
    if (!activeProduct || !workspaceQuery.data) return null;
    const massKg = Math.max(
      0.4,
      Number(((sankeyData?.totalMassGrams || 2500) / 1000).toFixed(2)),
    );
    return computeLifecycleTcoComparison({
      product: activeProduct,
      spareParts: workspaceQuery.data.spareParts,
      unitPurchasePriceUsd: tcoUnitPriceUsd,
      annualMaintenanceUsd: tcoAnnualMaintUsd,
      repairServiceLaborUsd: tcoRepairLaborUsd,
      productMassKg: massKg,
      horizonYears: tcoHorizonYears,
    });
  }, [
    activeProduct,
    workspaceQuery.data,
    sankeyData?.totalMassGrams,
    tcoUnitPriceUsd,
    tcoAnnualMaintUsd,
    tcoRepairLaborUsd,
    tcoHorizonYears,
  ]);

  const assuranceCases = useMemo(() => {
    if (!activeProduct || !workspaceQuery.data) return [];
    return buildEvidenceAssuranceCases({
      product: activeProduct,
      cyberPassports: workspaceQuery.data.cyberPassports,
      labReports: workspaceQuery.data.testLabReports,
      materials: workspaceQuery.data.materials,
      requirements: workspaceQuery.data.requirements,
    });
  }, [activeProduct, workspaceQuery.data]);

  const bitemporalRows = useMemo(() => {
    if (!activeProduct || !workspaceQuery.data) return [];
    return buildBitemporalFactTimeline({
      product: activeProduct,
      materials: workspaceQuery.data.materials,
      batches: workspaceQuery.data.manufacturingBatches,
      labReports: workspaceQuery.data.testLabReports,
      qualityCases: workspaceQuery.data.qualityCases,
      lifecycleEvents: workspaceQuery.data.lifecycleEvents,
    });
  }, [activeProduct, workspaceQuery.data]);

  const canonicalSchemas = useMemo(() => {
    const ws = workspaceQuery.data;
    return getCanonicalSchemaRegistry({
      products: ws?.products.length ?? 0,
      bomNodes: ws?.bomNodes.length ?? 0,
      materials: ws?.materials.length ?? 0,
      labReports: ws?.testLabReports.length ?? 0,
      cyberPassports: ws?.cyberPassports.length ?? 0,
    });
  }, [workspaceQuery.data]);

  const jsonLdSnapshot = useMemo(() => {
    if (!activeProduct || !workspaceQuery.data) return '';
    return serializeProductJsonLd({
      product: activeProduct,
      bomNodes: workspaceQuery.data.bomNodes,
      materials: workspaceQuery.data.materials,
      cyberPassport: workspaceQuery.data.cyberPassports.find(
        (c) => c.productId === activeProduct.id,
      ),
    });
  }, [activeProduct, workspaceQuery.data]);

  // Forms state
  const [labCode, setLabCode] = useState('LAB-VER-2026-102');
  const [labProcedure, setLabProcedure] = useState('Dual-Sensor Linearity & Thermal Drift Check');
  const [labName, setLabName] = useState('Internal Verification Bench');
  const [labEquip, setLabEquip] = useState('CHAMBER-OPT-03');
  const [labCalExp, setLabCalExp] = useState('2027-09-30');
  const [labOutcome, setLabOutcome] = useState('Measured drift +/- 1.8 ug/m3 within specification.');
  const [labPassed, setLabPassed] = useState(true);
  const [labReqId, setLabReqId] = useState('');

  const [matCode, setMatCode] = useState('MAT-AL6061-FRAME');
  const [matName, setMatName] = useState('Anodized 6061-T6 Recycled Aluminum Intake Ring');
  const [matClass, setMatClass] = useState<MaterialDeclaration['materialClass']>('alloy');
  const [matGrams, setMatGrams] = useState('320');
  const [matRecycled, setMatRecycled] = useState('65');
  const [matRecyclable, setMatRecyclable] = useState('95');
  const [matOrigin, setMatOrigin] = useState('IN');
  const [matSupplier, setMatSupplier] = useState('Hindalco Extrusions');
  const [matLot, setMatLot] = useState('LOT-AL-2026-41');

  const [wiNoteMap, setWiNoteMap] = useState<Record<string, string>>({});

  const labMutation = useMutation({
    mutationFn: () =>
      createTitanLabReport(
        {
          productId: activeProduct!.id,
          reportCode: labCode,
          procedureName: labProcedure,
          labName,
          equipmentId: labEquip,
          calibrationExpiresAt: labCalExp,
          sampleBatch: activeProduct?.batchNumber || 'LOT-DEFAULT',
          measuredOutcome: labOutcome,
          passed: labPassed,
          linkedRequirementId: labReqId || undefined,
        },
        apiFetch,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['titan-workspace'] });
    },
  });

  const materialMutation = useMutation({
    mutationFn: () =>
      createTitanMaterial(
        {
          productId: activeProduct!.id,
          bomNodeId: scopedBom[0]?.id,
          materialCode: matCode,
          materialName: matName,
          materialClass: matClass,
          massGrams: Number(matGrams) || 100,
          recycledPct: Number(matRecycled) || 0,
          recyclablePct: Number(matRecyclable) || 0,
          originCountry: matOrigin,
          supplierName: matSupplier,
          supplierLotCode: matLot,
        },
        apiFetch,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['titan-workspace'] });
    },
  });

  const reviewMatMutation = useMutation({
    mutationFn: (vars: { id: string; status: 'human_reviewed' | 'flagged' }) =>
      reviewTitanMaterial(
        vars.id,
        vars.status,
        vars.status === 'human_reviewed'
          ? 'Human reviewer verified declaration details.'
          : 'Flagged for supplier substance documentation.',
        apiFetch,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['titan-workspace'] });
    },
  });

  const wiMutation = useMutation({
    mutationFn: (vars: { wiId: string; notes: string }) =>
      completeTitanWorkInstruction(vars.wiId, vars.notes, apiFetch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['titan-workspace'] });
    },
  });

  const handleOrchestrate = async (input: {
    query: string;
    productId: string;
    draftProposalDomain?: NexusProposalDomain;
    useAiSynthesis?: boolean;
  }) => {
    const res = await orchestrateNexusBrain(input, apiFetch);
    queryClient.invalidateQueries({ queryKey: ['titan-workspace'] });
    return res;
  };

  const handleDecideProposal = async (
    proposalId: string,
    decision: 'approved' | 'rejected',
    notes?: string,
  ) => {
    await decideNexusProposal(proposalId, decision, notes, apiFetch);
    queryClient.invalidateQueries({ queryKey: ['titan-workspace'] });
  };

  const handleTabChange = (tab: TitanTabId) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    if (selectedProductId) next.set('productId', selectedProductId);
    setSearchParams(next);
  };

  const handleDownloadJsonLd = () => {
    if (!jsonLdSnapshot || !activeProduct) return;
    const blob = new Blob([jsonLdSnapshot], { type: 'application/ld+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProduct.modelNumber || activeProduct.id}-dpp.jsonld`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isReviewer = user?.role === 'reviewer' || user?.role === 'admin';
  const untestedGapCount = verificationMatrix.filter(
    (r) => r.verificationState !== 'verified_with_active_lab_report',
  ).length;
  const pendingProposalCount = scopedProposals.filter(
    (p) => p.status === 'pending_approval',
  ).length;

  return (
    <AppShell
      title="Titan Singularity V4.0"
      breadcrumb="TRACENEST OS · Systems 81–120 & NEXUS Brain"
    >
      <div className="space-y-6">
        {/* Workspace Header Bar */}
        <div className="tn-panel rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--tn-text-primary)]">
              End-to-End Product Intelligence, Verification &amp; NEXUS Governance
            </h2>
            <p className="text-xs sm:text-sm text-[var(--tn-text-secondary)]">
              Separates verified lab records from unverified approvals, OEM spares from unverified substitutes, and AI proposals from human sign-off.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto shrink-0">
            <label htmlFor="titan-product-select" className="text-xs font-medium text-[var(--tn-text-secondary)] whitespace-nowrap">
              Focus Product:
            </label>
            <select
              id="titan-product-select"
              value={selectedProductId}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                const next = new URLSearchParams(searchParams);
                next.set('productId', e.target.value);
                setSearchParams(next);
              }}
              className="w-full sm:w-auto min-w-0 px-3 py-2 text-xs sm:text-sm font-medium tn-input rounded-lg sm:max-w-[260px]"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4-Card Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="tn-panel rounded-xl p-4">
            <p className="text-xs text-[var(--tn-text-muted)]">Verification &amp; Cal Gaps</p>
            <p className="text-2xl font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
              <AnimatedCounter value={untestedGapCount} />
            </p>
            <p className="text-xs text-[var(--tn-text-muted)] mt-1">
              Approved != Verified checks
            </p>
          </div>
          <div className="tn-panel rounded-xl p-4">
            <p className="text-xs text-[var(--tn-text-muted)]">Material Mass Tracked</p>
            <p className="text-2xl font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
              <AnimatedCounter value={sankeyData?.totalMassGrams ?? 0} suffix=" g" />
            </p>
            <p className="text-xs text-[var(--tn-text-muted)] mt-1 tabular-nums">
              {sankeyData?.recycledSharePct ?? 0}% recycled share
            </p>
          </div>
          <div className="tn-panel rounded-xl p-4">
            <p className="text-xs text-[var(--tn-text-muted)]">OEM vs Candidate Spares</p>
            <p className="text-2xl font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
              <AnimatedCounter value={sparePartsSplit.oemApproved.length} /> /{' '}
              <AnimatedCounter value={sparePartsSplit.unverifiedCandidates.length} />
            </p>
            <p className="text-xs text-[var(--tn-text-muted)] mt-1">
              OEM approved vs unverified
            </p>
          </div>
          <div className="tn-panel rounded-xl p-4">
            <p className="text-xs text-[var(--tn-text-muted)]">NEXUS Approvals Pending</p>
            <p className="text-2xl font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
              <AnimatedCounter value={pendingProposalCount} />
            </p>
            <p className="text-xs text-[var(--tn-text-muted)] mt-1">
              Human gate queue
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div
          role="tablist"
          aria-label="Titan Singularity workspaces"
          className="flex items-center gap-2 overflow-x-auto md:overflow-visible md:flex-wrap pb-2 border-b border-[var(--tn-border)]"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:border-[var(--tn-border-strong)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {workspaceQuery.isLoading ? (
          <div className="tn-panel rounded-xl p-6">
            <GeometricLoader variant="product" label="Loading Titan Singularity workspace..." />
          </div>
        ) : workspaceQuery.isError ? (
          <div className="border border-red-500/30 rounded-xl bg-red-500/10 p-6 text-sm text-red-700 dark:text-red-300">
            Failed to load Titan Singularity workspace data.
          </div>
        ) : !activeProduct ? (
          <EmptyCommandState
            icon={<Layers className="w-5 h-5" aria-hidden="true" />}
            title="No Focus Product Registered"
            description="Register a product in your Vault to inspect genealogy, lab reports, materials, and NEXUS governance."
          />
        ) : (
          <>
            {/* TAB 1: GENEALOGY & MANUFACTURING BATCHES */}
            {activeTab === 'genealogy' && genealogyGraph && (
              <div className="space-y-6">
                <div className="tn-panel rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        6-Tier Batch Genealogy &amp; Where-Used Explorer
                      </h3>
                      <p className="text-xs text-[var(--tn-text-muted)]">
                        Click any node across supplier lots, material specs, BOM items, manufacturing batches, or CAPA events to trace direct links.
                      </p>
                    </div>
                    <span className="text-xs font-mono text-[var(--tn-text-muted)] tabular-nums">
                      {genealogyGraph.nodes.length} nodes · {genealogyGraph.edges.length} edges
                    </span>
                  </div>
                  <BatchGenealogyExplorer graph={genealogyGraph} />
                </div>

                <div className="tn-panel rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    Manufacturing Batch &amp; Plant Genealogy Records
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                          <th className="py-2 pr-4 font-medium">Batch Code</th>
                          <th className="py-2 pr-4 font-medium">Facility &amp; Line</th>
                          <th className="py-2 pr-4 font-medium">Serial Range</th>
                          <th className="py-2 pr-4 font-medium">Supplier Lots</th>
                          <th className="py-2 pr-4 font-medium">Produced</th>
                          <th className="py-2 font-medium">Inspection</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--tn-border)]">
                        {scopedBatches.map((batch) => (
                          <tr key={batch.id} className="hover:bg-slate-500/5 transition-colors">
                            <td className="py-2.5 pr-4 font-mono font-semibold text-[var(--tn-text-primary)]">
                              {batch.batchCode}
                            </td>
                            <td className="py-2.5 pr-4 text-[var(--tn-text-secondary)]">
                              {batch.facilityName} · <span className="font-mono text-xs">{batch.productionLine}</span>
                            </td>
                            <td className="py-2.5 pr-4 font-mono text-[var(--tn-text-secondary)] tabular-nums">
                              {batch.serialRange}
                            </td>
                            <td className="py-2.5 pr-4 font-mono text-xs text-[var(--tn-text-muted)]">
                              {batch.supplierLotRefs.join(', ')}
                            </td>
                            <td className="py-2.5 pr-4 text-[var(--tn-text-secondary)] tabular-nums">
                              {batch.producedDate}
                            </td>
                            <td className="py-2.5">
                              <span
                                className={`font-mono text-xs font-semibold ${
                                  batch.inspectionStatus === 'quarantined'
                                    ? 'text-red-600 dark:text-red-400'
                                    : batch.inspectionStatus === 'under_audit'
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {batch.inspectionStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: REQUIREMENTS, LAB REPORTS & QUALITY PARETO */}
            {activeTab === 'verification' && (
              <div className="space-y-6">
                <div className="tn-panel rounded-xl p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Requirement Verification Matrix (Approved != Verified)
                    </h3>
                    <p className="text-xs text-[var(--tn-text-muted)]">
                      Design approval alone never counts as lab verification. Reports with expired equipment calibration are flagged separately.
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                          <th className="py-2 pr-4 font-medium">Req Code</th>
                          <th className="py-2 pr-4 font-medium">Requirement</th>
                          <th className="py-2 pr-4 font-medium">Design Status</th>
                          <th className="py-2 pr-4 font-medium">Verification State</th>
                          <th className="py-2 pr-4 font-medium">Latest Lab Report</th>
                          <th className="py-2 font-medium">Honest Gap Disclosure</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--tn-border)]">
                        {verificationMatrix.map((row) => (
                          <tr key={row.requirementId} className="hover:bg-slate-500/5 transition-colors">
                            <td className="py-2.5 pr-4 font-mono font-semibold text-[var(--tn-text-primary)]">
                              {row.reqCode}
                            </td>
                            <td className="py-2.5 pr-4 text-[var(--tn-text-primary)]">{row.title}</td>
                            <td className="py-2.5 pr-4 font-mono text-xs text-[var(--tn-text-secondary)]">
                              {row.approvalStatus}
                            </td>
                            <td className="py-2.5 pr-4">
                              <span
                                className={`font-mono text-xs font-semibold ${
                                  row.verificationState === 'verified_with_active_lab_report'
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : row.verificationState === 'lab_failed_gap'
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {row.verificationState}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4 font-mono text-xs text-[var(--tn-text-secondary)]">
                              {row.latestReportCode || 'None'}
                            </td>
                            <td className="py-2.5 text-xs text-[var(--tn-text-secondary)]">{row.honestGapNote}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Quality Defect Pareto */}
                  <div className="tn-panel rounded-xl p-5 space-y-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        Quality Defect &amp; Lab Failure Pareto
                      </h3>
                      <p className="text-xs text-[var(--tn-text-muted)]">
                        Aggregated across CAPA inspection types and failed lab verification reports.
                      </p>
                    </div>
                    {paretoBins.length === 0 ? (
                      <p className="text-sm text-[var(--tn-text-muted)] py-8">No CAPA or lab defects recorded.</p>
                    ) : (
                      <div className="h-[240px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={paretoBins} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--tn-border)" />
                            <XAxis dataKey="category" tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }} />
                            <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }} />
                            <YAxis
                              yAxisId="right"
                              orientation="right"
                              domain={[0, 100]}
                              tickFormatter={(v) => `${v}%`}
                              tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: 'var(--tn-surface)',
                                borderColor: 'var(--tn-border-strong)',
                                borderRadius: '8px',
                                color: 'var(--tn-text-primary)',
                                fontSize: '12px',
                              }}
                            />
                            <Bar yAxisId="left" dataKey="count" name="Cases" fill="#2563eb" radius={[4, 4, 0, 0]} />
                            <Line
                              yAxisId="right"
                              type="monotone"
                              dataKey="cumulativePct"
                              name="Cumulative %"
                              stroke="#f59e0b"
                              strokeWidth={2}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  {/* Record Test Lab Report */}
                  <div className="tn-panel rounded-xl p-5 space-y-3">
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Record Test Lab &amp; Calibration Report
                    </h3>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        labMutation.mutate();
                      }}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
                    >
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Report Code</label>
                        <input
                          required
                          value={labCode}
                          onChange={(e) => setLabCode(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Equipment ID</label>
                        <input
                          required
                          value={labEquip}
                          onChange={(e) => setLabEquip(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Procedure Name</label>
                        <input
                          required
                          value={labProcedure}
                          onChange={(e) => setLabProcedure(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Lab / Bench Name</label>
                        <input
                          required
                          value={labName}
                          onChange={(e) => setLabName(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Calibration Expires</label>
                        <input
                          type="date"
                          required
                          value={labCalExp}
                          onChange={(e) => setLabCalExp(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Linked Requirement</label>
                        <select
                          value={labReqId}
                          onChange={(e) => setLabReqId(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        >
                          <option value="">Optional Requirement Link</option>
                          {scopedReqs.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.reqCode} — {r.title.slice(0, 32)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="inline-flex items-center gap-2 font-medium text-[var(--tn-text-secondary)]">
                          <input
                            type="checkbox"
                            checked={labPassed}
                            onChange={(e) => setLabPassed(e.target.checked)}
                          />
                          Test Passed Criteria
                        </label>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Measured Outcome</label>
                        <input
                          required
                          value={labOutcome}
                          onChange={(e) => setLabOutcome(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-center justify-between gap-3">
                        <span className="text-[var(--tn-text-muted)]">
                          Saved as user-entered evidence (not accredited certification).
                        </span>
                        <button
                          type="submit"
                          disabled={labMutation.isPending}
                          className="px-4 py-2 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
                        >
                          {labMutation.isPending ? 'Saving…' : 'Save Lab Report'}
                        </button>
                      </div>
                    </form>

                    {/* Existing Lab Reports Calibration Check */}
                    <div className="pt-3 border-t border-[var(--tn-border)] space-y-2">
                      {scopedLabs.map((rep) => {
                        const cal = auditCalibrationValidity(rep);
                        return (
                          <div
                            key={rep.id}
                            className="p-2.5 rounded-lg tn-panel-elevated text-xs flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-mono font-semibold text-[var(--tn-text-primary)]">{rep.reportCode}</span>
                              {' · '}
                              <span className="text-[var(--tn-text-secondary)]">{rep.procedureName}</span>
                            </div>
                            <span className={cal.valid ? 'text-emerald-700 dark:text-emerald-300 font-mono' : 'text-red-600 dark:text-red-400 font-mono'}>
                              {cal.valid ? `Cal OK (${rep.calibrationExpiresAt})` : `Cal EXPIRED (${rep.calibrationExpiresAt})`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: MATERIALS, RESTRICTED SUBSTANCES & SANKEY */}
            {activeTab === 'materials' && (
              <div className="space-y-6">
                {sankeyData && (
                  <div className="tn-panel rounded-xl p-5 space-y-3">
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Material Flow &amp; Circularity Sankey (Mass-Conserved)
                    </h3>
                    <MaterialSankeyDiagram data={sankeyData} />
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 tn-panel rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        Material &amp; Restricted Substance Dossier
                      </h3>
                      <span className="text-xs text-[var(--tn-text-muted)]">
                        {isReviewer ? 'Reviewer controls active' : 'Human review requires Reviewer/Admin role'}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {scopedMats.map((mat) => (
                        <div key={mat.id} className="p-3.5 rounded-lg tn-panel-elevated space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-mono text-xs font-semibold text-[var(--tn-text-primary)]">{mat.materialCode}</span>
                              {' · '}
                              <span className="text-sm font-medium text-[var(--tn-text-primary)]">{mat.materialName}</span>
                            </div>
                            <span
                              className={`font-mono text-xs font-semibold ${
                                mat.reviewStatus === 'human_reviewed'
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : mat.reviewStatus === 'flagged'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {mat.reviewStatus}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-4 text-xs text-[var(--tn-text-secondary)] tabular-nums">
                            <span>Mass: <strong className="text-[var(--tn-text-primary)]">{mat.massGrams} g</strong></span>
                            <span>Recycled: <strong className="text-[var(--tn-text-primary)]">{mat.recycledPct}%</strong></span>
                            <span>Recyclable: <strong className="text-[var(--tn-text-primary)]">{mat.recyclablePct}%</strong></span>
                            <span>Supplier: <strong className="text-[var(--tn-text-primary)]">{mat.supplierName}</strong> ({mat.supplierLotCode})</span>
                          </div>
                          {mat.restrictedSubstances.length > 0 && (
                            <div className="text-xs text-[var(--tn-text-secondary)] tn-panel rounded p-2 space-y-1">
                              {mat.restrictedSubstances.map((sub, i) => (
                                <div key={i} className="flex items-center justify-between gap-2">
                                  <span>
                                    {sub.substanceName} (CAS {sub.casNumber} · {sub.regulation})
                                  </span>
                                  <span className="font-mono text-[var(--tn-text-primary)]">
                                    {sub.concentrationPct}% · {sub.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                          {isReviewer && mat.reviewStatus !== 'human_reviewed' && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => reviewMatMutation.mutate({ id: mat.id, status: 'human_reviewed' })}
                                className="px-3 py-1 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                              >
                                Approve Human Review
                              </button>
                              <button
                                type="button"
                                onClick={() => reviewMatMutation.mutate({ id: mat.id, status: 'flagged' })}
                                className="px-3 py-1 text-xs font-medium text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 rounded-lg transition-colors"
                              >
                                Flag Substance
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Add Material Declaration */}
                  <div className="tn-panel rounded-xl p-5 space-y-3">
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Add Material Declaration
                    </h3>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        materialMutation.mutate();
                      }}
                      className="space-y-2.5 text-xs"
                    >
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Material Code</label>
                        <input
                          required
                          value={matCode}
                          onChange={(e) => setMatCode(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Material Name</label>
                        <input
                          required
                          value={matName}
                          onChange={(e) => setMatName(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Class</label>
                          <select
                            value={matClass}
                            onChange={(e) =>
                              setMatClass(e.target.value as MaterialDeclaration['materialClass'])
                            }
                            className="w-full px-2 py-1.5 tn-input rounded-lg"
                          >
                            <option value="polymer">Polymer</option>
                            <option value="alloy">Alloy</option>
                            <option value="battery_chemistry">Battery Chemistry</option>
                            <option value="filter_media">Filter Media</option>
                            <option value="pcb_substrate">PCB Substrate</option>
                            <option value="packaging">Packaging</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Mass (g)</label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={matGrams}
                            onChange={(e) => setMatGrams(e.target.value)}
                            className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Recycled %</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={matRecycled}
                            onChange={(e) => setMatRecycled(e.target.value)}
                            className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Recyclable %</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={matRecyclable}
                            onChange={(e) => setMatRecyclable(e.target.value)}
                            className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Origin Country</label>
                          <input
                            required
                            maxLength={4}
                            value={matOrigin}
                            onChange={(e) => setMatOrigin(e.target.value)}
                            className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Supplier Lot</label>
                          <input
                            required
                            value={matLot}
                            onChange={(e) => setMatLot(e.target.value)}
                            className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Supplier Name</label>
                        <input
                          required
                          value={matSupplier}
                          onChange={(e) => setMatSupplier(e.target.value)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={materialMutation.isPending}
                        className="w-full py-2 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                      >
                        {materialMutation.isPending ? 'Recording…' : 'Save Material Declaration'}
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: SERVICE, SPARES, WORK INSTRUCTIONS & TCO TWIN */}
            {activeTab === 'service' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* OEM Approved Spares */}
                  <div className="tn-panel rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        OEM Approved Spare Parts
                      </h3>
                      <span className="text-xs font-mono text-emerald-700 dark:text-emerald-300 font-semibold">
                        VERIFIED COMPATIBLE
                      </span>
                    </div>
                    {sparePartsSplit.oemApproved.length === 0 ? (
                      <p className="text-xs text-[var(--tn-text-muted)]">No OEM-approved spare parts recorded.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {sparePartsSplit.oemApproved.map((sp) => (
                          <div key={sp.id} className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-[var(--tn-text-primary)]">{sp.partCode}</span>
                              <span className="font-mono font-semibold text-[var(--tn-text-primary)] tabular-nums">${sp.estimatedUnitCostUsd}</span>
                            </div>
                            <p className="text-sm font-medium text-[var(--tn-text-primary)]">{sp.name}</p>
                            <p className="text-[var(--tn-text-secondary)]">{sp.compatibilityReason}</p>
                            <p className="text-[var(--tn-text-muted)]">{sp.supplierName} · {sp.availabilityNote}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Unverified Substitute Candidates */}
                  <div className="tn-panel rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        Unverified Substitute Candidates
                      </h3>
                      <span className="text-xs font-mono text-amber-700 dark:text-amber-300 font-semibold">
                        NOT QUALIFIED
                      </span>
                    </div>
                    {sparePartsSplit.unverifiedCandidates.length === 0 ? (
                      <p className="text-xs text-[var(--tn-text-muted)]">No unverified candidate parts listed for this product.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {sparePartsSplit.unverifiedCandidates.map((sp) => (
                          <div key={sp.id} className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-[var(--tn-text-primary)]">{sp.partCode}</span>
                              <span className="font-mono font-semibold text-[var(--tn-text-primary)] tabular-nums">${sp.estimatedUnitCostUsd} est.</span>
                            </div>
                            <p className="text-sm font-medium text-[var(--tn-text-primary)]">{sp.name}</p>
                            <p className="text-amber-800 dark:text-amber-200">{sp.compatibilityReason}</p>
                            <p className="text-[var(--tn-text-muted)]">{sp.supplierName} · {sp.availabilityNote}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Work Instructions (SOP vs Draft) */}
                <div className="tn-panel rounded-xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Shopfloor &amp; Field Work Instructions (Approved SOP vs Unapproved Draft)
                    </h3>
                    <p className="text-xs text-[var(--tn-text-muted)]">
                      Unapproved drafts are visually isolated and never presented as authorized field procedures.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {scopedInstructions.map((wi) => {
                      const isApproved = wi.approvalStatus === 'approved_sop';
                      return (
                        <div
                          key={wi.id}
                          className={`p-4 rounded-xl border space-y-3 ${
                            isApproved
                              ? 'tn-panel-elevated'
                              : 'border-amber-500/40 bg-amber-500/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--tn-text-primary)]">{wi.code}</span>
                            <span
                              className={`font-mono text-xs font-semibold ${
                                isApproved ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {isApproved ? 'APPROVED SOP' : 'DRAFT UNOFFICIAL'}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-[var(--tn-text-primary)]">{wi.title}</p>
                          <ol className="list-decimal list-inside space-y-1 text-xs text-[var(--tn-text-secondary)]">
                            {wi.steps.map((step, idx) => (
                              <li key={idx}>{step}</li>
                            ))}
                          </ol>
                          <p className="text-xs text-[var(--tn-text-secondary)] tn-panel p-2 rounded">
                            Safety Note: {wi.safetyNotes}
                          </p>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={wiNoteMap[wi.id] || ''}
                              onChange={(e) =>
                                setWiNoteMap((prev) => ({ ...prev, [wi.id]: e.target.value }))
                              }
                              placeholder="Log execution or bench check note..."
                              className="flex-1 px-2.5 py-1.5 text-xs tn-input rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                wiMutation.mutate({
                                  wiId: wi.id,
                                  notes:
                                    wiNoteMap[wi.id]?.trim() ||
                                    `Recorded check under ${wi.approvalStatus}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              Log Check ({wi.completions.length})
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Lifecycle TCO & Carbon Comparison Twin */}
                {tcoComparison && (
                  <div className="tn-panel rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                          Repair vs Refurbish vs Replace — Lifecycle TCO &amp; Carbon Twin
                        </h3>
                        <p className="text-xs text-[var(--tn-text-muted)]">
                          Interactive scenario model (<span className="font-mono font-semibold text-[var(--tn-text-secondary)]">{tcoComparison.statusTier}</span>) using recorded OEM spare costs and entered assumptions.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Horizon (Years)</label>
                        <input
                          type="number"
                          min={1}
                          max={15}
                          value={tcoHorizonYears}
                          onChange={(e) => setTcoHorizonYears(Number(e.target.value) || 5)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">New Unit Cost ($)</label>
                        <input
                          type="number"
                          min={10}
                          value={tcoUnitPriceUsd}
                          onChange={(e) => setTcoUnitPriceUsd(Number(e.target.value) || 100)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Annual Maint ($)</label>
                        <input
                          type="number"
                          min={0}
                          value={tcoAnnualMaintUsd}
                          onChange={(e) => setTcoAnnualMaintUsd(Number(e.target.value) || 0)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[var(--tn-text-secondary)] mb-1">Repair Labor ($)</label>
                        <input
                          type="number"
                          min={0}
                          value={tcoRepairLaborUsd}
                          onChange={(e) => setTcoRepairLaborUsd(Number(e.target.value) || 0)}
                          className="w-full px-2.5 py-1.5 tn-input rounded-lg tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {tcoComparison.rows.map((row) => (
                        <div key={row.scenarioId} className="p-4 rounded-xl tn-panel-elevated space-y-2">
                          <p className="text-sm font-semibold text-[var(--tn-text-primary)]">{row.label}</p>
                          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums pt-1">
                            <div>
                              <span className="text-[var(--tn-text-muted)] block">Projected Total</span>
                              <strong className="text-base text-[var(--tn-text-primary)]">${row.projectedTotalCostUsd}</strong>
                            </div>
                            <div>
                              <span className="text-[var(--tn-text-muted)] block">Annualized</span>
                              <strong className="text-base text-[var(--tn-text-primary)]">${row.annualizedCostUsd}/yr</strong>
                            </div>
                            <div>
                              <span className="text-[var(--tn-text-muted)] block">Est. CO2e</span>
                              <strong className="text-[var(--tn-text-primary)]">{row.estimatedCo2eKg} kg</strong>
                            </div>
                            <div>
                              <span className="text-[var(--tn-text-muted)] block">Waste Avoided</span>
                              <strong className="text-emerald-700 dark:text-emerald-300">{row.wasteAvoidedKg} kg</strong>
                            </div>
                          </div>
                          <ul className="text-[11px] text-[var(--tn-text-secondary)] space-y-0.5 pt-1 border-t border-[var(--tn-border)]">
                            {row.assumptions.map((a, i) => (
                              <li key={i}>· {a}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-[var(--tn-text-secondary)]">{tcoComparison.recommendedNote}</p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: EVIDENCE ASSURANCE, 4-WAY TRUST SPLIT, BITEMPORAL & SCHEMAS */}
            {activeTab === 'assurance' && (
              <div className="space-y-6">
                <div className="tn-panel rounded-xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Evidence Assurance Cases &amp; 4-Way Trust Split
                    </h3>
                    <p className="text-xs text-[var(--tn-text-muted)]">
                      Explicitly separates File Integrity, Issuer Authenticity, Claim Accuracy, and Legal Regulatory Validity.
                    </p>
                  </div>
                  <div className="space-y-3">
                    {assuranceCases.map((ac) => (
                      <div key={ac.id} className="p-4 rounded-xl tn-panel-elevated space-y-3">
                        <div>
                          <p className="text-sm font-semibold text-[var(--tn-text-primary)]">{ac.claimTitle}</p>
                          <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">{ac.argumentSummary}</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                          <div className="p-2.5 rounded-lg tn-panel">
                            <span className="text-[var(--tn-text-muted)] block">1. File Integrity</span>
                            <span className="font-mono text-[var(--tn-text-primary)] font-semibold">{ac.trustSplit.fileIntegrity.digest}</span>
                          </div>
                          <div className="p-2.5 rounded-lg tn-panel">
                            <span className="text-[var(--tn-text-muted)] block">2. Issuer Authenticity</span>
                            <span className="font-semibold text-[var(--tn-text-primary)]">{ac.trustSplit.issuerAuthenticity.state}</span>
                            <span className="block text-[11px] text-[var(--tn-text-muted)] mt-0.5">{ac.trustSplit.issuerAuthenticity.detail}</span>
                          </div>
                          <div className="p-2.5 rounded-lg tn-panel">
                            <span className="text-[var(--tn-text-muted)] block">3. Claim Accuracy</span>
                            <span className="font-semibold text-[var(--tn-text-primary)]">{ac.trustSplit.claimAccuracy.state}</span>
                            <span className="block text-[11px] text-[var(--tn-text-muted)] mt-0.5">{ac.trustSplit.claimAccuracy.detail}</span>
                          </div>
                          <div className="p-2.5 rounded-lg tn-panel border-amber-500/30">
                            <span className="text-[var(--tn-text-muted)] block">4. Regulatory Validity</span>
                            <span className="font-semibold text-amber-700 dark:text-amber-300">{ac.trustSplit.regulatoryValidity.state}</span>
                            <span className="block text-[11px] text-[var(--tn-text-secondary)] mt-0.5">{ac.trustSplit.regulatoryValidity.detail}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Bitemporal Timeline */}
                  <div className="tn-panel rounded-xl p-5 space-y-3">
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Bitemporal Audit Ledger (Valid-From vs Recorded-At)
                    </h3>
                    <div className="overflow-x-auto max-h-[340px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                            <th className="py-2 pr-3 font-medium">Valid From</th>
                            <th className="py-2 pr-3 font-medium">Recorded At</th>
                            <th className="py-2 pr-3 font-medium">Entity</th>
                            <th className="py-2 font-medium">Fact Summary</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--tn-border)]">
                          {bitemporalRows.map((row) => (
                            <tr key={row.id} className="hover:bg-slate-500/5 transition-colors">
                              <td className="py-2 pr-3 font-mono text-[var(--tn-text-primary)] tabular-nums whitespace-nowrap">
                                {row.validFrom}
                              </td>
                              <td className="py-2 pr-3 font-mono text-[var(--tn-text-muted)] tabular-nums whitespace-nowrap">
                                {row.recordedAt.slice(0, 10)}
                              </td>
                              <td className="py-2 pr-3 font-medium text-[var(--tn-text-primary)]">
                                {row.entityLabel}
                              </td>
                              <td className="py-2 text-[var(--tn-text-secondary)]">{row.factSummary}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Canonical Schema Registry & JSON-LD */}
                  <div className="tn-panel rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        Canonical Schemas &amp; W3C JSON-LD DPP Export
                      </h3>
                      <button
                        type="button"
                        onClick={handleDownloadJsonLd}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Export JSON-LD
                      </button>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {canonicalSchemas.map((s) => (
                        <div key={s.schemaId} className="flex items-center justify-between gap-2 p-2 rounded tn-panel-elevated">
                          <div>
                            <span className="font-mono font-semibold text-[var(--tn-text-primary)]">{s.schemaId}</span>
                            <span className="text-[var(--tn-text-muted)] ml-2">{s.domain}</span>
                          </div>
                          <span className="font-mono text-[var(--tn-text-secondary)] tabular-nums">{s.exportFormat} ({s.sampleCount})</span>
                        </div>
                      ))}
                    </div>
                    <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 border border-[var(--tn-border)] text-[11px] font-mono overflow-x-auto max-h-[200px]">
                      {jsonLdSnapshot}
                    </pre>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 6: NEXUS AI BRAIN & DECISION APPROVAL CENTER */}
            {activeTab === 'nexus' && (
              <NexusOrchestratorPanel
                productId={activeProduct.id}
                productName={activeProduct.name}
                proposals={scopedProposals}
                userRole={user?.role ?? 'consumer'}
                onOrchestrate={handleOrchestrate}
                onDecideProposal={handleDecideProposal}
              />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
