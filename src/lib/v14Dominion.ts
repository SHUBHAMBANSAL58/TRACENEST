import { evaluateCyberSupportStatus } from './apex';
import { evaluateEvidenceExpiry } from './evidenceEngine';
import type { NotificationIntegrationsStatus } from './integrations';
import type { CyberPassportReadinessReport } from './singularityV11';
import type {
  BomNode,
  CyberPassport,
  EvidenceRecord,
  Product,
  ProductMatch,
  ProductRequirement,
  RecallActionRecord,
  RecallNotice,
  TestLabReport,
} from '../types/tracenest';

/* -------------------------------------------------------------------------- */
/* 1. PRODUCT ATLAS DUPLICATE & NEAR-DUPLICATE CLUSTER DETECTION               */
/* -------------------------------------------------------------------------- */

export type DuplicateClusterReason =
  | 'exact_gtin'
  | 'exact_serial'
  | 'brand_model_collision'
  | 'near_duplicate_name';

export interface DuplicateCluster {
  id: string;
  reason: DuplicateClusterReason;
  severity: 'exact_collision' | 'candidate_duplicate';
  matchKeyLabel: string;
  explanation: string;
  recommendedAction: string;
  productIds: string[];
  products: Array<{
    id: string;
    name: string;
    brand: string;
    modelNumber?: string;
    barcode?: string;
    serialNumber?: string;
    batchNumber?: string;
  }>;
}

export interface VaultDuplicateReport {
  totalProductsScanned: number;
  clusterCount: number;
  exactCollisionCount: number;
  candidateDuplicateCount: number;
  affectedProductCount: number;
  clusters: DuplicateCluster[];
}

function normalizeTokenString(value: string | undefined): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeExactIdentifier(value: string | undefined): string {
  return (value || '').trim().toLowerCase().replace(/[\s-]+/g, '');
}

