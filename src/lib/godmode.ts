import type {
  BomNode,
  ContradictionAlert,
  CyberPassport,
  EngineeringChangeOrder,
  EvidenceVaultAuditReport,
  EvidenceVaultItem,
  ExpiryWatchItem,
  Product,
  ProductLifecycleEvent,
  ProductMatch,
  ProductRequirement,
  ProvenanceClassification,
  ReadinessPillarBreakdown,
  RecallActionRecord,
  RecallNotice,
  RegulatoryDocument,
  RegulatoryObligation,
  SupplierDisruptionSimulation,
  SupplierIntelligenceNetwork,
  SupplierIntelligenceNode,
  SupplierRiskTier,
} from '../types/tracenest';

function normalizeSupplierKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * RFC-4180 CSV cell escaping with spreadsheet formula-injection neutralization
 * (prefixes leading =, +, -, @, tab, or CR with a single apostrophe).
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const neutralized = /^[=+\-@\t\n]/.test(str) ? `'${str}` : str;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildSupplierIntelligenceNetwork(input: {
  products: Product[];
  bomNodes: BomNode[];
  cyberPassports: CyberPassport[];
  matches: ProductMatch[];
  ecos: EngineeringChangeOrder[];
}): SupplierIntelligenceNetwork {
  const productById = new Map(input.products.map((p) => [p.id, p]));

  interface Accumulator {
    supplierKey: string;
    supplierName: string;
    domains: Set<'hardware_bom' | 'software_sbom' | 'manufacturer'>;
    bomPartCount: number;
    sbomPackageCount: number;
    productIds: Set<string>;
    singleSourceCount: number;
    eolOrNrndCount: number;
    cyberAdvisoryCount: number;
  }

  const map = new Map<string, Accumulator>();

  const ensureSupplier = (rawName: string): Accumulator => {
    const cleanName = rawName.trim();
    const key = normalizeSupplierKey(cleanName);
    const existing = map.get(key);
    if (existing) return existing;
    const created: Accumulator = {
      supplierKey: key,
      supplierName: cleanName,
      domains: new Set(),
      bomPartCount: 0,
      sbomPackageCount: 0,
      productIds: new Set(),
      singleSourceCount: 0,
      eolOrNrndCount: 0,
      cyberAdvisoryCount: 0,
    };
    map.set(key, created);
    return created;
  };

  let unattributedBomCount = 0;
  let singleSourcePartCount = 0;
  let eolOrNrndPartCount = 0;

  for (const node of input.bomNodes) {
    if (node.lifecycleState === 'single_source_risk') singleSourcePartCount++;
    if (node.lifecycleState === 'eol' || node.lifecycleState === 'nrnd') eolOrNrndPartCount++;

    const supplierName = node.supplierName?.trim();
    if (!supplierName) {
      unattributedBomCount++;
      continue;
    }

    const acc = ensureSupplier(supplierName);
    acc.domains.add('hardware_bom');
    acc.bomPartCount++;
    acc.productIds.add(node.productId);
    if (node.lifecycleState === 'single_source_risk') acc.singleSourceCount++;
    if (node.lifecycleState === 'eol' || node.lifecycleState === 'nrnd') acc.eolOrNrndCount++;
  }

  for (const passport of input.cyberPassports) {
    for (const comp of passport.components) {
      const supplierName = comp.supplier?.trim();
      if (!supplierName) continue;
      const acc = ensureSupplier(supplierName);
      acc.domains.add('software_sbom');
      acc.sbomPackageCount++;
      acc.productIds.add(passport.productId);
      acc.cyberAdvisoryCount += passport.advisories.length;
    }
  }

  for (const prod of input.products) {
    const mfg = (prod.manufacturer || prod.brand || '').trim();
    if (!mfg) continue;
    const acc = ensureSupplier(mfg);
    acc.domains.add('manufacturer');
    acc.productIds.add(prod.id);
  }

  const totalAttributedParts = Array.from(map.values()).reduce(
    (sum, s) => sum + s.bomPartCount + s.sbomPackageCount,
    0,
  );

  const activeMatchProductIds = new Set(
    input.matches
      .filter((m) => m.matchStatus === 'confirmed_match' || m.matchStatus === 'potential_match')
      .map((m) => m.productId),
  );

  const safetyEcoProductIds = new Set(
    input.ecos
      .filter((e) => e.severity === 'safety_critical' && e.status !== 'rejected' && e.status !== 'implemented')
      .map((e) => e.productId),
  );

  const suppliers: SupplierIntelligenceNode[] = Array.from(map.values()).map((acc) => {
    const productIds = Array.from(acc.productIds);
    const productNames = productIds
      .map((pid) => productById.get(pid)?.name)
      .filter((n): n is string => Boolean(n));

    const activeMatchCount = productIds.filter((pid) => activeMatchProductIds.has(pid)).length;
    const safetyEcoCount = productIds.filter((pid) => safetyEcoProductIds.has(pid)).length;

    const partShare =
      totalAttributedParts > 0
        ? Math.round(((acc.bomPartCount + acc.sbomPackageCount) / totalAttributedParts) * 100)
        : 0;

    let riskTier: SupplierRiskTier = 'nominal';
    if (
      activeMatchCount > 0 ||
      acc.eolOrNrndCount > 0 ||
      (acc.singleSourceCount > 0 && safetyEcoCount > 0)
    ) {
      riskTier = 'critical';
    } else if (acc.singleSourceCount > 0 || acc.cyberAdvisoryCount > 0 || partShare >= 40) {
      riskTier = 'elevated';
    } else if (safetyEcoCount > 0 || acc.bomPartCount + acc.sbomPackageCount > 0) {
      riskTier = 'monitored';
    }

    const mitigationNotes: string[] = [];
    if (acc.singleSourceCount > 0) {
      mitigationNotes.push(
        `${acc.singleSourceCount} single-source BOM component(s) lack a qualified secondary vendor.`,
      );
    }
    if (acc.eolOrNrndCount > 0) {
      mitigationNotes.push(
        `${acc.eolOrNrndCount} component(s) flagged EOL/NRND; initiate redesign or last-time buy.`,
      );
    }
    if (activeMatchCount > 0) {
      mitigationNotes.push(
        `Linked to ${activeMatchCount} product(s) with confirmed or potential safety notice matches.`,
      );
    }
    if (partShare >= 40 && totalAttributedParts >= 3) {
      mitigationNotes.push(
        `Supplies ${partShare}% of attributed BOM & SBOM items across the portfolio.`,
      );
    }
    if (mitigationNotes.length === 0) {
      mitigationNotes.push('No immediate single-source or lifecycle disruption flags recorded.');
    }

    return {
      supplierKey: acc.supplierKey,
      supplierName: acc.supplierName,
      domains: Array.from(acc.domains),
      bomPartCount: acc.bomPartCount,
      sbomPackageCount: acc.sbomPackageCount,
      productIds,
      productNames,
      singleSourceCount: acc.singleSourceCount,
      eolOrNrndCount: acc.eolOrNrndCount,
      activeMatchCount,
      safetyEcoCount,
      cyberAdvisoryCount: acc.cyberAdvisoryCount,
      concentrationPct: partShare,
      riskTier,
      mitigationNotes,
    };
  });

  const tierRank: Record<SupplierRiskTier, number> = {
    critical: 0,
    elevated: 1,
    monitored: 2,
    nominal: 3,
  };

  suppliers.sort((a, b) => {
    if (tierRank[a.riskTier] !== tierRank[b.riskTier]) {
      return tierRank[a.riskTier] - tierRank[b.riskTier];
    }
    return b.bomPartCount + b.sbomPackageCount - (a.bomPartCount + a.sbomPackageCount) ||
      a.supplierName.localeCompare(b.supplierName);
  });

  const concentrationAlerts = suppliers.filter(
    (s) => s.concentrationPct >= 40 || s.singleSourceCount > 0,
  );
  const topConcentrated = [...suppliers].sort((a, b) => b.concentrationPct - a.concentrationPct)[0];

  return {
    suppliers,
    totalSuppliers: suppliers.length,
    singleSourcePartCount,
    eolOrNrndPartCount,
    unattributedBomCount,
    concentrationAlertCount: concentrationAlerts.length,
    topConcentrationSupplier:
      topConcentrated && topConcentrated.concentrationPct > 0
        ? `${topConcentrated.supplierName} (${topConcentrated.concentrationPct}%)`
        : undefined,
  };
}

