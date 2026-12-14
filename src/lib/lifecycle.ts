import { evaluateProductAgainstAllNotices } from './matchingEngine';
import type {
  BomNode,
  CyberPassport,
  EvidenceRecord,
  MatchStatus,
  MaterialDeclaration,
  OfficialSource,
  PassportShareSettings,
  Product,
  ProductLifecycleEvent,
  PublicProductPassport,
  RecallNotice,
  RegulatoryDocument,
  RegulatoryObligation,
  TrustScanQueryInput,
  TrustScanReport,
} from '../types/tracenest';

export type WarrantyHealthStatus = 'active' | 'expiring_soon' | 'expired' | 'unrecorded';

export interface WarrantyEvaluation {
  status: WarrantyHealthStatus;
  label: string;
  daysRemaining: number | null;
}

export const DEFAULT_PASSPORT_SHARE_SETTINGS: PassportShareSettings = {
  showModelNumber: true,
  showBatchNumber: false,
  showWarrantyStatus: true,
  showSafetyStatus: true,
  showCategoryAndRoom: false,
};

export function evaluateWarrantyStatus(
  warrantyExpiryDate: string | undefined,
  reminderWindowDays = 30,
  referenceDateIso = new Date().toISOString().slice(0, 10),
): WarrantyEvaluation {
  if (!warrantyExpiryDate || !/^\d{4}-\d{2}-\d{2}/.test(warrantyExpiryDate)) {
    return {
      status: 'unrecorded',
      label: 'Warranty expiry not recorded',
      daysRemaining: null,
    };
  }

  const expiryMs = Date.parse(`${warrantyExpiryDate.slice(0, 10)}T00:00:00.000Z`);
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(expiryMs) || Number.isNaN(refMs)) {
    return {
      status: 'unrecorded',
      label: 'Invalid warranty date',
      daysRemaining: null,
    };
  }

  const daysRemaining = Math.ceil((expiryMs - refMs) / (1000 * 60 * 60 * 24));
  if (daysRemaining < 0) {
    return {
      status: 'expired',
      label: `Expired ${Math.abs(daysRemaining)} day(s) ago`,
      daysRemaining,
    };
  }
  if (daysRemaining <= reminderWindowDays) {
    return {
      status: 'expiring_soon',
      label: daysRemaining === 0 ? 'Expires today' : `Expiring in ${daysRemaining} day(s)`,
      daysRemaining,
    };
  }
  return {
    status: 'active',
    label: `Documented active (${daysRemaining} day(s) remaining)`,
    daysRemaining,
  };
}

/**
 * Strips private consumer identifiers (serialNumber, seller, purchasePrice, notes, invoice references)
 * before publishing a read-only QR passport snapshot.
 */
