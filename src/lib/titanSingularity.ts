import type {
  BatchGenealogyGraph,
  BatchGenealogyNode,
  BitemporalFactRow,
  BomNode,
  CanonicalSchemaSpec,
  CyberPassport,
  EngineeringChangeOrder,
  EvidenceAssuranceCase,
  ManufacturingBatchRecord,
  MaterialDeclaration,
  MaterialFlowSankeyData,
  MaterialFlowSankeyLink,
  MaterialFlowSankeyNode,
  NexusGraphRetrievalResult,
  Product,
  ProductLifecycleEvent,
  ProductMatch,
  ProductRequirement,
  QualityCaseRecord,
  QualityParetoBin,
  RecallNotice,
  RequirementVerificationRow,
  ServiceSparePartRecord,
  TcoScenarioComparison,
  TcoScenarioRow,
  TestLabReport,
  WorkInstructionRecord,
} from '../types/tracenest';

function computeDeterministicHexDigest(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).padStart(8, '0');
  return `tn-fnv64:${partA}${partB}`;
}

export function buildBatchGenealogyTree(params: {
  product: Product;
  materials: MaterialDeclaration[];
  bomNodes: BomNode[];
  batches: ManufacturingBatchRecord[];
  matches: ProductMatch[];
  qualityCases: QualityCaseRecord[];
}): BatchGenealogyGraph {
  const { product, materials, bomNodes, batches, matches, qualityCases } = params;
  const prodMaterials = materials.filter((m) => m.productId === product.id);
  const prodBom = bomNodes.filter((b) => b.productId === product.id);
  const prodBatches = batches.filter((b) => b.productId === product.id);
  const prodMatches = matches.filter((m) => m.productId === product.id && m.matchStatus !== 'no_match');
  const prodCases = qualityCases.filter((q) => q.productId === product.id);

  const nodes: BatchGenealogyNode[] = [];
  const edges: Array<{ id: string; from: string; to: string; label: string }> = [];

  // 1. Supplier Lots
  const seenLots = new Set<string>();
  for (const mat of prodMaterials) {
    if (!mat.supplierLotCode || seenLots.has(mat.supplierLotCode)) continue;
    seenLots.add(mat.supplierLotCode);
    const lotId = `lot_${mat.supplierLotCode}`;
    const hasFlag = mat.restrictedSubstances.some((s) => s.status === 'restricted_flag');
    nodes.push({
      id: lotId,
      tier: 'supplier_lot',
      title: mat.supplierName,
      code: mat.supplierLotCode,
      subtitle: `Origin ${mat.originCountry} · ${mat.materialCode}`,
      tone: hasFlag ? 'warning' : 'nominal',
      linkedIds: [`mat_${mat.id}`],
    });
  }

  // 2. Material Declarations
  for (const mat of prodMaterials) {
    const matNodeId = `mat_${mat.id}`;
    const targetBomId = mat.bomNodeId ? `bom_${mat.bomNodeId}` : undefined;
    nodes.push({
      id: matNodeId,
      tier: 'material',
      title: mat.materialName,
      code: mat.materialCode,
      subtitle: `${mat.massGrams}g · ${mat.recycledPct}% recycled · ${mat.reviewStatus}`,
      tone:
        mat.reviewStatus === 'flagged'
          ? 'danger'
          : mat.reviewStatus === 'pending_review'
            ? 'warning'
            : 'nominal',
      linkedIds: targetBomId ? [targetBomId] : [],
    });
    if (mat.supplierLotCode) {
      edges.push({
        id: `e_lot_${mat.id}`,
        from: `lot_${mat.supplierLotCode}`,
        to: matNodeId,
        label: 'feeds_material',
      });
    }
    if (targetBomId) {
      edges.push({
        id: `e_mat_bom_${mat.id}`,
        from: matNodeId,
        to: targetBomId,
        label: 'composes',
      });
    }
  }

  // 3. BOM Nodes
  for (const bom of prodBom) {
    const bomId = `bom_${bom.id}`;
    nodes.push({
      id: bomId,
      tier: 'bom',
      title: bom.name,
      code: `${bom.partNumber} (${bom.revision})`,
      subtitle: `${bom.nodeType} · ${bom.lifecycleState}`,
      tone:
        bom.lifecycleState === 'eol'
          ? 'danger'
          : bom.lifecycleState === 'single_source_risk' || bom.lifecycleState === 'nrnd'
            ? 'warning'
            : 'nominal',
      linkedIds: prodBatches.map((b) => `mfg_${b.id}`),
    });
  }

  // 4. Manufacturing Batches
  for (const batch of prodBatches) {
    const batchNodeId = `mfg_${batch.id}`;
    nodes.push({
      id: batchNodeId,
      tier: 'mfg_batch',
      title: batch.facilityName,
      code: batch.batchCode,
      subtitle: `${batch.productionLine} · Serials ${batch.serialRange} · ${batch.inspectionStatus}`,
      tone:
        batch.inspectionStatus === 'quarantined'
          ? 'danger'
          : batch.inspectionStatus === 'under_audit'
            ? 'warning'
            : 'nominal',
      linkedIds: [`prod_${product.id}`],
    });
    for (const linkedBomId of batch.linkedBomIds) {
      if (prodBom.some((b) => b.id === linkedBomId)) {
        edges.push({
          id: `e_bom_mfg_${batch.id}_${linkedBomId}`,
          from: `bom_${linkedBomId}`,
          to: batchNodeId,
          label: 'assembled_into',
        });
      }
    }
    edges.push({
      id: `e_mfg_prod_${batch.id}`,
      from: batchNodeId,
      to: `prod_${product.id}`,
      label: 'produced_unit',
    });
  }

  // 5. Product Serial
  const prodNodeId = `prod_${product.id}`;
  nodes.push({
    id: prodNodeId,
    tier: 'product_serial',
    title: product.name,
    code: product.serialNumber || product.modelNumber || product.id,
    subtitle: `Batch ${product.batchNumber || 'Unspecified'} · Safety ${product.highestMatchStatus}`,
    tone:
      product.highestMatchStatus === 'confirmed_match'
        ? 'danger'
        : product.highestMatchStatus === 'potential_match'
          ? 'warning'
          : 'nominal',
    linkedIds: [
      ...prodMatches.map((m) => `match_${m.id}`),
      ...prodCases.map((q) => `qcase_${q.id}`),
    ],
  });

  // 6. Field Events (Matches & Quality Cases)
  for (const m of prodMatches) {
    const evId = `match_${m.id}`;
    nodes.push({
      id: evId,
      tier: 'field_event',
      title: `Recall Match (${m.matchStatus})`,
      code: m.noticeId,
      subtitle: m.matchingRule,
      tone: m.matchStatus === 'confirmed_match' ? 'danger' : 'warning',
      linkedIds: [],
    });
    edges.push({
      id: `e_prod_match_${m.id}`,
      from: prodNodeId,
      to: evId,
      label: 'flagged_by',
    });
  }

  for (const qc of prodCases) {
    const evId = `qcase_${qc.id}`;
    nodes.push({
      id: evId,
      tier: 'field_event',
      title: qc.title,
      code: qc.caseNumber,
      subtitle: `${qc.severity} · ${qc.status}`,
      tone: qc.severity === 'critical' ? 'danger' : 'warning',
      linkedIds: [],
    });
    edges.push({
      id: `e_prod_qc_${qc.id}`,
      from: prodNodeId,
      to: evId,
      label: 'tracked_capa',
    });
  }

  return {
    productId: product.id,
    productName: product.name,
    nodes,
    edges,
  };
}