function tokenizeWords(value: string | undefined): Set<string> {
  const clean = normalizeTokenString(value);
  if (!clean) return new Set();
  return new Set(clean.split(' ').filter((tok) => tok.length >= 2));
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function detectVaultDuplicateClusters(products: Product[]): VaultDuplicateReport {
  const clusters: DuplicateCluster[] = [];
  const clusteredPairs = new Set<string>();

  const registerPairKey = (ids: string[]) => {
    const sorted = [...ids].sort();
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        clusteredPairs.add(`${sorted[i]}::${sorted[j]}`);
      }
    }
  };

  const hasAlreadyClusteredAll = (ids: string[]) => {
    const sorted = [...ids].sort();
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        if (!clusteredPairs.has(`${sorted[i]}::${sorted[j]}`)) return false;
      }
    }
    return sorted.length >= 2;
  };

  const toSummary = (p: Product) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    modelNumber: p.modelNumber,
    barcode: p.barcode,
    serialNumber: p.serialNumber,
    batchNumber: p.batchNumber || p.lotNumber,
  });

  // 1. Exact Barcode / GTIN collisions
  const gtinGroups = new Map<string, Product[]>();
  for (const p of products) {
    const key = normalizeExactIdentifier(p.barcode);
    if (key.length >= 6) {
      const list = gtinGroups.get(key) || [];
      list.push(p);
      gtinGroups.set(key, list);
    }
  }
  for (const [gtinKey, group] of gtinGroups.entries()) {
    if (group.length < 2) continue;
    const ids = group.map((p) => p.id);
    registerPairKey(ids);
    clusters.push({
      id: `dup-gtin-${gtinKey}`,
      reason: 'exact_gtin',
      severity: 'exact_collision',
      matchKeyLabel: `GTIN / Barcode: ${group[0].barcode}`,
      explanation: `${group.length} Vault entries share identical normalized barcode ${group[0].barcode}.`,
      recommendedAction:
        'Verify whether these represent multi-unit serial records or duplicate entries; retain unique serials per unit.',
      productIds: ids,
      products: group.map(toSummary),
    });
  }

  // 2. Exact Serial collisions (within same brand or across catalog)
  const serialGroups = new Map<string, Product[]>();
  for (const p of products) {
    const sn = normalizeExactIdentifier(p.serialNumber);
    if (sn.length >= 4) {
      const key = `${normalizeTokenString(p.brand)}::${sn}`;
      const list = serialGroups.get(key) || [];
      list.push(p);
      serialGroups.set(key, list);
    }
  }
  for (const [serialKey, group] of serialGroups.entries()) {
    if (group.length < 2) continue;
    const ids = group.map((p) => p.id);
    if (hasAlreadyClusteredAll(ids)) continue;
    registerPairKey(ids);
    clusters.push({
      id: `dup-serial-${serialKey}`,
      reason: 'exact_serial',
      severity: 'exact_collision',
      matchKeyLabel: `Serial: ${group[0].serialNumber}`,
      explanation: `${group.length} entries share identical brand and serial number (${group[0].serialNumber}).`,
      recommendedAction:
        'Consolidate duplicate serial registrations to prevent double-counted recall alerts or insured value inflation.',
      productIds: ids,
      products: group.map(toSummary),
    });
  }

  // 3. Brand + Model collision (skip if all pairs already grouped above)
  const modelGroups = new Map<string, Product[]>();
  for (const p of products) {
    const brandNorm = normalizeTokenString(p.brand);
    const modelNorm = normalizeExactIdentifier(p.modelNumber);
    if (brandNorm && modelNorm.length >= 3) {
      const key = `${brandNorm}::${modelNorm}`;
      const list = modelGroups.get(key) || [];
      list.push(p);
      modelGroups.set(key, list);
    }
  }
  for (const [modelKey, group] of modelGroups.entries()) {
    if (group.length < 2) continue;
    const ids = group.map((p) => p.id);
    if (hasAlreadyClusteredAll(ids)) continue;
    registerPairKey(ids);
    clusters.push({
      id: `dup-model-${modelKey}`,
      reason: 'brand_model_collision',
      severity: 'candidate_duplicate',
      matchKeyLabel: `${group[0].brand} · Model ${group[0].modelNumber}`,
      explanation: `${group.length} entries share the same brand and model number (${group[0].modelNumber}).`,
      recommendedAction:
        'Confirm distinct batch/serial identifiers or compare side-by-side to merge accidental duplicate entries.',
      productIds: ids,
      products: group.map(toSummary),
    });
  }

  // 4. Near-duplicate normalized name within the same brand
  const brandBuckets = new Map<string, Product[]>();
  for (const p of products) {
    const brandNorm = normalizeTokenString(p.brand);
    if (!brandNorm) continue;
    const list = brandBuckets.get(brandNorm) || [];
    list.push(p);
    brandBuckets.set(brandNorm, list);
  }
  for (const [brandNorm, group] of brandBuckets.entries()) {
    if (group.length < 2) continue;
    const visited = new Set<string>();
    for (let i = 0; i < group.length; i += 1) {
      const a = group[i];
      if (visited.has(a.id)) continue;
      const tokA = tokenizeWords(a.name);
      if (tokA.size < 2) continue;
      const matches: Product[] = [a];
      for (let j = i + 1; j < group.length; j += 1) {
        const b = group[j];
        if (visited.has(b.id)) continue;
        const tokB = tokenizeWords(b.name);
        if (tokB.size < 2) continue;
        const sim = jaccardSimilarity(tokA, tokB);
        if (sim >= 0.72) {
          matches.push(b);
        }
      }
      if (matches.length >= 2) {
        const ids = matches.map((m) => m.id);
        if (!hasAlreadyClusteredAll(ids)) {
          registerPairKey(ids);
          matches.forEach((m) => visited.add(m.id));
          clusters.push({
            id: `dup-name-${brandNorm}-${a.id}`,
            reason: 'near_duplicate_name',
            severity: 'candidate_duplicate',
            matchKeyLabel: `${a.brand} · Near-Duplicate Title`,
            explanation: `${matches.length} records under "${a.brand}" have highly similar titles ("${matches.map((m) => m.name).join('", "')}").`,
            recommendedAction:
              'Review titles and GTIN/model attributes to determine if these are regional variants or duplicates.',
            productIds: ids,
            products: matches.map(toSummary),
          });
        }
      }
    }
  }

  const affectedSet = new Set<string>();
  let exactCollisionCount = 0;
  let candidateDuplicateCount = 0;
  for (const c of clusters) {
    c.productIds.forEach((id) => affectedSet.add(id));
    if (c.severity === 'exact_collision') exactCollisionCount += 1;
    else candidateDuplicateCount += 1;
  }

  return {
    totalProductsScanned: products.length,
    clusterCount: clusters.length,
    exactCollisionCount,
    candidateDuplicateCount,
    affectedProductCount: affectedSet.size,
    clusters,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. EVIDENCE TRUST GRAPH ENGINE (CLAIMS <-> EVIDENCE <-> BOM <-> SUPPLIERS) */
/* -------------------------------------------------------------------------- */

export type TrustGraphNodeKind =
  | 'product'
  | 'claim'
  | 'evidence'
  | 'component'
  | 'supplier'
  | 'notice';

export type TrustGraphVerificationTier =
  | 'verified'
  | 'unverified'
  | 'missing_evidence'
  | 'risk'
  | 'informational';

export interface TrustGraphNode {
  id: string;
  kind: TrustGraphNodeKind;
  label: string;
  sublabel: string;
  trustTier: TrustGraphVerificationTier;
  provenanceLabel: string;
  detail: string;
  targetRoute?: string;
}

export interface TrustGraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  relationship:
    | 'evidenced_by'
    | 'lacks_evidence'
    | 'depends_on'
    | 'supplied_by'
    | 'affected_by';
  trustTier: TrustGraphVerificationTier;
  label: string;
}

export interface EvidenceTrustGraph {
  scopeLabel: string;
  nodes: TrustGraphNode[];
  edges: TrustGraphEdge[];
  counts: {
    totalNodes: number;
    totalEdges: number;
    verifiedEvidenceCount: number;
    unverifiedEvidenceCount: number;
    missingEvidenceClaimCount: number;
    riskFlagCount: number;
  };
  honestTrustBanner: string;
}