/**
 * Deterministic SIMULATED supplier outage propagation over the user's real BOM, Vault Products,
 * Requirements, and Cyber Passports. Never claims live ERP/freight telemetry.
 */
export function simulateSupplierDisruption(input: {
  supplierName: string;
  products: Product[];
  bomNodes: BomNode[];
  cyberPassports: CyberPassport[];
  requirements: ProductRequirement[];
}): SupplierDisruptionSimulation {
  const targetKey = normalizeSupplierKey(input.supplierName);
  const bomById = new Map(input.bomNodes.map((b) => [b.id, b]));

  const directBom = input.bomNodes.filter(
    (b) => b.supplierName && normalizeSupplierKey(b.supplierName) === targetKey,
  );

  // Propagate disruption upward to parent assemblies that depend on failed components
  const impactedBomSet = new Set<string>();
  const queue = directBom.map((b) => b.id);
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (impactedBomSet.has(id)) continue;
    impactedBomSet.add(id);
    const node = bomById.get(id);
    if (node?.parentId && bomById.has(node.parentId) && !impactedBomSet.has(node.parentId)) {
      queue.push(node.parentId);
    }
  }

  const affectedBomNodes = input.bomNodes.filter((b) => impactedBomSet.has(b.id));
  const affectedProductIds = new Set<string>(affectedBomNodes.map((b) => b.productId));

  for (const cp of input.cyberPassports) {
    if (cp.components.some((c) => c.supplier && normalizeSupplierKey(c.supplier) === targetKey)) {
      affectedProductIds.add(cp.productId);
    }
  }

  for (const prod of input.products) {
    const mfg = (prod.manufacturer || prod.brand || '').trim();
    if (mfg && normalizeSupplierKey(mfg) === targetKey) {
      affectedProductIds.add(prod.id);
    }
  }

  const affectedProducts = input.products.filter((p) => affectedProductIds.has(p.id));
  const affectedCyberPassports = input.cyberPassports.filter((cp) =>
    affectedProductIds.has(cp.productId),
  );
  const affectedRequirementsCount = input.requirements.filter(
    (r) =>
      affectedProductIds.has(r.productId) || r.linkedBomIds.some((bid) => impactedBomSet.has(bid)),
  ).length;

  const exposurePct =
    input.products.length > 0
      ? Math.round((affectedProducts.length / input.products.length) * 100)
      : 0;

  const steps: string[] = [];
  if (directBom.some((b) => b.lifecycleState === 'single_source_risk')) {
    steps.push('Qualify a second-source pin-compatible alternate via an Engineering Change Order (ECO).');
  }
  if (directBom.some((b) => b.lifecycleState === 'eol' || b.lifecycleState === 'nrnd')) {
    steps.push('Assess last-time-buy buffer inventory or schedule PCB/subassembly redesign.');
  }
  if (affectedCyberPassports.length > 0) {
    steps.push('Confirm firmware / SBOM dependency provenance for impacted software packages.');
  }
  if (steps.length === 0) {
    steps.push('Verify lead-time SLAs and contact tier-1 supplier quality representative.');
  }

  return {
    supplierName: input.supplierName,
    statusTier: 'SIMULATED',
    affectedBomNodes,
    affectedProducts,
    affectedCyberPassports,
    affectedRequirementsCount,
    estimatedPortfolioExposurePct: exposurePct,
    recommendedContingencySteps: steps,
    disclosure:
      'SIMULATED disruption propagation computed deterministically over your registered BOM, SBOM, and Vault records. Not connected to live ERP, shipping, or freight feeds.',
  };
}