export function auditCalibrationValidity(
  report: TestLabReport,
  referenceDateIso = '2026-12-07'
): { valid: boolean; reason: string } {
  const refTime = new Date(referenceDateIso).getTime();
  const expTime = new Date(report.calibrationExpiresAt).getTime();
  if (Number.isNaN(expTime)) {
    return { valid: false, reason: 'Calibration expiry date missing or invalid.' };
  }
  if (expTime < refTime) {
    return {
      valid: false,
      reason: `Equipment ${report.equipmentId} calibration expired on ${report.calibrationExpiresAt}.`,
    };
  }
  return {
    valid: true,
    reason: `Equipment ${report.equipmentId} calibration valid until ${report.calibrationExpiresAt}.`,
  };
}

export function buildRequirementVerificationMatrix(params: {
  requirements: ProductRequirement[];
  labReports: TestLabReport[];
  productId?: string;
  referenceDateIso?: string;
}): RequirementVerificationRow[] {
  const { requirements, labReports, productId, referenceDateIso = '2026-12-07' } = params;
  const scopedReqs = productId ? requirements.filter((r) => r.productId === productId) : requirements;

  return scopedReqs.map((req) => {
    const matchingReports = labReports
      .filter((rep) => rep.linkedRequirementId === req.id && rep.productId === req.productId)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

    const latest = matchingReports[0];

    if (!latest) {
      return {
        requirementId: req.id,
        reqCode: req.reqCode,
        title: req.title,
        reqType: req.reqType,
        approvalStatus: req.status,
        verificationState: req.status === 'approved' ? 'untested_approved_gap' : 'in_review_pending',
        calibrationValid: false,
        linkedBomCount: req.linkedBomIds.length,
        honestGapNote:
          req.status === 'approved'
            ? 'Requirement is approved in design baseline, but no recorded Test Lab Report backs it yet (Approved != Verified).'
            : 'Requirement is still under review; lab verification pending.',
      };
    }

    const cal = auditCalibrationValidity(latest, referenceDateIso);
    if (!latest.passed) {
      return {
        requirementId: req.id,
        reqCode: req.reqCode,
        title: req.title,
        reqType: req.reqType,
        approvalStatus: req.status,
        verificationState: 'lab_failed_gap',
        latestReportCode: latest.reportCode,
        calibrationExpiresAt: latest.calibrationExpiresAt,
        calibrationValid: cal.valid,
        linkedBomCount: req.linkedBomIds.length,
        honestGapNote: `Latest lab run ${latest.reportCode} failed pass criteria: ${latest.measuredOutcome}`,
      };
    }

    if (!cal.valid) {
      return {
        requirementId: req.id,
        reqCode: req.reqCode,
        title: req.title,
        reqType: req.reqType,
        approvalStatus: req.status,
        verificationState: 'calibration_expired_gap',
        latestReportCode: latest.reportCode,
        calibrationExpiresAt: latest.calibrationExpiresAt,
        calibrationValid: false,
        linkedBomCount: req.linkedBomIds.length,
        honestGapNote: `${cal.reason} Re-verification required before treating as active lab proof.`,
      };
    }

    return {
      requirementId: req.id,
      reqCode: req.reqCode,
      title: req.title,
      reqType: req.reqType,
      approvalStatus: req.status,
      verificationState: 'verified_with_active_lab_report',
      latestReportCode: latest.reportCode,
      calibrationExpiresAt: latest.calibrationExpiresAt,
      calibrationValid: true,
      linkedBomCount: req.linkedBomIds.length,
      honestGapNote: `Backed by ${latest.reportCode} (${latest.labName}). Internal bench record only — not an accredited certificate.`,
    };
  });
}