export function buildEvidenceTrustGraph(params: {
  product: Product;
  requirements?: ProductRequirement[];
  bomNodes?: BomNode[];
  evidenceRecords?: EvidenceRecord[];
  testLabReports?: TestLabReport[];
  cyberPassport?: CyberPassport;
  matches?: ProductMatch[];
  notices?: RecallNotice[];
  actions?: RecallActionRecord[];
  referenceDateIso?: string;
}): EvidenceTrustGraph {
  const {
    product,
    requirements = [],
    bomNodes = [],
    evidenceRecords = [],
    testLabReports = [],
    cyberPassport,
    matches = [],
    notices = [],
    actions = [],
    referenceDateIso = new Date().toISOString().slice(0, 10),
  } = params;

  const nodes: TrustGraphNode[] = [];
  const edges: TrustGraphEdge[] = [];
  const nodeIds = new Set<string>();

  const addNode = (node: TrustGraphNode) => {
    if (nodeIds.has(node.id)) return;
    nodeIds.add(node.id);
    nodes.push(node);
  };

  const productNodeId = `prod:${product.id}`;
  addNode({
    id: productNodeId,
    kind: 'product',
    label: product.name,
    sublabel: `${product.brand}${product.modelNumber ? ` · ${product.modelNumber}` : ''}`,
    trustTier:
      product.highestMatchStatus === 'confirmed_match'
        ? 'risk'
        : evidenceRecords.some((e) => e.verificationState === 'human_verified')
          ? 'verified'
          : 'informational',
    provenanceLabel: 'Owner Vault Record',
    detail: `GTIN: ${product.barcode || 'Not recorded'} · Safety Status: ${product.highestMatchStatus}`,
    targetRoute: `/vault/${product.id}`,
  });

  // Cryptographic Evidence Nodes
  let verifiedEvidenceCount = 0;
  let unverifiedEvidenceCount = 0;
  let riskFlagCount = 0;

  for (const ev of evidenceRecords) {
    const expiry = evaluateEvidenceExpiry(ev.expiresAt, referenceDateIso);
    let trustTier: TrustGraphVerificationTier = 'unverified';
    if (ev.verificationState === 'rejected' || expiry.expired) {
      trustTier = 'risk';
      riskFlagCount += 1;
    } else if (ev.verificationState === 'human_verified') {
      trustTier = 'verified';
      verifiedEvidenceCount += 1;
    } else {
      trustTier = 'unverified';
      unverifiedEvidenceCount += 1;
    }

    const evNodeId = `ev:${ev.id}`;
    addNode({
      id: evNodeId,
      kind: 'evidence',
      label: ev.title,
      sublabel: `${ev.docType.replace(/_/g, ' ')} · SHA-256 ${ev.sha256Digest.slice(0, 10)}…`,
      trustTier,
      provenanceLabel:
        ev.verificationState === 'human_verified'
          ? 'Human Reviewer Verified'
          : ev.verificationState === 'under_review'
            ? 'Pending Reviewer Verification'
            : ev.verificationState === 'rejected'
              ? 'Rejected by Reviewer'
              : 'Owner Uploaded (Unverified)',
      detail: `${ev.fileName || 'Metadata record'}${ev.expiresAt ? ` · Expires ${ev.expiresAt}${expiry.expired ? ' (EXPIRED)' : ''}` : ''}`,
      targetRoute: `/vault/${product.id}?tab=evidence`,
    });

    edges.push({
      id: `edge:${productNodeId}->${evNodeId}`,
      sourceId: productNodeId,
      targetId: evNodeId,
      relationship: 'evidenced_by',
      trustTier,
      label: ev.verificationState === 'human_verified' && !expiry.expired ? 'verified proof' : 'unverified / expired upload',
    });
  }

  // Test Lab Report Nodes
  for (const lab of testLabReports) {
    const expired = Boolean(lab.calibrationExpiresAt && lab.calibrationExpiresAt < referenceDateIso);
    const trustTier: TrustGraphVerificationTier =
      !lab.passed || expired ? 'risk' : 'verified';
    if (trustTier === 'verified') verifiedEvidenceCount += 1;
    else riskFlagCount += 1;

    const labNodeId = `lab:${lab.id}`;
    addNode({
      id: labNodeId,
      kind: 'evidence',
      label: `${lab.reportCode} · ${lab.procedureName}`,
      sublabel: `${lab.labName} · ${lab.passed ? 'PASSED' : 'FAILED'}`,
      trustTier,
      provenanceLabel: expired ? 'Calibration Expired' : 'Recorded Test Lab Report',
      detail: `Outcome: ${lab.measuredOutcome} · Calibration expires ${lab.calibrationExpiresAt}`,
      targetRoute: `/vault/${product.id}?tab=evidence`,
    });

    edges.push({
      id: `edge:${productNodeId}->${labNodeId}`,
      sourceId: productNodeId,
      targetId: labNodeId,
      relationship: 'evidenced_by',
      trustTier,
      label: lab.passed && !expired ? 'lab passed' : 'lab failure / expired',
    });
  }

  // Claims: Requirements (Approved != Verified boundary) & Cyber Passport Claim
  let missingEvidenceClaimCount = 0;

  for (const req of requirements) {
    const linkedLab = testLabReports.find(
      (rep) =>
        rep.linkedRequirementId === req.id &&
        rep.passed &&
        (!rep.calibrationExpiresAt || rep.calibrationExpiresAt >= referenceDateIso),
    );
    const hasSupportingVerifiedDoc = evidenceRecords.some(
      (ev) => ev.verificationState === 'human_verified' && !evaluateEvidenceExpiry(ev.expiresAt, referenceDateIso).expired,
    );
    const trustTier: TrustGraphVerificationTier = linkedLab
      ? 'verified'
      : req.status === 'approved' && !hasSupportingVerifiedDoc
        ? 'missing_evidence'
        : 'unverified';
    if (trustTier === 'missing_evidence') missingEvidenceClaimCount += 1;

    const claimNodeId = `claim:req:${req.id}`;
    addNode({
      id: claimNodeId,
      kind: 'claim',
      label: `${req.reqCode}: ${req.title}`,
      sublabel: `Status: ${req.status}${linkedLab ? ' · Lab Verified' : ' · Lacks Linked Lab Proof'}`,
      trustTier,
      provenanceLabel: req.status === 'approved' && !linkedLab ? 'Approved ≠ Verified' : 'MBSE Requirement',
      detail: req.description,
      targetRoute: `/vault/${product.id}?tab=specifications`,
    });

    edges.push({
      id: `edge:${productNodeId}->${claimNodeId}`,
      sourceId: productNodeId,
      targetId: claimNodeId,
      relationship: trustTier === 'verified' ? 'evidenced_by' : 'lacks_evidence',
      trustTier,
      label: linkedLab ? `verified by ${linkedLab.reportCode}` : 'missing lab verification',
    });

    if (linkedLab) {
      edges.push({
        id: `edge:${claimNodeId}->lab:${linkedLab.id}`,
        sourceId: claimNodeId,
        targetId: `lab:${linkedLab.id}`,
        relationship: 'evidenced_by',
        trustTier: 'verified',
        label: 'substantiated',
      });
    }
  }

  if (cyberPassport) {
    const cyberTier: TrustGraphVerificationTier =
      cyberPassport.reviewStatus === 'verified'
        ? 'verified'
        : cyberPassport.reviewStatus === 'rejected'
          ? 'risk'
          : 'unverified';
    if (cyberTier === 'risk') riskFlagCount += 1;

    const cyberClaimId = `claim:cyber:${cyberPassport.id}`;
    addNode({
      id: cyberClaimId,
      kind: 'claim',
      label: `Cyber Passport v${cyberPassport.firmwareVersion}`,
      sublabel: `${cyberPassport.components.length} SBOM pkg(s) · ${cyberPassport.reviewStatus}`,
      trustTier: cyberTier,
      provenanceLabel:
        cyberPassport.reviewStatus === 'verified'
          ? 'Reviewer Verified Documentation'
          : 'Owner Submitted (Not Pen-Tested)',
      detail: `Runtime: ${cyberPassport.osOrRuntime || 'Unrecorded'} · EoS: ${cyberPassport.supportEndDate || 'Unrecorded'}`,
      targetRoute: '/cyber',
    });

    edges.push({
      id: `edge:${productNodeId}->${cyberClaimId}`,
      sourceId: productNodeId,
      targetId: cyberClaimId,
      relationship: 'evidenced_by',
      trustTier: cyberTier,
      label: cyberPassport.reviewStatus === 'verified' ? 'verified SBOM' : 'pending review',
    });
  }

  // BOM Components & Suppliers
  for (const node of bomNodes) {
    const compTier: TrustGraphVerificationTier =
      node.lifecycleState === 'eol' || node.lifecycleState === 'single_source_risk'
        ? 'risk'
        : 'informational';
    if (compTier === 'risk') riskFlagCount += 1;

    const compNodeId = `bom:${node.id}`;
    addNode({
      id: compNodeId,
      kind: 'component',
      label: `${node.partNumber} · ${node.name}`,
      sublabel: `Rev ${node.revision} · ${node.lifecycleState}`,
      trustTier: compTier,
      provenanceLabel: 'Engineering BOM Node',
      detail: `Qty ${node.quantity} ${node.unit} · Type: ${node.nodeType}`,
      targetRoute: `/vault/${product.id}?tab=components`,
    });

    edges.push({
      id: `edge:${productNodeId}->${compNodeId}`,
      sourceId: productNodeId,
      targetId: compNodeId,
      relationship: 'depends_on',
      trustTier: compTier,
      label: node.lifecycleState === 'eol' ? 'EOL dependency' : 'contains component',
    });

    const supName = (node.supplierName || '').trim();
    if (supName && supName !== 'Unspecified') {
      const supNodeId = `sup:${supName.toLowerCase()}`;
      addNode({
        id: supNodeId,
        kind: 'supplier',
        label: supName,
        sublabel: compTier === 'risk' ? 'Single-Source / EOL Exposure' : 'BOM Supplier',
        trustTier: compTier,
        provenanceLabel: 'Supply Chain Attribution',
        detail: `Supplies ${node.partNumber} (${node.name})`,
        targetRoute: '/supply-chain',
      });
      edges.push({
        id: `edge:${compNodeId}->${supNodeId}`,
        sourceId: compNodeId,
        targetId: supNodeId,
        relationship: 'supplied_by',
        trustTier: compTier,
        label: 'supplied by',
      });
    }
  }

  // Recall Notices
  for (const m of matches) {
    const notice = notices.find((n) => n.id === m.noticeId);
    const action = actions.find((a) => a.noticeId === m.noticeId);
    const noticeNodeId = `notice:${m.noticeId}`;
    const isResolved = action && action.stage === 'RESOLUTION_RECORDED';
    const noticeTier: TrustGraphVerificationTier =
      isResolved ? 'verified' : 'risk';
    if (noticeTier === 'risk') riskFlagCount += 1;

    addNode({
      id: noticeNodeId,
      kind: 'notice',
      label: notice ? `${notice.noticeCode}: ${notice.title}` : `Notice ${m.noticeId}`,
      sublabel: `${m.matchStatus.replace('_', ' ')}${action ? ` · Action: ${action.stage}` : ' · No Action Logged'}`,
      trustTier: noticeTier,
      provenanceLabel: notice?.issuingAuthority || 'Monitored Safety Notice',
      detail: m.evidence,
      targetRoute: notice ? `/radar/${notice.id}` : `/vault/${product.id}?tab=safety`,
    });

    edges.push({
      id: `edge:${productNodeId}->${noticeNodeId}`,
      sourceId: productNodeId,
      targetId: noticeNodeId,
      relationship: 'affected_by',
      trustTier: noticeTier,
      label: m.matchStatus === 'confirmed_match' ? 'confirmed recall match' : 'potential recall match',
    });
  }

  if (evidenceRecords.length === 0 && testLabReports.length === 0) {
    missingEvidenceClaimCount += 1;
  }

  const honestTrustBanner =
    verifiedEvidenceCount > 0 && unverifiedEvidenceCount === 0 && riskFlagCount === 0
      ? `Trust graph traces ${verifiedEvidenceCount} verified evidence link(s) across BOM, claims, and safety notices.`
      : unverifiedEvidenceCount > 0 && verifiedEvidenceCount === 0
        ? `Trust graph distinguishes ${unverifiedEvidenceCount} owner-uploaded (unverified) file(s) — zero human-verified compliance proofs recorded yet.`
        : `Trust graph tracks ${verifiedEvidenceCount} verified proof(s), ${unverifiedEvidenceCount} unverified upload(s), and ${riskFlagCount} active risk/expiry flag(s).`;

  return {
    scopeLabel: `${product.brand} · ${product.name}`,
    nodes,
    edges,
    counts: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      verifiedEvidenceCount,
      unverifiedEvidenceCount,
      missingEvidenceClaimCount,
      riskFlagCount,
    },
    honestTrustBanner,
  };
}

