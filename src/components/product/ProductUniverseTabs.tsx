import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bot,
  Box,
  Building2,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  FlaskConical,
  GitBranch,
  History,
  Layers,
  Leaf,
  MessageSquarePlus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  Wrench,
} from 'lucide-react';
import { GeometricLoader } from '../StatePrimitives';
import { MatchStatusSignal, NoticeVerificationSignal } from '../StatusSignals';
import { validateGtinBarcode, HORIZON_AGENTS } from '../../lib/horizon';
import {
  buildManufacturerIntelligenceProfile,
  buildProductSustainabilitySummary,
  buildUnifiedProductDigitalThread,
  computeProductPassportCompleteness,
} from '../../lib/singularityV11';
import { buildEvidenceTrustGraph } from '../../lib/v14Dominion';
import { safeExternalHref } from '../../lib/security';
import { EvidenceTrustGraph } from '../EvidenceTrustGraph';
import { EvidenceTrustPanel, type CreateEvidenceInput } from './EvidenceTrustPanel';
import type {
  BomNode,
  CyberPassport,
  DppInteroperabilityEnvelope,
  EngineeringChangeOrder,
  EvidenceRecord,
  EvidenceVerificationState,
  HorizonAgentId,
  LifecycleStage,
  MaterialDeclaration,
  PassportShareSettings,
  Product,
  ProductCollaborationNote,
  ProductCollaborationStatus,
  ProductLifecycleEvent,
  ProductMatch,
  ProductRequirement,
  RecallActionOutcome,
  RecallActionRecord,
  RecallActionStage,
  RecallNotice,
  ServiceSparePartRecord,
  TestLabReport,
  UserRole,
} from '../../types/tracenest';

const SpatialDigitalTwinCanvas = lazy(() =>
  import('../SpatialDigitalTwinCanvas').then((m) => ({
    default: m.SpatialDigitalTwinCanvas,
  })),
);

export type ProductUniverseTabId =
  | 'overview'
  | 'identity'
  | 'specifications'
  | 'components'
  | 'materials'
  | 'suppliers'
  | 'manufacturers'
  | 'digital_passport'
  | 'lifecycle'
  | 'evidence'
  | 'safety'
  | 'warranty'
  | 'maintenance'
  | 'sustainability'
  | 'engineering'
  | 'ai_insights'
  | 'history';

export const PRODUCT_UNIVERSE_TABS: Array<{ id: ProductUniverseTabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'identity', label: 'Identity' },
  { id: 'specifications', label: 'Specifications' },
  { id: 'components', label: 'Components' },
  { id: 'materials', label: 'Materials' },
  { id: 'suppliers', label: 'Suppliers' },
  { id: 'manufacturers', label: 'Manufacturers' },
  { id: 'digital_passport', label: 'Digital Passport' },
  { id: 'lifecycle', label: 'Lifecycle' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'safety', label: 'Safety' },
  { id: 'warranty', label: 'Warranty' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'sustainability', label: 'Sustainability' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'ai_insights', label: 'AI Insights' },
  { id: 'history', label: 'History' },
];

export function isValidProductTab(value: string | null): value is ProductUniverseTabId {
  return Boolean(value && PRODUCT_UNIVERSE_TABS.some((t) => t.id === value));
}

const LIFECYCLE_STAGES: LifecycleStage[] = [
  'PURCHASE',
  'REGISTRATION',
  'WARRANTY',
  'MAINTENANCE',
  'REPAIR',
  'SAFETY_MONITORING',
  'RESOLUTION',
  'DISPOSAL',
];

const RECALL_ACTION_STAGES: Array<{ value: RecallActionStage; label: string }> = [
  { value: 'ALERT_RECEIVED', label: '1. Alert Received' },
  { value: 'NOTICE_REVIEWED', label: '2. Notice Reviewed' },
  { value: 'PRODUCT_IDENTIFIED', label: '3. Product Identified' },
  { value: 'MANUFACTURER_CONTACTED', label: '4. Manufacturer Contacted' },
  { value: 'ACTION_REQUESTED', label: '5. Action Requested' },
  { value: 'RESOLUTION_RECORDED', label: '6. Resolution Recorded' },
];

const RECALL_OUTCOMES: Array<{ value: RecallActionOutcome; label: string }> = [
  { value: 'pending', label: 'Pending Review' },
  { value: 'information_requested', label: 'Information Requested' },
  { value: 'manufacturer_contacted', label: 'Manufacturer Contacted' },
  { value: 'repair_requested', label: 'Repair Requested' },
  { value: 'replacement_requested', label: 'Replacement Requested' },
  { value: 'refund_requested', label: 'Refund Requested' },
  { value: 'product_returned', label: 'Product Returned' },
  { value: 'no_further_action', label: 'No Further Action Needed' },
];

function provenanceLabel(provenance: string): string {
  switch (provenance) {
    case 'official_government_source':
      return 'Official Source';
    case 'verified_manufacturer_source':
      return 'Manufacturer';
    case 'user_submitted_information':
      return 'Owner Submitted';
    case 'platform_generated_analysis':
      return 'Platform Record';
    default:
      return provenance;
  }
}

export interface ProductUniverseTabsProps {
  activeTab: ProductUniverseTabId;
  onSelectTab: (tab: ProductUniverseTabId) => void;
  product: Product;
  matches: ProductMatch[];
  notices: RecallNotice[];
  events: ProductLifecycleEvent[];
  actions: RecallActionRecord[];
  bomNodes: BomNode[];
  requirements: ProductRequirement[];
  ecos: EngineeringChangeOrder[];
  materials: MaterialDeclaration[];
  testLabReports: TestLabReport[];
  evidenceRecords: EvidenceRecord[];
  userRole?: UserRole;
  spareParts: ServiceSparePartRecord[];
  cyberPassport?: CyberPassport;
  cyberSupportEval: { status: string; label: string };
  warrantyEval: { status: string; label: string };
  warrantyWindow: { isExpiringSoon: boolean; daysRemaining: number | null; isExpired?: boolean };
  collaborationNotes: ProductCollaborationNote[];
  activeWorkspaceName: string;
  showTwinStudio: boolean;
  onToggleTwinStudio: () => void;
  onOpenQrPrintModal: () => void;
  onExportHtmlDossier: () => void;
  onDownloadWarrantyClaimPdf: () => void;
  // Safety recheck
  recheckPending: boolean;
  recheckFeedback: string | null;
  onRunRecheck: () => void;
  // Recall actions
  actionDrafts: Record<
    string,
    { stage: RecallActionStage; outcome: RecallActionOutcome; referenceNumber: string; notes: string }
  >;
  setActionDrafts: React.Dispatch<
    React.SetStateAction<
      Record<
        string,
        { stage: RecallActionStage; outcome: RecallActionOutcome; referenceNumber: string; notes: string }
      >
    >
  >;
  saveActionPending: boolean;
  savedNoticeActionId: string | null;
  onSaveRecallAction: (payload: {
    noticeId: string;
    stage: RecallActionStage;
    outcome: RecallActionOutcome;
    notes: string;
    referenceNumber?: string;
    existingActionId?: string;
  }) => void;
  // QR Passport sharing
  shareSettings: PassportShareSettings;
  setShareSettings: React.Dispatch<React.SetStateAction<PassportShareSettings>>;
  sharePending: boolean;
  revokePending: boolean;
  onSharePassport: () => void;
  onRevokePassport: () => void;
  qrDataUrl: string | null;
  publicUrl: string;
  copiedLink: boolean;
  onCopyShareLink: () => void;
  dppEnvelope: DppInteroperabilityEnvelope | null;
  // Lifecycle form
  evtStage: LifecycleStage;
  setEvtStage: (v: LifecycleStage) => void;
  evtTitle: string;
  setEvtTitle: (v: string) => void;
  evtDate: string;
  setEvtDate: (v: string) => void;
  evtProvider: string;
  setEvtProvider: (v: string) => void;
  evtCost: string;
  setEvtCost: (v: string) => void;
  evtDescription: string;
  setEvtDescription: (v: string) => void;
  evtError: string | null;
  setEvtError: (v: string | null) => void;
  addEventPending: boolean;
  onAddLifecycleEvent: () => void;
  // Collaboration notes
  onAddCollaborationNote: (input: { note: string; assignee?: string; workspaceName?: string }) => Promise<void>;
  onUpdateCollaborationStatus: (noteId: string, status: ProductCollaborationStatus) => Promise<void>;
  addingCollabNote: boolean;
  // Cryptographic Evidence Vault
  onCreateEvidence: (input: CreateEvidenceInput) => Promise<void>;
  onTransitionEvidence: (
    record: EvidenceRecord,
    nextState: EvidenceVerificationState,
    reviewerNotes?: string,
  ) => Promise<void>;
  onDeleteEvidence: (record: EvidenceRecord) => Promise<void>;
  creatingEvidence?: boolean;
  updatingEvidenceId?: string | null;
}

