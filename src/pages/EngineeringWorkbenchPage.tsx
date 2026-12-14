import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  FileCheck2,
  FileSpreadsheet,
  GitBranch,
  Layers,
  Plus,
  ScanBarcode,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { BulkImportStudioModal } from '../components/BulkImportStudioModal';
import { AnimatedCounter, EmptyCommandState } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import { useInvestigationTray } from '../lib/investigationTray';
import {
  createAdrRecord,
  createBomNodeRecord,
  createConfigurationBaselineRecord,
  createEngineeringChangeRecord,
  createEngineeringRequirement,
  createMbseInterfaceRecord,
  createProductsBatch,
  deleteBomNodeRecord,
  deleteEngineeringRequirement,
  extractEngineeringDraftWithAi,
  fetchBomNodes,
  fetchCyberPassports,
  fetchEngineeringChanges,
  fetchEngineeringRequirements,
  fetchMatchesForProduct,
  fetchMbseSuite,
  fetchNotifications,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
  fetchRegulatoryDocuments,
  reviewEngineeringChangeRecord,
  reviewEngineeringRequirement,
  runEngineeringImpactAnalysis,
} from '../lib/dataService';
import { exportOslcJsonLd, exportSysMlV2Model, verifyProductReleaseGate } from '../lib/horizon';
import { evaluateProductAgainstAllNotices } from '../lib/matchingEngine';
import { buildBomTree, buildDigitalThreadGraph } from '../lib/titan';
import type {
  AiEngineeringDraft,
  BomLifecycleState,
  BomNode,
  BomNodeType,
  BomTreeNode,
  DigitalThreadImpactResult,
  EcoSeverity,
  EngineeringChangeOrder,
  MbseInterfaceType,
  ProductCategory,
  ProductMatch,
  ProductRequirement,
  RequirementType,
} from '../types/tracenest';

type WorkbenchTab = 'requirements' | 'bom' | 'ecos' | 'thread' | 'mbse' | 'barcode_sim';

function bomLifecycleBadge(state: BomLifecycleState): { label: string; cls: string } {
  switch (state) {
    case 'single_source_risk':
      return {
        label: 'Single-Source Risk',
        cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30',
      };
    case 'eol':
      return {
        label: 'EOL',
        cls: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30',
      };
    case 'nrnd':
      return {
        label: 'NRND',
        cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30',
      };
    default:
      return {
        label: 'Active',
        cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      };
  }
}

function statusBoxClass(status: string): string {
  switch (status) {
    case 'approved':
    case 'implemented':
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'in_review':
    case 'impact_analyzed':
      return 'bg-blue-500/10 text-blue-700 dark:text-cyan-300 border-blue-500/30';
    case 'rejected':
    case 'superseded':
      return 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30';
    default:
      return 'bg-slate-500/10 text-[var(--tn-text-secondary)] border-[var(--tn-border)]';
  }
}