export function buildPortfolioEvidenceTrustGraph(params: {
  products: Product[];
  bomNodes?: BomNode[];
  evidenceRecords?: EvidenceRecord[];
  matches?: ProductMatch[];
  notices?: RecallNotice[];
  referenceDateIso?: string;
}): EvidenceTrustGraph {
  const {
    products,
    bomNodes = [],
    evidenceRecords = [],
    matches = [],
    notices = [],
    referenceDateIso = new Date().toISOString().slice(0, 10),
  } = params;

  const nodes: TrustGraphNode[] = [];
  const edges: TrustGraphEdge[] = [];
  const nodeIds = new Set<string>();
  const addNode = (node: TrustGraphNode) => {
    if (nodeIds.has(node.id)) return;
    nodeIds.add(node.id);
    nodes.push(node);
  };

  let verifiedEvidenceCount = 0;
  let unverifiedEvidenceCount = 0;
  let missingEvidenceClaimCount = 0;
  let riskFlagCount = 0;

  for (const prod of products.slice(0, 12)) {
    const prodEvidence = evidenceRecords.filter((e) => e.productId === prod.id);
    const prodBom = bomNodes.filter((b) => b.productId === prod.id);
    const prodMatches = matches.filter((m) => m.productId === prod.id);
    const hasVerified = prodEvidence.some(
      (e) =>
        e.verificationState === 'human_verified' &&
        !evaluateEvidenceExpiry(e.expiresAt, referenceDateIso).expired,
    );
    if (prodEvidence.length === 0) missingEvidenceClaimCount += 1;

    const prodNodeId = `prod:${prod.id}`;
    addNode({
      id: prodNodeId,
      kind: 'product',
      label: prod.name,
      sublabel: `${prod.brand} · ${prodEvidence.length} evidence · ${prodBom.length} BOM`,
      trustTier:
        prodMatches.length > 0
          ? 'risk'
          : hasVerified
            ? 'verified'
            : prodEvidence.length > 0
              ? 'unverified'
              : 'missing_evidence',
      provenanceLabel: 'Vault Product',
      detail: `Safety: ${prod.highestMatchStatus} · Model: ${prod.modelNumber || 'N/A'}`,
      targetRoute: `/vault/${prod.id}?tab=evidence`,
    });

    for (const ev of prodEvidence) {
      const expiry = evaluateEvidenceExpiry(ev.expiresAt, referenceDateIso);
      const tier: TrustGraphVerificationTier =
        ev.verificationState === 'rejected' || expiry.expired
          ? 'risk'
          : ev.verificationState === 'human_verified'
            ? 'verified'
            : 'unverified';
      if (tier === 'verified') verifiedEvidenceCount += 1;
      else if (tier === 'risk') riskFlagCount += 1;
      else unverifiedEvidenceCount += 1;

      const evId = `ev:${ev.id}`;
      addNode({
        id: evId,
        kind: 'evidence',
        label: ev.title,
        sublabel: `${ev.verificationState.replace(/_/g, ' ')}`,
        trustTier: tier,
        provenanceLabel: ev.docType.replace(/_/g, ' '),
        detail: `SHA-256 ${ev.sha256Digest.slice(0, 14)}…`,
        targetRoute: `/vault/${prod.id}?tab=evidence`,
      });
      edges.push({
        id: `edge:${prodNodeId}->${evId}`,
        sourceId: prodNodeId,
        targetId: evId,
        relationship: 'evidenced_by',
        trustTier: tier,
        label: tier === 'verified' ? 'verified proof' : 'unverified / expired',
      });
    }

    for (const b of prodBom.slice(0, 4)) {
      const sup = (b.supplierName || '').trim();
      if (!sup || sup === 'Unspecified') continue;
      const tier: TrustGraphVerificationTier =
        b.lifecycleState === 'eol' || b.lifecycleState === 'single_source_risk'
          ? 'risk'
          : 'informational';
      if (tier === 'risk') riskFlagCount += 1;
      const supId = `sup:${sup.toLowerCase()}`;
      addNode({
        id: supId,
        kind: 'supplier',
        label: sup,
        sublabel: tier === 'risk' ? 'Single-Source / EOL Exposure' : 'Supply Chain Partner',
        trustTier: tier,
        provenanceLabel: 'BOM Supplier Attribution',
        detail: `Supplies ${b.partNumber} (${b.name})`,
        targetRoute: '/supply-chain',
      });
      edges.push({
        id: `edge:${prodNodeId}->${supId}:${b.id}`,
        sourceId: prodNodeId,
        targetId: supId,
        relationship: 'supplied_by',
        trustTier: tier,
        label: b.partNumber,
      });
    }

    for (const m of prodMatches) {
      const notice = notices.find((n) => n.id === m.noticeId);
      riskFlagCount += 1;
      const nId = `notice:${m.noticeId}`;
      addNode({
        id: nId,
        kind: 'notice',
        label: notice ? `${notice.noticeCode}: ${notice.title}` : `Notice ${m.noticeId}`,
        sublabel: m.matchStatus.replace(/_/g, ' '),
        trustTier: 'risk',
        provenanceLabel: notice?.issuingAuthority || 'Safety Notice',
        detail: m.evidence,
        targetRoute: notice ? `/radar/${notice.id}` : `/vault/${prod.id}?tab=safety`,
      });
      edges.push({
        id: `edge:${prodNodeId}->${nId}`,
        sourceId: prodNodeId,
        targetId: nId,
        relationship: 'affected_by',
        trustTier: 'risk',
        label: 'recall match',
      });
    }
  }

  return {
    scopeLabel: `Portfolio Trust Graph (${Math.min(products.length, 12)} product(s))`,
    nodes,
    edges,
    counts: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      verifiedEvidenceCount,
      unverifiedEvidenceCount,
      missingEvidenceClaimCount,
      riskFlagCount,
    },
    honestTrustBanner:
      verifiedEvidenceCount > 0
        ? `Portfolio Trust Graph separates ${verifiedEvidenceCount} human-verified proof(s) from ${unverifiedEvidenceCount} unverified upload(s) and ${missingEvidenceClaimCount} product(s) lacking evidence.`
        : `Portfolio Trust Graph identifies ${unverifiedEvidenceCount} unverified upload(s) and ${missingEvidenceClaimCount} product(s) without attached evidence.`,
  };
}