export function buildMaterialFlowSankeyData(params: {
  productId: string;
  materials: MaterialDeclaration[];
  bomNodes: BomNode[];
}): MaterialFlowSankeyData {
  const { productId, materials, bomNodes } = params;
  const prodMaterials = materials.filter((m) => m.productId === productId);
  const prodBom = bomNodes.filter((b) => b.productId === productId);

  let totalMassGrams = 0;
  let recycledMassGrams = 0;
  let recoverableMassGrams = 0;
  let disposalMassGrams = 0;
  let restrictedFlagCount = 0;

  const bomById = new Map(prodBom.map((b) => [b.id, b]));
  const nodes: MaterialFlowSankeyNode[] = [];
  const links: MaterialFlowSankeyLink[] = [];

  const subassemblyTotals = new Map<string, { label: string; grams: number; tone: 'nominal' | 'warning' }>();

  for (const mat of prodMaterials) {
    totalMassGrams += mat.massGrams;
    const recMass = Math.round((mat.massGrams * mat.recycledPct) / 100);
    recycledMassGrams += recMass;
    const recoveryGrams = Math.round((mat.massGrams * mat.recyclablePct) / 100);
    const landfillGrams = Math.max(0, mat.massGrams - recoveryGrams);
    recoverableMassGrams += recoveryGrams;
    disposalMassGrams += landfillGrams;

    const hasRestricted = mat.restrictedSubstances.some(
      (s) => s.status === 'restricted_flag' || s.status === 'threshold_monitor'
    );
    if (mat.restrictedSubstances.some((s) => s.status === 'restricted_flag')) {
      restrictedFlagCount += 1;
    }

    const matNodeId = `sk_mat_${mat.id}`;
    nodes.push({
      id: matNodeId,
      label: `${mat.materialCode} (${mat.massGrams}g)`,
      column: 0,
      grams: mat.massGrams,
      tone: mat.reviewStatus === 'flagged' ? 'warning' : 'nominal',
    });

    const bom = mat.bomNodeId ? bomById.get(mat.bomNodeId) : undefined;
    const subKey = bom ? `sk_bom_${bom.id}` : 'sk_bom_unmapped';
    const subLabel = bom ? `${bom.partNumber} ${bom.name.slice(0, 26)}` : 'Unmapped Assembly';
    const existing = subassemblyTotals.get(subKey);
    subassemblyTotals.set(subKey, {
      label: subLabel,
      grams: (existing?.grams ?? 0) + mat.massGrams,
      tone: hasRestricted || existing?.tone === 'warning' ? 'warning' : 'nominal',
    });

    links.push({
      id: `sk_l_m_${mat.id}`,
      sourceId: matNodeId,
      targetId: subKey,
      grams: mat.massGrams,
      label: `${mat.materialCode} -> ${subLabel}`,
    });
  }

  for (const [subKey, info] of subassemblyTotals.entries()) {
    nodes.push({
      id: subKey,
      label: `${info.label} (${info.grams}g)`,
      column: 1,
      grams: info.grams,
      tone: info.tone,
    });
  }

  // Destination recovery/disposal column 2
  const recoveryId = 'sk_out_recoverable';
  const disposalId = 'sk_out_disposal';
  if (totalMassGrams > 0) {
    nodes.push({
      id: recoveryId,
      label: `Material Recovery Stream (${recoverableMassGrams}g)`,
      column: 2,
      grams: recoverableMassGrams,
      tone: 'nominal',
    });
    nodes.push({
      id: disposalId,
      label: `Residual / Non-Recyclable (${disposalMassGrams}g)`,
      column: 2,
      grams: disposalMassGrams,
      tone: 'warning',
    });

    // Preserve exact outgoing mass conservation from each column-1 node
    for (const [subKey, info] of subassemblyTotals.entries()) {
      const subMats = prodMaterials.filter((m) =>
        m.bomNodeId ? `sk_bom_${m.bomNodeId}` === subKey : subKey === 'sk_bom_unmapped'
      );
      const subRecovery = subMats.reduce(
        (sum, m) => sum + Math.round((m.massGrams * m.recyclablePct) / 100),
        0
      );
      const subDisposal = Math.max(0, info.grams - subRecovery);
      if (subRecovery > 0) {
        links.push({
          id: `sk_l_rec_${subKey}`,
          sourceId: subKey,
          targetId: recoveryId,
          grams: subRecovery,
          label: `${subRecovery}g recoverable`,
        });
      }
      if (subDisposal > 0) {
        links.push({
          id: `sk_l_disp_${subKey}`,
          sourceId: subKey,
          targetId: disposalId,
          grams: subDisposal,
          label: `${subDisposal}g residual`,
        });
      }
    }
  }

  const mappedBomIds = new Set(prodMaterials.map((m) => m.bomNodeId).filter(Boolean));
  const hardwareBomCount = prodBom.filter((b) => b.nodeType !== 'firmware').length;
  const unattributedBomCount = prodBom.filter(
    (b) => b.nodeType !== 'firmware' && !mappedBomIds.has(b.id)
  ).length;

  return {
    productId,
    totalMassGrams,
    recycledMassGrams,
    recycledSharePct: totalMassGrams > 0 ? Math.round((recycledMassGrams / totalMassGrams) * 100) : 0,
    nodes,
    links,
    unattributedBomCount: hardwareBomCount > 0 ? unattributedBomCount : 0,
    restrictedFlagCount,
    nonCertificationNotice:
      'Mass balance derived strictly from entered Material Declarations. Unverified declarations do not imply legal RoHS/REACH compliance.',
  };
}