function emptyProvenanceCounts(): Record<ProvenanceClassification, number> {
  return {
    official_government_source: 0,
    verified_manufacturer_source: 0,
    verified_business_source: 0,
    user_submitted_information: 0,
    ai_extracted_pending_review: 0,
    ai_generated_explanation: 0,
    platform_generated_analysis: 0,
  };
}

function parseIsoDayDiff(isoDate: string | undefined, refMs: number): number | null {
  if (!isoDate || !isoDate.trim()) return null;
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return null;
  return Math.ceil((parsed - refMs) / (24 * 60 * 60 * 1000));
}

export function buildEvidenceVaultAudit(input: {
  products: Product[];
  notices: RecallNotice[];
  matches: ProductMatch[];
  recallActions: RecallActionRecord[];
  lifecycleEvents: ProductLifecycleEvent[];
  cyberPassports: CyberPassport[];
  regulatoryDocuments: RegulatoryDocument[];
  obligations: RegulatoryObligation[];
  requirements: ProductRequirement[];
  bomNodes: BomNode[];
  referenceDateIso?: string;
}): EvidenceVaultAuditReport {
  const refIso = input.referenceDateIso || new Date().toISOString();
  const refMs = Date.parse(refIso);
  const items: EvidenceVaultItem[] = [];
  const provenanceCounts = emptyProvenanceCounts();

  const recordProvenance = (p: ProvenanceClassification) => {
    provenanceCounts[p] = (provenanceCounts[p] || 0) + 1;
  };

  for (const notice of input.notices) {
    const prov: ProvenanceClassification = 'official_government_source';
    recordProvenance(prov);
    items.push({
      id: `ev_notice_${notice.id}`,
      domain: 'safety_notice',
      title: notice.title,
      referenceCode: notice.noticeCode,
      provenance: prov,
      verificationState:
        notice.verificationStatus === 'verified'
          ? 'verified'
          : notice.verificationStatus === 'rejected'
            ? 'rejected'
            : 'pending_review',
      recordedAt: notice.publicationDate,
      evidenceSummary: notice.evidenceNotes || `${notice.issuingAuthority} (${notice.status})`,
    });
  }

  for (const evt of input.lifecycleEvents) {
    recordProvenance(evt.provenance);
    items.push({
      id: `ev_life_${evt.id}`,
      domain: 'lifecycle',
      title: evt.title,
      referenceCode: evt.stage,
      provenance: evt.provenance,
      verificationState:
        evt.provenance === 'official_government_source' ||
        evt.provenance === 'verified_manufacturer_source'
          ? 'verified'
          : 'pending_review',
      productId: evt.productId,
      recordedAt: evt.eventDate,
      evidenceSummary: evt.description,
    });
  }

  for (const cp of input.cyberPassports) {
    recordProvenance(cp.provenance);
    items.push({
      id: `ev_cyber_${cp.id}`,
      domain: 'cyber_sbom',
      title: `${cp.productName} Cyber Passport (${cp.firmwareVersion})`,
      referenceCode: cp.sbomFormat.toUpperCase(),
      provenance: cp.provenance,
      verificationState:
        cp.reviewStatus === 'verified'
          ? 'verified'
          : cp.reviewStatus === 'rejected'
            ? 'rejected'
            : 'pending_review',
      productId: cp.productId,
      recordedAt: cp.updatedAt.slice(0, 10),
      evidenceSummary: `${cp.components.length} SBOM component(s); ${cp.advisories.length} advisory item(s).`,
    });
  }

  for (const doc of input.regulatoryDocuments) {
    const prov: ProvenanceClassification = 'official_government_source';
    recordProvenance(prov);
    items.push({
      id: `ev_reg_${doc.id}`,
      domain: 'regulatory_doc',
      title: doc.title,
      referenceCode: `${doc.regCode} ${doc.currentVersion}`,
      provenance: prov,
      verificationState:
        doc.status === 'approved' ? 'verified' : doc.status === 'draft' ? 'draft' : 'pending_review',
      recordedAt: doc.updatedAt.slice(0, 10),
      evidenceSummary: `${doc.sourceName} · ${doc.jurisdiction}`,
    });
  }

  for (const ob of input.obligations) {
    const prov: ProvenanceClassification = 'user_submitted_information';
    recordProvenance(prov);
    items.push({
      id: `ev_ob_${ob.id}`,
      domain: 'regulatory_obligation',
      title: ob.title,
      referenceCode: ob.regCode,
      provenance: prov,
      verificationState: ob.status === 'approved' ? 'verified' : 'pending_review',
      recordedAt: ob.dueDate,
      evidenceSummary: ob.evidenceNotes.trim() || 'No compliance evidence notes recorded yet.',
    });
  }

  for (const req of input.requirements) {
    recordProvenance(req.provenance);
    items.push({
      id: `ev_req_${req.id}`,
      domain: 'engineering_req',
      title: req.title,
      referenceCode: req.reqCode,
      provenance: req.provenance,
      verificationState:
        req.status === 'approved' ? 'verified' : req.status === 'draft' ? 'draft' : 'pending_review',
      productId: req.productId,
      recordedAt: req.updatedAt.slice(0, 10),
      evidenceSummary: req.testEvidenceRef
        ? `Test Ref: ${req.testEvidenceRef}`
        : 'No test evidence reference attached.',
    });
  }

  // Cross-domain contradiction & anomaly detection
  const contradictions: ContradictionAlert[] = [];
  const productById = new Map(input.products.map((p) => [p.id, p]));

  // 1. Firmware revision drift between BOM firmware node and Cyber Passport firmwareVersion
  for (const cp of input.cyberPassports) {
    const fwNodes = input.bomNodes.filter(
      (b) => b.productId === cp.productId && b.nodeType === 'firmware',
    );
    for (const fwNode of fwNodes) {
      const bomRev = fwNode.revision.trim().toLowerCase().replace(/^v/, '');
      const cpFw = cp.firmwareVersion.trim().toLowerCase().replace(/^v/, '');
      if (bomRev && cpFw && bomRev !== cpFw && !cpFw.includes(bomRev)) {
        contradictions.push({
          id: `contra_fw_${cp.id}_${fwNode.id}`,
          severity: 'warning',
          category: 'firmware_revision_mismatch',
          title: `Firmware revision mismatch on ${cp.productName}`,
          detail: `BOM firmware node ${fwNode.partNumber} records revision "${fwNode.revision}", while Cyber Passport records "${cp.firmwareVersion}".`,
          productId: cp.productId,
          recommendedResolution:
            'Reconcile BOM firmware node revision and Cyber Passport firmware record or issue an ECO.',
        });
      }
    }
  }

  // 2. Approved / evidence_ready obligations lacking evidence notes
  for (const ob of input.obligations) {
    if ((ob.status === 'approved' || ob.status === 'evidence_ready') && !ob.evidenceNotes.trim()) {
      contradictions.push({
        id: `contra_ob_${ob.id}`,
        severity: 'critical',
        category: 'unverified_approved_obligation',
        title: `Obligation marked ${ob.status} without evidence notes`,
        detail: `${ob.regCode} — "${ob.title}" is marked ${ob.status} but evidenceNotes is empty.`,
        recommendedResolution:
          'Attach test report reference, SBOM hash, or compliance artifact citation.',
      });
    }
  }

  // 3. Critical requirements lacking testEvidenceRef
  for (const req of input.requirements) {
    if (req.priority === 'critical' && !req.testEvidenceRef?.trim()) {
      const prodName = productById.get(req.productId)?.name || req.productId;
      contradictions.push({
        id: `contra_req_${req.id}`,
        severity: 'warning',
        category: 'missing_requirement_evidence',
        title: `Critical requirement ${req.reqCode} lacks test evidence`,
        detail: `Requirement "${req.title}" for ${prodName} is priority critical but has no testEvidenceRef.`,
        productId: req.productId,
        recommendedResolution: 'Link lab verification ID or test report reference before release gate.',
      });
    }
  }

  // 4. Confirmed safety matches without an active remediation record
  const actionsByProductNotice = new Set(
    input.recallActions
      .filter((a) => a.stage !== 'ALERT_RECEIVED')
      .map((a) => `${a.productId}::${a.noticeId}`),
  );
  for (const match of input.matches) {
    if (
      match.matchStatus === 'confirmed_match' &&
      !actionsByProductNotice.has(`${match.productId}::${match.noticeId}`)
    ) {
      const prodName = productById.get(match.productId)?.name || match.productId;
      contradictions.push({
        id: `contra_match_${match.id}`,
        severity: 'critical',
        category: 'unconfirmed_recall_action',
        title: `Confirmed safety match on ${prodName} has no remediation step logged`,
        detail: match.evidence,
        productId: match.productId,
        recommendedResolution: 'Open Product Details and record recall action progress or manufacturer ticket.',
      });
    }
  }

  // 5. Single-source BOM parts missing supplier attribution
  for (const node of input.bomNodes) {
    if (node.lifecycleState === 'single_source_risk' && !node.supplierName?.trim()) {
      contradictions.push({
        id: `contra_bom_${node.id}`,
        severity: 'warning',
        category: 'unattributed_single_source',
        title: `Single-source part ${node.partNumber} missing supplier attribution`,
        detail: `${node.name} is flagged single_source_risk but has no supplierName recorded.`,
        productId: node.productId,
        recommendedResolution: 'Assign primary vendor name and qualify an alternate part source.',
      });
    }
  }

  // Upcoming or expired watches (90-day horizon + already expired)
  const expiryWatch: ExpiryWatchItem[] = [];
  for (const prod of input.products) {
    const warDiff = parseIsoDayDiff(prod.warrantyExpiryDate, refMs);
    if (warDiff !== null && warDiff <= 90) {
      expiryWatch.push({
        id: `exp_war_${prod.id}`,
        kind: 'warranty',
        label: `${prod.name} Warranty`,
        dueDate: prod.warrantyExpiryDate!,
        daysRemaining: warDiff,
        expired: warDiff < 0,
        productId: prod.id,
      });
    }
    const expDiff = parseIsoDayDiff(prod.expiryDate, refMs);
    if (expDiff !== null && expDiff <= 90) {
      expiryWatch.push({
        id: `exp_prod_${prod.id}`,
        kind: 'product_shelf_life',
        label: `${prod.name} Shelf / Service Life`,
        dueDate: prod.expiryDate!,
        daysRemaining: expDiff,
        expired: expDiff < 0,
        productId: prod.id,
      });
    }
  }
  for (const cp of input.cyberPassports) {
    const supDiff = parseIsoDayDiff(cp.supportEndDate, refMs);
    if (supDiff !== null && supDiff <= 180) {
      expiryWatch.push({
        id: `exp_cyber_${cp.id}`,
        kind: 'cyber_support',
        label: `${cp.productName} Security Support Window`,
        dueDate: cp.supportEndDate!,
        daysRemaining: supDiff,
        expired: supDiff < 0,
        productId: cp.productId,
      });
    }
  }
  for (const ob of input.obligations) {
    if (ob.status === 'approved') continue;
    const obDiff = parseIsoDayDiff(ob.dueDate, refMs);
    if (obDiff !== null && obDiff <= 180) {
      expiryWatch.push({
        id: `exp_ob_${ob.id}`,
        kind: 'regulatory_due',
        label: `${ob.regCode} · ${ob.title}`,
        dueDate: ob.dueDate,
        daysRemaining: obDiff,
        expired: obDiff < 0,
      });
    }
  }
  expiryWatch.sort((a, b) => a.daysRemaining - b.daysRemaining);

  // Explainable Readiness Breakdown (zero opaque arbitrary formulas)
  const totalProducts = input.products.length;
  const productsWithCoreIds = input.products.filter(
    (p) => Boolean(p.modelNumber?.trim()) && Boolean(p.batchNumber?.trim() || p.lotNumber?.trim()),
  ).length;
  const totalReq = input.requirements.length;
  const approvedReqsWithEvidence = input.requirements.filter(
    (r) => r.status === 'approved' && Boolean(r.testEvidenceRef?.trim()),
  ).length;
  const totalObs = input.obligations.length;
  const documentedObs = input.obligations.filter(
    (o) => Boolean(o.evidenceNotes.trim()) && (o.status === 'evidence_ready' || o.status === 'approved'),
  ).length;
  const totalBom = input.bomNodes.length;
  const resilientBom = input.bomNodes.filter(
    (b) => b.lifecycleState === 'active' && Boolean(b.supplierName?.trim()),
  ).length;
  const totalCyber = input.cyberPassports.length;
  const verifiedCyber = input.cyberPassports.filter(
    (c) => c.reviewStatus === 'verified' && c.components.length > 0,
  ).length;
  const unresolvedConfirmed = input.matches.filter(
    (m) =>
      m.matchStatus === 'confirmed_match' &&
      !actionsByProductNotice.has(`${m.productId}::${m.noticeId}`),
  ).length;

  const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 100) : 0);

  const readinessPillars: ReadinessPillarBreakdown[] = [
    {
      id: 'identifier_hygiene',
      label: 'Identifier Hygiene (Model + Batch/Lot)',
      populatedCount: productsWithCoreIds,
      totalCount: totalProducts,
      coveragePct: pct(productsWithCoreIds, totalProducts),
      statusLabel: `${productsWithCoreIds}/${totalProducts} products complete`,
      explanation: 'Share of Vault products recording both modelNumber and batch/lot identifier.',
    },
    {
      id: 'safety_matching',
      label: 'Safety Match Remediation Coverage',
      populatedCount: Math.max(0, totalProducts - unresolvedConfirmed),
      totalCount: totalProducts,
      coveragePct: pct(Math.max(0, totalProducts - unresolvedConfirmed), totalProducts),
      statusLabel:
        unresolvedConfirmed === 0
          ? 'No unactioned confirmed matches'
          : `${unresolvedConfirmed} confirmed match(es) unactioned`,
      explanation: 'Vault products without unactioned confirmed recall matches.',
    },
    {
      id: 'supply_resilience',
      label: 'Supply Chain BOM Resilience',
      populatedCount: resilientBom,
      totalCount: totalBom,
      coveragePct: pct(resilientBom, totalBom),
      statusLabel: `${resilientBom}/${totalBom} active & supplier-attributed`,
      explanation: 'BOM components in active state with an assigned supplierName.',
    },
    {
      id: 'cyber_sbom',
      label: 'Cyber Passport & Verified SBOM',
      populatedCount: verifiedCyber,
      totalCount: totalCyber,
      coveragePct: pct(verifiedCyber, totalCyber),
      statusLabel: `${verifiedCyber}/${totalCyber} verified with SBOM`,
      explanation: 'Cyber Passports reviewed/verified with at least one SBOM component.',
    },
    {
      id: 'regulatory_evidence',
      label: 'Regulatory & Requirement Evidence',
      populatedCount: approvedReqsWithEvidence + documentedObs,
      totalCount: totalReq + totalObs,
      coveragePct: pct(approvedReqsWithEvidence + documentedObs, totalReq + totalObs),
      statusLabel: `${approvedReqsWithEvidence + documentedObs}/${totalReq + totalObs} documented & verified`,
      explanation: 'Approved requirements with testEvidenceRef plus documented compliance obligations.',
    },
  ];

  return {
    auditedAt: refIso,
    items,
    provenanceCounts,
    contradictions,
    expiryWatch,
    readinessPillars,
    disclosure:
      'Provenance audit classifies every record strictly by origin (official government, manufacturer, user-submitted, or AI pending review). Readiness metrics reflect recorded database completeness and never certify legal or physical safety.',
  };
}