/* -------------------------------------------------------------------------- */
/* 3. CYBER PASSPORT SNAPSHOTS, CYCLONEDX EXPORT & REMEDIATION CHECKLIST      */
/* -------------------------------------------------------------------------- */

export interface CyberRemediationAction {
  checkId: string;
  label: string;
  actionType: 'edit_passport' | 'import_sbom' | 'log_firmware' | 'reviewer_signoff';
  actionLabel: string;
  description: string;
}

export function buildCyberRemediationPlan(
  passport: CyberPassport,
  readiness: CyberPassportReadinessReport,
): CyberRemediationAction[] {
  const actions: CyberRemediationAction[] = [];
  for (const chk of readiness.checks) {
    if (chk.populated) continue;
    if (chk.id === 'runtime' || chk.id === 'eos' || chk.id === 'firmware') {
      actions.push({
        checkId: chk.id,
        label: chk.label,
        actionType: 'edit_passport',
        actionLabel: 'Update Passport Metadata',
        description: `Populate ${chk.label} in the Cyber Passport header form for ${passport.productName}.`,
      });
    } else if (chk.id === 'sbom') {
      actions.push({
        checkId: chk.id,
        label: chk.label,
        actionType: 'import_sbom',
        actionLabel: 'Import / Add SBOM',
        description: 'Paste or upload a CycloneDX 1.5 / SPDX JSON SBOM or add software components manually.',
      });
    } else if (chk.id === 'updates') {
      actions.push({
        checkId: chk.id,
        label: chk.label,
        actionType: 'log_firmware',
        actionLabel: 'Log Firmware Release',
        description: 'Record firmware release date, version, and changelog provenance.',
      });
    } else if (chk.id === 'verified') {
      actions.push({
        checkId: chk.id,
        label: chk.label,
        actionType: 'reviewer_signoff',
        actionLabel: 'Awaiting Reviewer Sign-Off',
        description:
          passport.reviewStatus === 'rejected'
            ? 'Documentation was rejected; correct notes above and resubmit for reviewer sign-off.'
            : 'Documentation awaits human reviewer verification in the Verification Queue.',
      });
    }
  }
  return actions;
}