export function ProductUniverseTabs(props: ProductUniverseTabsProps) {
  const {
    activeTab,
    onSelectTab,
    product,
    matches,
    notices,
    events,
    actions,
    bomNodes,
    requirements,
    ecos,
    materials,
    testLabReports,
    evidenceRecords,
    userRole,
    spareParts,
    cyberPassport,
    cyberSupportEval,
    warrantyEval,
    warrantyWindow,
    collaborationNotes,
    activeWorkspaceName,
    showTwinStudio,
    onToggleTwinStudio,
    onOpenQrPrintModal,
    onExportHtmlDossier,
    onDownloadWarrantyClaimPdf,
    recheckPending,
    recheckFeedback,
    onRunRecheck,
    actionDrafts,
    setActionDrafts,
    saveActionPending,
    savedNoticeActionId,
    onSaveRecallAction,
    shareSettings,
    setShareSettings,
    sharePending,
    revokePending,
    onSharePassport,
    onRevokePassport,
    qrDataUrl,
    publicUrl,
    copiedLink,
    onCopyShareLink,
    dppEnvelope,
    evtStage,
    setEvtStage,
    evtTitle,
    setEvtTitle,
    evtDate,
    setEvtDate,
    evtProvider,
    setEvtProvider,
    evtCost,
    setEvtCost,
    evtDescription,
    setEvtDescription,
    evtError,
    setEvtError,
    addEventPending,
    onAddLifecycleEvent,
    onAddCollaborationNote,
    onUpdateCollaborationStatus,
    addingCollabNote,
    onCreateEvidence,
    onTransitionEvidence,
    onDeleteEvidence,
    creatingEvidence,
    updatingEvidenceId,
  } = props;

  const [collabDraftNote, setCollabDraftNote] = useState('');
  const [collabDraftAssignee, setCollabDraftAssignee] = useState('');
  const [collabError, setCollabError] = useState<string | null>(null);

  const gtinCheck = product.barcode ? validateGtinBarcode(product.barcode) : null;

  const getDraftForNotice = (noticeId: string, existing?: RecallActionRecord) =>
    actionDrafts[noticeId] ?? {
      stage: existing?.stage ?? 'ALERT_RECEIVED',
      outcome: existing?.outcome ?? 'pending',
      referenceNumber: existing?.referenceNumber ?? '',
      notes: existing?.notes ?? '',
    };

  // Derive Suppliers dynamically from BOM + Spare Parts + Material declarations + Purchase seller
  const supplierRows = (() => {
    const map = new Map<
      string,
      {
        name: string;
        roles: Set<string>;
        bomParts: string[];
        hasRisk: boolean;
      }
    >();
    const add = (rawName: string | undefined, role: string, partLabel?: string, risk = false) => {
      const clean = (rawName || '').trim();
      if (!clean || clean === 'Unspecified') return;
      const existing = map.get(clean) || {
        name: clean,
        roles: new Set<string>(),
        bomParts: [],
        hasRisk: false,
      };
      existing.roles.add(role);
      if (partLabel && !existing.bomParts.includes(partLabel)) {
        existing.bomParts.push(partLabel);
      }
      if (risk) existing.hasRisk = true;
      map.set(clean, existing);
    };
    add(product.manufacturer, 'OEM Manufacturer');
    add(product.seller, 'Retail / Distributor');
    for (const node of bomNodes) {
      add(
        node.supplierName,
        'BOM Component Supplier',
        `${node.partNumber} (${node.name})`,
        node.lifecycleState === 'single_source_risk' || node.lifecycleState === 'eol',
      );
    }
    for (const mat of materials) {
      add(mat.supplierName, `Material (${mat.originCountry})`, mat.materialCode);
    }
    for (const sp of spareParts) {
      add(sp.supplierName, 'Spare Parts Provider', sp.partCode);
    }
    return Array.from(map.values());
  })();

  const serviceEvents = events.filter(
    (e) => e.stage === 'MAINTENANCE' || e.stage === 'REPAIR' || e.stage === 'WARRANTY',
  );

  const recommendedAgents: HorizonAgentId[] = [
    'DPP_AUDITOR',
    'MAINTENANCE',
    'WARRANTY_CLAIMS',
    'GUARDIAN',
    'ENGINEER',
    'CYBER',
  ];

  const passportCompleteness = computeProductPassportCompleteness({
    product,
    bomNodes,
    requirements,
    materials,
    testLabReports,
    cyberPassport,
    events,
  });

  const manufacturerProfile = buildManufacturerIntelligenceProfile({
    product,
    notices,
    materials,
    bomNodes,
    cyberPassport,
  });

  const sustainabilitySummary = buildProductSustainabilitySummary({
    product,
    materials,
    bomNodes,
    spareParts,
    events,
  });

  const digitalThread = buildUnifiedProductDigitalThread({
    product,
    bomNodes,
    requirements,
    ecos,
    materials,
    testLabReports,
    spareParts,
    cyberPassport,
    matches,
    actions,
    events,
  });

  const evidenceTrustGraph = buildEvidenceTrustGraph({
    product,
    requirements,
    bomNodes,
    evidenceRecords,
    testLabReports,
    cyberPassport,
    matches,
    notices,
    actions,
  });

  const badgeCountForTab = (tabId: ProductUniverseTabId): number => {
    switch (tabId) {
      case 'components':
        return bomNodes.length;
      case 'specifications':
        return requirements.length;
      case 'materials':
        return materials.length;
      case 'suppliers':
        return supplierRows.length;
      case 'manufacturers':
        return manufacturerProfile.matchingPublishedNotices.length;
      case 'lifecycle':
        return events.length;
      case 'evidence':
        return evidenceRecords.length + testLabReports.length;
      case 'safety':
        return matches.length;
      case 'sustainability':
        return materials.length + spareParts.length;
      case 'engineering':
        return ecos.length;
      case 'history':
        return collaborationNotes.length;
      default:
        return 0;
    }
  };

  return (
    <div className="space-y-6">
      {/* 17-Tab Universe Navigation Bar */}
      <nav aria-label="Product Intelligence Universe Tabs" className="tn-panel rounded-xl p-2">
        <div role="tablist" className="flex md:flex-wrap items-center gap-1.5 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
          {PRODUCT_UNIVERSE_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const count = badgeCountForTab(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`universe-tab-${tab.id}`}
                aria-selected={active}
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:bg-[var(--tn-surface-elevated)]'
                }`}
              >
                <span>{tab.label}</span>
                {count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--tn-surface-elevated)] text-[var(--tn-text-muted)]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* V19 Context-Aware Product Digital Thread Strip */}
        <div
          aria-label="Product Entity Thread"
          className="mt-2 pt-2 border-t border-[var(--tn-border)] flex flex-wrap items-center justify-between gap-2 px-1"
        >
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            <span className="font-mono uppercase tracking-[0.14em] text-[var(--tn-text-muted)] mr-1">
              Thread
            </span>
            {(
              [
                { id: 'overview', label: 'Product', count: 0 },
                { id: 'components', label: 'Components', count: bomNodes.length },
                { id: 'evidence', label: 'Evidence', count: evidenceRecords.length + testLabReports.length },
                { id: 'digital_passport', label: 'Digital Passport', count: 0 },
                { id: 'warranty', label: 'Warranty', count: 0 },
                { id: 'safety', label: 'Safety & Recall', count: matches.length },
                { id: 'suppliers', label: 'Suppliers', count: supplierRows.length },
              ] as Array<{ id: ProductUniverseTabId; label: string; count: number }>
            ).map((step, idx, arr) => {
              const isCurrent = activeTab === step.id;
              return (
                <div key={step.id} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectTab(step.id)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
                      isCurrent
                        ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-semibold border border-cyan-500/30'
                        : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:bg-[var(--tn-surface-elevated)]'
                    }`}
                  >
                    <span>{step.label}</span>
                    {step.count > 0 && (
                      <span className="font-mono text-[10px] text-[var(--tn-text-muted)]">
                        ({step.count})
                      </span>
                    )}
                  </button>
                  {idx < arr.length - 1 && (
                    <ChevronRight className="w-3 h-3 text-[var(--tn-text-muted)]" aria-hidden="true" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <Link
              to="/engineering"
              className="inline-flex items-center gap-1 text-[var(--tn-text-secondary)] hover:text-cyan-500 transition-colors whitespace-nowrap"
            >
              <Cpu className="w-3 h-3" aria-hidden="true" />
              Engineering Workbench
            </Link>
            <span className="text-[var(--tn-border)]" aria-hidden="true">·</span>
            <Link
              to="/radar"
              className="inline-flex items-center gap-1 text-[var(--tn-text-secondary)] hover:text-cyan-500 transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="w-3 h-3" aria-hidden="true" />
              Recall Radar
            </Link>
          </div>
        </div>
      </nav>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Interactive 3D Product Inspection Studio */}
          <section className="tn-panel rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Box className="w-4 h-4 text-[var(--tn-cyan)] shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                    7-Mode Spatial Digital Twin Studio
                  </h2>
                  <p className="text-xs text-[var(--tn-text-muted)]">
                    {bomNodes.length > 0
                      ? `Interactive exploded assembly & telemetry mapped from ${bomNodes.length} BOM node(s).`
                      : 'Interactive procedural enclosure inspection studio (illustrative assembly when no BOM is linked).'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleTwinStudio}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Box className="w-3.5 h-3.5" aria-hidden="true" />
                {showTwinStudio ? 'Hide 3D Studio' : 'Launch 3D Studio'}
              </button>
            </div>

            {showTwinStudio && (
              <Suspense
                fallback={
                  <div className="h-[460px] rounded-xl border border-[var(--tn-border)] bg-[#060b18] flex items-center justify-center">
                    <GeometricLoader variant="scene" label="Initializing 7-Mode Spatial Digital Twin..." />
                  </div>
                }
              >
                <SpatialDigitalTwinCanvas product={product} bomNodes={bomNodes} />
              </Suspense>
            )}
          </section>

          {/* Overview Quick Telemetry Matrix */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => onSelectTab('safety')}
              className="tn-panel rounded-xl p-4 text-left hover:border-cyan-400/50 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between text-xs text-[var(--tn-text-muted)]">
                <span>Recall &amp; Safety</span>
                <ShieldAlert className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              </div>
              <MatchStatusSignal status={product.highestMatchStatus} />
              <p className="text-xs text-[var(--tn-text-secondary)] font-mono tabular-nums">
                {matches.length} evaluated notice match(es)
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('warranty')}
              className="tn-panel rounded-xl p-4 text-left hover:border-cyan-400/50 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between text-xs text-[var(--tn-text-muted)]">
                <span>Warranty Window</span>
                <FileCheck2 className="w-4 h-4 text-amber-500" aria-hidden="true" />
              </div>
              <p className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">{warrantyEval.label}</p>
              <p className="text-xs text-[var(--tn-text-secondary)] font-mono tabular-nums">
                Expires {product.warrantyExpiryDate || 'Unrecorded'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('components')}
              className="tn-panel rounded-xl p-4 text-left hover:border-cyan-400/50 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between text-xs text-[var(--tn-text-muted)]">
                <span>Engineering &amp; BOM</span>
                <Layers className="w-4 h-4 text-sky-500" aria-hidden="true" />
              </div>
              <p className="font-display text-sm font-semibold text-[var(--tn-text-primary)] tabular-nums">
                {bomNodes.length} BOM · {requirements.length} Req · {ecos.length} ECO
              </p>
              <p className="text-xs text-[var(--tn-text-secondary)]">
                Inspect hierarchy, materials &amp; suppliers
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('history')}
              className="tn-panel rounded-xl p-4 text-left hover:border-cyan-400/50 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between text-xs text-[var(--tn-text-muted)]">
                <span>Team Collaboration</span>
                <MessageSquarePlus className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              </div>
              <p className="font-display text-sm font-semibold text-[var(--tn-text-primary)] tabular-nums">
                {collaborationNotes.length} Thread Note(s)
              </p>
              <p className="text-xs text-[var(--tn-text-secondary)]">
                {collaborationNotes.filter((n) => n.status !== 'resolved').length} open · {events.length} timeline events
              </p>
            </button>
          </div>

          {/* Unified Digital Thread & Claim-to-Evidence Matrix */}
          <section className="tn-panel rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Unified Product Digital Thread &amp; Evidence Traceability
                </h3>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Live cross-module graph links across Identity, Manufacturer, Requirements, BOM, Materials, Cyber, and Recall Evidence.
                </p>
              </div>
              <span className="font-mono text-xs text-[var(--tn-text-secondary)] tabular-nums">
                {digitalThread.linkedStageCount}/{digitalThread.stages.length} stages populated ·{' '}
                {passportCompleteness.overallCompletenessPct}% completeness
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {digitalThread.stages.map((st) => (
                <Link
                  key={st.id}
                  to={st.targetRoute}
                  className="tn-panel-elevated rounded-lg p-3.5 hover:border-cyan-400/50 transition-colors space-y-1.5 block"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--tn-text-primary)]">{st.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        st.status === 'linked'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : st.status === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[var(--tn-text-muted)]'
                      }`}
                    >
                      {st.countLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] truncate">{st.summary}</p>
                </Link>
              ))}
            </div>

            {digitalThread.claimToEvidenceGaps.length > 0 && (
              <div className="pt-3 border-t border-[var(--tn-border)] space-y-2">
                <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
                  Detected Evidence &amp; Provenance Gaps ({digitalThread.claimToEvidenceGaps.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  {digitalThread.claimToEvidenceGaps.map((gap) => (
                    <div
                      key={gap.id}
                      className="tn-panel-elevated rounded-lg p-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-semibold text-[var(--tn-text-primary)]">{gap.title}</p>
                        <p className="text-[11px] text-[var(--tn-text-secondary)] leading-relaxed">{gap.detail}</p>
                      </div>
                      <Link
                        to={gap.targetRoute}
                        className="text-[11px] font-medium text-sky-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        Resolve
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: IDENTITY */}
      {activeTab === 'identity' && (
        <section className="tn-panel rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Canonical Product Identity &amp; Serial Registry
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Public catalog identifiers and private owner-vaulted serial/lot metadata.
              </p>
            </div>
            {gtinCheck && (
              <span
                className={`px-2.5 py-1 text-xs font-mono rounded-md border ${
                  gtinCheck.validCheckDigit
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30'
                }`}
              >
                {gtinCheck.validCheckDigit
                  ? `Valid ${gtinCheck.format} Check Digit`
                  : gtinCheck.validFormat
                    ? `Check digit mismatch (expected ${gtinCheck.expectedCheckDigit})`
                    : 'Invalid GTIN length'}
              </span>
            )}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            {[
              ['Brand', product.brand],
              ['Manufacturer', product.manufacturer || 'Not recorded'],
              ['Category', product.category],
              ['Collection', product.collectionName || 'Unassigned'],
              ['Room / Location', product.roomLocation || 'Not assigned'],
              ['Barcode / GTIN', product.barcode || 'Not recorded'],
              ['Model Number', product.modelNumber || 'Not recorded'],
              ['Serial Number (private)', product.serialNumber || 'Not recorded'],
              ['Batch Number', product.batchNumber || 'Not recorded'],
              ['Lot Number', product.lotNumber || 'Not recorded'],
              ['Last Safety Check', product.lastCheckedAt ? product.lastCheckedAt.slice(0, 19).replace('T', ' ') : 'Pending'],
            ].map(([label, val]) => (
              <div key={label} className="tn-panel-elevated rounded-lg p-3.5">
                <dt className="text-xs text-[var(--tn-text-muted)]">{label}</dt>
                <dd className="font-mono text-xs sm:text-sm font-medium text-[var(--tn-text-primary)] mt-1 break-all tabular-nums">
                  {val}
                </dd>
              </div>
            ))}
          </dl>

          {product.notes && (
            <div className="pt-4 border-t border-[var(--tn-border)]">
              <p className="text-xs font-medium text-[var(--tn-text-muted)] mb-1">Owner Notes (private)</p>
              <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">{product.notes}</p>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: SPECIFICATIONS */}
      {activeTab === 'specifications' && (
        <section className="tn-panel rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Technical Specifications &amp; MBSE Requirements
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Linked regulatory, safety, thermal, and functional requirements traced to this product.
              </p>
            </div>
            <Link
              to={`/engineering?productId=${encodeURIComponent(product.id)}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg"
            >
              <GitBranch className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
              Open MBSE Workbench
            </Link>
          </div>

          {requirements.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">
              No MBSE requirements linked to this product yet. Add requirements inside the Engineering Workbench.
            </p>
          ) : (
            <div className="space-y-3">
              {requirements.map((req) => (
                <div key={req.id} className="tn-panel-elevated rounded-lg p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[var(--tn-cyan)]">
                      {req.reqCode} · {req.reqType.toUpperCase()}
                    </span>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="px-2 py-0.5 rounded bg-slate-500/15 text-[var(--tn-text-primary)]">
                        {req.priority}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-cyan-300">
                        {req.status}
                      </span>
                    </div>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">{req.title}</h3>
                  <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">{req.description}</p>
                  <p className="text-[11px] font-mono text-[var(--tn-text-muted)]">
                    Linked BOM nodes: {req.linkedBomIds.length} · Provenance: {provenanceLabel(req.provenance)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: COMPONENTS (BOM) */}
      {activeTab === 'components' && (
        <section className="tn-panel rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Multi-Level Bill of Materials (BOM)
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Physical assemblies, PCBs, embedded firmware nodes, and lifecycle risk status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!showTwinStudio) onToggleTwinStudio();
                onSelectTab('overview');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
            >
              <Box className="w-3.5 h-3.5" aria-hidden="true" />
              Inspect in 3D Twin
            </button>
          </div>

          {bomNodes.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">No BOM nodes recorded for this product yet.</p>
          ) : (
            <div className="overflow-x-auto border border-[var(--tn-border)] rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--tn-surface-elevated)] border-b border-[var(--tn-border)] font-mono text-[var(--tn-text-muted)]">
                  <tr>
                    <th className="py-2.5 px-3">Part #</th>
                    <th className="py-2.5 px-3">Component</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Rev</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3">Lifecycle State</th>
                    <th className="py-2.5 px-3">Supplier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tn-border)]">
                  {bomNodes.map((node) => (
                    <tr key={node.id} className="hover:bg-[var(--tn-surface-elevated)]">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[var(--tn-text-primary)]">{node.partNumber}</td>
                      <td className="py-2.5 px-3 text-[var(--tn-text-secondary)]">
                        <div>{node.name}</div>
                        {node.specNotes && (
                          <div className="text-[11px] text-[var(--tn-text-muted)]">{node.specNotes}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono uppercase text-[var(--tn-text-muted)]">{node.nodeType}</td>
                      <td className="py-2.5 px-3 font-mono text-[var(--tn-text-primary)]">{node.revision}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--tn-text-primary)]">
                        {node.quantity} {node.unit}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            node.lifecycleState === 'eol'
                              ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                              : node.lifecycleState === 'single_source_risk' || node.lifecycleState === 'nrnd'
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {node.lifecycleState}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--tn-text-muted)]">{node.supplierName || 'Unspecified'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: MATERIALS */}
      {activeTab === 'materials' && (
        <section className="tn-panel rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Material Chemistry, Circularity &amp; Substances
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Recorded mass breakdown, recycled content, restricted substance screening, and origin provenance.
              </p>
            </div>
            <Link
              to="/titan"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
              Open Material Science Console
            </Link>
          </div>

          {materials.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">
              No material declarations recorded for this product yet. Log material chemistry in TITAN Singularity.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {materials.map((mat) => (
                <div key={mat.id} className="tn-panel-elevated rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[var(--tn-cyan)]">
                      {mat.materialCode} · {mat.materialClass}
                    </span>
                    <span className="px-2 py-0.5 rounded font-mono bg-slate-500/15 text-[var(--tn-text-primary)]">
                      {mat.reviewStatus}
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">{mat.materialName}</h3>
                  <div className="grid grid-cols-3 gap-2 font-mono tabular-nums pt-1">
                    <div>
                      <span className="text-[var(--tn-text-muted)] block">Mass</span>
                      <span className="text-[var(--tn-text-primary)]">{mat.massGrams} g</span>
                    </div>
                    <div>
                      <span className="text-[var(--tn-text-muted)] block">Recycled</span>
                      <span className="text-emerald-600 dark:text-emerald-300">{mat.recycledPct}%</span>
                    </div>
                    <div>
                      <span className="text-[var(--tn-text-muted)] block">Recyclable</span>
                      <span className="text-sky-600 dark:text-cyan-300">{mat.recyclablePct}%</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--tn-text-muted)]">
                    Supplier: {mat.supplierName} ({mat.originCountry}) · Lot {mat.supplierLotCode}
                  </p>
                  {mat.restrictedSubstances.length > 0 && (
                    <div className="pt-2 border-t border-[var(--tn-border)] text-[11px] text-amber-700 dark:text-amber-300">
                      Screened substances:{' '}
                      {mat.restrictedSubstances
                        .map((s) => `${s.substanceName} (${s.concentrationPct}% · ${s.status})`)
                        .join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 6: SUPPLIERS */}
      {activeTab === 'suppliers' && (
        <section className="tn-panel rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Supply Chain &amp; Vendor Lineage
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                OEM manufacturer, component suppliers, material sources, and single-source risk indicators.
              </p>
            </div>
            <Link
              to="/supply-chain"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg"
            >
              <Truck className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
              Control Tower View
            </Link>
          </div>

          {supplierRows.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">No supplier relationships linked to this product yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {supplierRows.map((sup) => (
                <div key={sup.name} className="tn-panel-elevated rounded-xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">{sup.name}</span>
                    {sup.hasRisk ? (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono">
                        Single-Source / EOL Exposure
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono">
                        Monitored
                      </span>
                    )}
                  </div>
                  <p className="text-[var(--tn-text-secondary)]">{Array.from(sup.roles).join(' · ')}</p>
                  {sup.bomParts.length > 0 && (
                    <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                      Parts: {sup.bomParts.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 7: MANUFACTURERS */}
      {activeTab === 'manufacturers' && (
        <section className="tn-panel rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                  Manufacturer Governance &amp; Origin Provenance
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Legal manufacturer attribution, recorded origin jurisdictions, lot codes, and published notices linked to this manufacturer or brand.
                </p>
              </div>
            </div>
            <Link
              to={`/vault/${product.id}/edit`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg whitespace-nowrap"
            >
              Update Attribution
            </Link>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <dt className="text-[var(--tn-text-muted)]">Legal OEM Manufacturer</dt>
              <dd className="font-semibold text-[var(--tn-text-primary)] mt-1">
                {manufacturerProfile.manufacturerName}
              </dd>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <dt className="text-[var(--tn-text-muted)]">Brand / Trade Name</dt>
              <dd className="font-semibold text-[var(--tn-text-primary)] mt-1">
                {manufacturerProfile.brandName}
              </dd>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <dt className="text-[var(--tn-text-muted)]">Recorded Origin Jurisdictions</dt>
              <dd className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1">
                {manufacturerProfile.recordedOriginCountries.join(', ') || 'Not recorded'}
              </dd>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <dt className="text-[var(--tn-text-muted)]">Recorded Lot / Batch Codes</dt>
              <dd className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1 tabular-nums">
                {manufacturerProfile.recordedLotCodes.join(', ') || 'Not recorded'}
              </dd>
            </div>
          </dl>

          {manufacturerProfile.provenanceGaps.length > 0 && (
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-1.5 text-xs">
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                Manufacturer Provenance Gaps Detected
              </p>
              <ul className="list-disc pl-5 text-amber-800 dark:text-amber-200 space-y-1">
                {manufacturerProfile.provenanceGaps.map((gap, i) => (
                  <li key={i}>{gap}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[var(--tn-text-primary)]">
              Published Safety Notices Associated with Brand / Manufacturer ({manufacturerProfile.matchingPublishedNotices.length})
            </h3>
            {manufacturerProfile.matchingPublishedNotices.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-muted)]">
                No published safety notices currently match this manufacturer or brand in the monitored dataset.
              </p>
            ) : (
              <div className="space-y-2.5">
                {manufacturerProfile.matchingPublishedNotices.map((n) => (
                  <div key={n.id} className="tn-panel-elevated rounded-lg p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[var(--tn-text-primary)]">
                        {n.noticeCode} · {n.title}
                      </p>
                      <p className="text-[var(--tn-text-muted)] mt-0.5">
                        {n.issuingAuthority} · Published {n.publicationDate}
                      </p>
                    </div>
                    <Link
                      to={`/radar/${n.id}`}
                      className="text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                    >
                      Inspect Notice
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 8: DIGITAL PASSPORT */}
      {activeTab === 'digital_passport' && (
        <div className="space-y-6">
          {/* Passport Completeness Breakdown */}
          <section className="tn-panel rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Digital Product Passport Completeness Breakdown
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  {passportCompleteness.nonComplianceDisclaimer}
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-[var(--tn-text-primary)] tabular-nums">
                {passportCompleteness.overallCompletenessPct}% Overall
              </span>
            </div>

            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="tn-panel-elevated rounded-lg p-3">
                <dt className="text-[var(--tn-text-muted)]">Mandatory Identity</dt>
                <dd className="font-mono font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
                  {passportCompleteness.completedMandatoryFields} / {passportCompleteness.totalMandatoryFields}
                </dd>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3">
                <dt className="text-[var(--tn-text-muted)]">Recommended Fields</dt>
                <dd className="font-mono font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
                  {passportCompleteness.completedRecommendedFields} / {passportCompleteness.totalRecommendedFields}
                </dd>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3">
                <dt className="text-[var(--tn-text-muted)]">Evidence Coverage</dt>
                <dd className="font-mono font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
                  {passportCompleteness.evidenceCoveragePct}% ({passportCompleteness.evidenceLinkCount}/{passportCompleteness.totalEvidenceDimensions})
                </dd>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3">
                <dt className="text-[var(--tn-text-muted)]">Data Freshness</dt>
                <dd className="font-mono font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
                  {passportCompleteness.freshnessStatus.toUpperCase()} ({passportCompleteness.daysSinceUpdate}d)
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {passportCompleteness.fieldChecks.map((fc) => (
                <div
                  key={fc.key}
                  className="tn-panel-elevated rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-[var(--tn-text-secondary)] truncate">{fc.label}</span>
                  <span
                    className={`font-mono text-[11px] truncate max-w-[140px] ${
                      fc.populated
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {fc.populated ? fc.valueSummary : 'Missing'}
                  </span>
                </div>
              ))}
            </div>
          </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Controlled QR Code Passport Sharing */}
          <section className="tn-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Digital Product Passport QR Sharing
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenQrPrintModal}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium tn-panel-elevated hover:border-cyan-400/50 rounded-md text-[var(--tn-text-primary)]"
              >
                <QrCode className="w-3 h-3 text-[var(--tn-cyan)]" aria-hidden="true" />
                Print Avery Label PDF
              </button>
            </div>

            <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">
              Generate a controlled public passport link for resale, warranty service, or emergency reference. Private identifiers (serial number, seller, purchase price, and notes) are always withheld.
            </p>

            <fieldset className="space-y-2 text-xs text-[var(--tn-text-secondary)] pt-1">
              <legend className="text-xs font-semibold text-[var(--tn-text-primary)] mb-1.5">
                Visible Fields on Public Passport
              </legend>
              {(
                [
                  ['showModelNumber', 'Include Model Number'],
                  ['showBatchNumber', 'Include Batch / Lot Number'],
                  ['showWarrantyStatus', 'Include Documented Warranty Status'],
                  ['showSafetyStatus', 'Include Safety Notice Match Status'],
                  ['showCategoryAndRoom', 'Include Collection & Room Location'],
                ] as Array<[keyof PassportShareSettings, string]>
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareSettings[key]}
                    onChange={(e) =>
                      setShareSettings((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 rounded border-slate-500 text-blue-600"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={sharePending}
                onClick={onSharePassport}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap disabled:opacity-60"
              >
                {sharePending
                  ? 'Updating...'
                  : product.passportShareId
                    ? 'Update Passport & QR'
                    : 'Enable Public QR Passport'}
              </button>
              {product.passportShareId && (
                <button
                  type="button"
                  disabled={revokePending}
                  onClick={onRevokePassport}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-lg whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Revoke Share Link
                </button>
              )}
            </div>

            {product.passportShareId && (
              <div className="pt-4 border-t border-[var(--tn-border)] space-y-3">
                {qrDataUrl && (
                  <div className="inline-block p-3 bg-white border border-slate-200 rounded-lg">
                    <img
                      src={qrDataUrl}
                      alt={`QR code for ${product.name} public passport`}
                      className="w-40 h-40 block"
                    />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={publicUrl}
                    aria-label="Public passport URL"
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono tn-input rounded-md"
                  />
                  <button
                    type="button"
                    onClick={onCopyShareLink}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-md whitespace-nowrap"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <Link
                  to={`/passport/${product.passportShareId}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline"
                >
                  Preview Public Passport View
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </Link>
              </div>
            )}
          </section>

          {/* GS1 Digital Link + W3C VC + Cyber Passport */}
          <div className="space-y-6">
            {dppEnvelope && (
              <section className="tn-panel rounded-xl p-6 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    GS1 Digital Link &amp; W3C VC Draft
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      const json = JSON.stringify(dppEnvelope.w3cVerifiableCredentialDraft, null, 2);
                      const blob = new Blob([json], { type: 'application/ld+json;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `tracenest-vc-draft-${product.id}.jsonld`;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      URL.revokeObjectURL(url);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium tn-panel-elevated hover:border-cyan-400/50 rounded-md text-[var(--tn-text-primary)]"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    Download W3C VC Draft
                  </button>
                </div>
                <div className="p-3 rounded-lg tn-panel-elevated space-y-2 font-mono text-[11px]">
                  <p className="text-[var(--tn-text-muted)]">
                    GS1 Digital Link:{' '}
                    <span className="text-[var(--tn-text-primary)] break-all">
                      {dppEnvelope.gs1DigitalLinkUri || dppEnvelope.missingForGs1.join('; ')}
                    </span>
                  </p>
                  <p className="text-[var(--tn-text-muted)]">
                    SHA-256 Digest:{' '}
                    <span className="text-sky-600 dark:text-cyan-300 break-all tabular-nums">
                      {dppEnvelope.sha256IntegrityDigest}
                    </span>
                  </p>
                </div>
                <p className="text-[11px] text-[var(--tn-text-muted)] leading-relaxed">
                  Unsigned export preview (W3C VC v2 JSON-LD draft). {dppEnvelope.integrityScopeNote}
                </p>
              </section>
            )}

            <section className="tn-panel rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    Cyber &amp; Firmware Passport
                  </h2>
                </div>
                {cyberPassport && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded border bg-slate-500/10 text-[var(--tn-text-primary)] border-[var(--tn-border)]">
                    {cyberPassport.reviewStatus === 'verified'
                      ? 'Verified Record'
                      : cyberPassport.reviewStatus === 'rejected'
                        ? 'Needs Revision'
                        : 'Pending Review'}
                  </span>
                )}
              </div>

              {cyberPassport ? (
                <div className="space-y-3">
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--tn-text-muted)]">Firmware Version</dt>
                      <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">{cyberPassport.firmwareVersion}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--tn-text-muted)]">OS / Runtime</dt>
                      <dd className="text-[var(--tn-text-primary)] text-right">{cyberPassport.osOrRuntime || 'Not recorded'}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--tn-text-muted)]">Software Components (SBOM)</dt>
                      <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">{cyberPassport.components.length}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--tn-text-muted)]">Support Horizon</dt>
                      <dd className="font-medium text-[var(--tn-text-primary)]">{cyberSupportEval.label}</dd>
                    </div>
                  </dl>
                  <Link
                    to="/cyber"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline"
                  >
                    Open Cyber Passport Studio
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <Link
                  to="/cyber"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-700 dark:text-cyan-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-lg whitespace-nowrap"
                >
                  Link Cyber Passport
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </Link>
              )}
            </section>
          </div>
        </div>
        </div>
      )}

      {/* TAB 8: LIFECYCLE */}
      {activeTab === 'lifecycle' && (
        <section className="tn-panel rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Product Lifecycle Timeline
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Chronological ownership, warranty, maintenance, repair, and safety record history.
              </p>
            </div>
          </div>

          {events.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">No lifecycle events recorded yet for this product.</p>
          ) : (
            <ol className="space-y-3 border-l border-[var(--tn-border)] pl-4 ml-1.5">
              {events.map((evt) => (
                <li key={evt.id} className="relative">
                  <span
                    className="w-1.5 h-1.5 rotate-45 bg-sky-500 dark:bg-cyan-400 absolute -left-[19.5px] top-1.5"
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-0.5">
                    <span className="font-semibold text-[var(--tn-text-primary)]">
                      {evt.stage.replace('_', ' ')} · {evt.title}
                    </span>
                    <span className="font-mono text-[var(--tn-text-muted)] tabular-nums">
                      {evt.eventDate} · {provenanceLabel(evt.provenance)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">{evt.description}</p>
                  {(evt.providerName || evt.cost) && (
                    <p className="text-xs text-[var(--tn-text-muted)] mt-0.5 font-mono tabular-nums">
                      {evt.providerName ? `Provider: ${evt.providerName}` : ''}
                      {evt.providerName && evt.cost ? ' · ' : ''}
                      {evt.cost ? `Cost: ${product.currency || 'INR'} ${evt.cost}` : ''}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}

          {/* Add Lifecycle / Service Event Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!evtTitle.trim() || !evtDescription.trim()) {
                setEvtError('Please enter both an event title and description.');
                return;
              }
              onAddLifecycleEvent();
            }}
            className="pt-4 border-t border-[var(--tn-border)] space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--tn-text-primary)]">
              <CalendarPlus className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
              Log Maintenance, Repair, or Warranty Event
            </div>
            {evtError && (
              <div role="alert" className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {evtError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label htmlFor="evt-stage" className="block text-[var(--tn-text-muted)] mb-1">
                  Stage
                </label>
                <select
                  id="evt-stage"
                  value={evtStage}
                  onChange={(e) => setEvtStage(e.target.value as LifecycleStage)}
                  className="w-full px-2.5 py-1.5 tn-input rounded-md"
                >
                  {LIFECYCLE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="evt-date" className="block text-[var(--tn-text-muted)] mb-1">
                  Event Date
                </label>
                <input
                  id="evt-date"
                  type="date"
                  value={evtDate}
                  onChange={(e) => setEvtDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 tn-input rounded-md"
                />
              </div>
              <div>
                <label htmlFor="evt-cost" className="block text-[var(--tn-text-muted)] mb-1">
                  Cost (optional)
                </label>
                <input
                  id="evt-cost"
                  type="text"
                  value={evtCost}
                  onChange={(e) => setEvtCost(e.target.value)}
                  placeholder="e.g., 450"
                  className="w-full px-2.5 py-1.5 font-mono tn-input rounded-md"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="evt-title" className="block text-[var(--tn-text-muted)] mb-1">
                  Event Title *
                </label>
                <input
                  id="evt-title"
                  type="text"
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  placeholder="e.g., Replaced silicone seal & inspected plug"
                  className="w-full px-2.5 py-1.5 tn-input rounded-md"
                />
              </div>
              <div>
                <label htmlFor="evt-provider" className="block text-[var(--tn-text-muted)] mb-1">
                  Service Center / Provider
                </label>
                <input
                  id="evt-provider"
                  type="text"
                  value={evtProvider}
                  onChange={(e) => setEvtProvider(e.target.value)}
                  placeholder="e.g., Authorized Service Desk or Self"
                  className="w-full px-2.5 py-1.5 tn-input rounded-md"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={evtDescription}
                onChange={(e) => setEvtDescription(e.target.value)}
                placeholder="Short description of inspection, repair, or warranty claim..."
                aria-label="Event description"
                className="flex-1 px-2.5 py-1.5 text-xs tn-input rounded-md"
              />
              <button
                type="submit"
                disabled={addEventPending}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap"
              >
                {addEventPending ? 'Logging...' : 'Log Event'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 9: EVIDENCE */}
      {activeTab === 'evidence' && (
        <div className="space-y-6">
          <section className="tn-panel rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                  Purchase Receipts, Claim Dossiers &amp; Offline Archival
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Private purchase proof and instant exportable documentation packages.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onDownloadWarrantyClaimPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-500/12 border border-amber-500/35 hover:bg-amber-500/20 rounded-lg"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  Claim PDF
                </button>
                <button
                  type="button"
                  onClick={onExportHtmlDossier}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export Offline HTML
                </button>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="tn-panel-elevated rounded-lg p-3.5">
                <dt className="text-[var(--tn-text-muted)]">Seller / Vendor (private)</dt>
                <dd className="font-semibold text-[var(--tn-text-primary)] mt-1">{product.seller || 'Not recorded'}</dd>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3.5">
                <dt className="text-[var(--tn-text-muted)]">Purchase Date</dt>
                <dd className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1 tabular-nums">
                  {product.purchaseDate || 'Not recorded'}
                </dd>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3.5">
                <dt className="text-[var(--tn-text-muted)]">Purchase Value (private)</dt>
                <dd className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1 tabular-nums">
                  {product.purchasePrice ? `${product.currency || 'INR'} ${product.purchasePrice}` : 'Not recorded'}
                </dd>
              </div>
            </dl>
          </section>

          <EvidenceTrustGraph
            graph={evidenceTrustGraph}
            title="Product Evidence Trust &amp; Provenance Graph"
          />

          <EvidenceTrustPanel
            productId={product.id}
            evidenceRecords={evidenceRecords}
            userRole={userRole}
            onCreateEvidence={onCreateEvidence}
            onTransitionEvidence={onTransitionEvidence}
            onDeleteEvidence={onDeleteEvidence}
            creatingEvidence={creatingEvidence}
            updatingEvidenceId={updatingEvidenceId}
          />

          <section className="tn-panel rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Recorded Test Lab Reports &amp; Calibration Evidence
            </h3>
            {testLabReports.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-muted)]">No test lab reports recorded for this product.</p>
            ) : (
              <div className="space-y-3">
                {testLabReports.map((rep) => (
                  <div key={rep.id} className="tn-panel-elevated rounded-lg p-4 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[var(--tn-text-primary)]">
                        {rep.reportCode} · {rep.procedureName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono ${
                          rep.passed
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-500/15 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {rep.passed ? 'PASSED' : 'FAILED'}
                      </span>
                    </div>
                    <p className="text-[var(--tn-text-secondary)]">
                      {rep.labName} · Sample {rep.sampleBatch} · Outcome: {rep.measuredOutcome}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--tn-text-muted)]">
                      Equipment {rep.equipmentId} (Cal. exp {rep.calibrationExpiresAt}) · {provenanceLabel(rep.provenance)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 10: SAFETY */}
      {activeTab === 'safety' && (
        <section className="tn-panel rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Deterministic Safety Match History
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Rule-based evaluation against verified, published recall notices and action resolution tracking.
              </p>
            </div>
            <button
              type="button"
              disabled={recheckPending}
              onClick={onRunRecheck}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${recheckPending ? 'animate-spin' : ''}`} aria-hidden="true" />
              Run Safety Recheck
            </button>
          </div>

          {recheckFeedback && (
            <div className="mb-4 p-3 rounded-lg tn-panel-elevated text-xs text-[var(--tn-text-primary)]">
              {recheckFeedback}
            </div>
          )}

          {matches.length === 0 ? (
            <div className="p-5 rounded-lg tn-panel-elevated space-y-2">
              <MatchStatusSignal status="no_match" />
              <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">
                No matching notice has been identified in the currently monitored and verified data. Absence of a match does not certify that a product is free from risk or unmonitored recalls.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {matches.map((match) => {
                const notice = notices.find((n) => n.id === match.noticeId);
                const existingAction = actions.find((a) => a.noticeId === match.noticeId);
                const draft = getDraftForNotice(match.noticeId, existingAction);

                return (
                  <div key={match.id} className="p-5 rounded-xl tn-panel-elevated space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <MatchStatusSignal status={match.matchStatus} />
                      <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                        Algorithm v{match.algorithmVersion} · {match.evaluatedAt.slice(0, 10)}
                      </span>
                    </div>

                    {notice && (
                      <div className="space-y-1">
                        <NoticeVerificationSignal
                          status={notice.status}
                          verificationStatus={notice.verificationStatus}
                          isSeedData={notice.isSeedData}
                        />
                        <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                          <Link to={`/radar/${notice.id}`} className="hover:text-sky-600 dark:hover:text-cyan-400">
                            {notice.title}
                          </Link>
                        </h3>
                      </div>
                    )}

                    <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">{match.evidence}</p>

                    <div className="text-xs text-[var(--tn-text-muted)] font-mono tabular-nums space-y-1">
                      <div>Rule: {match.matchingRule}</div>
                      <div>Matched Identifiers: {match.matchingIdentifiers.join(', ') || 'None'}</div>
                    </div>

                    {notice && (
                      <div className="flex flex-wrap items-center gap-4">
                        <Link
                          to={`/radar/${notice.id}`}
                          className="text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline"
                        >
                          View Full Notice &amp; AI Explanation
                        </Link>
                        {safeExternalHref(notice.sourceUrl) && (
                          <a
                            href={safeExternalHref(notice.sourceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]"
                          >
                            Original Official Source
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}

                    {/* Recall Action Resolution Tracker */}
                    <div className="pt-4 border-t border-[var(--tn-border)] tn-panel rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--tn-text-primary)]">
                          <ShieldCheck className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
                          Recall Action &amp; Resolution Tracker
                        </span>
                        {savedNoticeActionId === match.noticeId && (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Saved</span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block text-[var(--tn-text-muted)] mb-1">Progress Stage</label>
                          <select
                            value={draft.stage}
                            onChange={(e) =>
                              setActionDrafts((prev) => ({
                                ...prev,
                                [match.noticeId]: {
                                  ...draft,
                                  stage: e.target.value as RecallActionStage,
                                },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 tn-input rounded-md"
                          >
                            {RECALL_ACTION_STAGES.map((st) => (
                              <option key={st.value} value={st.value}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[var(--tn-text-muted)] mb-1">Action Outcome</label>
                          <select
                            value={draft.outcome}
                            onChange={(e) =>
                              setActionDrafts((prev) => ({
                                ...prev,
                                [match.noticeId]: {
                                  ...draft,
                                  outcome: e.target.value as RecallActionOutcome,
                                },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 tn-input rounded-md"
                          >
                            {RECALL_OUTCOMES.map((out) => (
                              <option key={out.value} value={out.value}>
                                {out.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[var(--tn-text-muted)] mb-1">Claim / Ticket Reference</label>
                          <input
                            type="text"
                            value={draft.referenceNumber}
                            onChange={(e) =>
                              setActionDrafts((prev) => ({
                                ...prev,
                                [match.noticeId]: {
                                  ...draft,
                                  referenceNumber: e.target.value,
                                },
                              }))
                            }
                            placeholder="Optional ref #"
                            className="w-full px-2.5 py-1.5 font-mono tn-input rounded-md"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={draft.notes}
                          onChange={(e) =>
                            setActionDrafts((prev) => ({
                              ...prev,
                              [match.noticeId]: {
                                ...draft,
                                notes: e.target.value,
                              },
                            }))
                          }
                          placeholder="Record manufacturer communication or resolution notes..."
                          className="flex-1 px-2.5 py-1.5 text-xs tn-input rounded-md"
                        />
                        <button
                          type="button"
                          disabled={saveActionPending}
                          onClick={() =>
                            onSaveRecallAction({
                              noticeId: match.noticeId,
                              stage: draft.stage,
                              outcome: draft.outcome,
                              notes: draft.notes,
                              referenceNumber: draft.referenceNumber,
                              existingActionId: existingAction?.id,
                            })
                          }
                          className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap"
                        >
                          Save Action Status
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 11: WARRANTY */}
      {activeTab === 'warranty' && (
        <section className="tn-panel rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Warranty Coverage &amp; Claims Readiness
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Coverage evaluation, expiration window monitoring, and one-click claim dossier generation.
              </p>
            </div>
            <button
              type="button"
              onClick={onDownloadWarrantyClaimPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-500/12 border border-amber-500/35 hover:bg-amber-500/20 rounded-lg"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              Generate Warranty Claim PDF
            </button>
          </div>

          {warrantyWindow.isExpiringSoon && (
            <div className="p-3.5 rounded-lg bg-amber-500/12 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Warranty coverage expires in {warrantyWindow.daysRemaining} day(s). Export your Claim Dossier before expiration.
              </span>
            </div>
          )}

          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <dt className="text-[var(--tn-text-muted)]">Coverage Status</dt>
              <dd className="font-semibold text-[var(--tn-text-primary)] mt-1">{warrantyEval.label}</dd>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <dt className="text-[var(--tn-text-muted)]">Warranty Provider</dt>
              <dd className="font-semibold text-[var(--tn-text-primary)] mt-1">{product.warrantyProvider || 'Not recorded'}</dd>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <dt className="text-[var(--tn-text-muted)]">Expiration Date</dt>
              <dd className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1 tabular-nums">
                {product.warrantyExpiryDate || 'Not recorded'}
              </dd>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <dt className="text-[var(--tn-text-muted)]">Replacement / Insured Value</dt>
              <dd className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1 tabular-nums">
                {product.estimatedReplacementValue || product.insuredValue
                  ? `${product.currency || 'INR'} ${product.estimatedReplacementValue || product.purchasePrice || '0'} / ${product.insuredValue || '0'}`
                  : 'Not recorded'}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* TAB 12: MAINTENANCE */}
      {activeTab === 'maintenance' && (
        <section className="tn-panel rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                  Service Schedule &amp; Spare Parts Matrix
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Preventive service intervals, recorded maintenance/repair logs, and compatible replacement spares.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('lifecycle')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
              Log Maintenance Event
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <span className="text-[var(--tn-text-muted)] block">Service Interval</span>
              <span className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1 block tabular-nums">
                {product.maintenanceIntervalDays ? `Every ${product.maintenanceIntervalDays} days` : 'Not scheduled'}
              </span>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <span className="text-[var(--tn-text-muted)] block">Next Due Date</span>
              <span className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1 block tabular-nums">
                {product.nextMaintenanceDate || 'Not set'}
              </span>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3.5">
              <span className="text-[var(--tn-text-muted)] block">Product Expiry Date</span>
              <span className="font-mono font-semibold text-[var(--tn-text-primary)] mt-1 block tabular-nums">
                {product.expiryDate || 'None recorded'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--tn-text-muted)]">
                Service &amp; Repair History ({serviceEvents.length})
              </h3>
              {serviceEvents.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-muted)]">No maintenance or repair records yet.</p>
              ) : (
                <ul className="space-y-2">
                  {serviceEvents.map((ev) => (
                    <li key={ev.id} className="tn-panel-elevated rounded-lg p-3 text-xs space-y-1">
                      <div className="flex justify-between gap-2 font-semibold text-[var(--tn-text-primary)]">
                        <span>{ev.title}</span>
                        <span className="font-mono text-[var(--tn-text-muted)] tabular-nums">{ev.eventDate}</span>
                      </div>
                      <p className="text-[var(--tn-text-secondary)]">{ev.description}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--tn-text-muted)]">
                Compatible Replacement Spares ({spareParts.length})
              </h3>
              {spareParts.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-muted)]">No compatible spare parts cataloged for this product.</p>
              ) : (
                <ul className="space-y-2">
                  {spareParts.map((sp) => (
                    <li key={sp.id} className="tn-panel-elevated rounded-lg p-3 text-xs space-y-1">
                      <div className="flex justify-between gap-2">
                        <span className="font-mono font-semibold text-[var(--tn-cyan)]">{sp.partCode}</span>
                        <span className="font-mono text-[var(--tn-text-primary)] tabular-nums">
                          ${sp.estimatedUnitCostUsd.toFixed(2)} · {sp.compatibilityTier === 'oem_approved' ? 'OEM Approved' : 'Candidate'}
                        </span>
                      </div>
                      <p className="font-semibold text-[var(--tn-text-primary)]">{sp.name}</p>
                      <p className="text-[var(--tn-text-muted)]">{sp.supplierName} · {sp.availabilityNote}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB 14: SUSTAINABILITY & CIRCULARITY */}
      {activeTab === 'sustainability' && (
        <div className="space-y-6">
          <section className="tn-panel rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Leaf className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                    Sustainability, Circularity &amp; Repairability Index
                  </h2>
                  <p className="text-xs text-[var(--tn-text-muted)]">
                    {sustainabilitySummary.honestDisclosure}
                  </p>
                </div>
              </div>
              <Link
                to="/omniverse"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg whitespace-nowrap"
              >
                Open Carbon LCA Simulator
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </Link>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div className="tn-panel-elevated rounded-lg p-3.5">
                <dt className="text-[var(--tn-text-muted)]">Recorded Material Mass</dt>
                <dd className="font-mono text-sm font-semibold text-[var(--tn-text-primary)] tabular-nums mt-1">
                  {sustainabilitySummary.totalRecordedMassGrams > 0
                    ? `${sustainabilitySummary.totalRecordedMassGrams} g`
                    : 'Not recorded'}
                </dd>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3.5">
                <dt className="text-[var(--tn-text-muted)]">Weighted Recycled Ratio</dt>
                <dd className="font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                  {sustainabilitySummary.weightedRecycledPct !== null
                    ? `${sustainabilitySummary.weightedRecycledPct}%`
                    : 'Not recorded'}
                </dd>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3.5">
                <dt className="text-[var(--tn-text-muted)]">Weighted Recyclable Ratio</dt>
                <dd className="font-mono text-sm font-semibold text-sky-600 dark:text-cyan-300 tabular-nums mt-1">
                  {sustainabilitySummary.weightedRecyclablePct !== null
                    ? `${sustainabilitySummary.weightedRecyclablePct}%`
                    : 'Not recorded'}
                </dd>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3.5">
                <dt className="text-[var(--tn-text-muted)]">Restricted Substance Flags</dt>
                <dd
                  className={`font-mono text-sm font-semibold tabular-nums mt-1 ${
                    sustainabilitySummary.restrictedSubstanceFlags > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[var(--tn-text-primary)]'
                  }`}
                >
                  {sustainabilitySummary.restrictedSubstanceFlags} flag(s) ·{' '}
                  {sustainabilitySummary.thresholdMonitorFlags} watch
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="tn-panel-elevated rounded-xl p-4 space-y-2">
                <h3 className="font-semibold text-[var(--tn-text-primary)]">
                  Repairability &amp; Lifecycle Extension Evidence
                </h3>
                <p className="text-[var(--tn-text-secondary)] font-mono tabular-nums">
                  OEM Approved Spares: {sustainabilitySummary.oemRepairSpareCount} · Candidate Spares:{' '}
                  {sustainabilitySummary.candidateSpareCount}
                </p>
                <p className="text-[var(--tn-text-secondary)] font-mono tabular-nums">
                  BOM EOL / Single-Source Blockers: {sustainabilitySummary.eolBomBlockerCount} · Maintenance/Repair Logs:{' '}
                  {sustainabilitySummary.repairAndMaintenanceEventsCount}
                </p>
                <p className="text-[var(--tn-text-muted)]">
                  Evidence state: {sustainabilitySummary.evidenceState.toUpperCase()}
                </p>
              </div>

              <div className="tn-panel-elevated rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-[var(--tn-text-primary)]">
                    Parametric Lifecycle Carbon Estimate
                  </h3>
                  <span className="font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    {sustainabilitySummary.parametricLcaEstimate.statusTier}
                  </span>
                </div>
                <p className="font-mono text-sm font-bold text-[var(--tn-text-primary)] tabular-nums">
                  {sustainabilitySummary.parametricLcaEstimate.totalKgCo2e}{' '}
                  {sustainabilitySummary.parametricLcaEstimate.units}
                </p>
                <p className="text-[var(--tn-text-secondary)] font-mono tabular-nums">
                  Embodied {sustainabilitySummary.parametricLcaEstimate.embodiedKgCo2e} · Transport{' '}
                  {sustainabilitySummary.parametricLcaEstimate.transportKgCo2e} · Use-phase{' '}
                  {sustainabilitySummary.parametricLcaEstimate.usePhaseKgCo2e}
                </p>
                <p className="text-[11px] text-[var(--tn-text-muted)]">
                  {sustainabilitySummary.parametricLcaEstimate.nonCertificationNotice}
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 15: ENGINEERING */}
      {activeTab === 'engineering' && (
        <section className="tn-panel rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Engineering Change Orders (ECOs) &amp; Release Impact
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Configuration baselines, safety-critical ECOs, and downstream digital thread impact.
              </p>
            </div>
            <Link
              to={`/engineering?productId=${encodeURIComponent(product.id)}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
            >
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              Manage in Workbench
            </Link>
          </div>

          {ecos.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">No Engineering Change Orders linked to this product yet.</p>
          ) : (
            <div className="space-y-3">
              {ecos.map((eco) => (
                <div key={eco.id} className="tn-panel-elevated rounded-lg p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[var(--tn-text-primary)]">
                      {eco.ecoNumber} · {eco.title}
                    </span>
                    <div className="flex items-center gap-2 font-mono">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          eco.severity === 'safety_critical'
                            ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                            : eco.severity === 'major'
                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : 'bg-slate-500/15 text-[var(--tn-text-secondary)]'
                        }`}
                      >
                        {eco.severity}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-cyan-300">
                        {eco.status}
                      </span>
                    </div>
                  </div>
                  <p className="text-[var(--tn-text-secondary)]">{eco.reason}</p>
                  <p className="text-[var(--tn-text-muted)]">{eco.impactSummary}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 14: AI INSIGHTS */}
      {activeTab === 'ai_insights' && (
        <section className="tn-panel rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                  20-Agent AI Council Launchpad
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Dispatch grounded AI specialists scoped directly to {product.brand} {product.name}.
                </p>
              </div>
            </div>
            <Link
              to={`/intelligence?tab=agents&productId=${encodeURIComponent(product.id)}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
            >
              Open Full 20-Agent Council
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recommendedAgents.map((agentId) => {
              const agent = HORIZON_AGENTS[agentId];
              return (
                <div key={agent.id} className="tn-panel-elevated rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-[var(--tn-cyan)] font-semibold">{agent.codename}</span>
                      <span className="text-[var(--tn-text-muted)]">{agent.domain}</span>
                    </div>
                    <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">{agent.roleTitle}</h3>
                    <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">{agent.mission}</p>
                  </div>
                  <Link
                    to={`/intelligence?tab=agents&agent=${encodeURIComponent(agent.id)}&productId=${encodeURIComponent(product.id)}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg"
                  >
                    Run {agent.codename} Analysis
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 15: HISTORY & COLLABORATION */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <section className="tn-panel rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                    Collaborative Team Notes &amp; Task Assignments
                  </h2>
                  <p className="text-xs text-[var(--tn-text-muted)]">
                    Persistent engineering/compliance handoffs tagged to workspace{' '}
                    <span className="font-mono text-[var(--tn-text-primary)]">{activeWorkspaceName}</span>.
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                {collaborationNotes.length} Note(s)
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!collabDraftNote.trim()) {
                  setCollabError('Enter a collaboration note before posting.');
                  return;
                }
                setCollabError(null);
                try {
                  await onAddCollaborationNote({
                    note: collabDraftNote.trim(),
                    assignee: collabDraftAssignee.trim() || undefined,
                    workspaceName: activeWorkspaceName,
                  });
                  setCollabDraftNote('');
                  setCollabDraftAssignee('');
                } catch (err) {
                  setCollabError(err instanceof Error ? err.message : 'Unable to save note.');
                }
              }}
              className="tn-panel-elevated rounded-xl p-4 space-y-3 text-xs"
            >
              {collabError && (
                <div role="alert" className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
                  {collabError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="collab-note-input" className="block text-[var(--tn-text-muted)] mb-1">
                    Note or Action Request *
                  </label>
                  <input
                    id="collab-note-input"
                    type="text"
                    value={collabDraftNote}
                    onChange={(e) => setCollabDraftNote(e.target.value)}
                    placeholder="e.g., Verify thermal cutoff spare kit compatibility before Q3 audit..."
                    className="w-full px-3 py-2 tn-input rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="collab-assignee-input" className="block text-[var(--tn-text-muted)] mb-1">
                    Assignee (optional)
                  </label>
                  <input
                    id="collab-assignee-input"
                    type="text"
                    value={collabDraftAssignee}
                    onChange={(e) => setCollabDraftAssignee(e.target.value)}
                    placeholder="e.g., Reliability Lead"
                    className="w-full px-3 py-2 tn-input rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={addingCollabNote}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-60"
                >
                  {addingCollabNote ? 'Posting...' : 'Post Team Note'}
                </button>
              </div>
            </form>

            {collaborationNotes.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-muted)]">No team collaboration notes posted for this product yet.</p>
            ) : (
              <div className="space-y-3">
                {collaborationNotes.map((cn) => (
                  <div key={cn.id} className="tn-panel-elevated rounded-xl p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--tn-text-primary)]">{cn.authorName}</span>
                        {cn.assignee && (
                          <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-cyan-300 font-mono">
                            Assigned: {cn.assignee}
                          </span>
                        )}
                        {cn.workspaceName && (
                          <span className="px-2 py-0.5 rounded bg-slate-500/15 text-[var(--tn-text-muted)] font-mono">
                            {cn.workspaceName}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums">
                          {cn.createdAt.slice(0, 16).replace('T', ' ')}
                        </span>
                        <select
                          aria-label={`Status for note by ${cn.authorName}`}
                          value={cn.status}
                          onChange={(e) =>
                            onUpdateCollaborationStatus(cn.id, e.target.value as ProductCollaborationStatus)
                          }
                          className="px-2 py-1 text-[11px] font-mono tn-input rounded-md"
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </div>
                    </div>
                    <p className="text-[var(--tn-text-secondary)] leading-relaxed">{cn.note}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="tn-panel rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--tn-text-secondary)]" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Lifecycle &amp; Verification Audit Summary
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
              <div className="tn-panel-elevated rounded-lg p-3">
                <span className="text-[var(--tn-text-muted)] block">Created</span>
                <span className="text-[var(--tn-text-primary)]">{product.createdAt.slice(0, 19).replace('T', ' ')}</span>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3">
                <span className="text-[var(--tn-text-muted)] block">Last Updated</span>
                <span className="text-[var(--tn-text-primary)]">{product.updatedAt.slice(0, 19).replace('T', ' ')}</span>
              </div>
              <div className="tn-panel-elevated rounded-lg p-3 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                <span>{events.length} timeline events · {actions.length} recall action(s)</span>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