export function EngineeringWorkbenchPage() {
  const { user, apiFetch } = useAuth();
  const { isPinned, pinItem, unpinItem } = useInvestigationTray();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as WorkbenchTab) || 'requirements';
  const [activeTab, setActiveTab] = useState<WorkbenchTab>(
    ['requirements', 'bom', 'ecos', 'thread', 'mbse', 'barcode_sim'].includes(initialTab)
      ? initialTab
      : 'requirements',
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    searchParams.get('productId') || 'all',
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as WorkbenchTab | null;
    const paramProd = searchParams.get('productId');
    if (paramTab && ['requirements', 'bom', 'ecos', 'thread', 'mbse', 'barcode_sim'].includes(paramTab)) {
      setActiveTab(paramTab);
    }
    if (paramProd) {
      setSelectedProductId(paramProd);
    }
  }, [searchParams]);

  const handleTabChange = (tab: WorkbenchTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  // Queries
  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const requirementsQuery = useQuery({
    queryKey: ['engineering-requirements', user?.uid],
    queryFn: () => fetchEngineeringRequirements(user!, apiFetch),
    enabled: Boolean(user),
  });

  const bomQuery = useQuery({
    queryKey: ['engineering-bom', user?.uid],
    queryFn: () => fetchBomNodes(user!, apiFetch),
    enabled: Boolean(user),
  });

  const ecosQuery = useQuery({
    queryKey: ['engineering-ecos', user?.uid],
    queryFn: () => fetchEngineeringChanges(user!, apiFetch),
    enabled: Boolean(user),
  });

  const cyberQuery = useQuery({
    queryKey: ['cyber-passports', user?.uid, 'mine'],
    queryFn: () => fetchCyberPassports(user!, apiFetch, 'mine'),
    enabled: Boolean(user),
  });

  const regDocsQuery = useQuery({
    queryKey: ['regulatory-docs', user?.uid, user?.role],
    queryFn: () => fetchRegulatoryDocuments(user, apiFetch),
    enabled: Boolean(user),
  });

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });

  const allMatchesQuery = useQuery({
    queryKey: ['engineering-matches', user?.uid, productsQuery.data?.map((p) => p.id).join(',')],
    queryFn: async () => {
      const prods = productsQuery.data || [];
      const lists = await Promise.all(
        prods.map((p) => fetchMatchesForProduct(user!, p.id, apiFetch).catch(() => [] as ProductMatch[])),
      );
      return lists.flat();
    },
    enabled: Boolean(user && productsQuery.data && productsQuery.data.length > 0),
  });

  const products = productsQuery.data || [];
  const requirements = requirementsQuery.data || [];
  const bomNodes = bomQuery.data || [];
  const ecos = ecosQuery.data || [];
  const cyberPassports = cyberQuery.data || [];
  const regulatoryDocuments = regDocsQuery.data || [];
  const notices = noticesQuery.data || [];
  const matches = allMatchesQuery.data || [];
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;
  const isPrivileged = user?.role === 'admin' || user?.role === 'reviewer';

  // Scoped datasets
  const activeProductIdFilter = selectedProductId === 'all' ? undefined : selectedProductId;
  const scopedRequirements = useMemo(
    () =>
      activeProductIdFilter
        ? requirements.filter((r) => r.productId === activeProductIdFilter)
        : requirements,
    [requirements, activeProductIdFilter],
  );
  const scopedBomNodes = useMemo(
    () =>
      activeProductIdFilter ? bomNodes.filter((b) => b.productId === activeProductIdFilter) : bomNodes,
    [bomNodes, activeProductIdFilter],
  );
  const scopedEcos = useMemo(
    () => (activeProductIdFilter ? ecos.filter((e) => e.productId === activeProductIdFilter) : ecos),
    [ecos, activeProductIdFilter],
  );

  const bomTreeSummary = useMemo(
    () => buildBomTree(bomNodes, activeProductIdFilter),
    [bomNodes, activeProductIdFilter],
  );

  const threadGraph = useMemo(
    () =>
      buildDigitalThreadGraph({
        productId: activeProductIdFilter,
        products,
        requirements,
        bomNodes,
        cyberPassports,
        regulatoryDocuments,
        matches,
        notices,
      }),
    [activeProductIdFilter, products, requirements, bomNodes, cyberPassports, regulatoryDocuments, matches, notices],
  );

  // Form states
  const defaultProductId =
    activeProductIdFilter || products[0]?.id || '';

  // Requirement form
  const [reqProductId, setReqProductId] = useState(defaultProductId);
  const [reqCode, setReqCode] = useState('');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDescription, setReqDescription] = useState('');
  const [reqType, setReqType] = useState<RequirementType>('safety');
  const [reqPriority, setReqPriority] = useState<'critical' | 'high' | 'standard'>('high');
  const [reqLinkedRegDocId, setReqLinkedRegDocId] = useState('');
  const [reqLinkedBomIds, setReqLinkedBomIds] = useState<string[]>([]);
  const [reqTestEvidence, setReqTestEvidence] = useState('');

  // AI Spec Extractor
  const [aiSpecText, setAiSpecText] = useState('');
  const [aiDraft, setAiDraft] = useState<AiEngineeringDraft | null>(null);

  // Simulated Mock Barcode Scan Testing Panel state
  const [simQueue, setSimQueue] = useState<
    Array<{
      barcode: string;
      name: string;
      brand: string;
      modelNumber: string;
      batchNumber: string;
      category: ProductCategory;
    }>
  >([
    {
      barcode: '8901425009123',
      name: 'Precision Pour Electric Kettle 1.0L (Sim Batch A)',
      brand: 'AromaCraft',
      modelNumber: 'AC-EK100',
      batchNumber: 'BATCH-2025-K09',
      category: 'Electrical appliances',
    },
    {
      barcode: '0194253091234',
      name: 'VoltEdge USB-C PD Power Hub 140W',
      brand: 'VoltEdge',
      modelNumber: 'VE-PD140',
      batchNumber: 'LOT-2026-Q2A',
      category: 'Electronics',
    },
  ]);
  const [simRawLines, setSimRawLines] = useState(
    '8901425009123 | AromaCraft | Precision Kettle | AC-EK100 | BATCH-2025-K09\n4905524987654 | PureAir | HEPA Pro Cartridge | PA-H400 | PA-2026-92C',
  );
  const [simCommitting, setSimCommitting] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);

  // MBSE Forms & Queries
  const mbseTargetProductId = activeProductIdFilter || products[0]?.id;
  const mbseSuiteQuery = useQuery({
    queryKey: ['engineering-mbse', user?.uid, mbseTargetProductId],
    queryFn: () => fetchMbseSuite(mbseTargetProductId, apiFetch),
    enabled: Boolean(user && mbseTargetProductId && user.authMode !== 'firebase'),
  });

  const [ifCode, setIfCode] = useState('');
  const [ifTitle, setIfTitle] = useState('');
  const [ifType, setIfType] = useState<MbseInterfaceType>('electrical');
  const [ifSourceBomId, setIfSourceBomId] = useState('');
  const [ifTargetBomId, setIfTargetBomId] = useState('');
  const [ifSpec, setIfSpec] = useState('');
  const [ifSafetyCrit, setIfSafetyCrit] = useState(false);

  const [blTag, setBlTag] = useState('');
  const [blTitle, setBlTitle] = useState('');
  const [blVersion, setBlVersion] = useState('1.0.0');
  const [blNotes, setBlNotes] = useState('');

  const [adrNum, setAdrNum] = useState('');
  const [adrTitle, setAdrTitle] = useState('');
  const [adrContext, setAdrContext] = useState('');
  const [adrDecision, setAdrDecision] = useState('');

  // BOM form
  const [bomProductId, setBomProductId] = useState(defaultProductId);
  const [bomParentId, setBomParentId] = useState('');
  const [bomPartNumber, setBomPartNumber] = useState('');
  const [bomRevision, setBomRevision] = useState('R1');
  const [bomName, setBomName] = useState('');
  const [bomType, setBomType] = useState<BomNodeType>('component');
  const [bomQty, setBomQty] = useState('1');
  const [bomUnit, setBomUnit] = useState('pcs');
  const [bomSupplier, setBomSupplier] = useState('');
  const [bomLifecycle, setBomLifecycle] = useState<BomLifecycleState>('active');
  const [bomCyberCompId, setBomCyberCompId] = useState('');
  const [bomNotes, setBomNotes] = useState('');
  const [collapsedBomIds, setCollapsedBomIds] = useState<Record<string, boolean>>({});

  // ECO form
  const [ecoProductId, setEcoProductId] = useState(defaultProductId);
  const [ecoNumber, setEcoNumber] = useState('');
  const [ecoTitle, setEcoTitle] = useState('');
  const [ecoReason, setEcoReason] = useState('');
  const [ecoSeverity, setEcoSeverity] = useState<EcoSeverity>('major');
  const [ecoTargetBomIds, setEcoTargetBomIds] = useState<string[]>([]);
  const [ecoTargetReqIds, setEcoTargetReqIds] = useState<string[]>([]);
  const [activeImpactReport, setActiveImpactReport] = useState<DigitalThreadImpactResult | null>(null);
  const [activeImpactLabel, setActiveImpactLabel] = useState<string>('');

  // Thread Canvas node selection
  const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (!reqProductId && defaultProductId) setReqProductId(defaultProductId);
    if (!bomProductId && defaultProductId) setBomProductId(defaultProductId);
    if (!ecoProductId && defaultProductId) setEcoProductId(defaultProductId);
  }, [defaultProductId, reqProductId, bomProductId, ecoProductId]);

  const invalidateAllEngineering = () => {
    queryClient.invalidateQueries({ queryKey: ['engineering-requirements', user?.uid] });
    queryClient.invalidateQueries({ queryKey: ['engineering-bom', user?.uid] });
    queryClient.invalidateQueries({ queryKey: ['engineering-ecos', user?.uid] });
  };

  // Mutations
  const createReqMutation = useMutation({
    mutationFn: () =>
      createEngineeringRequirement(
        user!,
        {
          productId: reqProductId || defaultProductId,
          reqCode,
          title: reqTitle,
          description: reqDescription,
          reqType,
          priority: reqPriority,
          linkedRegDocId: reqLinkedRegDocId || undefined,
          linkedBomIds: reqLinkedBomIds,
          testEvidenceRef: reqTestEvidence || undefined,
        },
        apiFetch,
      ),
    onSuccess: (created) => {
      setErrorMsg(null);
      setFeedback(`Requirement ${created.reqCode} saved in draft state.`);
      setReqCode('');
      setReqTitle('');
      setReqDescription('');
      setReqLinkedBomIds([]);
      setReqTestEvidence('');
      invalidateAllEngineering();
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to save requirement.'),
  });

  const reviewReqMutation = useMutation({
    mutationFn: ({
      reqItem,
      decision,
    }: {
      reqItem: ProductRequirement;
      decision: 'approved' | 'in_review' | 'superseded';
    }) => reviewEngineeringRequirement(user!, reqItem, decision, undefined, apiFetch),
    onSuccess: (updated) => {
      setErrorMsg(null);
      setFeedback(`Requirement ${updated.reqCode} marked ${updated.status}.`);
      invalidateAllEngineering();
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Review update failed.'),
  });

  const deleteReqMutation = useMutation({
    mutationFn: (reqId: string) => deleteEngineeringRequirement(user!, reqId, apiFetch),
    onSuccess: () => {
      setFeedback('Requirement removed.');
      invalidateAllEngineering();
    },
  });

  const aiExtractMutation = useMutation({
    mutationFn: () => {
      const targetProd = products.find((p) => p.id === (reqProductId || defaultProductId));
      return extractEngineeringDraftWithAi(
        { text: aiSpecText, productName: targetProd?.name },
        apiFetch,
      );
    },
    onSuccess: (draft) => {
      setErrorMsg(null);
      setAiDraft(draft);
      setFeedback('AI draft extracted (ai_extracted_pending_review). Review and confirm before saving.');
    },
    onError: (err) =>
      setErrorMsg(err instanceof Error ? err.message : 'AI engineering extractor is unavailable.'),
  });

  const createBomMutation = useMutation({
    mutationFn: () =>
      createBomNodeRecord(
        user!,
        {
          productId: bomProductId || defaultProductId,
          parentId: bomParentId || undefined,
          partNumber: bomPartNumber,
          revision: bomRevision,
          name: bomName,
          nodeType: bomType,
          quantity: Number(bomQty) || 1,
          unit: bomUnit || 'pcs',
          supplierName: bomSupplier || undefined,
          lifecycleState: bomLifecycle,
          cyberComponentId: bomCyberCompId || undefined,
          specNotes: bomNotes || undefined,
        },
        apiFetch,
      ),
    onSuccess: (created) => {
      setErrorMsg(null);
      setFeedback(`Added BOM node ${created.partNumber} (${created.revision}).`);
      setBomPartNumber('');
      setBomName('');
      setBomSupplier('');
      setBomNotes('');
      setBomCyberCompId('');
      invalidateAllEngineering();
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to add BOM node.'),
  });

  const deleteBomMutation = useMutation({
    mutationFn: (bomId: string) => deleteBomNodeRecord(user!, bomId, apiFetch),
    onSuccess: () => {
      setFeedback('BOM node removed and child links updated.');
      invalidateAllEngineering();
    },
  });

  const impactPreviewMutation = useMutation({
    mutationFn: () =>
      runEngineeringImpactAnalysis(
        user!,
        ecoTargetBomIds,
        ecoTargetReqIds,
        {
          bomNodes,
          requirements,
          products,
          cyberPassports,
          regulatoryDocuments,
          matches,
        },
        apiFetch,
      ),
    onSuccess: (impact) => {
      setErrorMsg(null);
      setActiveImpactReport(impact);
      setActiveImpactLabel('Live Pre-ECO Impact Preview');
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Impact analysis failed.'),
  });

  const createEcoMutation = useMutation({
    mutationFn: () =>
      createEngineeringChangeRecord(
        user!,
        {
          productId: ecoProductId || defaultProductId,
          ecoNumber,
          title: ecoTitle,
          reason: ecoReason,
          severity: ecoSeverity,
          targetBomIds: ecoTargetBomIds,
          targetRequirementIds: ecoTargetReqIds,
        },
        {
          bomNodes,
          requirements,
          products,
          cyberPassports,
          regulatoryDocuments,
          matches,
        },
        apiFetch,
      ),
    onSuccess: ({ eco, impact }) => {
      setErrorMsg(null);
      setFeedback(`Created ${eco.ecoNumber} and ran Digital Thread impact traversal.`);
      setActiveImpactReport(impact);
      setActiveImpactLabel(`${eco.ecoNumber} · ${eco.title}`);
      setEcoNumber('');
      setEcoTitle('');
      setEcoReason('');
      setEcoTargetBomIds([]);
      setEcoTargetReqIds([]);
      invalidateAllEngineering();
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to create ECO.'),
  });

  const reviewEcoMutation = useMutation({
    mutationFn: ({
      eco,
      decision,
    }: {
      eco: EngineeringChangeOrder;
      decision: 'approved' | 'rejected' | 'implemented';
    }) => reviewEngineeringChangeRecord(user!, eco, decision, undefined, apiFetch),
    onSuccess: (updated) => {
      setErrorMsg(null);
      setFeedback(`ECO ${updated.ecoNumber} marked ${updated.status}.`);
      invalidateAllEngineering();
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'ECO review update failed.'),
  });

  const mbseTargetProduct = products.find((p) => p.id === mbseTargetProductId) || products[0];
  const mbseInterfaces = mbseSuiteQuery.data?.interfaces || [];
  const mbseBaselines = mbseSuiteQuery.data?.baselines || [];
  const mbseAdrs = mbseSuiteQuery.data?.adrs || [];
  const clientReleaseGate = useMemo(() => {
    if (!mbseTargetProduct) return null;
    if (mbseSuiteQuery.data?.releaseGate) return mbseSuiteQuery.data.releaseGate;
    return verifyProductReleaseGate({
      product: mbseTargetProduct,
      requirements,
      bomNodes,
      ecos,
      cyberPassport: cyberPassports.find((c) => c.productId === mbseTargetProduct.id),
      matches,
      interfaces: mbseInterfaces,
    });
  }, [mbseTargetProduct, mbseSuiteQuery.data?.releaseGate, requirements, bomNodes, ecos, cyberPassports, matches, mbseInterfaces]);

  const createIfMutation = useMutation({
    mutationFn: () =>
      createMbseInterfaceRecord(
        {
          productId: mbseTargetProductId || '',
          interfaceCode: ifCode,
          title: ifTitle,
          interfaceType: ifType,
          sourceBomId: ifSourceBomId || bomNodes.find((b) => b.productId === mbseTargetProductId)?.id || '',
          targetBomId: ifTargetBomId || bomNodes.filter((b) => b.productId === mbseTargetProductId)[1]?.id || bomNodes.find((b) => b.productId === mbseTargetProductId)?.id || '',
          protocolOrSpec: ifSpec,
          safetyCritical: ifSafetyCrit,
        },
        apiFetch,
      ),
    onSuccess: (created) => {
      setFeedback(`Registered MBSE interface ${created.interfaceCode}.`);
      setIfCode('');
      setIfTitle('');
      setIfSpec('');
      void queryClient.invalidateQueries({ queryKey: ['engineering-mbse', user?.uid] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to create MBSE interface.'),
  });

  const createBaselineMutation = useMutation({
    mutationFn: () =>
      createConfigurationBaselineRecord(
        {
          productId: mbseTargetProductId || '',
          baselineTag: blTag,
          title: blTitle,
          snapshotVersion: blVersion,
          notes: blNotes,
        },
        apiFetch,
      ),
    onSuccess: (bl) => {
      setFeedback(`Captured configuration baseline ${bl.baselineTag} (${bl.gateState}).`);
      setBlTag('');
      setBlTitle('');
      setBlNotes('');
      void queryClient.invalidateQueries({ queryKey: ['engineering-mbse', user?.uid] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Baseline capture failed.'),
  });

  const createAdrMutation = useMutation({
    mutationFn: () =>
      createAdrRecord(
        {
          productId: mbseTargetProductId || '',
          adrNumber: adrNum,
          title: adrTitle,
          context: adrContext,
          decision: adrDecision,
          consequences: 'Documented under MBSE Workbench architecture log.',
          status: 'accepted',
          linkedRequirementIds: [],
        },
        apiFetch,
      ),
    onSuccess: (adr) => {
      setFeedback(`Recorded ${adr.adrNumber}: ${adr.title}.`);
      setAdrNum('');
      setAdrTitle('');
      setAdrContext('');
      setAdrDecision('');
      void queryClient.invalidateQueries({ queryKey: ['engineering-mbse', user?.uid] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'ADR creation failed.'),
  });

  const downloadTextArtifact = (filename: string, mime: string, content: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const inspectSavedEcoImpact = async (eco: EngineeringChangeOrder) => {
    const res = await runEngineeringImpactAnalysis(
      user!,
      eco.targetBomIds,
      eco.targetRequirementIds,
      {
        bomNodes,
        requirements,
        products,
        cyberPassports,
        regulatoryDocuments,
        matches,
      },
      apiFetch,
    );
    setActiveImpactReport(res);
    setActiveImpactLabel(`${eco.ecoNumber} · ${eco.title}`);
  };

  // Highlighted lineage set in Digital Thread Canvas
  const lineageHighlight = useMemo(() => {
    if (!selectedGraphNodeId) {
      return { nodes: new Set<string>(), edges: new Set<string>() };
    }
    const connectedNodes = new Set<string>([selectedGraphNodeId]);
    const connectedEdges = new Set<string>();
    // Walk upstream and downstream
    let changed = true;
    while (changed) {
      changed = false;
      for (const edge of threadGraph.edges) {
        if (connectedNodes.has(edge.from) && !connectedNodes.has(edge.to)) {
          connectedNodes.add(edge.to);
          connectedEdges.add(edge.id);
          changed = true;
        }
        if (connectedNodes.has(edge.to) && !connectedNodes.has(edge.from)) {
          connectedNodes.add(edge.from);
          connectedEdges.add(edge.id);
          changed = true;
        }
        if (connectedNodes.has(edge.from) && connectedNodes.has(edge.to)) {
          connectedEdges.add(edge.id);
        }
      }
    }
    return { nodes: connectedNodes, edges: connectedEdges };
  }, [selectedGraphNodeId, threadGraph.edges]);

  const selectedGraphNode = threadGraph.nodes.find((n) => n.id === selectedGraphNodeId) || null;

  const renderBomTreeRows = (nodes: BomTreeNode[]) => {
    return nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isCollapsed = Boolean(collapsedBomIds[node.id]);
      const life = bomLifecycleBadge(node.lifecycleState);
      const product = products.find((p) => p.id === node.productId);

      return (
        <div key={node.id}>
          <div
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--tn-border)] hover:bg-[var(--tn-surface-elevated)]/60 transition-colors"
            style={{ paddingLeft: `${16 + node.depth * 22}px` }}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {hasChildren ? (
                <button
                  type="button"
                  aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
                  onClick={() =>
                    setCollapsedBomIds((prev) => ({ ...prev, [node.id]: !prev[node.id] }))
                  }
                  className="mt-0.5 p-0.5 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] rounded"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              ) : (
                <span className="w-5 inline-block shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--tn-text-primary)] tabular-nums">
                    {node.partNumber} ({node.revision})
                  </span>
                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded border border-[var(--tn-border)] bg-[var(--tn-surface-elevated)] text-[var(--tn-text-secondary)] uppercase">
                    {node.nodeType}
                  </span>
                  <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded border ${life.cls}`}>
                    {life.label}
                  </span>
                  {node.cyberComponentId && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono px-1.5 py-0.5 rounded border border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-cyan-300">
                      <Cpu className="w-3 h-3" aria-hidden="true" />
                      SBOM: {node.cyberComponentId}
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-[var(--tn-text-primary)] mt-0.5">{node.name}</p>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  {product?.name || node.productId} · Qty{' '}
                  <span className="font-mono tabular-nums">
                    {node.quantity} {node.unit}
                  </span>
                  {node.supplierName ? ` · Supplier: ${node.supplierName}` : ''}
                </p>
                {node.specNotes && <p className="text-xs text-[var(--tn-text-secondary)] mt-1">{node.specNotes}</p>}
              </div>
            </div>

            <button
              type="button"
              onClick={() => deleteBomMutation.mutate(node.id)}
              aria-label={`Delete BOM node ${node.partNumber}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-md whitespace-nowrap shrink-0 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Remove
            </button>
          </div>
          {hasChildren && !isCollapsed && <div>{renderBomTreeRows(node.children)}</div>}
        </div>
      );
    });
  };

  const singleSourceAndEolCount = bomTreeSummary.singleSourceCount + bomTreeSummary.eolRiskCount;
  const approvedReqCount = scopedRequirements.filter((r) => r.status === 'approved').length;
  const openEcoCount = scopedEcos.filter((e) => e.status === 'draft' || e.status === 'impact_analyzed').length;

  const bomOptionsForReqProduct = bomNodes.filter(
    (b) => b.productId === (reqProductId || defaultProductId),
  );
  const bomOptionsForBomParent = bomNodes.filter(
    (b) => b.productId === (bomProductId || defaultProductId),
  );
  const cyberPassportForBomProduct = cyberPassports.find(
    (cp) => cp.productId === (bomProductId || defaultProductId),
  );
  const bomOptionsForEcoProduct = bomNodes.filter(
    (b) => b.productId === (ecoProductId || defaultProductId),
  );
  const reqOptionsForEcoProduct = requirements.filter(
    (r) => r.productId === (ecoProductId || defaultProductId),
  );

  return (
    <AppShell
      title="Engineering & Digital Thread Workbench"
      breadcrumb="TRACENEST / Engineering Intelligence"
      unreadCount={unreadCount}
      primaryAction={
        <Link
          to="/cyber"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg whitespace-nowrap shrink-0 transition-colors"
        >
          <Cpu className="w-4 h-4 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
          <span className="hidden sm:inline">Cyber Passport Studio</span>
          <span className="sm:hidden">Cyber</span>
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Top KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="tn-panel rounded-xl p-4">
            <p className="text-xs font-medium text-[var(--tn-text-muted)]">Requirements</p>
            <p className="font-mono text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums mt-1">
              <AnimatedCounter value={scopedRequirements.length} />
            </p>
            <p className="text-xs text-[var(--tn-text-secondary)] mt-1 tabular-nums">
              {approvedReqCount} approved baseline
            </p>
          </div>
          <div className="tn-panel rounded-xl p-4">
            <p className="text-xs font-medium text-[var(--tn-text-muted)]">Multi-Level BOM Nodes</p>
            <p className="font-mono text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums mt-1">
              <AnimatedCounter value={bomTreeSummary.totalNodes} />
            </p>
            <p className="text-xs text-[var(--tn-text-secondary)] mt-1 tabular-nums">
              Depth {bomTreeSummary.maxDepth + (bomTreeSummary.totalNodes > 0 ? 1 : 0)} ·{' '}
              {bomTreeSummary.cyberLinkedCount} SBOM linked
            </p>
          </div>
          <div className="tn-panel rounded-xl p-4">
            <p className="text-xs font-medium text-[var(--tn-text-muted)]">Engineering Changes</p>
            <p className="font-mono text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums mt-1">
              <AnimatedCounter value={scopedEcos.length} />
            </p>
            <p className="text-xs text-[var(--tn-text-secondary)] mt-1 tabular-nums">
              {openEcoCount} pending approval
            </p>
          </div>
          <div className="tn-panel rounded-xl p-4">
            <p className="text-xs font-medium text-[var(--tn-text-muted)]">Supply &amp; EOL Risks</p>
            <p
              className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
                singleSourceAndEolCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              <AnimatedCounter value={singleSourceAndEolCount} />
            </p>
            <p className="text-xs text-[var(--tn-text-secondary)] mt-1 tabular-nums">
              {bomTreeSummary.singleSourceCount} single-source · {bomTreeSummary.eolRiskCount} EOL/NRND
            </p>
          </div>
        </section>

        {/* Product Scope Filter + Tab Bar */}
        <section className="tn-panel rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Engineering Workbench Tabs">
            {(
              [
                { id: 'requirements', label: 'Requirements', icon: FileCheck2 },
                { id: 'bom', label: 'Multi-Level BOM', icon: Layers },
                { id: 'ecos', label: 'ECO & Impact', icon: Wrench },
                { id: 'thread', label: 'Digital Thread', icon: GitBranch },
                { id: 'mbse', label: 'MBSE & Release Gate', icon: ShieldCheck },
                { id: 'barcode_sim', label: 'Barcode Intake Sim', icon: ScanBarcode },
              ] as Array<{ id: WorkbenchTab; label: string; icon: typeof Layers }>
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="eng-product-filter" className="text-xs font-medium text-[var(--tn-text-secondary)] whitespace-nowrap">
              Product Scope:
            </label>
            <select
              id="eng-product-filter"
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="tn-input px-3 py-1.5 text-xs rounded-lg max-w-[240px]"
            >
              <option value="all">All Vault Products ({products.length})</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.brand} · {p.name}
                </option>
              ))}
            </select>
            {(() => {
              const scopedProd = activeProductIdFilter
                ? products.find((p) => p.id === activeProductIdFilter)
                : undefined;
              const targetId = scopedProd?.id || scopedBomNodes[0]?.id;
              const pinned = targetId ? isPinned(targetId) : false;
              const aiQuestion = scopedProd
                ? `Analyze engineering requirements, BOM single-source exposure, and open ECOs for ${scopedProd.name}.`
                : 'Summarize cross-product BOM single-source risks, EOL components, and open engineering changes.';
              const aiLink = scopedProd
                ? `/intelligence?tab=assistant&productId=${encodeURIComponent(scopedProd.id)}&q=${encodeURIComponent(aiQuestion)}`
                : `/intelligence?tab=assistant&q=${encodeURIComponent(aiQuestion)}`;
              return (
                <>
                  {targetId && (
                    <button
                      type="button"
                      onClick={() => {
                        if (pinned) {
                          unpinItem(targetId);
                        } else if (scopedProd) {
                          pinItem({
                            id: scopedProd.id,
                            kind: 'product',
                            label: scopedProd.name,
                            sublabel: `${scopedProd.brand} · Engineering Scope`,
                            to: `/engineering?productId=${encodeURIComponent(scopedProd.id)}`,
                          });
                        } else if (scopedBomNodes[0]) {
                          const node = scopedBomNodes[0];
                          pinItem({
                            id: node.id,
                            kind: 'component',
                            label: `${node.partNumber} · ${node.name}`,
                            sublabel: node.supplierName || node.lifecycleState,
                            to: '/engineering?tab=bom',
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                        pinned
                          ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                          : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                      }`}
                    >
                      {pinned ? (
                        <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {pinned ? 'Pinned' : scopedProd ? 'Pin Scope' : 'Pin BOM Node'}
                    </button>
                  )}
                  <Link
                    to={aiLink}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-cyan-300 hover:bg-sky-500/20 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Ask AI
                  </Link>
                </>
              );
            })()}
          </div>
        </section>

        {feedback && (
          <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {/* TAB 1: REQUIREMENTS INTELLIGENCE */}
        {activeTab === 'requirements' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-6">
              <section className="tn-panel rounded-xl p-5 space-y-4">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Register Product Requirement
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!reqCode.trim() || !reqTitle.trim() || !reqDescription.trim()) {
                      setErrorMsg('Requirement code, title, and specification description are required.');
                      return;
                    }
                    createReqMutation.mutate();
                  }}
                  className="space-y-3 text-xs"
                >
                  <div>
                    <label htmlFor="req-product" className="block text-[var(--tn-text-secondary)] mb-1">
                      Linked Vault Product *
                    </label>
                    <select
                      id="req-product"
                      value={reqProductId}
                      onChange={(e) => {
                        setReqProductId(e.target.value);
                        setReqLinkedBomIds([]);
                      }}
                      className="tn-input w-full px-2.5 py-2 rounded-lg"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.brand} · {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="req-code" className="block text-[var(--tn-text-secondary)] mb-1">
                        Req Code *
                      </label>
                      <input
                        id="req-code"
                        type="text"
                        value={reqCode}
                        onChange={(e) => setReqCode(e.target.value)}
                        placeholder="REQ-SAF-301"
                        className="tn-input w-full px-2.5 py-2 font-mono rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="req-type" className="block text-[var(--tn-text-secondary)] mb-1">
                        Domain
                      </label>
                      <select
                        id="req-type"
                        value={reqType}
                        onChange={(e) => setReqType(e.target.value as RequirementType)}
                        className="tn-input w-full px-2.5 py-2 rounded-lg"
                      >
                        <option value="safety">Safety</option>
                        <option value="cyber">Cybersecurity</option>
                        <option value="regulatory">Regulatory</option>
                        <option value="reliability">Reliability</option>
                        <option value="functional">Functional</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="req-title" className="block text-[var(--tn-text-secondary)] mb-1">
                      Requirement Title *
                    </label>
                    <input
                      id="req-title"
                      type="text"
                      value={reqTitle}
                      onChange={(e) => setReqTitle(e.target.value)}
                      placeholder="e.g., Thermal cutout activation within 400ms"
                      className="tn-input w-full px-2.5 py-2 rounded-lg"
                    />
                  </div>

                  <div>
                    <label htmlFor="req-desc" className="block text-[var(--tn-text-secondary)] mb-1">
                      Specification &amp; Acceptance Criteria *
                    </label>
                    <textarea
                      id="req-desc"
                      rows={3}
                      value={reqDescription}
                      onChange={(e) => setReqDescription(e.target.value)}
                      placeholder="Measurable engineering requirement and verification conditions..."
                      className="tn-input w-full px-2.5 py-2 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="req-priority" className="block text-[var(--tn-text-secondary)] mb-1">
                        Priority
                      </label>
                      <select
                        id="req-priority"
                        value={reqPriority}
                        onChange={(e) => setReqPriority(e.target.value as 'critical' | 'high' | 'standard')}
                        className="tn-input w-full px-2.5 py-2 rounded-lg"
                      >
                        <option value="critical">Critical</option>
                        <option value="high">High</option>
                        <option value="standard">Standard</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="req-reg" className="block text-[var(--tn-text-secondary)] mb-1">
                        Linked Regulation
                      </label>
                      <select
                        id="req-reg"
                        value={reqLinkedRegDocId}
                        onChange={(e) => setReqLinkedRegDocId(e.target.value)}
                        className="tn-input w-full px-2.5 py-2 rounded-lg"
                      >
                        <option value="">None</option>
                        {regulatoryDocuments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.regCode}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {bomOptionsForReqProduct.length > 0 && (
                    <div>
                      <p className="text-[var(--tn-text-secondary)] mb-1">Link to BOM Assemblies / Parts</p>
                      <div className="max-h-28 overflow-y-auto tn-panel-elevated rounded-lg p-2 space-y-1 text-[var(--tn-text-primary)]">
                        {bomOptionsForReqProduct.map((b) => (
                          <label key={b.id} className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={reqLinkedBomIds.includes(b.id)}
                              onChange={(e) =>
                                setReqLinkedBomIds((prev) =>
                                  e.target.checked
                                    ? [...prev, b.id]
                                    : prev.filter((item) => item !== b.id),
                                )
                              }
                            />
                            <span className="font-mono text-[11px]">{b.partNumber}</span>
                            <span className="truncate">{b.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="req-evid" className="block text-[var(--tn-text-secondary)] mb-1">
                      Verification / Lab Test Evidence Reference
                    </label>
                    <input
                      id="req-evid"
                      type="text"
                      value={reqTestEvidence}
                      onChange={(e) => setReqTestEvidence(e.target.value)}
                      placeholder="e.g., LAB-RPT-2026-14"
                      className="tn-input w-full px-2.5 py-2 font-mono rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={createReqMutation.isPending || products.length === 0}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60 whitespace-nowrap transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    {createReqMutation.isPending ? 'Saving...' : 'Save Draft Requirement'}
                  </button>
                </form>
              </section>

              {/* AI Engineering Draft Extractor */}
              <section className="tn-panel rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                    <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                      AI Spec &amp; BOM Draft Extractor
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                    ai_extracted_pending_review
                  </span>
                </div>
                <p className="text-xs text-[var(--tn-text-secondary)]">
                  Paste product engineering notes or compliance brief to extract structured draft requirements and BOM parts for human review.
                </p>
                <textarea
                  rows={3}
                  value={aiSpecText}
                  onChange={(e) => setAiSpecText(e.target.value)}
                  placeholder="Paste engineering specification excerpt (e.g., 'Enclosure UL94 V-0 ABS, dual NTC battery cutoff at 58C, ESP32-C6 BLE MCU running Zephyr 3.7')..."
                  className="tn-input w-full px-2.5 py-2 text-xs rounded-lg"
                />
                <button
                  type="button"
                  disabled={aiExtractMutation.isPending || aiSpecText.trim().length < 10}
                  onClick={() => aiExtractMutation.mutate()}
                  className="w-full px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60 whitespace-nowrap transition-colors"
                >
                  {aiExtractMutation.isPending ? 'Extracting Draft...' : 'Extract Draft for Review'}
                </button>

                {aiDraft && (
                  <div className="pt-3 border-t border-[var(--tn-border)] space-y-2.5 text-xs">
                    <p className="font-medium text-[var(--tn-text-primary)]">{aiDraft.extractionNotes}</p>
                    {aiDraft.requirements.map((r, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg tn-panel-elevated space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[var(--tn-text-primary)]">{r.reqCode}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setReqCode(r.reqCode);
                              setReqTitle(r.title);
                              setReqDescription(r.description);
                              setReqType(r.reqType);
                              setReqPriority(r.priority);
                            }}
                            className="text-sky-600 dark:text-cyan-400 font-medium hover:underline whitespace-nowrap"
                          >
                            Load into Form
                          </button>
                        </div>
                        <p className="font-medium text-[var(--tn-text-primary)]">{r.title}</p>
                        <p className="text-[var(--tn-text-secondary)]">{r.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Requirements Registry */}
            <section className="lg:col-span-7 tn-panel rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[var(--tn-border)] flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    Requirements Traceability Registry
                  </h2>
                  <p className="text-xs text-[var(--tn-text-muted)]">
                    Trace engineering baselines to regulations, BOM assemblies, and lab test evidence.
                  </p>
                </div>
                <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                  {scopedRequirements.length} record(s)
                </span>
              </div>

              {scopedRequirements.length === 0 ? (
                <div className="p-6">
                  <EmptyCommandState
                    icon={<FileCheck2 className="w-5 h-5" aria-hidden="true" />}
                    title="No requirements recorded"
                    description="Register product requirements or extract structured drafts for this product scope."
                  />
                </div>
              ) : (
                <div className="divide-y divide-[var(--tn-border)]">
                  {scopedRequirements.map((reqItem) => {
                    const product = products.find((p) => p.id === reqItem.productId);
                    const regDoc = regulatoryDocuments.find((d) => d.id === reqItem.linkedRegDocId);
                    const linkedBoms = bomNodes.filter((b) => reqItem.linkedBomIds.includes(b.id));

                    return (
                      <div key={reqItem.id} className="p-5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[var(--tn-text-primary)] tabular-nums">
                              {reqItem.reqCode}
                            </span>
                            <span className="text-[11px] px-1.5 py-0.5 rounded border border-[var(--tn-border)] bg-[var(--tn-surface-elevated)] text-[var(--tn-text-secondary)] uppercase">
                              {reqItem.reqType}
                            </span>
                            <span
                              className={`text-[11px] font-medium px-1.5 py-0.5 rounded border ${statusBoxClass(reqItem.status)}`}
                            >
                              {reqItem.status.replace('_', ' ')}
                            </span>
                            {reqItem.priority === 'critical' && (
                              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300">
                                Critical
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteReqMutation.mutate(reqItem.id)}
                            className="text-xs text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
                          >
                            Delete
                          </button>
                        </div>

                        <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                          {reqItem.title}
                        </h3>
                        <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">{reqItem.description}</p>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--tn-text-muted)] pt-1">
                          <span>Product: {product?.name || reqItem.productId}</span>
                          {regDoc && <span className="font-mono text-sky-700 dark:text-cyan-400">Reg: {regDoc.regCode}</span>}
                          {reqItem.testEvidenceRef && (
                            <span className="font-mono">Test Ref: {reqItem.testEvidenceRef}</span>
                          )}
                          {linkedBoms.length > 0 && (
                            <span className="font-mono">
                              BOM: {linkedBoms.map((b) => b.partNumber).join(', ')}
                            </span>
                          )}
                        </div>

                        {isPrivileged && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--tn-border)]">
                            <button
                              type="button"
                              onClick={() =>
                                reviewReqMutation.mutate({ reqItem, decision: 'approved' })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-md whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Approve Baseline
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                reviewReqMutation.mutate({ reqItem, decision: 'in_review' })
                              }
                              className="px-2.5 py-1 text-xs font-medium text-[var(--tn-text-secondary)] tn-panel-elevated hover:text-[var(--tn-text-primary)] rounded-md whitespace-nowrap"
                            >
                              Mark In Review
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                reviewReqMutation.mutate({ reqItem, decision: 'superseded' })
                              }
                              className="px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-md whitespace-nowrap"
                            >
                              Supersede
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: MULTI-LEVEL BOM UNIVERSE */}
        {activeTab === 'bom' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-4 tn-panel rounded-xl p-5 space-y-4 h-fit">
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Add BOM Node / Assembly
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!bomPartNumber.trim() || !bomName.trim()) {
                    setErrorMsg('Part number and component name are required.');
                    return;
                  }
                  createBomMutation.mutate();
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label htmlFor="bom-product" className="block text-[var(--tn-text-secondary)] mb-1">
                    Product *
                  </label>
                  <select
                    id="bom-product"
                    value={bomProductId}
                    onChange={(e) => {
                      setBomProductId(e.target.value);
                      setBomParentId('');
                      setBomCyberCompId('');
                    }}
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.brand} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bom-parent" className="block text-[var(--tn-text-secondary)] mb-1">
                    Parent Assembly (optional for top-level)
                  </label>
                  <select
                    id="bom-parent"
                    value={bomParentId}
                    onChange={(e) => setBomParentId(e.target.value)}
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  >
                    <option value="">Top-Level Root Assembly</option>
                    {bomOptionsForBomParent.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.partNumber} · {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bom-pn" className="block text-[var(--tn-text-secondary)] mb-1">
                      Part Number *
                    </label>
                    <input
                      id="bom-pn"
                      type="text"
                      value={bomPartNumber}
                      onChange={(e) => setBomPartNumber(e.target.value)}
                      placeholder="MCU-ESP32-S3"
                      className="w-full px-2.5 py-2 font-mono tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="bom-rev" className="block text-[var(--tn-text-secondary)] mb-1">
                      Revision *
                    </label>
                    <input
                      id="bom-rev"
                      type="text"
                      value={bomRevision}
                      onChange={(e) => setBomRevision(e.target.value)}
                      placeholder="R1"
                      className="w-full px-2.5 py-2 font-mono tn-input rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bom-name" className="block text-[var(--tn-text-secondary)] mb-1">
                    Component / Assembly Name *
                  </label>
                  <input
                    id="bom-name"
                    type="text"
                    value={bomName}
                    onChange={(e) => setBomName(e.target.value)}
                    placeholder="Thermal Cutoff Bimetal Switch"
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="bom-type" className="block text-[var(--tn-text-secondary)] mb-1">
                      Type
                    </label>
                    <select
                      id="bom-type"
                      value={bomType}
                      onChange={(e) => setBomType(e.target.value as BomNodeType)}
                      className="w-full px-2 py-2 tn-input rounded-lg"
                    >
                      <option value="assembly">Assembly</option>
                      <option value="subassembly">Subassembly</option>
                      <option value="component">Component</option>
                      <option value="firmware">Firmware</option>
                      <option value="packaging">Packaging</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="bom-qty" className="block text-[var(--tn-text-secondary)] mb-1">
                      Qty
                    </label>
                    <input
                      id="bom-qty"
                      type="number"
                      min="0.01"
                      step="any"
                      value={bomQty}
                      onChange={(e) => setBomQty(e.target.value)}
                      className="w-full px-2 py-2 font-mono tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="bom-unit" className="block text-[var(--tn-text-secondary)] mb-1">
                      Unit
                    </label>
                    <input
                      id="bom-unit"
                      type="text"
                      value={bomUnit}
                      onChange={(e) => setBomUnit(e.target.value)}
                      className="w-full px-2 py-2 tn-input rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bom-supplier" className="block text-[var(--tn-text-secondary)] mb-1">
                      Supplier
                    </label>
                    <input
                      id="bom-supplier"
                      type="text"
                      value={bomSupplier}
                      onChange={(e) => setBomSupplier(e.target.value)}
                      placeholder="Primary vendor"
                      className="w-full px-2.5 py-2 tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="bom-life" className="block text-[var(--tn-text-secondary)] mb-1">
                      Lifecycle State
                    </label>
                    <select
                      id="bom-life"
                      value={bomLifecycle}
                      onChange={(e) => setBomLifecycle(e.target.value as BomLifecycleState)}
                      className="w-full px-2.5 py-2 tn-input rounded-lg"
                    >
                      <option value="active">Active</option>
                      <option value="single_source_risk">Single-Source Risk</option>
                      <option value="nrnd">NRND</option>
                      <option value="eol">End of Life (EOL)</option>
                    </select>
                  </div>
                </div>

                {cyberPassportForBomProduct && cyberPassportForBomProduct.components.length > 0 && (
                  <div>
                    <label htmlFor="bom-sbom" className="block text-[var(--tn-text-secondary)] mb-1">
                      Link Cyber SBOM Component (optional)
                    </label>
                    <select
                      id="bom-sbom"
                      value={bomCyberCompId}
                      onChange={(e) => setBomCyberCompId(e.target.value)}
                      className="w-full px-2.5 py-2 tn-input rounded-lg"
                    >
                      <option value="">None</option>
                      {cyberPassportForBomProduct.components.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} @ {c.version}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="bom-notes" className="block text-[var(--tn-text-secondary)] mb-1">
                    Engineering Spec Notes
                  </label>
                  <input
                    id="bom-notes"
                    type="text"
                    value={bomNotes}
                    onChange={(e) => setBomNotes(e.target.value)}
                    placeholder="Lead time, compliance tolerance, or datasheet note"
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={createBomMutation.isPending || products.length === 0}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {createBomMutation.isPending ? 'Adding...' : 'Add BOM Node'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-8 tn-panel rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[var(--tn-border)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    Hierarchical Bill of Materials Tree
                  </h2>
                  <p className="text-xs text-[var(--tn-text-muted)]">
                    Multi-level hardware assemblies, subassemblies, firmware images, and Cyber SBOM links.
                  </p>
                </div>
                <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                  {bomTreeSummary.totalNodes} node(s) · {bomTreeSummary.roots.length} root assembly
                </span>
              </div>

              {bomTreeSummary.roots.length === 0 ? (
                <div className="p-6">
                  <EmptyCommandState
                    icon={<Layers className="w-5 h-5" aria-hidden="true" />}
                    title="No BOM Nodes Recorded"
                    description="Add a root assembly or component node on the left to construct the multi-level hardware and firmware tree."
                  />
                </div>
              ) : (
                <div>{renderBomTreeRows(bomTreeSummary.roots)}</div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: ECO & IMPACT ENGINE */}
        {activeTab === 'ecos' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4 h-fit">
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Create Engineering Change Order (ECO)
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!ecoNumber.trim() || !ecoTitle.trim() || !ecoReason.trim()) {
                    setErrorMsg('ECO number, title, and engineering change reason are required.');
                    return;
                  }
                  createEcoMutation.mutate();
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label htmlFor="eco-product" className="block text-[var(--tn-text-secondary)] mb-1">
                    Product *
                  </label>
                  <select
                    id="eco-product"
                    value={ecoProductId}
                    onChange={(e) => {
                      setEcoProductId(e.target.value);
                      setEcoTargetBomIds([]);
                      setEcoTargetReqIds([]);
                    }}
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.brand} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="eco-num" className="block text-[var(--tn-text-secondary)] mb-1">
                      ECO Number *
                    </label>
                    <input
                      id="eco-num"
                      type="text"
                      value={ecoNumber}
                      onChange={(e) => setEcoNumber(e.target.value)}
                      placeholder="ECO-2026-042"
                      className="w-full px-2.5 py-2 font-mono tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="eco-sev" className="block text-[var(--tn-text-secondary)] mb-1">
                      Severity
                    </label>
                    <select
                      id="eco-sev"
                      value={ecoSeverity}
                      onChange={(e) => setEcoSeverity(e.target.value as EcoSeverity)}
                      className="w-full px-2.5 py-2 tn-input rounded-lg"
                    >
                      <option value="minor">Minor</option>
                      <option value="major">Major</option>
                      <option value="safety_critical">Safety Critical</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="eco-title" className="block text-[var(--tn-text-secondary)] mb-1">
                    Change Title *
                  </label>
                  <input
                    id="eco-title"
                    type="text"
                    value={ecoTitle}
                    onChange={(e) => setEcoTitle(e.target.value)}
                    placeholder="e.g., Replace optical particulate sensor"
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="eco-reason" className="block text-[var(--tn-text-secondary)] mb-1">
                    Engineering Justification *
                  </label>
                  <textarea
                    id="eco-reason"
                    rows={2}
                    value={ecoReason}
                    onChange={(e) => setEcoReason(e.target.value)}
                    placeholder="Supply mitigation, safety remediation, or firmware patch details..."
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                </div>

                <div>
                  <p className="text-[var(--tn-text-secondary)] mb-1">Affected BOM Nodes</p>
                  <div className="max-h-28 overflow-y-auto tn-panel-elevated rounded-lg p-2 space-y-1">
                    {bomOptionsForEcoProduct.length === 0 ? (
                      <p className="text-[var(--tn-text-muted)]">No BOM nodes for this product.</p>
                    ) : (
                      bomOptionsForEcoProduct.map((b) => (
                        <label key={b.id} className="flex items-center gap-2 cursor-pointer text-[var(--tn-text-secondary)]">
                          <input
                            type="checkbox"
                            checked={ecoTargetBomIds.includes(b.id)}
                            onChange={(e) =>
                              setEcoTargetBomIds((prev) =>
                                e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id),
                              )
                            }
                          />
                          <span className="font-mono text-[11px] text-[var(--tn-text-primary)]">{b.partNumber}</span>
                          <span className="truncate">{b.name}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-[var(--tn-text-secondary)] mb-1">Affected Requirements</p>
                  <div className="max-h-24 overflow-y-auto tn-panel-elevated rounded-lg p-2 space-y-1">
                    {reqOptionsForEcoProduct.length === 0 ? (
                      <p className="text-[var(--tn-text-muted)]">No requirements for this product.</p>
                    ) : (
                      reqOptionsForEcoProduct.map((r) => (
                        <label key={r.id} className="flex items-center gap-2 cursor-pointer text-[var(--tn-text-secondary)]">
                          <input
                            type="checkbox"
                            checked={ecoTargetReqIds.includes(r.id)}
                            onChange={(e) =>
                              setEcoTargetReqIds((prev) =>
                                e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id),
                              )
                            }
                          />
                          <span className="font-mono text-[11px] text-[var(--tn-text-primary)]">{r.reqCode}</span>
                          <span className="truncate">{r.title}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={impactPreviewMutation.isPending}
                    onClick={() => impactPreviewMutation.mutate()}
                    className="flex-1 px-3 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg whitespace-nowrap transition-colors"
                  >
                    Preview Impact
                  </button>
                  <button
                    type="submit"
                    disabled={createEcoMutation.isPending || products.length === 0}
                    className="flex-1 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60 whitespace-nowrap transition-colors"
                  >
                    {createEcoMutation.isPending ? 'Analyzing...' : 'Create & Analyze ECO'}
                  </button>
                </div>
              </form>
            </section>

            <div className="lg:col-span-7 space-y-6">
              {/* Live Impact Report */}
              {activeImpactReport && (
                <section className="tn-panel rounded-xl p-5 space-y-4 border-blue-500/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono text-blue-600 dark:text-cyan-400 uppercase">
                        Deterministic Digital Thread Traversal
                      </p>
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        {activeImpactLabel}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveImpactReport(null)}
                      className="text-xs text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] transition-colors"
                    >
                      Close Report
                    </button>
                  </div>
                  <p className="text-xs text-[var(--tn-text-secondary)] tn-panel-elevated rounded-lg p-3">
                    {activeImpactReport.summary}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg tn-panel-elevated">
                      <p className="font-semibold text-[var(--tn-text-primary)] mb-1.5">
                        Impacted BOM Assemblies ({activeImpactReport.impactedBomNodes.length})
                      </p>
                      {activeImpactReport.impactedBomNodes.length === 0 ? (
                        <p className="text-[var(--tn-text-muted)]">None</p>
                      ) : (
                        <ul className="space-y-1">
                          {activeImpactReport.impactedBomNodes.map((b) => (
                            <li key={b.id} className="font-mono text-[var(--tn-text-secondary)]">
                              {b.partNumber} · {b.name}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="p-3 rounded-lg tn-panel-elevated">
                      <p className="font-semibold text-[var(--tn-text-primary)] mb-1.5">
                        Impacted Requirements ({activeImpactReport.impactedRequirements.length})
                      </p>
                      {activeImpactReport.impactedRequirements.length === 0 ? (
                        <p className="text-[var(--tn-text-muted)]">None</p>
                      ) : (
                        <ul className="space-y-1">
                          {activeImpactReport.impactedRequirements.map((r) => (
                            <li key={r.id} className="text-[var(--tn-text-secondary)]">
                              <span className="font-mono font-semibold text-[var(--tn-text-primary)]">{r.reqCode}</span> · {r.title}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="p-3 rounded-lg tn-panel-elevated">
                      <p className="font-semibold text-[var(--tn-text-primary)] mb-1.5">
                        Cyber Passports ({activeImpactReport.impactedCyberPassports.length})
                      </p>
                      {activeImpactReport.impactedCyberPassports.length === 0 ? (
                        <p className="text-[var(--tn-text-muted)]">None</p>
                      ) : (
                        <ul className="space-y-1">
                          {activeImpactReport.impactedCyberPassports.map((c) => (
                            <li key={c.id} className="text-[var(--tn-text-secondary)]">
                              {c.productName} · FW <span className="font-mono">{c.firmwareVersion}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="p-3 rounded-lg tn-panel-elevated">
                      <p className="font-semibold text-[var(--tn-text-primary)] mb-1.5">
                        Regulations &amp; Safety Matches
                      </p>
                      <ul className="space-y-1 text-[var(--tn-text-secondary)]">
                        {activeImpactReport.impactedRegulations.map((reg) => (
                          <li key={reg.id} className="font-mono text-blue-700 dark:text-cyan-300">
                            {reg.regCode} ({reg.jurisdiction})
                          </li>
                        ))}
                        {activeImpactReport.activeSafetyMatches.map((m) => (
                          <li key={m.id} className="text-red-700 dark:text-red-300 font-medium">
                            Active {m.matchStatus.replace('_', ' ')}: {m.evidence}
                          </li>
                        ))}
                        {activeImpactReport.impactedRegulations.length === 0 &&
                          activeImpactReport.activeSafetyMatches.length === 0 && (
                            <li className="text-[var(--tn-text-muted)]">No active recall matches or regulations linked.</li>
                          )}
                      </ul>
                    </div>
                  </div>
                </section>
              )}

              {/* Saved ECO Queue */}
              <section className="tn-panel rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--tn-border)] flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Engineering Change Orders
                    </h2>
                    <p className="text-xs text-[var(--tn-text-muted)]">
                      Change requests with automated impact lineage and reviewer approval gates.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                    {scopedEcos.length} ECO(s)
                  </span>
                </div>

                {scopedEcos.length === 0 ? (
                  <div className="p-6">
                    <EmptyCommandState
                      icon={<Wrench className="w-5 h-5" aria-hidden="true" />}
                      title="No Engineering Change Orders Yet"
                      description="Use the form on the left to analyze and submit an engineering change request against BOM nodes or requirements."
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--tn-border)]">
                    {scopedEcos.map((eco) => {
                      const prod = products.find((p) => p.id === eco.productId);
                      return (
                        <div key={eco.id} className="p-5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[var(--tn-text-primary)]">
                                {eco.ecoNumber}
                              </span>
                              <span
                                className={`text-[11px] font-medium px-1.5 py-0.5 rounded border ${statusBoxClass(eco.status)}`}
                              >
                                {eco.status.replace('_', ' ')}
                              </span>
                              {eco.severity === 'safety_critical' && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300">
                                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                  Safety Critical
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => inspectSavedEcoImpact(eco)}
                              className="text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                            >
                              Inspect Impact Traversal
                            </button>
                          </div>
                          <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                            {eco.title}
                          </h3>
                          <p className="text-xs text-[var(--tn-text-secondary)]">{eco.reason}</p>
                          <p className="text-xs text-[var(--tn-text-secondary)] tn-panel-elevated rounded-lg p-2.5">
                            {eco.impactSummary}
                          </p>
                          <p className="text-[11px] text-[var(--tn-text-muted)]">
                            Product: {prod?.name || eco.productId} · Targets:{' '}
                            <span className="font-mono tabular-nums">
                              {eco.targetBomIds.length} BOM / {eco.targetRequirementIds.length} Req
                            </span>
                          </p>

                          {isPrivileged && (
                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--tn-border)]">
                              <button
                                type="button"
                                onClick={() => reviewEcoMutation.mutate({ eco, decision: 'approved' })}
                                className="px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-md whitespace-nowrap transition-colors"
                              >
                                Approve ECO
                              </button>
                              <button
                                type="button"
                                onClick={() => reviewEcoMutation.mutate({ eco, decision: 'implemented' })}
                                className="px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-cyan-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-md whitespace-nowrap transition-colors"
                              >
                                Mark Implemented
                              </button>
                              <button
                                type="button"
                                onClick={() => reviewEcoMutation.mutate({ eco, decision: 'rejected' })}
                                className="px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-md whitespace-nowrap transition-colors"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* TAB 4: DIGITAL THREAD CANVAS */}
        {activeTab === 'thread' && (
          <section className="tn-panel rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Interactive Digital Thread Lineage Graph
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Click any node to highlight upstream regulations/requirements and downstream BOM parts, Cyber SBOMs, Vault products, and active recall notices.
                </p>
              </div>
              {selectedGraphNodeId && (
                <button
                  type="button"
                  onClick={() => setSelectedGraphNodeId(null)}
                  className="px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg whitespace-nowrap transition-colors"
                >
                  Clear Selection
                </button>
              )}
            </div>

            {threadGraph.nodes.length === 0 ? (
              <EmptyCommandState
                icon={<GitBranch className="w-5 h-5" aria-hidden="true" />}
                title="No Digital Thread Nodes"
                description="Register Vault products, requirements, or BOM nodes to populate the interactive Digital Thread canvas."
              />
            ) : (
              <div className="overflow-x-auto tn-panel-elevated rounded-xl">
                <svg
                  viewBox={`0 0 ${threadGraph.width} ${threadGraph.height}`}
                  className="w-full min-w-[960px] h-auto block select-none"
                  role="img"
                  aria-label="Digital Thread Lineage Graph"
                >
                  {/* Column headers */}
                  {[
                    { x: 40, label: '01. REGULATIONS' },
                    { x: 245, label: '02. REQUIREMENTS' },
                    { x: 455, label: '03. BOM NODES' },
                    { x: 665, label: '04. CYBER SBOM' },
                    { x: 875, label: '05. VAULT PRODUCT' },
                    { x: 1085, label: '06. RECALL MATCHES' },
                  ].map((col) => (
                    <text
                      key={col.label}
                      x={col.x}
                      y={28}
                      className="fill-[var(--tn-text-muted)] text-[10px] font-mono font-semibold"
                    >
                      {col.label}
                    </text>
                  ))}

                  {/* Edges */}
                  {threadGraph.edges.map((edge) => {
                    const fromNode = threadGraph.nodes.find((n) => n.id === edge.from);
                    const toNode = threadGraph.nodes.find((n) => n.id === edge.to);
                    if (!fromNode || !toNode) return null;
                    const x1 = fromNode.x + 165;
                    const y1 = fromNode.y + 26;
                    const x2 = toNode.x;
                    const y2 = toNode.y + 26;
                    const cx = (x1 + x2) / 2;
                    const isHighlighted =
                      !selectedGraphNodeId || lineageHighlight.edges.has(edge.id);

                    return (
                      <g key={edge.id} opacity={isHighlighted ? 1 : 0.18}>
                        <path
                          d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                          fill="none"
                          stroke={selectedGraphNodeId && isHighlighted ? '#3b82f6' : '#64748b'}
                          strokeWidth={selectedGraphNodeId && isHighlighted ? 2.2 : 1.3}
                        />
                        <text
                          x={cx}
                          y={(y1 + y2) / 2 - 4}
                          textAnchor="middle"
                          className="fill-[var(--tn-text-muted)] text-[9px] font-mono"
                        >
                          {edge.relation}
                        </text>
                      </g>
                    );
                  })}

                  {/* Nodes */}
                  {threadGraph.nodes.map((node) => {
                    const isSelected = node.id === selectedGraphNodeId;
                    const isInLineage =
                      !selectedGraphNodeId || lineageHighlight.nodes.has(node.id);
                    const strokeColor =
                      isSelected
                        ? '#3b82f6'
                        : node.statusTone === 'danger'
                          ? '#ef4444'
                          : node.statusTone === 'warning'
                            ? '#f59e0b'
                            : node.statusTone === 'nominal'
                              ? '#10b981'
                              : '#64748b';
                    const fillClass =
                      node.statusTone === 'danger'
                        ? 'fill-red-50 dark:fill-red-950/70'
                        : node.statusTone === 'warning'
                          ? 'fill-amber-50 dark:fill-amber-950/60'
                          : 'fill-white dark:fill-slate-900/95';

                    return (
                      <g
                        key={node.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${node.layer}: ${node.label}`}
                        transform={`translate(${node.x}, ${node.y})`}
                        opacity={isInLineage ? 1 : 0.25}
                        onClick={() =>
                          setSelectedGraphNodeId((prev) => (prev === node.id ? null : node.id))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedGraphNodeId((prev) => (prev === node.id ? null : node.id));
                          }
                        }}
                        className="cursor-pointer focus:outline-none"
                      >
                        <rect
                          width={165}
                          height={52}
                          rx={8}
                          className={fillClass}
                          stroke={strokeColor}
                          strokeWidth={isSelected ? 2.4 : 1.2}
                        />
                        <text
                          x={10}
                          y={20}
                          className="fill-[var(--tn-text-primary)] text-[11px] font-mono font-bold"
                        >
                          {node.label.slice(0, 21)}
                        </text>
                        <text x={10} y={37} className="fill-[var(--tn-text-secondary)] text-[10px]">
                          {node.subtitle.slice(0, 24)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {selectedGraphNode && (
              <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-mono uppercase text-blue-700 dark:text-cyan-300 font-semibold">
                    {selectedGraphNode.layer}
                  </span>
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)] mt-0.5">
                    {selectedGraphNode.label} — {selectedGraphNode.subtitle}
                  </h3>
                  <p className="text-[var(--tn-text-secondary)] mt-0.5">
                    Connected to {Math.max(0, lineageHighlight.nodes.size - 1)} upstream/downstream Digital Thread node(s).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedGraphNode.layer === 'product' && (
                    <Link
                      to={`/vault/${selectedGraphNode.id.replace(/^prod_/, '')}`}
                      className="px-3 py-1.5 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
                    >
                      Open Product Dossier
                    </Link>
                  )}
                  {selectedGraphNode.layer === 'bom' && (
                    <button
                      type="button"
                      onClick={() => handleTabChange('bom')}
                      className="px-3 py-1.5 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
                    >
                      Inspect in BOM Tree
                    </button>
                  )}
                  {selectedGraphNode.layer === 'requirement' && (
                    <button
                      type="button"
                      onClick={() => handleTabChange('requirements')}
                      className="px-3 py-1.5 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
                    >
                      Inspect Requirement
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 5: MBSE INTERFACES, BASELINES, ADRs, RELEASE GATE & SYSML/OSLC EXPORT */}
        {activeTab === 'mbse' && (
          <div className="space-y-6">
            {mbseTargetProduct && (
              <section className="tn-panel rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[var(--tn-text-muted)] uppercase">
                      Target Product · {mbseTargetProduct.brand} {mbseTargetProduct.name}
                    </p>
                    <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mt-0.5">
                      Automated Release Readiness Gate &amp; Standards Export
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const sysml = exportSysMlV2Model({
                          product: mbseTargetProduct,
                          requirements,
                          bomNodes,
                          interfaces: mbseInterfaces,
                        });
                        downloadTextArtifact(
                          `${mbseTargetProduct.modelNumber || mbseTargetProduct.id}.sysml`,
                          'text/plain;charset=utf-8',
                          sysml,
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg whitespace-nowrap transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Export SysML v2
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const oslc = exportOslcJsonLd({
                          product: mbseTargetProduct,
                          requirements,
                          ecos,
                        });
                        downloadTextArtifact(
                          `${mbseTargetProduct.modelNumber || mbseTargetProduct.id}-oslc.jsonld`,
                          'application/ld+json;charset=utf-8',
                          JSON.stringify(oslc, null, 2),
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg whitespace-nowrap transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Export OSLC JSON-LD
                    </button>
                  </div>
                </div>

                {clientReleaseGate && (
                  <div className="space-y-3">
                    <div
                      className={`p-3.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                        clientReleaseGate.readyForRelease
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                      }`}
                    >
                      <span className="font-mono font-bold uppercase">
                        Release Gate: {clientReleaseGate.readyForRelease ? 'READY FOR RELEASE' : 'BLOCKED'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {clientReleaseGate.blockingCount} blocking · {clientReleaseGate.warningCount} warning
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {clientReleaseGate.checks.map((chk) => (
                        <div key={chk.id} className="p-3 rounded-lg tn-panel-elevated text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2 font-mono">
                            <span
                              className={
                                chk.passed
                                  ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                  : chk.blocking
                                    ? 'text-red-600 dark:text-red-400 font-bold'
                                    : 'text-amber-600 dark:text-amber-400 font-bold'
                              }
                            >
                              {chk.passed ? 'PASS' : chk.blocking ? 'BLOCK' : 'WARN'}
                            </span>
                            <span className="text-[10px] text-[var(--tn-text-muted)] uppercase">
                              {chk.blocking ? 'Mandatory' : 'Advisory'}
                            </span>
                          </div>
                          <p className="font-semibold text-[var(--tn-text-primary)]">{chk.label}</p>
                          <p className="text-[var(--tn-text-secondary)]">{chk.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left column: Create MBSE Interface, Baseline, ADR */}
              <div className="lg:col-span-5 space-y-5">
                <section className="tn-panel rounded-xl p-5 space-y-3 text-xs">
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Define MBSE Subsystem Interface
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={ifCode}
                      onChange={(e) => setIfCode(e.target.value)}
                      placeholder="IF-PWR-09"
                      aria-label="Interface code"
                      className="px-2.5 py-2 font-mono tn-input rounded-lg"
                    />
                    <select
                      value={ifType}
                      onChange={(e) => setIfType(e.target.value as MbseInterfaceType)}
                      aria-label="Interface domain"
                      className="px-2.5 py-2 tn-input rounded-lg"
                    >
                      <option value="electrical">Electrical</option>
                      <option value="thermal">Thermal</option>
                      <option value="data_bus">Data Bus</option>
                      <option value="rf_wireless">RF Wireless</option>
                      <option value="mechanical">Mechanical</option>
                      <option value="fluid">Fluid</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={ifTitle}
                    onChange={(e) => setIfTitle(e.target.value)}
                    placeholder="Interface title (e.g., BMS UART Interlock)"
                    aria-label="Interface title"
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                  <input
                    type="text"
                    value={ifSpec}
                    onChange={(e) => setIfSpec(e.target.value)}
                    placeholder="Protocol / Spec (e.g., 24V Isolated GPIO)"
                    aria-label="Interface protocol or spec"
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      value={ifSourceBomId}
                      onChange={(e) => setIfSourceBomId(e.target.value)}
                      aria-label="Source BOM node"
                      className="px-2.5 py-2 tn-input rounded-lg"
                    >
                      <option value="">Source BOM node...</option>
                      {bomNodes
                        .filter((b) => !mbseTargetProductId || b.productId === mbseTargetProductId)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.partNumber}
                          </option>
                        ))}
                    </select>
                    <select
                      value={ifTargetBomId}
                      onChange={(e) => setIfTargetBomId(e.target.value)}
                      aria-label="Target BOM node"
                      className="px-2.5 py-2 tn-input rounded-lg"
                    >
                      <option value="">Target BOM node...</option>
                      {bomNodes
                        .filter((b) => !mbseTargetProductId || b.productId === mbseTargetProductId)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.partNumber}
                          </option>
                        ))}
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[var(--tn-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={ifSafetyCrit}
                      onChange={(e) => setIfSafetyCrit(e.target.checked)}
                    />
                    <span>Safety-critical interface</span>
                  </label>
                  <button
                    type="button"
                    disabled={!ifCode.trim() || !ifTitle.trim() || !ifSpec.trim() || createIfMutation.isPending}
                    onClick={() => createIfMutation.mutate()}
                    className="w-full py-2 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 transition-colors"
                  >
                    Add Interface Link
                  </button>
                </section>

                <section className="tn-panel rounded-xl p-5 space-y-3 text-xs">
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Capture Configuration Baseline
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={blTag}
                      onChange={(e) => setBlTag(e.target.value)}
                      placeholder="BL-AH300-2.5"
                      className="px-2.5 py-2 font-mono tn-input rounded-lg"
                    />
                    <input
                      type="text"
                      value={blVersion}
                      onChange={(e) => setBlVersion(e.target.value)}
                      placeholder="2.5.0"
                      className="px-2.5 py-2 font-mono tn-input rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={blTitle}
                    onChange={(e) => setBlTitle(e.target.value)}
                    placeholder="Baseline snapshot title"
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                  <input
                    type="text"
                    value={blNotes}
                    onChange={(e) => setBlNotes(e.target.value)}
                    placeholder="Release notes..."
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={!blTag.trim() || !blTitle.trim() || createBaselineMutation.isPending}
                    onClick={() => createBaselineMutation.mutate()}
                    className="w-full py-2 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 transition-colors"
                  >
                    Snapshot Baseline
                  </button>
                </section>

                <section className="tn-panel rounded-xl p-5 space-y-3 text-xs">
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Log Architectural Decision Record (ADR)
                  </h3>
                  <div className="grid grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={adrNum}
                      onChange={(e) => setAdrNum(e.target.value)}
                      placeholder="ADR-003"
                      className="px-2.5 py-2 font-mono tn-input rounded-lg"
                    />
                    <input
                      type="text"
                      value={adrTitle}
                      onChange={(e) => setAdrTitle(e.target.value)}
                      placeholder="Decision title"
                      className="col-span-2 px-2.5 py-2 tn-input rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={adrContext}
                    onChange={(e) => setAdrContext(e.target.value)}
                    placeholder="Engineering context & constraints"
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                  <input
                    type="text"
                    value={adrDecision}
                    onChange={(e) => setAdrDecision(e.target.value)}
                    placeholder="Chosen technical decision"
                    className="w-full px-2.5 py-2 tn-input rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={!adrNum.trim() || !adrTitle.trim() || !adrDecision.trim() || createAdrMutation.isPending}
                    onClick={() => createAdrMutation.mutate()}
                    className="w-full py-2 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 transition-colors"
                  >
                    Record ADR
                  </button>
                </section>
              </div>

              {/* Right column: Registry Lists */}
              <div className="lg:col-span-7 space-y-5">
                <section className="tn-panel rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    MBSE Subsystem Interfaces ({mbseInterfaces.length})
                  </h3>
                  {mbseInterfaces.length === 0 ? (
                    <p className="text-xs text-[var(--tn-text-muted)]">No interfaces defined for this product.</p>
                  ) : (
                    <div className="space-y-2">
                      {mbseInterfaces.map((item) => (
                        <div key={item.id} className="p-3 rounded-lg tn-panel-elevated text-xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                            <span className="font-semibold text-[var(--tn-text-primary)]">
                              {item.interfaceCode} · {item.interfaceType}
                            </span>
                            <span
                              className={
                                item.safetyCritical
                                  ? 'text-red-600 dark:text-red-400 font-semibold'
                                  : 'text-[var(--tn-text-muted)]'
                              }
                            >
                              {item.safetyCritical ? 'SAFETY-CRITICAL' : 'STANDARD'}
                            </span>
                          </div>
                          <p className="font-medium text-[var(--tn-text-primary)]">{item.title}</p>
                          <p className="text-[var(--tn-text-secondary)] font-mono text-[11px]">{item.protocolOrSpec}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="tn-panel rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Configuration Baselines ({mbseBaselines.length})
                  </h3>
                  <div className="space-y-2">
                    {mbseBaselines.map((bl) => (
                      <div key={bl.id} className="p-3 rounded-lg tn-panel-elevated text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                          <span className="font-semibold text-[var(--tn-text-primary)]">
                            {bl.baselineTag} (v{bl.snapshotVersion})
                          </span>
                          <span
                            className={
                              bl.gateState === 'blocked'
                                ? 'text-red-600 dark:text-red-400 font-bold uppercase'
                                : 'text-emerald-600 dark:text-emerald-400 font-bold uppercase'
                            }
                          >
                            {bl.gateState}
                          </span>
                        </div>
                        <p className="font-medium text-[var(--tn-text-primary)]">{bl.title}</p>
                        <p className="text-[var(--tn-text-secondary)] font-mono text-[11px] tabular-nums">
                          {bl.bomCount} BOM nodes · {bl.approvedRequirementCount}/{bl.requirementCount} reqs approved · {bl.openEcoCount} open ECO(s)
                        </p>
                        {bl.notes && <p className="text-[var(--tn-text-muted)]">{bl.notes}</p>}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="tn-panel rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Architectural Decision Records ({mbseAdrs.length})
                  </h3>
                  <div className="space-y-2">
                    {mbseAdrs.map((adr) => (
                      <div key={adr.id} className="p-3 rounded-lg tn-panel-elevated text-xs space-y-1">
                        <div className="flex items-center justify-between font-mono">
                          <span className="font-semibold text-[var(--tn-text-primary)]">{adr.adrNumber}</span>
                          <span className="uppercase text-emerald-600 dark:text-emerald-400 font-semibold">{adr.status}</span>
                        </div>
                        <p className="font-medium text-[var(--tn-text-primary)]">{adr.title}</p>
                        <p className="text-[var(--tn-text-secondary)]">
                          <strong className="text-[var(--tn-text-primary)]">Context:</strong> {adr.context}
                        </p>
                        <p className="text-[var(--tn-text-secondary)]">
                          <strong className="text-[var(--tn-text-primary)]">Decision:</strong> {adr.decision}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: SIMULATED MOCK BARCODE SCAN TESTING PANEL */}
        {activeTab === 'barcode_sim' && (
          <div className="space-y-6">
            <section className="tn-panel rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <ScanBarcode className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    Simulated Mock Barcode Scan Testing Panel
                  </h2>
                  <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 rounded">
                    SIMULATED HARDWARE HARNESS
                  </span>
                </div>
                <p className="text-xs text-[var(--tn-text-secondary)] mt-1">
                  Verify multi-item Vault intake, duplicate barcode deduplication, and automatic safety recall matching without physical webcam hardware or browser camera permissions.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkImportOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  Open Bulk Import Studio (CSV / SBOM)
                </button>
                <Link
                  to="/vault"
                  className="px-3.5 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/50 rounded-lg whitespace-nowrap"
                >
                  Open Product Vault
                </Link>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4">
                <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                  1. Inject Simulated Scanner Burst
                </h3>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Enter pipe-delimited barcode bursts (<code className="font-mono">BARCODE | BRAND | NAME | MODEL | BATCH</code>) or trigger a preset recall + clean mixed test vector.
                </p>
                <textarea
                  rows={5}
                  aria-label="Simulated barcode burst lines"
                  value={simRawLines}
                  onChange={(e) => setSimRawLines(e.target.value)}
                  className="tn-input w-full p-3 text-xs font-mono rounded-lg"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = simRawLines
                        .split(/\r?\n/)
                        .map((line) => line.trim())
                        .filter(Boolean)
                        .map((line) => {
                          const [barcode = '', brand = 'Generic OEM', name = '', modelNumber = '', batchNumber = ''] =
                            line.split('|').map((s) => s.trim());
                          return {
                            barcode,
                            brand: brand || 'Generic OEM',
                            name: name || `Sim Unit ${barcode}`,
                            modelNumber: modelNumber || `SIM-${barcode.slice(-4)}`,
                            batchNumber: batchNumber || `SIM-LOT-${new Date().getFullYear()}`,
                            category: (modelNumber.startsWith('AC-') ? 'Electrical appliances' : 'Electronics') as ProductCategory,
                          };
                        })
                        .filter((item) => Boolean(item.barcode));
                      const deduped: typeof simQueue = [];
                      const seen = new Set<string>();
                      for (const item of [...simQueue, ...parsed]) {
                        const key = item.barcode.toLowerCase();
                        if (seen.has(key)) continue;
                        seen.add(key);
                        deduped.push(item);
                      }
                      setSimQueue(deduped);
                      setFeedback(`Queued ${deduped.length} deduplicated simulated barcode scan(s).`);
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                  >
                    Run Mock Scan Burst
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimQueue([
                        {
                          barcode: '8901425009123',
                          name: 'Precision Pour Electric Kettle 1.0L (Recall Test)',
                          brand: 'AromaCraft',
                          modelNumber: 'AC-EK100',
                          batchNumber: 'BATCH-2025-K09',
                          category: 'Electrical appliances',
                        },
                        {
                          barcode: '4905524987654',
                          name: 'VoltEdge 100W GaN Station (Clean Test)',
                          brand: 'VoltEdge',
                          modelNumber: 'VE-GAN100',
                          batchNumber: 'LOT-2026-04B',
                          category: 'Electronics',
                        },
                      ]);
                      setFeedback('Loaded mixed recall-match + clean SKU test payload.');
                    }}
                    className="px-3 py-2 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] rounded-lg"
                  >
                    Load Mixed Recall Vector
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimQueue([])}
                    className="px-3 py-2 text-xs font-medium text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
                  >
                    Clear
                  </button>
                </div>
              </section>

              <section className="lg:col-span-7 tn-panel rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                      2. Pre-Commit Dedupe &amp; Recall Match Verification ({simQueue.length} item{simQueue.length === 1 ? '' : 's'})
                    </h3>
                    <p className="text-xs text-[var(--tn-text-muted)]">
                      Simulates identifier matching against {notices.filter((n) => n.status === 'published').length} published safety notices before committing to Vault.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={simCommitting || simQueue.length === 0 || !user}
                    onClick={async () => {
                      if (!user || simQueue.length === 0) return;
                      setErrorMsg(null);
                      setSimCommitting(true);
                      try {
                        const res = await createProductsBatch(
                          user,
                          simQueue.map((item) => ({
                            name: item.name,
                            brand: item.brand,
                            manufacturer: item.brand,
                            category: item.category,
                            collectionName: 'Lab Testing',
                            roomLocation: 'Engineering QA Bench',
                            barcode: item.barcode,
                            modelNumber: item.modelNumber,
                            serialNumber: '',
                            batchNumber: item.batchNumber,
                            lotNumber: '',
                            purchaseDate: new Date().toISOString().slice(0, 10),
                            purchasePrice: '',
                            currency: 'INR',
                            seller: '',
                            warrantyProvider: '',
                            warrantyStartDate: '',
                            warrantyExpiryDate: '',
                            expiryDate: '',
                            notes: 'Simulated multi-item intake verified via Engineering Workbench.',
                            imageUrl: '',
                            alertSubscription: true,
                          })),
                          'Engineering Mock Barcode Sim',
                          apiFetch,
                        );
                        await queryClient.invalidateQueries({ queryKey: ['products', user.uid] });
                        await queryClient.invalidateQueries({ queryKey: ['notifications', user.uid] });
                        await queryClient.invalidateQueries({ queryKey: ['compliance-audit', user.uid] });
                        setFeedback(
                          `Simulated batch commit succeeded: ${res.products.length} product(s) persisted to Vault with ${res.matchCount} active recall match(es).`,
                        );
                        setSimQueue([]);
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Batch simulation commit failed.');
                      } finally {
                        setSimCommitting(false);
                      }
                    }}
                    className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg disabled:opacity-50"
                  >
                    {simCommitting ? 'Committing to Vault...' : `Commit Batch Intake (${simQueue.length})`}
                  </button>
                </div>

                {simQueue.length === 0 ? (
                  <p className="text-xs text-[var(--tn-text-muted)] py-8 text-center">
                    No simulated scans queued. Run a mock scan burst on the left to inspect match results.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {simQueue.map((item) => {
                      const simEval = evaluateProductAgainstAllNotices(
                        {
                          id: `sim-${item.barcode}`,
                          ownerId: user?.uid || 'sim',
                          name: item.name,
                          brand: item.brand,
                          category: item.category,
                          barcode: item.barcode,
                          modelNumber: item.modelNumber,
                          batchNumber: item.batchNumber,
                          alertSubscription: true,
                          highestMatchStatus: 'no_match',
                          lastCheckedAt: new Date().toISOString(),
                          createdAt: new Date().toISOString(),
                          updatedAt: new Date().toISOString(),
                        },
                        notices.filter((n) => n.status === 'published'),
                      );
                      return (
                        <div
                          key={item.barcode}
                          className="p-3.5 rounded-xl tn-panel-elevated flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[var(--tn-text-primary)]">{item.name}</p>
                            <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                              UPC {item.barcode} · Model {item.modelNumber} · Batch {item.batchNumber}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase rounded-full border ${
                              simEval.highestMatchStatus === 'confirmed_match'
                                ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40'
                                : simEval.highestMatchStatus === 'potential_match'
                                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                            }`}
                          >
                            {simEval.highestMatchStatus.replace('_', ' ')} ({simEval.matches.length} hit)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
      <BulkImportStudioModal
        open={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        existingProducts={products}
        onImported={({ createdCount, matchCount }) => {
          setFeedback(
            `Bulk Import Studio committed ${createdCount} product(s) (${matchCount} recall match(es)).`,
          );
        }}
        onUndone={(deletedCount) => {
          setFeedback(`Undid last bulk import (${deletedCount} product(s) removed).`);
        }}
      />
    </AppShell>
  );
}
