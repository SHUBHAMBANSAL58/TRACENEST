import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  FileSpreadsheet,
  Globe2,
  Network,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { EvidenceTrustGraph } from '../components/EvidenceTrustGraph';
import { AnimatedCounter } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import { useInvestigationTray } from '../lib/investigationTray';
import {
  fetchBomNodes,
  fetchCyberPassports,
  fetchEngineeringChanges,
  fetchEngineeringRequirements,
  fetchEvidenceRecords,
  fetchLifecycleEvents,
  fetchNotifications,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
  fetchRecallActions,
  fetchRegulatoryDocuments,
  fetchRegulatoryObligations,
  updateEvidenceRecord,
} from '../lib/dataService';
import {
  EVIDENCE_DOC_TYPE_LABELS,
  EVIDENCE_STATE_LABELS,
  evaluateEvidenceExpiry,
  evaluateEvidenceTrustSummary,
} from '../lib/evidenceEngine';
import {
  buildEvidenceVaultAudit,
  buildSupplierIntelligenceNetwork,
  generatePortfolioCsvReport,
  generatePortfolioHtmlReport,
  generateSupplierCsvReport,
  simulateSupplierDisruption,
} from '../lib/godmode';
import { evaluateProductAgainstAllNotices } from '../lib/matchingEngine';
import { buildPortfolioEvidenceTrustGraph } from '../lib/v14Dominion';
import { buildSupplierPerformanceData } from '../lib/vaultAnalytics';
import type {
  EvidenceRecord,
  EvidenceVerificationState,
  EvidenceVaultItem,
  ProvenanceClassification,
  SupplierRiskTier,
} from '../types/tracenest';

type ControlTowerTab = 'network' | 'evidence' | 'reporting';

function riskBadgeStyle(tier: SupplierRiskTier): string {
  switch (tier) {
    case 'critical':
      return 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/40';
    case 'elevated':
      return 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/40';
    case 'monitored':
      return 'bg-blue-500/12 text-blue-700 dark:text-cyan-300 border-blue-500/40';
    case 'nominal':
      return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/40';
  }
}

function riskTierLabel(tier: SupplierRiskTier): string {
  switch (tier) {
    case 'critical':
      return 'CRITICAL RISK';
    case 'elevated':
      return 'HIGH / ELEVATED RISK';
    case 'monitored':
      return 'MONITORED TIER';
    case 'nominal':
      return 'NOMINAL / VERIFIED';
  }
}