export function buildQualityDefectPareto(params: {
  qualityCases: QualityCaseRecord[];
  labReports: TestLabReport[];
  productId?: string;
}): QualityParetoBin[] {
  const counts = new Map<string, number>();
  const scopedCases = params.productId
    ? params.qualityCases.filter((q) => q.productId === params.productId)
    : params.qualityCases;
  const scopedReports = params.productId
    ? params.labReports.filter((r) => r.productId === params.productId)
    : params.labReports;

  for (const qc of scopedCases) {
    const label = qc.inspectionType.replace(/_/g, ' ');
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  for (const rep of scopedReports) {
    if (!rep.passed) {
      counts.set('lab verification failure', (counts.get('lab verification failure') ?? 0) + 1);
    }
  }

  const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) return [];

  let running = 0;
  return entries.map(([category, count]) => {
    running += count;
    const sharePct = Math.round((count / total) * 100);
    const cumulativePct = Math.round((running / total) * 100);
    return {
      category,
      count,
      sharePct,
      cumulativePct,
    };
  });
}

export function evaluateSparePartsCompatibility(
  spareParts: ServiceSparePartRecord[],
  productId?: string
): {
  oemApproved: ServiceSparePartRecord[];
  unverifiedCandidates: ServiceSparePartRecord[];
} {
  const scoped = productId ? spareParts.filter((s) => s.productId === productId) : spareParts;
  return {
    oemApproved: scoped.filter((s) => s.compatibilityTier === 'oem_approved'),
    unverifiedCandidates: scoped.filter((s) => s.compatibilityTier === 'unverified_candidate'),
  };
}

export function computeLifecycleTcoComparison(params: {
  product: Product;
  spareParts: ServiceSparePartRecord[];
  unitPurchasePriceUsd: number;
  annualMaintenanceUsd: number;
  repairServiceLaborUsd: number;
  productMassKg: number;
  horizonYears: number;
}): TcoScenarioComparison {
  const {
    product,
    spareParts,
    unitPurchasePriceUsd,
    annualMaintenanceUsd,
    repairServiceLaborUsd,
    productMassKg,
    horizonYears,
  } = params;

  const oemSpares = spareParts.filter(
    (s) => s.productId === product.id && s.compatibilityTier === 'oem_approved'
  );
  const oemPartsCost = oemSpares.reduce((sum, s) => sum + s.estimatedUnitCostUsd, 0) || 35;

  const safeHorizon = Math.max(1, Math.min(15, horizonYears));
  const repairTotal = Math.round(
    unitPurchasePriceUsd * 0.15 + oemPartsCost + repairServiceLaborUsd + annualMaintenanceUsd * safeHorizon
  );
  const refurbTotal = Math.round(
    unitPurchasePriceUsd * 0.42 + oemPartsCost * 1.4 + annualMaintenanceUsd * safeHorizon * 0.85
  );
  const replaceTotal = Math.round(
    unitPurchasePriceUsd + annualMaintenanceUsd * safeHorizon * 0.9
  );

  // Conservative illustrative embodied carbon factor (~7.5 kg CO2e per kg consumer appliance assembly)
  const embodiedReplaceCo2 = Number((productMassKg * 7.5).toFixed(1));
  const repairCo2 = Number((productMassKg * 1.4).toFixed(1));
  const refurbCo2 = Number((productMassKg * 3.1).toFixed(1));

  const rows: TcoScenarioRow[] = [
    {
      scenarioId: 'repair_extend',
      label: 'Repair & Extend Service Life (OEM Spares)',
      statusTier: 'SIMULATED',
      horizonYears: safeHorizon,
      projectedTotalCostUsd: repairTotal,
      annualizedCostUsd: Number((repairTotal / safeHorizon).toFixed(2)),
      estimatedCo2eKg: repairCo2,
      wasteAvoidedKg: Number((productMassKg * 0.88).toFixed(2)),
      assumptions: [
        `Uses OEM-approved spares total ($${oemPartsCost}) + service labor ($${repairServiceLaborUsd}).`,
        'Assumes existing chassis & PCB assembly remain service-worthy after part swap.',
      ],
    },
    {
      scenarioId: 'refurbish_oem',
      label: 'Factory Refurbish & Recertify',
      statusTier: 'SIMULATED',
      horizonYears: safeHorizon,
      projectedTotalCostUsd: refurbTotal,
      annualizedCostUsd: Number((refurbTotal / safeHorizon).toFixed(2)),
      estimatedCo2eKg: refurbCo2,
      wasteAvoidedKg: Number((productMassKg * 0.72).toFixed(2)),
      assumptions: [
        'Includes 42% unit cost depot overhaul plus wear-item refresh.',
        'Estimated 58% embodied carbon reduction vs new manufacturing.',
      ],
    },
    {
      scenarioId: 'replace_new',
      label: 'Full Unit Replacement (Baseline)',
      statusTier: 'SIMULATED',
      horizonYears: safeHorizon,
      projectedTotalCostUsd: replaceTotal,
      annualizedCostUsd: Number((replaceTotal / safeHorizon).toFixed(2)),
      estimatedCo2eKg: embodiedReplaceCo2,
      wasteAvoidedKg: 0,
      assumptions: [
        `Full new unit purchase ($${unitPurchasePriceUsd}) over ${safeHorizon}-year horizon.`,
        'Assumes end-of-life e-waste recycling loss on displaced chassis.',
      ],
    },
  ];

  const lowestCost = rows.reduce((best, cur) =>
    cur.projectedTotalCostUsd < best.projectedTotalCostUsd ? cur : best
  );

  return {
    productId: product.id,
    productName: product.name,
    statusTier: 'SIMULATED',
    rows,
    recommendedNote: `Simulated ${safeHorizon}-year comparison indicates "${lowestCost.label}" yields lowest projected TCO ($${lowestCost.projectedTotalCostUsd}). Scenario figures are modeled estimates, not binding commercial quotes.`,
  };
}