export function buildPublicPassportPayload(
  product: Product,
  shareId: string,
  settings: PassportShareSettings = product.shareSettings ?? DEFAULT_PASSPORT_SHARE_SETTINGS,
): PublicProductPassport {
  const warrantyEval = evaluateWarrantyStatus(product.warrantyExpiryDate);

  return {
    shareId,
    productId: product.id,
    ownerId: product.ownerId,
    name: product.name,
    brand: product.brand,
    ...(product.manufacturer ? { manufacturer: product.manufacturer } : {}),
    category: product.category,
    ...(settings.showCategoryAndRoom && product.collectionName
      ? { collectionName: product.collectionName }
      : {}),
    ...(settings.showCategoryAndRoom && product.roomLocation
      ? { roomLocation: product.roomLocation }
      : {}),
    ...(settings.showModelNumber && product.modelNumber
      ? { modelNumber: product.modelNumber }
      : {}),
    ...(settings.showBatchNumber && (product.batchNumber || product.lotNumber)
      ? { batchNumber: product.batchNumber || product.lotNumber }
      : {}),
    ...(settings.showWarrantyStatus
      ? {
          warrantyStatusLabel: warrantyEval.label,
          ...(product.warrantyExpiryDate ? { warrantyExpiryDate: product.warrantyExpiryDate } : {}),
        }
      : {}),
    ...(settings.showSafetyStatus ? { highestMatchStatus: product.highestMatchStatus } : {}),
    ...(product.imageUrl ? { imageUrl: product.imageUrl } : {}),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Evidence-based pre-purchase TrustScan evaluator.
 * Never fabricates a universal safety score or certifies a product as safe.
 */
export function evaluateTrustScan(
  input: TrustScanQueryInput,
  notices: RecallNotice[],
  sources: OfficialSource[],
): TrustScanReport {
  const syntheticProduct: Product = {
    id: 'trustscan_probe',
    ownerId: 'trustscan_probe',
    name: input.productName.trim(),
    brand: input.brand.trim(),
    manufacturer: input.manufacturer?.trim() || '',
    category: 'Other categories',
    barcode: input.barcode?.trim() || '',
    modelNumber: input.modelNumber?.trim() || '',
    batchNumber: input.batchNumber?.trim() || '',
    alertSubscription: false,
    highestMatchStatus: 'no_match',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const { matches } = evaluateProductAgainstAllNotices(syntheticProduct, notices);
  const matchedNotices = matches
    .map((match) => {
      const notice = notices.find((n) => n.id === match.noticeId);
      return notice ? { notice, match } : null;
    })
    .filter((entry): entry is { notice: RecallNotice; match: (typeof matches)[number] } => entry !== null);

  const missingInformation: string[] = [];
  if (!input.modelNumber?.trim()) {
    missingInformation.push('Model number was not supplied; exact model recall matching is incomplete.');
  }
  if (!input.batchNumber?.trim()) {
    missingInformation.push('Batch or lot code is unavailable pre-purchase; batch-restricted notices can only trigger Potential Matches.');
  }
  if (!input.manufacturer?.trim()) {
    missingInformation.push('Manufacturer legal entity was not supplied.');
  }
  if (!input.barcode?.trim()) {
    missingInformation.push('Barcode / GTIN was not supplied.');
  }

  const verificationLinks = [
    ...sources.map((src) => ({
      authority: src.name,
      purpose: `Check official ${src.shortCode} bulletins and product registries`,
      url: src.officialUrl,
    })),
    {
      authority: 'BIS Know Your Standards / CRS Verification',
      purpose: 'Verify genuine BIS R-number or ISI license directly on the official portal',
      url: 'https://www.bis.gov.in/',
    },
    {
      authority: 'FSSAI FoSCoS Food License Verification',
      purpose: 'Verify FSSAI food business license numbers directly on the official portal',
      url: 'https://foscos.fssai.gov.in/',
    },
  ];

  return {
    query: input,
    checkedAt: new Date().toISOString(),
    matchedNotices,
    missingInformation,
    verificationLinks,
    coverageDisclosure:
      'TRACENEST evaluates only verified notices stored in this registry. Absence of a matching notice never certifies a product as free from risk, and TRACENEST never fabricates BIS or FSSAI license statuses.',
  };
}

export interface KnowledgeGraphNode {
  id: string;
  label: string;
  type:
    | 'product'
    | 'brand'
    | 'manufacturer'
    | 'notice'
    | 'authority'
    | 'component'
    | 'supplier'
    | 'material'
    | 'evidence'
    | 'passport'
    | 'lifecycle'
    | 'regulation'
    | 'maintenance';
  sublabel?: string;
  matchStatus?: MatchStatus;
}

export interface KnowledgeGraphEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  confidence?: number;
  provenance?: string;
}

/**
 * Builds a deterministic relational knowledge graph strictly from authorized products, verified notices,
 * and optional BOM components, material declarations, passports, evidence records, regulatory obligations,
 * and lifecycle/maintenance events.
 */
export function buildProductKnowledgeGraph(
  products: Product[],
  notices: RecallNotice[],
  extras?: {
    bomNodes?: BomNode[];
    materials?: MaterialDeclaration[];
    lifecycleEvents?: ProductLifecycleEvent[];
    evidenceRecords?: EvidenceRecord[];
    cyberPassports?: CyberPassport[];
    obligations?: RegulatoryObligation[];
    regulatoryDocuments?: RegulatoryDocument[];
  },
): { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] } {
  const nodesMap = new Map<string, KnowledgeGraphNode>();
  const edges: KnowledgeGraphEdge[] = [];
  const edgeKeys = new Set<string>();

  const addNode = (node: KnowledgeGraphNode) => {
    if (!nodesMap.has(node.id)) nodesMap.set(node.id, node);
  };

  const addEdge = (
    source: string,
    target: string,
    relation: string,
    meta?: { confidence?: number; provenance?: string },
  ) => {
    const key = `${source}|${target}|${relation}`;
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push({
        id: `edge_${edges.length + 1}`,
        source,
        target,
        relation,
        ...(meta?.confidence !== undefined ? { confidence: meta.confidence } : {}),
        ...(meta?.provenance ? { provenance: meta.provenance } : {}),
      });
    }
  };

  const productIds = new Set(products.map((p) => p.id));

  for (const product of products) {
    const prodNodeId = `prod:${product.id}`;
    addNode({
      id: prodNodeId,
      label: product.name,
      sublabel: product.modelNumber ? `Model ${product.modelNumber}` : product.category,
      type: 'product',
      matchStatus: product.highestMatchStatus,
    });

    const brandKey = product.brand.trim().toLowerCase();
    if (brandKey) {
      const brandNodeId = `brand:${brandKey}`;
      addNode({ id: brandNodeId, label: product.brand, type: 'brand' });
      addEdge(prodNodeId, brandNodeId, 'BRANDED_AS', { confidence: 1.0, provenance: 'vault_record' });
    }

    const mfgKey = (product.manufacturer || '').trim().toLowerCase();
    if (mfgKey) {
      const mfgNodeId = `mfg:${mfgKey}`;
      addNode({ id: mfgNodeId, label: product.manufacturer!, type: 'manufacturer' });
      addEdge(prodNodeId, mfgNodeId, 'MANUFACTURED_BY', { confidence: 0.98, provenance: 'vault_record' });
    }

    if (product.passportShareId?.trim()) {
      const passNodeId = `pass:qr:${product.id}`;
      addNode({
        id: passNodeId,
        label: `${product.name} QR Passport`,
        sublabel: `Share ID ${product.passportShareId}`,
        type: 'passport',
        matchStatus: product.highestMatchStatus,
      });
      addEdge(prodNodeId, passNodeId, 'IDENTIFIED_BY', {
        confidence: 0.99,
        provenance: 'qr_passport',
      });
    }

    const evalRes = evaluateProductAgainstAllNotices(product, notices);
    for (const match of evalRes.matches) {
      const notice = notices.find((n) => n.id === match.noticeId);
      if (!notice) continue;
      const noticeNodeId = `notice:${notice.id}`;
      addNode({
        id: noticeNodeId,
        label: notice.noticeCode,
        sublabel: notice.title,
        type: 'notice',
        matchStatus: match.matchStatus,
      });
      addEdge(
        prodNodeId,
        noticeNodeId,
        match.matchStatus === 'confirmed_match' ? 'CONFIRMED_MATCH' : 'POTENTIAL_MATCH',
        {
          confidence: match.matchStatus === 'confirmed_match' ? 0.99 : 0.72,
          provenance: notice.isSeedData ? 'verified_seed_notice' : 'official_government_source',
        },
      );

      const authKey = notice.issuingAuthority.trim().toLowerCase();
      const authNodeId = `auth:${authKey}`;
      addNode({ id: authNodeId, label: notice.issuingAuthority, type: 'authority' });
      addEdge(noticeNodeId, authNodeId, 'ISSUED_BY', {
        confidence: 1.0,
        provenance: 'official_government_source',
      });
    }
  }

  for (const cp of extras?.cyberPassports || []) {
    if (!productIds.has(cp.productId)) continue;
    const passNodeId = `pass:cyber:${cp.id}`;
    addNode({
      id: passNodeId,
      label: cp.sbomDocumentTitle || `${cp.productName} Cyber Passport`,
      sublabel: `FW ${cp.firmwareVersion} · ${cp.reviewStatus}`,
      type: 'passport',
      matchStatus:
        cp.reviewStatus === 'verified'
          ? 'no_match'
          : cp.reviewStatus === 'rejected'
            ? 'confirmed_match'
            : 'potential_match',
    });
    addEdge(`prod:${cp.productId}`, passNodeId, 'IDENTIFIED_BY', {
      confidence: cp.reviewStatus === 'verified' ? 0.98 : cp.reviewStatus === 'rejected' ? 0.35 : 0.82,
      provenance: cp.provenance,
    });
  }

  for (const ev of extras?.evidenceRecords || []) {
    if (!productIds.has(ev.productId)) continue;
    const evNodeId = `evd:${ev.id}`;
    addNode({
      id: evNodeId,
      label: ev.title,
      sublabel: `${ev.docType} · ${ev.verificationState}`,
      type: 'evidence',
      matchStatus:
        ev.verificationState === 'rejected'
          ? 'confirmed_match'
          : ev.verificationState === 'human_verified'
            ? 'no_match'
            : 'potential_match',
    });
    addEdge(`prod:${ev.productId}`, evNodeId, 'SUPPORTED_BY', {
      confidence:
        ev.verificationState === 'human_verified'
          ? 0.98
          : ev.verificationState === 'rejected'
            ? 0.25
            : 0.68,
      provenance: ev.verificationState,
    });
  }

  for (const doc of extras?.regulatoryDocuments || []) {
    if (doc.status !== 'approved' && doc.status !== 'under_review') continue;
    const matchedProducts = products.filter((p) => doc.applicableCategories.includes(p.category));
    if (matchedProducts.length === 0) continue;
    const regNodeId = `reg:${doc.id}`;
    addNode({
      id: regNodeId,
      label: doc.regCode,
      sublabel: `${doc.jurisdiction} · ${doc.currentVersion} (${doc.status})`,
      type: 'regulation',
    });
    for (const prod of matchedProducts) {
      addEdge(`prod:${prod.id}`, regNodeId, 'REGULATED_BY', {
        confidence: doc.status === 'approved' ? 0.95 : 0.72,
        provenance: doc.status,
      });
    }
  }

  for (const ob of extras?.obligations || []) {
    const matchedProducts = products.filter((p) => p.category === ob.category);
    if (matchedProducts.length === 0) continue;
    const existingDocNodeId = `reg:${ob.documentId}`;
    const regNodeId = nodesMap.has(existingDocNodeId) ? existingDocNodeId : `reg:ob:${ob.id}`;
    if (!nodesMap.has(regNodeId)) {
      addNode({
        id: regNodeId,
        label: ob.regCode,
        sublabel: `${ob.title} · ${ob.status}`,
        type: 'regulation',
      });
    }
    for (const prod of matchedProducts) {
      addEdge(`prod:${prod.id}`, regNodeId, 'REGULATED_BY', {
        confidence: ob.status === 'approved' ? 0.96 : 0.78,
        provenance: ob.status,
      });
    }
  }

  for (const bom of extras?.bomNodes || []) {
    if (!productIds.has(bom.productId)) continue;
    const prodNodeId = `prod:${bom.productId}`;
    const compNodeId = `comp:${bom.id}`;
    addNode({
      id: compNodeId,
      label: bom.name,
      sublabel: `${bom.partNumber} · ${bom.lifecycleState}`,
      type: 'component',
      matchStatus:
        bom.lifecycleState === 'eol'
          ? 'confirmed_match'
          : bom.lifecycleState === 'single_source_risk' || bom.lifecycleState === 'nrnd'
            ? 'potential_match'
            : undefined,
    });
    addEdge(prodNodeId, compNodeId, 'CONTAINS', {
      confidence: 0.96,
      provenance: 'bom_topology',
    });

    const supName = (bom.supplierName || '').trim();
    if (supName) {
      const supKey = supName.toLowerCase();
      const supNodeId = `sup:${supKey}`;
      addNode({
        id: supNodeId,
        label: supName,
        sublabel: bom.revision ? `Rev ${bom.revision} · Supplier` : 'Supply Tier',
        type: 'supplier',
      });
      addEdge(compNodeId, supNodeId, 'SUPPLIED_BY', {
        confidence: 0.91,
        provenance: 'supplier_declaration',
      });
    }
  }

  for (const mat of extras?.materials || []) {
    if (!productIds.has(mat.productId)) continue;
    const matNodeId = `mat:${mat.id}`;
    addNode({
      id: matNodeId,
      label: mat.materialName,
      sublabel: `${mat.materialClass} · ${mat.recycledPct}% recycled`,
      type: 'material',
    });
    const anchorId = mat.bomNodeId && nodesMap.has(`comp:${mat.bomNodeId}`) ? `comp:${mat.bomNodeId}` : `prod:${mat.productId}`;
    addEdge(anchorId, matNodeId, 'MADE_FROM', {
      confidence: mat.reviewStatus === 'human_reviewed' ? 0.97 : 0.8,
      provenance: mat.reviewStatus === 'human_reviewed' ? 'verified_manufacturer_source' : 'material_declaration',
    });
    const matSup = (mat.supplierName || '').trim();
    if (matSup) {
      const supNodeId = `sup:${matSup.toLowerCase()}`;
      addNode({
        id: supNodeId,
        label: matSup,
        sublabel: mat.originCountry || 'Material Origin',
        type: 'supplier',
      });
      addEdge(matNodeId, supNodeId, 'SUPPLIED_BY', {
        confidence: 0.88,
        provenance: 'material_declaration',
      });
    }
  }

  for (const ev of extras?.lifecycleEvents || []) {
    if (!productIds.has(ev.productId)) continue;
    const isMaintenanceStage =
      ev.stage === 'REPAIR' || ev.stage === 'MAINTENANCE' || ev.stage === 'WARRANTY';
    if (isMaintenanceStage) {
      const maintNodeId = `maint:${ev.id}`;
      addNode({
        id: maintNodeId,
        label: ev.title,
        sublabel: `${ev.stage} · ${ev.eventDate}`,
        type: 'maintenance',
        matchStatus: ev.stage === 'REPAIR' ? 'potential_match' : undefined,
      });
      addEdge(`prod:${ev.productId}`, maintNodeId, 'MAINTENANCE_FOR', {
        confidence: 0.94,
        provenance: ev.provenance,
      });
    } else {
      const evtNodeId = `evt:${ev.id}`;
      addNode({
        id: evtNodeId,
        label: ev.title,
        sublabel: `${ev.stage} · ${ev.eventDate}`,
        type: 'lifecycle',
        matchStatus: ev.stage === 'SAFETY_MONITORING' ? 'potential_match' : undefined,
      });
      addEdge(`prod:${ev.productId}`, evtNodeId, 'LOGGED_EVENT', {
        confidence: 0.92,
        provenance: ev.provenance,
      });
    }

    if ((ev.stage === 'REPAIR' || ev.stage === 'MAINTENANCE') && ev.providerName?.trim()) {
      const providerKey = ev.providerName.trim().toLowerCase();
      const providerNodeId = `sup:${providerKey}`;
      addNode({
        id: providerNodeId,
        label: ev.providerName.trim(),
        sublabel: `Service · ${ev.eventDate}`,
        type: 'supplier',
      });
      addEdge(
        `prod:${ev.productId}`,
        providerNodeId,
        ev.stage === 'REPAIR' ? 'REPAIRED_BY' : 'SERVICED_BY',
        {
          confidence: 0.9,
          provenance: ev.provenance,
        },
      );
    }
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges,
  };
}