export function buildCyberPassportSnapshot(
  passport: CyberPassport,
  readiness: CyberPassportReadinessReport,
  exportedAtIso = new Date().toISOString(),
): string {
  const supportEval = evaluateCyberSupportStatus(passport.supportEndDate);
  const snapshot = {
    schema: 'tracenest.cyber-passport.snapshot.v14',
    exportedAt: exportedAtIso,
    passportId: passport.id,
    productId: passport.productId,
    productName: passport.productName,
    brand: passport.brand,
    firmwareVersion: passport.firmwareVersion,
    osOrRuntime: passport.osOrRuntime || null,
    supportEndDate: passport.supportEndDate || null,
    supportEvaluation: supportEval,
    reviewStatus: passport.reviewStatus,
    reviewerNotes: passport.reviewerNotes || null,
    readiness: {
      completedChecks: readiness.completedChecks,
      totalChecks: readiness.totalChecks,
      readinessPct: readiness.readinessPct,
      checks: readiness.checks,
    },
    sbomSummary: {
      format: passport.sbomFormat,
      documentTitle: passport.sbomDocumentTitle || null,
      componentCount: passport.components.length,
      components: passport.components,
    },
    firmwareUpdateHistory: passport.updateHistory,
    advisories: passport.advisories,
    nonCertificationDisclosure:
      'Self-reported and reviewer-checked documentation snapshot generated by TRACENEST. Not a third-party penetration test or legal compliance certificate.',
  };
  return JSON.stringify(snapshot, null, 2);
}