export function buildEvidenceAssuranceCases(params: {
  product: Product;
  cyberPassports: CyberPassport[];
  labReports: TestLabReport[];
  materials: MaterialDeclaration[];
  requirements: ProductRequirement[];
}): EvidenceAssuranceCase[] {
  const { product, cyberPassports, labReports, materials, requirements } = params;
  const prodCyber = cyberPassports.find((c) => c.productId === product.id);
  const prodLabs = labReports.filter((r) => r.productId === product.id);
  const prodMats = materials.filter((m) => m.productId === product.id);
  const prodReqs = requirements.filter((r) => r.productId === product.id);

  const cases: EvidenceAssuranceCase[] = [];

  if (prodCyber) {
    const digest = computeDeterministicHexDigest(
      `${prodCyber.id}:${prodCyber.firmwareVersion}:${prodCyber.components.map((c) => c.name + c.version).join(',')}`
    );
    cases.push({
      id: `ac_cyber_${prodCyber.id}`,
      claimTitle: `Product ${product.name} Firmware ${prodCyber.firmwareVersion} Maintains Traceable SBOM`,
      argumentSummary: `${prodCyber.components.length} software components documented under ${prodCyber.sbomFormat}; firmware review status is ${prodCyber.reviewStatus}.`,
      evidenceRefs: [`cyber:${prodCyber.id}`, ...prodCyber.components.map((c) => `sbom:${c.name}@${c.version}`)],
      trustSplit: {
        fileIntegrity: { label: 'Manifest Hash', state: 'sha_digest_computed', digest },
        issuerAuthenticity: {
          label: 'Source Attestation',
          state: prodCyber.reviewStatus === 'verified' ? 'authority_verified' : 'seed_or_user_recorded',
          detail: prodCyber.provenance,
        },
        claimAccuracy: {
          label: 'Corroboration',
          state: prodLabs.some((l) => l.passed) ? 'corroborated' : 'single_source',
          detail: prodLabs.length > 0 ? `Linked with ${prodLabs.length} lab report(s)` : 'Self-declared SBOM manifest only',
        },
        regulatoryValidity: {
          label: 'Regulatory Standing',
          state: 'not_legally_certified',
          detail: 'Engineering readiness artifact; legal EU-CRA conformity requires formal conformity declaration.',
        },
      },
      recordedAt: prodCyber.updatedAt,
    });
  }

  for (const rep of prodLabs) {
    const digest = computeDeterministicHexDigest(`${rep.id}:${rep.reportCode}:${rep.measuredOutcome}`);
    const cal = auditCalibrationValidity(rep);
    cases.push({
      id: `ac_lab_${rep.id}`,
      claimTitle: `${rep.procedureName} (${rep.reportCode})`,
      argumentSummary: rep.measuredOutcome,
      evidenceRefs: [
        `lab:${rep.reportCode}`,
        `equip:${rep.equipmentId}`,
        ...(rep.linkedRequirementId ? [`req:${rep.linkedRequirementId}`] : []),
      ],
      trustSplit: {
        fileIntegrity: { label: 'Report Digest', state: 'sha_digest_computed', digest },
        issuerAuthenticity: {
          label: 'Lab Origin',
          state: rep.provenance === 'verified_manufacturer_source' ? 'authority_verified' : 'seed_or_user_recorded',
          detail: `${rep.labName} (${rep.provenance})`,
        },
        claimAccuracy: {
          label: 'Calibration & Pass',
          state: rep.passed && cal.valid ? 'corroborated' : 'unverified',
          detail: cal.reason,
        },
        regulatoryValidity: {
          label: 'Certification Boundary',
          state: 'not_legally_certified',
          detail: rep.nonCertificationNotice,
        },
      },
      recordedAt: rep.recordedAt,
    });
  }

  if (prodMats.length > 0) {
    const flagged = prodMats.some((m) => m.reviewStatus === 'flagged' || m.reviewStatus === 'pending_review');
    const digest = computeDeterministicHexDigest(
      prodMats.map((m) => `${m.materialCode}:${m.massGrams}:${m.reviewStatus}`).join('|')
    );
    cases.push({
      id: `ac_mat_${product.id}`,
      claimTitle: `Material & Restricted Substance Dossier (${prodMats.length} declarations)`,
      argumentSummary: flagged
        ? 'One or more material declarations remain pending human review or contain restricted substance flags.'
        : 'All recorded material declarations have completed human review.',
      evidenceRefs: prodMats.map((m) => `mat:${m.materialCode}@${m.supplierLotCode}`),
      trustSplit: {
        fileIntegrity: { label: 'Material Snapshot', state: 'sha_digest_computed', digest },
        issuerAuthenticity: {
          label: 'Supplier Lot Provenance',
          state: 'seed_or_user_recorded',
          detail: `${prodMats.length} supplier material declarations recorded`,
        },
        claimAccuracy: {
          label: 'Review Coverage',
          state: flagged ? 'single_source' : 'corroborated',
          detail: `${prodReqs.length} linked engineering requirements`,
        },
        regulatoryValidity: {
          label: 'RoHS / REACH Legal Status',
          state: 'not_legally_certified',
          detail: 'Human screening aid only; never substitutes accredited XRF / ICP-MS chemical lab certification.',
        },
      },
      recordedAt: prodMats[0].updatedAt,
    });
  }

  return cases;
}