export function findShortestKnowledgePath(
  graph: { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] },
  sourceId: string,
  targetId: string,
): { nodeIds: string[]; edgeIds: string[]; distance: number } | null {
  if (!sourceId || !targetId) return null;
  const nodeIdsSet = new Set(graph.nodes.map((n) => n.id));
  if (!nodeIdsSet.has(sourceId) || !nodeIdsSet.has(targetId)) return null;
  if (sourceId === targetId) return { nodeIds: [sourceId], edgeIds: [], distance: 0 };

  const adjacency = new Map<string, Array<{ neighbor: string; edgeId: string }>>();
  for (const edge of graph.edges) {
    if (!adjacency.has(edge.source)) adjacency.set(edge.source, []);
    if (!adjacency.has(edge.target)) adjacency.set(edge.target, []);
    adjacency.get(edge.source)!.push({ neighbor: edge.target, edgeId: edge.id });
    adjacency.get(edge.target)!.push({ neighbor: edge.source, edgeId: edge.id });
  }

  const visited = new Set<string>([sourceId]);
  const parent = new Map<string, { prevNode: string; edgeId: string }>();
  const queue: string[] = [sourceId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === targetId) {
      const nodeIds: string[] = [];
      const edgeIds: string[] = [];
      let cursor: string | undefined = targetId;
      while (cursor) {
        nodeIds.unshift(cursor);
        const step = parent.get(cursor);
        if (!step) break;
        edgeIds.unshift(step.edgeId);
        cursor = step.prevNode;
      }
      return {
        nodeIds,
        edgeIds,
        distance: edgeIds.length,
      };
    }

    for (const next of adjacency.get(current) || []) {
      if (!visited.has(next.neighbor)) {
        visited.add(next.neighbor);
        parent.set(next.neighbor, { prevNode: current, edgeId: next.edgeId });
        queue.push(next.neighbor);
      }
    }
  }

  return null;
}