function truncateLabel(raw: string, maxLen: number): string {
  const clean = (raw || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const PROVENANCE_LABELS: Record<ProvenanceClassification, string> = {
  official_government_source: 'Official Government Source',
  verified_manufacturer_source: 'Verified Manufacturer Source',
  verified_business_source: 'Verified Business Source',
  user_submitted_information: 'User Submitted Record',
  ai_extracted_pending_review: 'AI Extracted (Pending Review)',
  ai_generated_explanation: 'AI Explanation',
  platform_generated_analysis: 'Platform Deterministic Analysis',
};

export function SupplyChainControlTowerPage() {
  const { user, apiFetch } = useAuth();
  const { isPinned, pinItem, unpinItem } = useInvestigationTray();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<ControlTowerTab>(
    initialTab === 'evidence' || initialTab === 'reporting' ? initialTab : 'network',
  );
  const [supplierFilter, setSupplierFilter] = useState<'all' | SupplierRiskTier>('all');
  const [supplierQuery, setSupplierQuery] = useState('');
  const [selectedSimSupplier, setSelectedSimSupplier] = useState<string>('');
  const [evidenceDomainFilter, setEvidenceDomainFilter] = useState<'all' | EvidenceVaultItem['domain']>('all');
  const [evidenceSearch, setEvidenceSearch] = useState('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [updatingEvidenceId, setUpdatingEvidenceId] = useState<string | null>(null);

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

  const cyberQuery = useQuery({
    queryKey: ['cyber-passports', user?.uid, 'mine'],
    queryFn: () => fetchCyberPassports(user!, apiFetch, 'mine'),
    enabled: Boolean(user),
  });

  const ecosQuery = useQuery({
    queryKey: ['engineering-ecos', user?.uid, 'all'],
    queryFn: () => fetchEngineeringChanges(user!, apiFetch),
    enabled: Boolean(user),
  });

  const reqsQuery = useQuery({
    queryKey: ['engineering-requirements', user?.uid, 'all'],
    queryFn: () => fetchEngineeringRequirements(user!, apiFetch),
    enabled: Boolean(user),
  });

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });

  const regDocsQuery = useQuery({
    queryKey: ['regulatory-docs', user?.uid, user?.role],
    queryFn: () => fetchRegulatoryDocuments(user, apiFetch),
    enabled: Boolean(user),
  });

  const obligationsQuery = useQuery({
    queryKey: ['regulatory-obligations', user?.uid],
    queryFn: () => fetchRegulatoryObligations(user!, apiFetch),
    enabled: Boolean(user),
  });

  const lifecycleQuery = useQuery({
    queryKey: ['lifecycle-events', user?.uid],
    queryFn: () => fetchLifecycleEvents(user!, apiFetch),
    enabled: Boolean(user),
  });

  const recallActionsQuery = useQuery({
    queryKey: ['recall-actions', user?.uid],
    queryFn: () => fetchRecallActions(user!, apiFetch),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const isPrivileged = user?.role === 'reviewer' || user?.role === 'admin';
  const evidenceQuery = useQuery({
    queryKey: ['evidence-records', user?.uid, isPrivileged ? 'review_queue' : 'mine'],
    queryFn: () =>
      fetchEvidenceRecords(user!, apiFetch, undefined, isPrivileged ? 'review_queue' : 'mine'),
    enabled: Boolean(user),
  });

  const transitionEvidenceMutation = useMutation({
    mutationFn: ({
      record,
      nextState,
    }: {
      record: EvidenceRecord;
      nextState: EvidenceVerificationState;
    }) => {
      setUpdatingEvidenceId(record.id);
      return updateEvidenceRecord(user!, record, { verificationState: nextState }, apiFetch);
    },
    onSettled: () => setUpdatingEvidenceId(null),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evidence-records', user?.uid] });
    },
  });

  const products = productsQuery.data || [];
  const bomNodes = bomQuery.data || [];
  const cyberPassports = cyberQuery.data || [];
  const ecos = ecosQuery.data || [];
  const requirements = reqsQuery.data || [];
  const notices = noticesQuery.data || [];
  const regulatoryDocuments = regDocsQuery.data || [];
  const obligations = obligationsQuery.data || [];
  const lifecycleEvents = lifecycleQuery.data || [];
  const recallActions = recallActionsQuery.data || [];
  const evidenceRecords = evidenceQuery.data?.records || [];
  const evidenceTrustSummary = useMemo(
    () =>
      evaluateEvidenceTrustSummary(
        evidenceRecords,
        products.map((p) => p.id),
      ),
    [evidenceRecords, products],
  );
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;

  const computedMatches = useMemo(
    () =>
      products.flatMap((product) =>
        evaluateProductAgainstAllNotices(product, notices.filter((n) => n.status === 'published')).matches,
      ),
    [products, notices],
  );

  const portfolioTrustGraph = useMemo(
    () =>
      buildPortfolioEvidenceTrustGraph({
        products,
        bomNodes,
        evidenceRecords,
        matches: computedMatches,
        notices,
      }),
    [products, bomNodes, evidenceRecords, computedMatches, notices],
  );

  const network = useMemo(
    () =>
      buildSupplierIntelligenceNetwork({
        products,
        bomNodes,
        cyberPassports,
        matches: computedMatches,
        ecos,
      }),
    [products, bomNodes, cyberPassports, computedMatches, ecos],
  );

  const supplierPerformanceData = useMemo(
    () => buildSupplierPerformanceData(network, ecos),
    [network, ecos],
  );

  const audit = useMemo(
    () =>
      buildEvidenceVaultAudit({
        products,
        notices,
        matches: computedMatches,
        recallActions,
        lifecycleEvents,
        cyberPassports,
        regulatoryDocuments,
        obligations,
        requirements,
        bomNodes,
      }),
    [
      products,
      notices,
      computedMatches,
      recallActions,
      lifecycleEvents,
      cyberPassports,
      regulatoryDocuments,
      obligations,
      requirements,
      bomNodes,
    ],
  );

  const activeSimSupplierName =
    selectedSimSupplier || network.suppliers[0]?.supplierName || '';

  const disruptionSimulation = useMemo(() => {
    if (!activeSimSupplierName) return null;
    return simulateSupplierDisruption({
      supplierName: activeSimSupplierName,
      products,
      bomNodes,
      cyberPassports,
      requirements,
    });
  }, [activeSimSupplierName, products, bomNodes, cyberPassports, requirements]);

  const filteredSuppliers = useMemo(() => {
    const q = supplierQuery.trim().toLowerCase();
    return network.suppliers.filter((s) => {
      if (supplierFilter !== 'all' && s.riskTier !== supplierFilter) return false;
      if (!q) return true;
      return `${s.supplierName} ${s.productNames.join(' ')} ${s.domains.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [network.suppliers, supplierFilter, supplierQuery]);

  const filteredEvidence = useMemo(() => {
    const q = evidenceSearch.trim().toLowerCase();
    return audit.items.filter((item) => {
      if (evidenceDomainFilter !== 'all' && item.domain !== evidenceDomainFilter) return false;
      if (!q) return true;
      return `${item.title} ${item.referenceCode} ${item.evidenceSummary}`
        .toLowerCase()
        .includes(q);
    });
  }, [audit.items, evidenceDomainFilter, evidenceSearch]);

  const isLoading = productsQuery.isLoading || bomQuery.isLoading || cyberQuery.isLoading;

  return (
    <AppShell
      title="Supply Chain & Evidence Control Tower"
      breadcrumb="TRACENEST / Supply Chain & Evidence"
      unreadCount={unreadCount}
    >
      {/* Header Control Bar */}
      <div className="tn-panel rounded-xl p-5 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--tn-text-secondary)] mb-1">
            <Network className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Cross-Tier BOM/SBOM Network · Provenance Vault · Readiness Exports</span>
          </div>
          <p className="text-xs text-[var(--tn-text-muted)] max-w-2xl">
            Aggregates supplier dependencies across multi-level hardware BOMs and Cyber SBOM packages, flags cross-domain evidence contradictions, and generates portable compliance exports.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 tn-panel-elevated rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('network')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'network'
                ? 'bg-blue-600 text-white'
                : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            Supply Chain Network
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('evidence')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'evidence'
                ? 'bg-blue-600 text-white'
                : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            Evidence &amp; Contradictions ({audit.contradictions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reporting')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'reporting'
                ? 'bg-blue-600 text-white'
                : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            Reporting &amp; Readiness
          </button>
          <Link
            to="/maps"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 whitespace-nowrap shrink-0 transition-colors"
          >
            <Globe2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Geo Supply Map
          </Link>
        </div>
      </div>

      {/* Real Database KPI Strip */}
      <section aria-label="Supply chain and evidence telemetry" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="tn-panel rounded-xl p-5">
          <p className="text-xs font-medium text-[var(--tn-text-muted)] mb-1">Tracked Suppliers</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            {isLoading ? '—' : <AnimatedCounter value={network.totalSuppliers} />}
          </p>
          <p className="text-xs text-[var(--tn-text-muted)] mt-1">
            {network.topConcentrationSupplier
              ? `Top share: ${network.topConcentrationSupplier}`
              : 'Across BOM, SBOM & OEM records'}
          </p>
        </div>

        <div className="tn-panel rounded-xl p-5">
          <p className="text-xs font-medium text-[var(--tn-text-muted)] mb-1">Single-Source / EOL Exposure</p>
          <p className="font-display text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {isLoading ? '—' : <AnimatedCounter value={network.singleSourcePartCount + network.eolOrNrndPartCount} />}
          </p>
          <p className="text-xs text-[var(--tn-text-muted)] mt-1 tabular-nums">
            {network.singleSourcePartCount} single-source · {network.eolOrNrndPartCount} EOL/NRND
          </p>
        </div>

        <div className="tn-panel rounded-xl p-5">
          <p className="text-xs font-medium text-[var(--tn-text-muted)] mb-1">Evidence Anomalies</p>
          <p
            className={`font-display text-2xl font-bold tabular-nums ${
              audit.contradictions.length > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {isLoading ? '—' : <AnimatedCounter value={audit.contradictions.length} />}
          </p>
          <p className="text-xs text-[var(--tn-text-muted)] mt-1 tabular-nums">
            {audit.items.length} provenance records audited
          </p>
        </div>

        <div className="tn-panel rounded-xl p-5">
          <p className="text-xs font-medium text-[var(--tn-text-muted)] mb-1">Upcoming Expiries</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            {isLoading ? '—' : <AnimatedCounter value={audit.expiryWatch.length} />}
          </p>
          <p className="text-xs text-[var(--tn-text-muted)] mt-1">
            Warranties, firmware EoS &amp; due dates
          </p>
        </div>
      </section>

      {activeTab === 'network' && (
        <div className="space-y-6">
          {/* Interactive Supplier-to-Product Topology SVG */}
          <section className="tn-panel rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Tier-1 &amp; Tier-2 Supplier Dependency Map
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Maps hardware BOM suppliers and CycloneDX/SPDX software vendors onto Vault products. Click any supplier node below or in the directory to simulate an outage.
                </p>
              </div>
              {network.unattributedBomCount > 0 && (
                <span className="font-mono text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded">
                  {network.unattributedBomCount} BOM node(s) missing supplier attribution
                </span>
              )}
            </div>

            {network.suppliers.length === 0 ? (
              <p className="text-sm text-[var(--tn-text-secondary)] py-4">
                Register Vault products and hardware BOM nodes to generate your supplier dependency graph.
              </p>
            ) : (
              <div className="overflow-x-auto tn-panel-elevated rounded-lg p-3">
                <svg
                  role="img"
                  aria-label="Supplier to product dependency topology diagram"
                  viewBox={`0 0 880 ${Math.max(220, Math.min(network.suppliers.length, 6) * 58 + 30)}`}
                  className="w-full min-w-[680px] h-auto"
                >
                  <title>Supplier to Vault Product Dependency Map</title>
                  <desc>Shows relationships between tracked suppliers and Vault hardware products.</desc>
                  {network.suppliers.slice(0, 6).map((sup, idx) => {
                    const y = 24 + idx * 54;
                    const isActiveSim = activeSimSupplierName === sup.supplierName;
                    const strokeColor = isActiveSim
                      ? '#35DFFF'
                      : sup.riskTier === 'critical'
                        ? '#ef4444'
                        : sup.riskTier === 'elevated'
                          ? '#f59e0b'
                          : '#3b82f6';
                    const linkedProductIndices = sup.productIds
                      .map((pid) => products.findIndex((p) => p.id === pid))
                      .filter((pIdx) => pIdx >= 0 && pIdx < 6);
                    return (
                      <g
                        key={sup.supplierKey}
                        role="button"
                        tabIndex={0}
                        aria-label={`Simulate outage for ${sup.supplierName}`}
                        onClick={() => setSelectedSimSupplier(sup.supplierName)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedSimSupplier(sup.supplierName);
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          x={16}
                          y={y}
                          width={250}
                          height={38}
                          rx={6}
                          className="fill-white dark:fill-slate-900/95"
                          stroke={strokeColor}
                          strokeWidth={isActiveSim ? 2.4 : 1.5}
                        />
                        <text x={28} y={y + 17} fontSize={12} fontWeight={600} className="fill-[var(--tn-text-primary)]">
                          {truncateLabel(sup.supplierName, 26)}
                        </text>
                        <text x={28} y={y + 31} fontSize={10} className="fill-[var(--tn-text-secondary)] font-mono">
                          BOM {sup.bomPartCount} · SBOM {sup.sbomPackageCount} · {sup.riskTier.toUpperCase()}
                        </text>

                        {linkedProductIndices.map((pIdx) => {
                          const targetY = 24 + pIdx * 54 + 19;
                          return (
                            <path
                              key={`${sup.supplierKey}_${pIdx}`}
                              d={`M 266 ${y + 19} C 380 ${y + 19}, 430 ${targetY}, 560 ${targetY}`}
                              fill="none"
                              stroke={strokeColor}
                              strokeOpacity={isActiveSim ? 0.9 : 0.52}
                              strokeWidth={isActiveSim ? 2.2 : 1.6}
                            />
                          );
                        })}
                      </g>
                    );
                  })}

                  {products.slice(0, 6).map((prod, idx) => {
                    const y = 24 + idx * 54;
                    const border =
                      prod.highestMatchStatus === 'confirmed_match'
                        ? '#ef4444'
                        : prod.highestMatchStatus === 'potential_match'
                          ? '#f59e0b'
                          : '#64748b';
                    return (
                      <g key={prod.id}>
                        <rect
                          x={560}
                          y={y}
                          width={300}
                          height={38}
                          rx={6}
                          className="fill-white dark:fill-slate-900/95"
                          stroke={border}
                          strokeWidth={1.5}
                        />
                        <text x={572} y={y + 17} fontSize={12} fontWeight={600} className="fill-[var(--tn-text-primary)]">
                          {truncateLabel(prod.name, 31)}
                        </text>
                        <text x={572} y={y + 31} fontSize={10} className="fill-[var(--tn-text-secondary)] font-mono">
                          {prod.modelNumber || 'No Model'} · {prod.highestMatchStatus}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Supplier Intelligence Directory */}
            <section className="lg:col-span-7 tn-panel rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Supplier Risk &amp; Concentration Directory
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--tn-text-muted)] absolute left-2.5 top-2.5" aria-hidden="true" />
                    <input
                      type="text"
                      value={supplierQuery}
                      onChange={(e) => setSupplierQuery(e.target.value)}
                      placeholder="Filter suppliers..."
                      aria-label="Filter suppliers by name or product"
                      className="pl-8 pr-3 py-1.5 text-xs tn-input rounded-lg"
                    />
                  </div>
                  <select
                    aria-label="Filter supplier risk tier"
                    value={supplierFilter}
                    onChange={(e) => setSupplierFilter(e.target.value as 'all' | SupplierRiskTier)}
                    className="px-2.5 py-1.5 text-xs tn-input rounded-lg"
                  >
                    <option value="all">All Risk Tiers</option>
                    <option value="critical">Critical</option>
                    <option value="elevated">Elevated</option>
                    <option value="monitored">Monitored</option>
                    <option value="nominal">Nominal</option>
                  </select>
                </div>
              </div>

              <div className="divide-y divide-[var(--tn-border)]">
                {filteredSuppliers.length === 0 ? (
                  <p className="py-6 text-sm text-[var(--tn-text-muted)] text-center">
                    No suppliers match the selected filters.
                  </p>
                ) : (
                  filteredSuppliers.map((sup) => (
                    <div key={sup.supplierKey} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[var(--tn-text-primary)]">{sup.supplierName}</p>
                          <p className="text-xs font-mono text-[var(--tn-text-muted)] tabular-nums">
                            {sup.domains.join(' · ')} · Share {sup.concentrationPct}%
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono font-semibold border rounded uppercase tracking-wide ${riskBadgeStyle(
                              sup.riskTier,
                            )}`}
                          >
                            Risk Tier: {riskTierLabel(sup.riskTier)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const supId = `supplier:${sup.supplierKey}`;
                              if (isPinned(supId)) {
                                unpinItem(supId);
                              } else {
                                pinItem({
                                  id: supId,
                                  kind: 'supplier',
                                  label: sup.supplierName,
                                  sublabel: `${sup.riskTier.toUpperCase()} · ${sup.productIds.length} product(s)`,
                                  to: '/supply-chain',
                                });
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border whitespace-nowrap shrink-0 transition-colors ${
                              isPinned(`supplier:${sup.supplierKey}`)
                                ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                                : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                            }`}
                          >
                            {isPinned(`supplier:${sup.supplierKey}`) ? (
                              <BookmarkCheck className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <Bookmark className="w-3 h-3" aria-hidden="true" />
                            )}
                            {isPinned(`supplier:${sup.supplierKey}`) ? 'Pinned' : 'Pin'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedSimSupplier(sup.supplierName)}
                            className="px-2.5 py-1 text-[11px] font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded whitespace-nowrap shrink-0 transition-colors"
                          >
                            Simulate Outage
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs text-[var(--tn-text-secondary)] font-mono tabular-nums">
                        <span>BOM Parts: {sup.bomPartCount}</span>
                        <span>SBOM Packages: {sup.sbomPackageCount}</span>
                        <span>Single-Source: {sup.singleSourceCount}</span>
                        <span>EOL/NRND: {sup.eolOrNrndCount}</span>
                        <span>Products: {sup.productIds.length}</span>
                      </div>
                      <p className="text-xs text-[var(--tn-text-secondary)]">{sup.mitigationNotes.join(' ')}</p>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Right: SIMULATED Supplier Disruption Blast Simulator */}
            <section className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Disruption Blast Simulator
                </h2>
                <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 rounded">
                  SIMULATED
                </span>
              </div>

              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
                Runs deterministic upward BOM/SBOM dependency traversal to estimate blast radius if a supplier experiences an outage. Not connected to live logistics or ERP feeds.
              </div>

              <div>
                <label htmlFor="sim-supplier-select" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Target Supplier for Outage Scenario
                </label>
                <select
                  id="sim-supplier-select"
                  value={activeSimSupplierName}
                  onChange={(e) => setSelectedSimSupplier(e.target.value)}
                  className="w-full px-3 py-2 text-xs tn-input rounded-lg"
                >
                  {network.suppliers.map((s) => (
                    <option key={s.supplierKey} value={s.supplierName}>
                      {s.supplierName} ({s.riskTier.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              {disruptionSimulation ? (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg tn-panel-elevated">
                      <p className="text-[var(--tn-text-muted)]">Portfolio Exposure</p>
                      <p className="font-mono text-lg font-bold text-[var(--tn-text-primary)] tabular-nums mt-0.5">
                        {disruptionSimulation.estimatedPortfolioExposurePct}%
                      </p>
                    </div>
                    <div className="p-3 rounded-lg tn-panel-elevated">
                      <p className="text-[var(--tn-text-muted)]">Impacted BOM Nodes</p>
                      <p className="font-mono text-lg font-bold text-[var(--tn-text-primary)] tabular-nums mt-0.5">
                        {disruptionSimulation.affectedBomNodes.length}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg tn-panel-elevated">
                      <p className="text-[var(--tn-text-muted)]">Affected Products</p>
                      <p className="font-mono text-lg font-bold text-[var(--tn-text-primary)] tabular-nums mt-0.5">
                        {disruptionSimulation.affectedProducts.length}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg tn-panel-elevated">
                      <p className="text-[var(--tn-text-muted)]">Linked Requirements</p>
                      <p className="font-mono text-lg font-bold text-[var(--tn-text-primary)] tabular-nums mt-0.5">
                        {disruptionSimulation.affectedRequirementsCount}
                      </p>
                    </div>
                  </div>

                  {disruptionSimulation.affectedProducts.length > 0 && (
                    <div>
                      <p className="font-semibold text-[var(--tn-text-primary)] mb-1.5">Impacted Vault Products</p>
                      <ul className="space-y-1">
                        {disruptionSimulation.affectedProducts.map((p) => (
                          <li key={p.id}>
                            <Link to={`/vault/${p.id}`} className="text-blue-600 dark:text-cyan-400 hover:underline font-medium">
                              {p.name} ({p.modelNumber || 'No model'})
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div>
                    <p className="font-semibold text-[var(--tn-text-primary)] mb-1.5">Recommended Contingency Playbook</p>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--tn-text-secondary)]">
                      {disruptionSimulation.recommendedContingencySteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-[var(--tn-border)] flex flex-wrap items-center gap-2">
                    <Link
                      to="/intelligence?tab=reports&report=supply_chain_risk"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-cyan-300 hover:bg-sky-500/20 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      Open Supply Chain Dossier
                    </Link>
                    <Link
                      to={`/intelligence?tab=assistant&q=${encodeURIComponent(
                        `Assess outage contingency and affected BOM parts if ${activeSimSupplierName} experiences a supply disruption.`,
                      )}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg tn-panel-elevated border border-[var(--tn-border)] text-[var(--tn-text-primary)] hover:border-cyan-400/40 whitespace-nowrap"
                    >
                      Ask AI About Outage
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--tn-text-muted)]">Select a supplier above to inspect outage impact.</p>
              )}
            </section>
          </div>

          {/* Supplier Performance & Recall Frequency Breakdown Chart */}
          <section className="tn-panel rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Supplier Performance &amp; Recall Frequency Breakdown
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Compares recall match counts, single-source/EOL vulnerabilities, cyber advisories, and ECO change volume across tracked suppliers.
                </p>
              </div>
              <span className="font-mono text-xs text-[var(--tn-cyan)]">
                {supplierPerformanceData.length} Tracked Suppliers
              </span>
            </div>

            {supplierPerformanceData.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-muted)] py-6 text-center">
                No supplier performance telemetry available yet.
              </p>
            ) : (
              <div className="h-[270px] w-full" data-testid="chart-supplier-performance">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={supplierPerformanceData.slice(0, 8)}
                    margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
                    <XAxis
                      dataKey="supplierName"
                      tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(53,223,255,0.08)' }}
                      contentStyle={{
                        backgroundColor: 'rgba(13, 18, 30, 0.94)',
                        borderColor: 'rgba(53, 223, 255, 0.35)',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                        color: '#f1f5f9',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="recallMatches" name="Recall Matches" fill="#FF596E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="singleSourceOrEol" name="Single-Source / EOL" fill="#FFBD57" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cyberAdvisories" name="Cyber Advisories" fill="#9575FF" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="ecoFrequency" name="Safety ECOs" fill="#35DFFF" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'evidence' && (
        <div className="space-y-6">
          <EvidenceTrustGraph
            graph={portfolioTrustGraph}
            title="Portfolio Evidence Trust Graph (Products · Evidence · Suppliers · Notices)"
          />

          {/* Uploaded Evidence Trust & Reviewer Queue */}
          <section className="tn-panel rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Uploaded Evidence Vault &amp; Cryptographic Verification Queue ({evidenceRecords.length})
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
                  {evidenceTrustSummary.trustStatusBanner}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                <span className="px-2 py-1 rounded border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  {evidenceTrustSummary.humanVerifiedCount} Verified
                </span>
                <span className="px-2 py-1 rounded border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                  {evidenceTrustSummary.uploadedUnverifiedCount} Unverified
                </span>
                <span className="px-2 py-1 rounded border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-cyan-300">
                  {evidenceTrustSummary.underReviewCount} In Review
                </span>
                {evidenceTrustSummary.expiredCount > 0 && (
                  <span className="px-2 py-1 rounded border border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300">
                    {evidenceTrustSummary.expiredCount} Expired
                  </span>
                )}
              </div>
            </div>

            {evidenceTrustSummary.hasUnverifiedOnly && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                <span>
                  Vault contains uploaded documents only — none have received human reviewer sign-off yet.
                </span>
              </div>
            )}

            {evidenceRecords.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-muted)]">
                No cryptographic evidence documents uploaded yet. Attach receipts or test lab PDFs inside any Product Dossier &rarr; Evidence tab.
              </p>
            ) : (
              <div className="divide-y divide-[var(--tn-border)] text-xs">
                {evidenceRecords.map((rec) => {
                  const expiry = evaluateEvidenceExpiry(rec.expiresAt);
                  const product = products.find((p) => p.id === rec.productId);
                  const busy = updatingEvidenceId === rec.id;
                  return (
                    <div key={rec.id} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--tn-text-primary)]">{rec.title}</span>
                          <span className="px-2 py-0.5 text-[10px] font-mono rounded border border-[var(--tn-border)] text-[var(--tn-text-secondary)] uppercase">
                            {EVIDENCE_STATE_LABELS[rec.verificationState]}
                          </span>
                          {expiry.expired && (
                            <span className="px-2 py-0.5 text-[10px] font-mono rounded border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300">
                              Expired {rec.expiresAt}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--tn-text-muted)] font-mono tabular-nums">
                          {EVIDENCE_DOC_TYPE_LABELS[rec.docType]} · SHA-256 {rec.sha256Digest.slice(0, 14)}…
                          {product ? ` · Product: ${product.name}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {rec.verificationState === 'uploaded_unverified' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              transitionEvidenceMutation.mutate({ record: rec, nextState: 'under_review' })
                            }
                            className="px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-cyan-300 bg-sky-500/10 border border-sky-500/35 hover:bg-sky-500/20 rounded"
                          >
                            Submit for Review
                          </button>
                        )}
                        {isPrivileged && rec.verificationState !== 'human_verified' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              transitionEvidenceMutation.mutate({ record: rec, nextState: 'human_verified' })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/35 hover:bg-emerald-500/20 rounded"
                          >
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Verify
                          </button>
                        )}
                        {isPrivileged && rec.verificationState !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              transitionEvidenceMutation.mutate({ record: rec, nextState: 'rejected' })
                            }
                            className="px-2.5 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/35 hover:bg-red-500/20 rounded"
                          >
                            Reject
                          </button>
                        )}
                        <Link
                          to={`/vault/${rec.productId}?tab=evidence`}
                          className="text-[11px] font-medium text-blue-600 dark:text-cyan-400 hover:underline"
                        >
                          Open Vault
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Provenance Distribution Grid */}
          <section className="tn-panel rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-3">
              Provenance Source Classification
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {(Object.keys(PROVENANCE_LABELS) as ProvenanceClassification[])
                .filter((k) => audit.provenanceCounts[k] > 0)
                .map((key) => (
                  <div key={key} className="p-3 rounded-lg tn-panel-elevated">
                    <p className="text-[var(--tn-text-secondary)]">{PROVENANCE_LABELS[key]}</p>
                    <p className="font-mono text-lg font-bold text-[var(--tn-text-primary)] tabular-nums mt-0.5">
                      {audit.provenanceCounts[key]}
                    </p>
                  </div>
                ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Contradiction & Anomaly Engine */}
            <section className="lg:col-span-7 tn-panel rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Cross-Domain Contradictions &amp; Missing Evidence
                </h2>
                <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                  {audit.contradictions.length} flag(s)
                </span>
              </div>

              {audit.contradictions.length === 0 ? (
                <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    No cross-domain firmware drift, missing obligation notes, or unactioned recall matches detected.
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  {audit.contradictions.map((c) => (
                    <div
                      key={c.id}
                      className={`p-4 rounded-lg border text-xs space-y-1.5 ${
                        c.severity === 'critical'
                          ? 'bg-red-500/10 border-red-500/30'
                          : 'bg-amber-500/10 border-amber-500/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--tn-text-primary)] flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
                          {c.title}
                        </span>
                        <span className="font-mono uppercase text-[11px] text-[var(--tn-text-secondary)]">{c.severity}</span>
                      </div>
                      <p className="text-[var(--tn-text-secondary)]">{c.detail}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[var(--tn-text-muted)]">{c.recommendedResolution}</span>
                        {c.productId && (
                          <Link
                            to={`/vault/${c.productId}`}
                            className="text-blue-600 dark:text-cyan-400 font-medium hover:underline whitespace-nowrap shrink-0"
                          >
                            Inspect Product
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Expiry & Support Window Watch */}
            <section className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Expiry &amp; Support Window Watch
                </h2>
                <Clock className="w-4 h-4 text-[var(--tn-text-muted)]" aria-hidden="true" />
              </div>

              {audit.expiryWatch.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-secondary)]">
                  No warranties, firmware support windows, or regulatory obligations are approaching expiry within the monitored window.
                </p>
              ) : (
                <div className="divide-y divide-[var(--tn-border)] text-xs">
                  {audit.expiryWatch.map((item) => (
                    <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--tn-text-primary)] truncate">{item.label}</p>
                        <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                          {item.kind.replace(/_/g, ' ')} · Due {item.dueDate}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                          item.expired
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.expired
                          ? `${Math.abs(item.daysRemaining)}d overdue`
                          : `${item.daysRemaining}d left`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Searchable Evidence Vault Table */}
          <section className="tn-panel rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Unified Evidence Ledger ({filteredEvidence.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={evidenceSearch}
                  onChange={(e) => setEvidenceSearch(e.target.value)}
                  placeholder="Search reference or title..."
                  aria-label="Search evidence ledger"
                  className="px-3 py-1.5 text-xs tn-input rounded-lg"
                />
                <select
                  aria-label="Filter evidence by domain"
                  value={evidenceDomainFilter}
                  onChange={(e) =>
                    setEvidenceDomainFilter(e.target.value as 'all' | EvidenceVaultItem['domain'])
                  }
                  className="px-2.5 py-1.5 text-xs tn-input rounded-lg"
                >
                  <option value="all">All Domains</option>
                  <option value="safety_notice">Safety Notices</option>
                  <option value="engineering_req">Requirements</option>
                  <option value="cyber_sbom">Cyber SBOMs</option>
                  <option value="regulatory_doc">Regulations</option>
                  <option value="regulatory_obligation">Obligations</option>
                  <option value="lifecycle">Lifecycle Events</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                    <th className="py-2 pr-3 font-medium">Reference</th>
                    <th className="py-2 pr-3 font-medium">Record</th>
                    <th className="py-2 pr-3 font-medium">Provenance</th>
                    <th className="py-2 pr-3 font-medium">State</th>
                    <th className="py-2 font-medium">Recorded</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tn-border)]">
                  {filteredEvidence.slice(0, 40).map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-500/5 transition-colors">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-[var(--tn-text-primary)] whitespace-nowrap">
                        {ev.referenceCode}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-[var(--tn-text-primary)]">{ev.title}</p>
                        <p className="text-[var(--tn-text-muted)] line-clamp-1">{ev.evidenceSummary}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--tn-text-secondary)] whitespace-nowrap">
                        {PROVENANCE_LABELS[ev.provenance]}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[var(--tn-text-secondary)] whitespace-nowrap">{ev.verificationState}</td>
                      <td className="py-2.5 font-mono text-[var(--tn-text-muted)] tabular-nums whitespace-nowrap">
                        {ev.recordedAt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'reporting' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Explainable 5-Pillar Readiness Breakdown */}
          <section className="lg:col-span-7 tn-panel rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Explainable Portfolio Readiness Breakdown
              </h2>
              <p className="text-xs text-[var(--tn-text-secondary)] mt-1">
                Every metric reflects exact database coverage ratios without opaque composite scores. {audit.disclosure}
              </p>
            </div>

            <div className="space-y-4">
              {audit.readinessPillars.map((pillar) => (
                <div key={pillar.id} className="p-4 rounded-xl tn-panel-elevated space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--tn-text-primary)]">{pillar.label}</span>
                    <span className="font-mono text-xs font-semibold text-[var(--tn-text-secondary)] tabular-nums">
                      {pillar.coveragePct}% · {pillar.statusLabel}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        pillar.coveragePct >= 80
                          ? 'bg-emerald-500'
                          : pillar.coveragePct >= 50
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                      }`}
                      style={{ width: `${pillar.coveragePct}%` }}
                    />
                  </div>
                  <p className="text-xs text-[var(--tn-text-secondary)]">{pillar.explanation}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Right: Portable Intelligence Export Studio */}
          <section className="lg:col-span-5 tn-panel rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Portable Reporting &amp; Dossier Studio
            </h2>
            <p className="text-xs text-[var(--tn-text-secondary)]">
              Exports are generated locally from your authorized records with CSV formula-injection neutralization and zero external scripts.
            </p>

            {exportNotice && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
                {exportNotice}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  const csv = generatePortfolioCsvReport({ products, cyberPassports, bomNodes });
                  triggerDownload('tracenest_portfolio_inventory.csv', csv, 'text/csv;charset=utf-8');
                  setExportNotice('Exported Portfolio Inventory CSV (formula-safe RFC 4180).');
                }}
                className="w-full flex items-center justify-between px-4 py-3 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg transition-colors"
              >
                <span className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  Export Portfolio Inventory (CSV)
                </span>
                <Download className="w-3.5 h-3.5 text-[var(--tn-text-muted)] shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const csv = generateSupplierCsvReport(network);
                  triggerDownload('tracenest_supplier_risk.csv', csv, 'text/csv;charset=utf-8');
                  setExportNotice('Exported Supplier Concentration & Risk Ledger CSV.');
                }}
                className="w-full flex items-center justify-between px-4 py-3 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Network className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  Export Supplier Risk Ledger (CSV)
                </span>
                <Download className="w-3.5 h-3.5 text-[var(--tn-text-muted)] shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const payload = JSON.stringify(
                    {
                      exportedAt: new Date().toISOString(),
                      disclosure: audit.disclosure,
                      readinessPillars: audit.readinessPillars,
                      supplierNetwork: network,
                      contradictions: audit.contradictions,
                      expiryWatch: audit.expiryWatch,
                      evidenceItems: audit.items,
                    },
                    null,
                    2,
                  );
                  triggerDownload('tracenest_evidence_manifest.json', payload, 'application/json');
                  setExportNotice('Exported Full Provenance & Evidence Manifest JSON.');
                }}
                className="w-full flex items-center justify-between px-4 py-3 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg transition-colors"
              >
                <span className="flex items-center gap-2">
                  <FileCode2 className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  Export Evidence &amp; Provenance Manifest (JSON)
                </span>
                <Download className="w-3.5 h-3.5 text-[var(--tn-text-muted)] shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const html = generatePortfolioHtmlReport({ products, network, audit });
                  triggerDownload('tracenest_portfolio_brief.html', html, 'text/html;charset=utf-8');
                  setExportNotice('Exported Offline Print-Ready HTML Portfolio Brief.');
                }}
                className="w-full flex items-center justify-between px-4 py-3 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Export Offline Portfolio Brief (HTML)
                </span>
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