export function buildBitemporalFactTimeline(params: {
  product: Product;
  materials: MaterialDeclaration[];
  batches: ManufacturingBatchRecord[];
  labReports: TestLabReport[];
  qualityCases: QualityCaseRecord[];
  lifecycleEvents: ProductLifecycleEvent[];
}): BitemporalFactRow[] {
  const { product, materials, batches, labReports, qualityCases, lifecycleEvents } = params;
  const rows: BitemporalFactRow[] = [
    {
      id: `bt_prod_${product.id}`,
      entityType: 'Product',
      entityLabel: `${product.name} (${product.modelNumber || product.id})`,
      factSummary: `Product registered with purchase date ${product.purchaseDate || 'N/A'} and batch ${product.batchNumber || 'N/A'}.`,
      validFrom: product.purchaseDate || product.createdAt.slice(0, 10),
      recordedAt: product.createdAt,
      provenance: 'user_submitted_information',
    },
  ];

  for (const m of materials.filter((x) => x.productId === product.id)) {
    rows.push({
      id: `bt_mat_${m.id}`,
      entityType: 'MaterialDeclaration',
      entityLabel: `${m.materialCode} (${m.supplierLotCode})`,
      factSummary: `${m.materialName} — ${m.massGrams}g, reviewStatus=${m.reviewStatus}.`,
      validFrom: m.validFrom,
      recordedAt: m.recordedAt,
      provenance: m.provenance,
    });
  }

  for (const b of batches.filter((x) => x.productId === product.id)) {
    rows.push({
      id: `bt_mfg_${b.id}`,
      entityType: 'ManufacturingBatch',
      entityLabel: `${b.batchCode} (${b.productionLine})`,
      factSummary: `Produced serial range ${b.serialRange}; inspection=${b.inspectionStatus}.`,
      validFrom: b.validFrom,
      recordedAt: b.recordedAt,
      provenance: 'verified_manufacturer_source',
    });
  }

  for (const l of labReports.filter((x) => x.productId === product.id)) {
    rows.push({
      id: `bt_lab_${l.id}`,
      entityType: 'TestLabReport',
      entityLabel: l.reportCode,
      factSummary: `${l.procedureName} -> ${l.passed ? 'PASS' : 'FAIL'} (Cal exp ${l.calibrationExpiresAt}).`,
      validFrom: l.recordedAt.slice(0, 10),
      recordedAt: l.recordedAt,
      provenance: l.provenance,
    });
  }

  for (const q of qualityCases.filter((x) => x.productId === product.id)) {
    rows.push({
      id: `bt_qc_${q.id}`,
      entityType: 'QualityCase',
      entityLabel: q.caseNumber,
      factSummary: `${q.title} [${q.status}]`,
      validFrom: q.createdAt.slice(0, 10),
      recordedAt: q.updatedAt,
      provenance: 'user_submitted_information',
    });
  }

  for (const ev of lifecycleEvents.filter((x) => x.productId === product.id)) {
    rows.push({
      id: `bt_ev_${ev.id}`,
      entityType: 'Product',
      entityLabel: `${ev.stage}: ${ev.title}`,
      factSummary: ev.description,
      validFrom: ev.eventDate,
      recordedAt: ev.createdAt,
      provenance: ev.provenance,
    });
  }

  return rows.sort((a, b) => b.validFrom.localeCompare(a.validFrom));
}