export function buildCyberPassportCycloneDxExport(
  passport: CyberPassport,
  exportedAtIso = new Date().toISOString(),
): string {
  const payload = {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:tracenest-${passport.id}`,
    version: 1,
    metadata: {
      timestamp: exportedAtIso,
      component: {
        type: 'device',
        'bom-ref': `product-${passport.productId}`,
        name: passport.productName,
        version: passport.firmwareVersion,
        manufacturer: {
          name: passport.brand,
        },
        description: passport.osOrRuntime
          ? `Runtime: ${passport.osOrRuntime}`
          : undefined,
      },
    },
    components: passport.components.map((c, idx) => ({
      type: 'library',
      'bom-ref': c.id || `cmp-${idx + 1}`,
      name: c.name,
      version: c.version,
      ...(c.purl ? { purl: c.purl } : {}),
      ...(c.supplier ? { supplier: { name: c.supplier } } : {}),
      ...(c.license ? { licenses: [{ license: { id: c.license } }] } : {}),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

/* -------------------------------------------------------------------------- */
/* 4. TRACENEST V14 LIVE IMPLEMENTATION AUDIT & CAPABILITY LEDGER             */
/* -------------------------------------------------------------------------- */

export type V14CapabilityTier =
  | 'REAL_PRODUCTION'
  | 'SIMULATED_MODEL'
  | 'OPTIONAL_INTEGRATION';

export type V14LedgerStatus =
  | 'IMPLEMENTED'
  | 'TESTED'
  | 'NOT_CONFIGURED'
  | 'CONFIGURED'
  | 'DEFERRED';

export interface V14AuditLedgerEntry {
  id: string;
  moduleName: string;
  route: string;
  capabilityTier: V14CapabilityTier;
  status: V14LedgerStatus;
  dependencies: string;
  testSuite: string;
  honestLimitations: string;
}

export function buildV14ImplementationLedger(
  integrations: NotificationIntegrationsStatus,
): V14AuditLedgerEntry[] {
  return [
    {
      id: 'TN-V14-01',
      moduleName: 'Auth, Session Hardening & Dual Persistence',
      route: '/auth',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'Express scrypt+HMAC cookies, Firebase Auth/Firestore, Zod',
      testSuite: 'src/lib/security.test.ts, src/server/api.test.ts',
      honestLimitations:
        'Demo workspace credentials are isolated for evaluation; optional Firebase Admin requires project config.',
    },
    {
      id: 'TN-V14-02',
      moduleName: 'Product Atlas, Duplicate Cluster Detection & Avery QR Studio',
      route: '/vault',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'matchingEngine, vaultAnalytics, v14Dominion, jsPDF, QRCode',
      testSuite: 'src/lib/v14Dominion.test.ts, src/lib/vaultAnalytics.test.ts, src/lib/pdfGenerators.test.ts',
      honestLimitations:
        'Duplicate clustering detects GTIN, serial, model, and title collisions locally across your registered Vault.',
    },
    {
      id: 'TN-V14-03',
      moduleName: '17-Tab Product Dossier & SHA-256 Evidence Trust Graph',
      route: '/vault/:id',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'WebCrypto SHA-256, evidenceEngine, v14Dominion, singularityV11',
      testSuite: 'src/lib/evidenceEngine.test.ts, src/lib/singularityV11.test.ts, src/lib/v14Dominion.test.ts',
      honestLimitations:
        'Owner-uploaded files stay marked "Uploaded (Unverified)" until Reviewer/Admin sign-off.',
    },
    {
      id: 'TN-V14-04',
      moduleName: 'Cyber Passport Studio & CycloneDX/SPDX Export',
      route: '/cyber',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'CycloneDX/SPDX parser, evaluateCyberSupportStatus, v14Dominion',
      testSuite: 'src/lib/apex.test.ts, src/lib/v14Dominion.test.ts',
      honestLimitations:
        'Stores submitted firmware/SBOM records and snapshots; does not run independent penetration testing.',
    },
    {
      id: 'TN-V14-05',
      moduleName: 'MBSE Engineering Workbench & Digital Thread',
      route: '/engineering',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'BOM hierarchy, ECO impact graph, OSLC/SysML v2 JSON-LD export',
      testSuite: 'src/lib/titan.test.ts',
      honestLimitations:
        'Hardware camera barcode scanning falls back to Engineering Barcode Intake Simulator without camera permissions.',
    },
    {
      id: 'TN-V14-06',
      moduleName: 'Supply Chain Control Tower & Contradiction Engine',
      route: '/supply-chain',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'godmode network topology, Recharts breakdown, Evidence Trust Graph',
      testSuite: 'src/lib/godmode.test.ts, src/lib/v14Dominion.test.ts',
      honestLimitations:
        'Disruption stress simulator is explicitly labeled SIMULATED; real metrics reflect recorded BOM/notices.',
    },
    {
      id: 'TN-V14-07',
      moduleName: 'TrustScan Pre-Purchase Safety Probe',
      route: '/trustscan',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'GTIN Mod-10 validator, monitored recall matching, Vault cross-check',
      testSuite: 'src/lib/singularityV11.test.ts',
      honestLimitations:
        'Checks monitored dataset only; missing recall notice never certifies product safety.',
    },
    {
      id: 'TN-V14-08',
      moduleName: 'Gemini Server-Side AI, 20-Agent Council & Bounded Orchestrator',
      route: '/intelligence',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: '@google/genai (server-side proxy), ragChunker, prompt-injection guards',
      testSuite: 'src/lib/ragChunker.test.ts, src/lib/horizon.test.ts, src/server/docParser.test.ts',
      honestLimitations:
        'Deterministic degraded fallback activates automatically if GEMINI_API_KEY is absent on server.',
    },
    {
      id: 'TN-V14-09',
      moduleName: 'Horizon 3D Spatial Twin, Physics & GTIN Forensics',
      route: '/horizon',
      capabilityTier: 'SIMULATED_MODEL',
      status: 'TESTED',
      dependencies: 'Three.js procedural assemblies, deterministic thermal/strain model',
      testSuite: 'src/lib/horizon.test.ts',
      honestLimitations:
        'Thermal/load projections are deterministic engineering models, not certified FEA/CFD lab tests.',
    },
    {
      id: 'TN-V14-10',
      moduleName: 'Omniverse 7-Layer Hub, CAPA, Claim Reconciliation & Parametric LCA',
      route: '/omniverse',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'omniverse ledger, claim reconciliation store, deterministic AI eval suite',
      testSuite: 'src/lib/omniverse.test.ts',
      honestLimitations:
        'Carbon LCA estimator is a parametric simulation model; AI eval runs live checks on demand (no static fake scores).',
    },
    {
      id: 'TN-V14-11',
      moduleName: 'TITAN Batch Genealogy, Material Sankey & TCO Twin',
      route: '/titan',
      capabilityTier: 'REAL_PRODUCTION',
      status: 'TESTED',
      dependencies: 'titanSingularity workspace API, NEXUS human-approval queue',
      testSuite: 'src/lib/titanSingularity.test.ts',
      honestLimitations:
        'TCO cost projections are interactive simulation curves; NEXUS proposals require human approval before write.',
    },
    {
      id: 'TN-V14-12',
      moduleName: 'Twilio SMS Recall Dispatch',
      route: '/settings',
      capabilityTier: 'OPTIONAL_INTEGRATION',
      status: integrations.twilio.configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      dependencies: 'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER',
      testSuite: 'src/lib/integrations.test.ts',
      honestLimitations: integrations.twilio.reason,
    },
    {
      id: 'TN-V14-13',
      moduleName: 'Resend High-Risk Email Digest',
      route: '/settings',
      capabilityTier: 'OPTIONAL_INTEGRATION',
      status: integrations.resend.configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      dependencies: 'RESEND_API_KEY',
      testSuite: 'src/lib/integrations.test.ts',
      honestLimitations: integrations.resend.reason,
    },
    {
      id: 'TN-V14-14',
      moduleName: 'SMTP Outbound Mail Transport',
      route: '/settings',
      capabilityTier: 'OPTIONAL_INTEGRATION',
      status: integrations.smtp.configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      dependencies: 'SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS',
      testSuite: 'src/lib/integrations.test.ts',
      honestLimitations: integrations.smtp.reason,
    },
  ];
}