export function generatePortfolioCsvReport(input: {
  products: Product[];
  cyberPassports: CyberPassport[];
  bomNodes: BomNode[];
}): string {
  const headers = [
    'Product ID',
    'Product Name',
    'Brand',
    'Manufacturer',
    'Category',
    'Model Number',
    'Batch / Lot',
    'Serial Number',
    'Barcode',
    'Highest Safety Match',
    'Warranty Expiry',
    'Cyber Firmware',
    'BOM Nodes',
  ];

  const rows = input.products.map((p) => {
    const cp = input.cyberPassports.find((c) => c.productId === p.id);
    const bomCount = input.bomNodes.filter((b) => b.productId === p.id).length;
    return [
      sanitizeCsvCell(p.id),
      sanitizeCsvCell(p.name),
      sanitizeCsvCell(p.brand),
      sanitizeCsvCell(p.manufacturer || ''),
      sanitizeCsvCell(p.category),
      sanitizeCsvCell(p.modelNumber || ''),
      sanitizeCsvCell(p.batchNumber || p.lotNumber || ''),
      sanitizeCsvCell(p.serialNumber || ''),
      sanitizeCsvCell(p.barcode || ''),
      sanitizeCsvCell(p.highestMatchStatus),
      sanitizeCsvCell(p.warrantyExpiryDate || ''),
      sanitizeCsvCell(cp?.firmwareVersion || ''),
      sanitizeCsvCell(bomCount),
    ].join(',');
  });

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export function generateSupplierCsvReport(network: SupplierIntelligenceNetwork): string {
  const headers = [
    'Supplier Name',
    'Risk Tier',
    'Domains',
    'BOM Parts',
    'SBOM Packages',
    'Portfolio Concentration (%)',
    'Single Source Parts',
    'EOL/NRND Parts',
    'Active Safety Matches',
    'Impacted Products',
    'Mitigation Notes',
  ];

  const rows = network.suppliers.map((s) =>
    [
      sanitizeCsvCell(s.supplierName),
      sanitizeCsvCell(s.riskTier),
      sanitizeCsvCell(s.domains.join('; ')),
      sanitizeCsvCell(s.bomPartCount),
      sanitizeCsvCell(s.sbomPackageCount),
      sanitizeCsvCell(s.concentrationPct),
      sanitizeCsvCell(s.singleSourceCount),
      sanitizeCsvCell(s.eolOrNrndCount),
      sanitizeCsvCell(s.activeMatchCount),
      sanitizeCsvCell(s.productNames.join('; ')),
      sanitizeCsvCell(s.mitigationNotes.join(' | ')),
    ].join(','),
  );

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export function generatePortfolioHtmlReport(input: {
  products: Product[];
  network: SupplierIntelligenceNetwork;
  audit: EvidenceVaultAuditReport;
  exportedAtIso?: string;
}): string {
  const exportedAt = input.exportedAtIso || new Date().toISOString();

  const pillarRows = input.audit.readinessPillars
    .map(
      (p) =>
        `<tr><td>${escapeHtml(p.label)}</td><td>${escapeHtml(p.statusLabel)}</td><td>${p.coveragePct}%</td><td>${escapeHtml(p.explanation)}</td></tr>`,
    )
    .join('');

  const supplierRows = input.network.suppliers
    .slice(0, 25)
    .map(
      (s) =>
        `<tr><td>${escapeHtml(s.supplierName)}</td><td>${escapeHtml(s.riskTier.toUpperCase())}</td><td>${s.bomPartCount}</td><td>${s.sbomPackageCount}</td><td>${s.singleSourceCount}</td><td>${s.concentrationPct}%</td></tr>`,
    )
    .join('');

  const contradictionRows =
    input.audit.contradictions.length === 0
      ? '<tr><td colspan="4">No cross-domain contradictions or missing-evidence anomalies detected.</td></tr>'
      : input.audit.contradictions
          .map(
            (c) =>
              `<tr><td>${escapeHtml(c.severity.toUpperCase())}</td><td>${escapeHtml(c.title)}</td><td>${escapeHtml(c.detail)}</td><td>${escapeHtml(c.recommendedResolution)}</td></tr>`,
          )
          .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>TRACENEST Portfolio Safety &amp; Supply Chain Brief</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 1040px; margin: 32px auto; padding: 0 20px; line-height: 1.5; }
    h1 { font-size: 22px; margin: 0 0 6px; }
    h2 { font-size: 16px; margin: 28px 0 10px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
    .notice { background: #fffbeb; border: 1px solid #fde68a; padding: 10px 14px; border-radius: 8px; font-size: 12px; color: #92400e; margin: 14px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 18px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 600; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 12px; }
  </style>
</head>
<body>
  <h1>TRACENEST Portfolio Intelligence &amp; Supply Chain Brief</h1>
  <div class="meta">Exported: ${escapeHtml(exportedAt)} · Products: ${input.products.length} · Suppliers Tracked: ${input.network.totalSuppliers} · Evidence Items: ${input.audit.items.length}</div>
  <div class="notice"><strong>Provenance &amp; Scope Disclosure:</strong> ${escapeHtml(input.audit.disclosure)}</div>

  <h2>1. Explainable Readiness Breakdown</h2>
  <table>
    <thead><tr><th>Pillar</th><th>Recorded Count</th><th>Coverage</th><th>Basis</th></tr></thead>
    <tbody>${pillarRows}</tbody>
  </table>

  <h2>2. Supplier Concentration &amp; Single-Source Exposure</h2>
  <table>
    <thead><tr><th>Supplier</th><th>Risk Tier</th><th>BOM Parts</th><th>SBOM Pkgs</th><th>Single-Source</th><th>Concentration</th></tr></thead>
    <tbody>${supplierRows}</tbody>
  </table>

  <h2>3. Evidence Contradictions &amp; Anomalies</h2>
  <table>
    <thead><tr><th>Severity</th><th>Anomaly</th><th>Detail</th><th>Recommended Resolution</th></tr></thead>
    <tbody>${contradictionRows}</tbody>
  </table>
</body>
</html>`;
}