export function getCanonicalSchemaRegistry(counts: {
  products: number;
  bomNodes: number;
  materials: number;
  labReports: number;
  cyberPassports: number;
}): CanonicalSchemaSpec[] {
  return [
    {
      schemaId: 'tracenest.dpp.product.v4',
      version: '4.0.0',
      domain: 'Digital Product Passport & Identity',
      primaryKey: 'id (GS1 / Internal URI)',
      requiredFields: ['id', 'name', 'brand', 'category', 'modelNumber', 'highestMatchStatus'],
      exportFormat: 'JSON-LD',
      sampleCount: counts.products,
    },
    {
      schemaId: 'tracenest.eng.bom_node.v4',
      version: '4.0.0',
      domain: 'Multi-View Hardware & Firmware BOM',
      primaryKey: 'id (partNumber + revision)',
      requiredFields: ['id', 'productId', 'partNumber', 'revision', 'nodeType', 'lifecycleState'],
      exportFormat: 'JSON-Schema-2020-12',
      sampleCount: counts.bomNodes,
    },
    {
      schemaId: 'tracenest.mat.declaration.v4',
      version: '4.0.0',
      domain: 'Material & Restricted Substance Dossier',
      primaryKey: 'id (materialCode + supplierLotCode)',
      requiredFields: ['id', 'productId', 'materialCode', 'massGrams', 'reviewStatus', 'validFrom'],
      exportFormat: 'JSON-LD',
      sampleCount: counts.materials,
    },
    {
      schemaId: 'tracenest.qa.test_lab_report.v4',
      version: '4.0.0',
      domain: 'Verification & Calibration Traceability',
      primaryKey: 'reportCode',
      requiredFields: ['reportCode', 'procedureName', 'equipmentId', 'calibrationExpiresAt', 'passed'],
      exportFormat: 'JSON-Schema-2020-12',
      sampleCount: counts.labReports,
    },
    {
      schemaId: 'tracenest.cyber.cyclonedx.v1_5',
      version: '1.5.0',
      domain: 'Cyber Passport & SBOM Inventory',
      primaryKey: 'id (firmwareVersion)',
      requiredFields: ['productId', 'firmwareVersion', 'sbomFormat', 'components'],
      exportFormat: 'CycloneDX-1.5',
      sampleCount: counts.cyberPassports,
    },
  ];
}

export function serializeProductJsonLd(params: {
  product: Product;
  bomNodes: BomNode[];
  materials: MaterialDeclaration[];
  cyberPassport?: CyberPassport;
}): string {
  const { product, bomNodes, materials, cyberPassport } = params;
  const prodBom = bomNodes.filter((b) => b.productId === product.id);
  const prodMats = materials.filter((m) => m.productId === product.id);
  const payload = {
    '@context': {
      '@vocab': 'https://schema.org/',
      tracenest: 'https://tracenest.example/ns/v4/',
    },
    '@type': 'IndividualProduct',
    '@id': `urn:tracenest:product:${product.id}`,
    name: product.name,
    brand: { '@type': 'Brand', name: product.brand },
    model: product.modelNumber || null,
    serialNumber: product.serialNumber || null,
    gtin13: product.barcode || null,
    'tracenest:batchNumber': product.batchNumber || null,
    'tracenest:safetyMatchStatus': product.highestMatchStatus,
    'tracenest:bomComponentCount': prodBom.length,
    'tracenest:materialMassGrams': prodMats.reduce((s, m) => s + m.massGrams, 0),
    'tracenest:firmwareVersion': cyberPassport?.firmwareVersion || null,
    'tracenest:disclaimer': 'Self-contained exported Digital Product Passport snapshot; not a government certificate.',
  };
  return JSON.stringify(payload, null, 2);
}

export function planNexusGraphQuery(params: {
  query: string;
  productId?: string;
  products: Product[];
  bomNodes: BomNode[];
  requirements: ProductRequirement[];
  ecos: EngineeringChangeOrder[];
  qualityCases: QualityCaseRecord[];
  materials: MaterialDeclaration[];
  labReports: TestLabReport[];
  batches: ManufacturingBatchRecord[];
  notices: RecallNotice[];
  matches: ProductMatch[];
}): NexusGraphRetrievalResult {
  const {
    query,
    productId,
    products,
    bomNodes,
    requirements,
    ecos,
    qualityCases,
    materials,
    labReports,
    batches,
    notices,
    matches,
  } = params;

  const targetProduct = productId
    ? products.find((p) => p.id === productId)
    : products[0];

  const qLower = query.toLowerCase();
  const tokens = qLower
    .split(/[^a-z0-9_-]+/)
    .filter((t) => t.length >= 2);

  const matchedNodes: Array<{ id: string; kind: string; label: string; detail: string }> = [];
  const traversedEdges: Array<{ from: string; relation: string; to: string }> = [];
  const citations: string[] = [];

  const matchesText = (text: string) => {
    if (tokens.length === 0) return true;
    const hay = text.toLowerCase();
    return tokens.some((t) => hay.includes(t));
  };

  if (targetProduct) {
    matchedNodes.push({
      id: targetProduct.id,
      kind: 'Product',
      label: targetProduct.name,
      detail: `Model ${targetProduct.modelNumber || 'N/A'} · Batch ${targetProduct.batchNumber || 'N/A'} · Safety ${targetProduct.highestMatchStatus}`,
    });
    citations.push(`product:${targetProduct.id}`);
  }

  const scopedBom = bomNodes.filter((b) => !targetProduct || b.productId === targetProduct.id);
  for (const bom of scopedBom) {
    if (
      matchesText(`${bom.name} ${bom.partNumber} ${bom.supplierName || ''} ${bom.lifecycleState}`) ||
      bom.lifecycleState !== 'active'
    ) {
      matchedNodes.push({
        id: bom.id,
        kind: 'BomNode',
        label: `${bom.partNumber}: ${bom.name}`,
        detail: `State=${bom.lifecycleState}, Supplier=${bom.supplierName || 'Unattributed'}`,
      });
      citations.push(`bom:${bom.partNumber}`);
      if (targetProduct) {
        traversedEdges.push({ from: targetProduct.id, relation: 'contains_bom', to: bom.id });
      }
    }
  }

  const scopedReqs = requirements.filter((r) => !targetProduct || r.productId === targetProduct.id);
  for (const req of scopedReqs) {
    if (matchesText(`${req.reqCode} ${req.title} ${req.description} ${req.status}`) || req.status === 'approved') {
      matchedNodes.push({
        id: req.id,
        kind: 'Requirement',
        label: `${req.reqCode}: ${req.title}`,
        detail: `Approval=${req.status}, Priority=${req.priority}`,
      });
      citations.push(`req:${req.reqCode}`);
      for (const bId of req.linkedBomIds) {
        traversedEdges.push({ from: req.id, relation: 'governs_bom', to: bId });
      }
    }
  }

  const scopedLabs = labReports.filter((l) => !targetProduct || l.productId === targetProduct.id);
  for (const lab of scopedLabs) {
    const cal = auditCalibrationValidity(lab);
    matchedNodes.push({
      id: lab.id,
      kind: 'TestLabReport',
      label: `${lab.reportCode}: ${lab.procedureName}`,
      detail: `Passed=${lab.passed}, CalibrationValid=${cal.valid} (${lab.calibrationExpiresAt})`,
    });
    citations.push(`lab:${lab.reportCode}`);
    if (lab.linkedRequirementId) {
      traversedEdges.push({ from: lab.id, relation: 'verifies_req', to: lab.linkedRequirementId });
    }
  }

  const scopedMats = materials.filter((m) => !targetProduct || m.productId === targetProduct.id);
  for (const mat of scopedMats) {
    if (
      matchesText(`${mat.materialCode} ${mat.materialName} ${mat.supplierName} ${mat.reviewStatus}`) ||
      mat.reviewStatus !== 'human_reviewed'
    ) {
      matchedNodes.push({
        id: mat.id,
        kind: 'MaterialDeclaration',
        label: `${mat.materialCode}: ${mat.materialName}`,
        detail: `${mat.massGrams}g · review=${mat.reviewStatus}`,
      });
      citations.push(`mat:${mat.materialCode}`);
      if (mat.bomNodeId) {
        traversedEdges.push({ from: mat.id, relation: 'material_of', to: mat.bomNodeId });
      }
    }
  }

  const scopedCases = qualityCases.filter((q) => !targetProduct || q.productId === targetProduct.id);
  for (const qc of scopedCases) {
    matchedNodes.push({
      id: qc.id,
      kind: 'QualityCase',
      label: `${qc.caseNumber}: ${qc.title}`,
      detail: `Severity=${qc.severity}, Status=${qc.status}`,
    });
    citations.push(`quality:${qc.caseNumber}`);
  }

  const scopedEcos = ecos.filter((e) => !targetProduct || e.productId === targetProduct.id);
  for (const eco of scopedEcos) {
    matchedNodes.push({
      id: eco.id,
      kind: 'ECO',
      label: `${eco.ecoNumber}: ${eco.title}`,
      detail: `Severity=${eco.severity}, Status=${eco.status}`,
    });
    citations.push(`eco:${eco.ecoNumber}`);
  }

  const scopedBatches = batches.filter((b) => !targetProduct || b.productId === targetProduct.id);
  for (const batch of scopedBatches) {
    matchedNodes.push({
      id: batch.id,
      kind: 'ManufacturingBatch',
      label: `${batch.batchCode} (${batch.facilityName})`,
      detail: `Status=${batch.inspectionStatus}, Serials=${batch.serialRange}`,
    });
    citations.push(`batch:${batch.batchCode}`);
  }

  const activeMatches = matches.filter(
    (m) => (!targetProduct || m.productId === targetProduct.id) && m.matchStatus !== 'no_match'
  );
  for (const m of activeMatches) {
    const notice = notices.find((n) => n.id === m.noticeId);
    matchedNodes.push({
      id: m.id,
      kind: 'RecallMatch',
      label: `${m.matchStatus}: ${notice?.noticeCode || m.noticeId}`,
      detail: m.evidence,
    });
    citations.push(`notice:${notice?.noticeCode || m.noticeId}`);
  }

  const uniqueCitations = Array.from(new Set(citations));
  const deterministicBrief = [
    `Graph-RAG traversal across ${matchedNodes.length} linked nodes and ${traversedEdges.length} edges${targetProduct ? ` for ${targetProduct.name}` : ''}.`,
    `Grounded citations: ${uniqueCitations.slice(0, 8).join(', ') || 'None'}.`,
    'Any consequential edits require explicit human sign-off in the Decision Approval Center.',
  ].join(' ');

  return {
    query,
    matchedNodes: matchedNodes.slice(0, 16),
    traversedEdges: traversedEdges.slice(0, 16),
    citations: uniqueCitations,
    deterministicBrief,
  };
}
