import { validateGtinBarcode } from './horizon';
import { estimateProductCarbonFootprint } from './omniverse';
import type {
  BomNode,
  CarbonLcaResult,
  CyberPassport,
  EngineeringChangeOrder,
  MatchStatus,
  MaterialDeclaration,
  Product,
  ProductLifecycleEvent,
  ProductMatch,
  ProductRequirement,
  RecallActionRecord,
  RecallNotice,
  ServiceSparePartRecord,
  TestLabReport,
  TrustScanQueryInput,
} from '../types/tracenest';

export interface PassportFieldCheck {
  key: string;
  label: string;
  group: 'mandatory' | 'recommended' | 'evidence';
  populated: boolean;
  valueSummary: string;
}

export interface ProductPassportCompletenessReport {
  productId: string;
  completedMandatoryFields: number;
  totalMandatoryFields: number;
  completedRecommendedFields: number;
  totalRecommendedFields: number;
  evidenceLinkCount: number;
  totalEvidenceDimensions: number;
  evidenceCoveragePct: number;
  overallCompletenessPct: number;
  freshnessStatus: 'fresh' | 'aging' | 'stale';
  daysSinceUpdate: number;
  missingMandatory: string[];
  missingRecommended: string[];
  fieldChecks: PassportFieldCheck[];
  nonComplianceDisclaimer: string;
}

export function computeProductPassportCompleteness(params: {
  product: Product;
  bomNodes?: BomNode[];
  requirements?: ProductRequirement[];
  materials?: MaterialDeclaration[];
  testLabReports?: TestLabReport[];
  cyberPassport?: CyberPassport;
  events?: ProductLifecycleEvent[];
  nowMs?: number;
}): ProductPassportCompletenessReport {
  const {
    product,
    bomNodes = [],
    requirements = [],
    materials = [],
    testLabReports = [],
    cyberPassport,
    events = [],
    nowMs = Date.now(),
  } = params;

  const mandatoryChecks: PassportFieldCheck[] = [
    {
      key: 'name',
      label: 'Product Name',
      group: 'mandatory',
      populated: Boolean(product.name?.trim()),
      valueSummary: product.name?.trim() || 'Not recorded',
    },
    {
      key: 'brand',
      label: 'Brand',
      group: 'mandatory',
      populated: Boolean(product.brand?.trim()),
      valueSummary: product.brand?.trim() || 'Not recorded',
    },
    {
      key: 'manufacturer',
      label: 'OEM Manufacturer',
      group: 'mandatory',
      populated: Boolean(product.manufacturer?.trim()),
      valueSummary: product.manufacturer?.trim() || 'Not recorded',
    },
    {
      key: 'category',
      label: 'Category',
      group: 'mandatory',
      populated: Boolean(product.category?.trim()),
      valueSummary: product.category?.trim() || 'Not recorded',
    },
    {
      key: 'modelNumber',
      label: 'Model Number',
      group: 'mandatory',
      populated: Boolean(product.modelNumber?.trim()),
      valueSummary: product.modelNumber?.trim() || 'Not recorded',
    },
    {
      key: 'batchOrLot',
      label: 'Batch / Lot Identifier',
      group: 'mandatory',
      populated: Boolean(product.batchNumber?.trim() || product.lotNumber?.trim()),
      valueSummary:
        product.batchNumber?.trim() || product.lotNumber?.trim() || 'Not recorded',
    },
    {
      key: 'barcode',
      label: 'GTIN / Barcode',
      group: 'mandatory',
      populated: Boolean(product.barcode?.trim()),
      valueSummary: product.barcode?.trim() || 'Not recorded',
    },
  ];

  const recommendedChecks: PassportFieldCheck[] = [
    {
      key: 'serialNumber',
      label: 'Serial Number (Private)',
      group: 'recommended',
      populated: Boolean(product.serialNumber?.trim()),
      valueSummary: product.serialNumber?.trim() ? 'Recorded (private)' : 'Not recorded',
    },
    {
      key: 'warrantyExpiryDate',
      label: 'Warranty Expiry Date',
      group: 'recommended',
      populated: Boolean(product.warrantyExpiryDate?.trim()),
      valueSummary: product.warrantyExpiryDate?.trim() || 'Not recorded',
    },
    {
      key: 'purchaseDate',
      label: 'Purchase / Commissioning Date',
      group: 'recommended',
      populated: Boolean(product.purchaseDate?.trim()),
      valueSummary: product.purchaseDate?.trim() || 'Not recorded',
    },
    {
      key: 'passportShareId',
      label: 'Public QR Passport Link',
      group: 'recommended',
      populated: Boolean(product.passportShareId?.trim()),
      valueSummary: product.passportShareId?.trim() ? 'Published' : 'Private only',
    },
  ];

  const evidenceChecks: PassportFieldCheck[] = [
    {
      key: 'bom',
      label: 'BOM Structure Linked',
      group: 'evidence',
      populated: bomNodes.length > 0,
      valueSummary: `${bomNodes.length} BOM node(s)`,
    },
    {
      key: 'requirements',
      label: 'Technical / Regulatory Requirements',
      group: 'evidence',
      populated: requirements.length > 0,
      valueSummary: `${requirements.length} requirement(s)`,
    },
    {
      key: 'materialsOrLab',
      label: 'Materials or Lab Test Evidence',
      group: 'evidence',
      populated: materials.length > 0 || testLabReports.length > 0,
      valueSummary: `${materials.length} material(s) · ${testLabReports.length} lab report(s)`,
    },
    {
      key: 'cyberOrLifecycle',
      label: 'Cyber Passport or Lifecycle Trail',
      group: 'evidence',
      populated: Boolean(cyberPassport) || events.length > 0,
      valueSummary: `${cyberPassport ? '1 Cyber' : '0 Cyber'} · ${events.length} event(s)`,
    },
  ];

  const completedMandatoryFields = mandatoryChecks.filter((c) => c.populated).length;
  const completedRecommendedFields = recommendedChecks.filter((c) => c.populated).length;
  const evidenceLinkCount = evidenceChecks.filter((c) => c.populated).length;

  const totalMandatoryFields = mandatoryChecks.length;
  const totalRecommendedFields = recommendedChecks.length;
  const totalEvidenceDimensions = evidenceChecks.length;

  const allChecks = [...mandatoryChecks, ...recommendedChecks, ...evidenceChecks];
  const totalPopulated = allChecks.filter((c) => c.populated).length;
  const overallCompletenessPct = Math.round((totalPopulated / allChecks.length) * 100);
  const evidenceCoveragePct = Math.round(
    (evidenceLinkCount / totalEvidenceDimensions) * 100,
  );

  const updatedMs = Date.parse(product.updatedAt || product.createdAt);
  const daysSinceUpdate = Number.isNaN(updatedMs)
    ? 0
    : Math.max(0, Math.floor((nowMs - updatedMs) / (24 * 60 * 60 * 1000)));
  const freshnessStatus: 'fresh' | 'aging' | 'stale' =
    daysSinceUpdate <= 45 ? 'fresh' : daysSinceUpdate <= 180 ? 'aging' : 'stale';

  return {
    productId: product.id,
    completedMandatoryFields,
    totalMandatoryFields,
    completedRecommendedFields,
    totalRecommendedFields,
    evidenceLinkCount,
    totalEvidenceDimensions,
    evidenceCoveragePct,
    overallCompletenessPct,
    freshnessStatus,
    daysSinceUpdate,
    missingMandatory: mandatoryChecks.filter((c) => !c.populated).map((c) => c.label),
    missingRecommended: recommendedChecks.filter((c) => !c.populated).map((c) => c.label),
    fieldChecks: allChecks,
    nonComplianceDisclaimer:
      'Passport completeness measures recorded catalog fields and linked evidence in TRACENEST only; it does not certify legal compliance, product safety, or regulatory approval.',
  };
}

export interface ManufacturerIntelligenceProfile {
  manufacturerName: string;
  brandName: string;
  attributionRecorded: boolean;
  recordedOriginCountries: string[];
  recordedLotCodes: string[];
  linkedSupplierNames: string[];
  matchingPublishedNotices: RecallNotice[];
  cyberAdvisoriesCount: number;
  provenanceGaps: string[];
}

export function buildManufacturerIntelligenceProfile(params: {
  product: Product;
  notices?: RecallNotice[];
  materials?: MaterialDeclaration[];
  bomNodes?: BomNode[];
  cyberPassport?: CyberPassport;
}): ManufacturerIntelligenceProfile {
  const {
    product,
    notices = [],
    materials = [],
    bomNodes = [],
    cyberPassport,
  } = params;

  const rawMfg = (product.manufacturer || '').trim();
  const brandName = (product.brand || '').trim();
  const attributionRecorded = Boolean(rawMfg);
  const manufacturerName = rawMfg || `${brandName || 'Brand'} (OEM manufacturer unrecorded)`;

  const originSet = new Set<string>();
  const lotSet = new Set<string>();
  const supplierSet = new Set<string>();

  for (const mat of materials) {
    if (mat.originCountry?.trim()) originSet.add(mat.originCountry.trim());
    if (mat.supplierLotCode?.trim()) lotSet.add(mat.supplierLotCode.trim());
    if (mat.supplierName?.trim()) supplierSet.add(mat.supplierName.trim());
  }
  for (const node of bomNodes) {
    if (node.supplierName?.trim() && node.supplierName.trim() !== 'Unspecified') {
      supplierSet.add(node.supplierName.trim());
    }
  }
  if (product.batchNumber?.trim()) lotSet.add(product.batchNumber.trim());
  if (product.lotNumber?.trim()) lotSet.add(product.lotNumber.trim());

  const mfgNeedle = rawMfg.toLowerCase();
  const brandNeedle = brandName.toLowerCase();

  const matchingPublishedNotices = notices.filter((n) => {
    if (n.status !== 'published') return false;
    const noticeBrand = (n.brand || '').toLowerCase();
    const noticeMfg = (n.manufacturer || '').toLowerCase();
    if (mfgNeedle && (noticeMfg.includes(mfgNeedle) || mfgNeedle.includes(noticeMfg))) {
      return Boolean(noticeMfg);
    }
    return Boolean(brandNeedle && noticeBrand && noticeBrand === brandNeedle);
  });

  const provenanceGaps: string[] = [];
  if (!attributionRecorded) {
    provenanceGaps.push(
      'OEM legal manufacturer name is not recorded on the product passport; only brand label is populated.',
    );
  }
  if (originSet.size === 0) {
    provenanceGaps.push(
      'No country-of-origin records found in linked material declarations.',
    );
  }
  if (supplierSet.size === 0 && bomNodes.length === 0) {
    provenanceGaps.push(
      'No Tier-1 supplier or BOM provenance entries linked to trace upstream manufacturing nodes.',
    );
  }

  return {
    manufacturerName,
    brandName: brandName || 'Unrecorded',
    attributionRecorded,
    recordedOriginCountries: Array.from(originSet),
    recordedLotCodes: Array.from(lotSet),
    linkedSupplierNames: Array.from(supplierSet),
    matchingPublishedNotices,
    cyberAdvisoriesCount: cyberPassport?.advisories.length ?? 0,
    provenanceGaps,
  };
}

export interface ProductSustainabilitySummary {
  productId: string;
  recordedMaterialCount: number;
  totalRecordedMassGrams: number;
  weightedRecycledPct: number | null;
  weightedRecyclablePct: number | null;
  restrictedSubstanceFlags: number;
  thresholdMonitorFlags: number;
  oemRepairSpareCount: number;
  candidateSpareCount: number;
  eolBomBlockerCount: number;
  repairAndMaintenanceEventsCount: number;
  evidenceState: 'recorded' | 'partial' | 'unrecorded';
  parametricLcaEstimate: CarbonLcaResult;
  honestDisclosure: string;
}

export function buildProductSustainabilitySummary(params: {
  product: Product;
  materials?: MaterialDeclaration[];
  bomNodes?: BomNode[];
  spareParts?: ServiceSparePartRecord[];
  events?: ProductLifecycleEvent[];
}): ProductSustainabilitySummary {
  const {
    product,
    materials = [],
    bomNodes = [],
    spareParts = [],
    events = [],
  } = params;

  let totalMass = 0;
  let recycledMassWeighted = 0;
  let recyclableMassWeighted = 0;
  let restrictedSubstanceFlags = 0;
  let thresholdMonitorFlags = 0;

  for (const mat of materials) {
    const m = Math.max(0, Number(mat.massGrams) || 0);
    totalMass += m;
    recycledMassWeighted += m * Math.max(0, Math.min(100, mat.recycledPct || 0));
    recyclableMassWeighted += m * Math.max(0, Math.min(100, mat.recyclablePct || 0));
    for (const sub of mat.restrictedSubstances) {
      if (sub.status === 'restricted_flag') restrictedSubstanceFlags += 1;
      else if (sub.status === 'threshold_monitor') thresholdMonitorFlags += 1;
    }
  }

  const weightedRecycledPct =
    totalMass > 0 ? Math.round((recycledMassWeighted / totalMass) * 10) / 10 : null;
  const weightedRecyclablePct =
    totalMass > 0 ? Math.round((recyclableMassWeighted / totalMass) * 10) / 10 : null;

  const oemRepairSpareCount = spareParts.filter(
    (s) => s.compatibilityTier === 'oem_approved',
  ).length;
  const candidateSpareCount = spareParts.filter(
    (s) => s.compatibilityTier !== 'oem_approved',
  ).length;
  const eolBomBlockerCount = bomNodes.filter(
    (b) => b.lifecycleState === 'eol' || b.lifecycleState === 'single_source_risk',
  ).length;
  const repairAndMaintenanceEventsCount = events.filter(
    (e) => e.stage === 'MAINTENANCE' || e.stage === 'REPAIR',
  ).length;

  const evidenceState: 'recorded' | 'partial' | 'unrecorded' =
    materials.length > 0 && spareParts.length > 0
      ? 'recorded'
      : materials.length > 0 || spareParts.length > 0 || repairAndMaintenanceEventsCount > 0
        ? 'partial'
        : 'unrecorded';

  const massKgForEstimate = totalMass > 0 ? Math.max(0.05, totalMass / 1000) : 0.85;
  const recycledPctForEstimate = weightedRecycledPct ?? 0;
  const repairExtensionYears = oemRepairSpareCount > 0 ? 2 : 0;

  const parametricLcaEstimate = estimateProductCarbonFootprint({
    productMassKg: Number(massKgForEstimate.toFixed(3)),
    recycledContentPct: recycledPctForEstimate,
    manufacturingRegionIntensityKgCo2PerKg: 7.4,
    transportDistanceKm: 4200,
    transportMode: 'ocean',
    activePowerW: product.category === 'Electrical appliances' ? 45 : 8,
    dailyHours: 2.5,
    gridCarbonKgPerKwh: 0.42,
    expectedYears: 5,
    repairabilityExtensionYears: repairExtensionYears,
  });

  return {
    productId: product.id,
    recordedMaterialCount: materials.length,
    totalRecordedMassGrams: Math.round(totalMass * 10) / 10,
    weightedRecycledPct,
    weightedRecyclablePct,
    restrictedSubstanceFlags,
    thresholdMonitorFlags,
    oemRepairSpareCount,
    candidateSpareCount,
    eolBomBlockerCount,
    repairAndMaintenanceEventsCount,
    evidenceState,
    parametricLcaEstimate,
    honestDisclosure:
      'Recorded material mass, recycled ratios, and spare parts reflect entered disclosures only. Carbon LCA figures are explicitly SIMULATED parametric estimates and not certified Scope 3 or ESG audits.',
  };
}

export interface UnifiedDigitalThreadStage {
  id: string;
  label: string;
  countLabel: string;
  status: 'linked' | 'warning' | 'missing';
  summary: string;
  targetRoute: string;
}

export interface ClaimToEvidenceGap {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  targetRoute: string;
}

export interface UnifiedProductDigitalThread {
  productId: string;
  stages: UnifiedDigitalThreadStage[];
  claimToEvidenceGaps: ClaimToEvidenceGap[];
  linkedStageCount: number;
}

export function buildUnifiedProductDigitalThread(params: {
  product: Product;
  bomNodes?: BomNode[];
  requirements?: ProductRequirement[];
  ecos?: EngineeringChangeOrder[];
  materials?: MaterialDeclaration[];
  testLabReports?: TestLabReport[];
  spareParts?: ServiceSparePartRecord[];
  cyberPassport?: CyberPassport;
  matches?: ProductMatch[];
  actions?: RecallActionRecord[];
  events?: ProductLifecycleEvent[];
  nowMs?: number;
}): UnifiedProductDigitalThread {
  const {
    product,
    bomNodes = [],
    requirements = [],
    ecos = [],
    materials = [],
    testLabReports = [],
    spareParts = [],
    cyberPassport,
    matches = [],
    actions = [],
    events = [],
    nowMs = Date.now(),
  } = params;

  const gtin = product.barcode ? validateGtinBarcode(product.barcode) : null;
  const unactionedRecallMatches = matches.filter(
    (m) =>
      (m.matchStatus === 'confirmed_match' || m.matchStatus === 'potential_match') &&
      !actions.some((a) => a.noticeId === m.noticeId),
  );
  const eolOrSingleSourceNodes = bomNodes.filter(
    (b) => b.lifecycleState === 'eol' || b.lifecycleState === 'single_source_risk',
  );
  const approvedUntestedReqs = requirements.filter((req) => {
    if (req.status !== 'approved') return false;
    return !testLabReports.some(
      (rep) =>
        rep.linkedRequirementId === req.id &&
        rep.passed &&
        Date.parse(rep.calibrationExpiresAt) >= nowMs,
    );
  });

  const suppliersCount = new Set(
    [
      ...bomNodes.map((b) => b.supplierName).filter(Boolean),
      ...materials.map((m) => m.supplierName).filter(Boolean),
      ...spareParts.map((s) => s.supplierName).filter(Boolean),
    ].filter((s) => s !== 'Unspecified'),
  ).size;

  const stages: UnifiedDigitalThreadStage[] = [
    {
      id: 'identity',
      label: 'Identity & GTIN',
      countLabel: product.barcode ? product.barcode : 'No GTIN',
      status: !product.barcode
        ? 'missing'
        : gtin && !gtin.validCheckDigit
          ? 'warning'
          : 'linked',
      summary: product.modelNumber
        ? `Model ${product.modelNumber} · ${product.brand}`
        : 'Model identifier missing',
      targetRoute: `/vault/${product.id}?tab=identity`,
    },
    {
      id: 'manufacturers',
      label: 'Manufacturer',
      countLabel: product.manufacturer ? 'Recorded' : 'Unrecorded',
      status: product.manufacturer ? 'linked' : 'missing',
      summary: product.manufacturer || 'Legal manufacturer missing',
      targetRoute: `/vault/${product.id}?tab=manufacturers`,
    },
    {
      id: 'requirements',
      label: 'Requirements',
      countLabel: `${requirements.length} Req`,
      status:
        requirements.length === 0
          ? 'missing'
          : approvedUntestedReqs.length > 0
            ? 'warning'
            : 'linked',
      summary: `${requirements.filter((r) => r.status === 'approved').length} approved · ${approvedUntestedReqs.length} unverified gap(s)`,
      targetRoute: `/vault/${product.id}?tab=specifications`,
    },
    {
      id: 'bom',
      label: 'Components & BOM',
      countLabel: `${bomNodes.length} Node(s)`,
      status:
        bomNodes.length === 0
          ? 'missing'
          : eolOrSingleSourceNodes.length > 0
            ? 'warning'
            : 'linked',
      summary: `${bomNodes.length} BOM item(s) · ${eolOrSingleSourceNodes.length} EOL/single-source`,
      targetRoute: `/vault/${product.id}?tab=components`,
    },
    {
      id: 'materials',
      label: 'Materials & Circularity',
      countLabel: `${materials.length} Decl.`,
      status: materials.length > 0 ? 'linked' : 'missing',
      summary: `${materials.length} material record(s) · ${spareParts.length} spare(s)`,
      targetRoute: `/vault/${product.id}?tab=sustainability`,
    },
    {
      id: 'suppliers',
      label: 'Supply Network',
      countLabel: `${suppliersCount} Supplier(s)`,
      status: suppliersCount > 0 ? 'linked' : 'missing',
      summary:
        suppliersCount > 0
          ? `${suppliersCount} traced supplier entity/entities`
          : 'No upstream supplier linked',
      targetRoute: '/supply-chain',
    },
    {
      id: 'cyber',
      label: 'Cyber & SBOM',
      countLabel: cyberPassport ? `v${cyberPassport.firmwareVersion}` : 'Unlinked',
      status: !cyberPassport
        ? 'missing'
        : cyberPassport.reviewStatus === 'rejected'
          ? 'warning'
          : 'linked',
      summary: cyberPassport
        ? `${cyberPassport.components.length} SBOM pkg(s) · ${cyberPassport.reviewStatus}`
        : 'No Cyber Passport linked',
      targetRoute: '/cyber',
    },
    {
      id: 'evidence',
      label: 'Lab & Recall Evidence',
      countLabel: `${testLabReports.length} Lab · ${matches.length} Notice`,
      status:
        unactionedRecallMatches.length > 0
          ? 'warning'
          : testLabReports.length > 0 || events.length > 0
            ? 'linked'
            : 'missing',
      summary: `${testLabReports.length} lab report(s) · ${ecos.length} ECO(s)`,
      targetRoute: `/vault/${product.id}?tab=evidence`,
    },
  ];

  const gaps: ClaimToEvidenceGap[] = [];

  if (unactionedRecallMatches.length > 0) {
    gaps.push({
      id: 'gap-unactioned-recall',
      severity: 'critical',
      title: 'Recall Match Without Action Resolution',
      detail: `${unactionedRecallMatches.length} recall notice match(es) have no logged owner/remediation action yet.`,
      targetRoute: `/vault/${product.id}?tab=safety`,
    });
  }

  if (gtin && !gtin.validCheckDigit) {
    gaps.push({
      id: 'gap-gtin-checkdigit',
      severity: 'warning',
      title: 'GTIN Check-Digit Mismatch',
      detail: `Recorded barcode "${product.barcode}" failed GS1 Mod-10 check-digit verification (expected digit ${gtin.expectedCheckDigit ?? 'N/A'}).`,
      targetRoute: `/vault/${product.id}?tab=identity`,
    });
  }

  if (approvedUntestedReqs.length > 0) {
    gaps.push({
      id: 'gap-approved-untested-req',
      severity: 'warning',
      title: 'Approved Requirement Lacking Active Lab Evidence',
      detail: `${approvedUntestedReqs.length} approved requirement(s) lack a passing, in-calibration lab test report.`,
      targetRoute: `/titan`,
    });
  }

  if (!product.manufacturer?.trim()) {
    gaps.push({
      id: 'gap-missing-manufacturer',
      severity: 'info',
      title: 'OEM Legal Manufacturer Unrecorded',
      detail: 'Add the legal OEM manufacturer name to strengthen recall matching and DPP provenance.',
      targetRoute: `/vault/${product.id}?tab=manufacturers`,
    });
  }

  if (eolOrSingleSourceNodes.length > 0 && spareParts.length === 0) {
    gaps.push({
      id: 'gap-eol-no-spares',
      severity: 'warning',
      title: 'EOL / Single-Source BOM Parts Without Spare Coverage',
      detail: `${eolOrSingleSourceNodes.length} BOM component(s) are EOL or single-source with 0 cataloged replacement spares.`,
      targetRoute: `/vault/${product.id}?tab=sustainability`,
    });
  }

  if (
    (product.category === 'Electronics' || product.category === 'Electrical appliances') &&
    !cyberPassport
  ) {
    gaps.push({
      id: 'gap-missing-cyber-passport',
      severity: 'info',
      title: 'Connected Electronics Without Cyber Passport',
      detail: 'Link firmware version, EoS horizon, and SBOM packages in Cyber Passport Studio.',
      targetRoute: '/cyber',
    });
  }

  return {
    productId: product.id,
    stages,
    claimToEvidenceGaps: gaps,
    linkedStageCount: stages.filter((s) => s.status !== 'missing').length,
  };
}

export interface TrustScanVaultMatch {
  product: Product;
  matchReason: string;
  highestMatchStatus: MatchStatus;
}

export interface TrustScanVaultContextResult {
  gtinValidation: ReturnType<typeof validateGtinBarcode> | null;
  matchingOwnedProducts: TrustScanVaultMatch[];
  warnings: string[];
}

export function evaluateTrustScanVaultContext(params: {
  query: TrustScanQueryInput;
  ownedProducts: Product[];
}): TrustScanVaultContextResult {
  const { query, ownedProducts } = params;
  const gtinValidation = query.barcode?.trim()
    ? validateGtinBarcode(query.barcode.trim())
    : null;

  const qBrand = query.brand.trim().toLowerCase();
  const qName = query.productName.trim().toLowerCase();
  const qModel = (query.modelNumber || '').trim().toLowerCase();
  const qBarcode = (query.barcode || '').trim();

  const matchingOwnedProducts: TrustScanVaultMatch[] = [];

  for (const product of ownedProducts) {
    const reasons: string[] = [];
    if (qBarcode && product.barcode && product.barcode.trim() === qBarcode) {
      reasons.push('Exact Barcode / GTIN match');
    }
    if (qModel && product.modelNumber && product.modelNumber.trim().toLowerCase() === qModel) {
      reasons.push(`Model ${product.modelNumber} match`);
    }
    if (
      qBrand &&
      product.brand.trim().toLowerCase() === qBrand &&
      (product.name.trim().toLowerCase().includes(qName) ||
        qName.includes(product.name.trim().toLowerCase()))
    ) {
      reasons.push('Brand & product title match');
    }
    if (reasons.length > 0) {
      matchingOwnedProducts.push({
        product,
        matchReason: reasons.join(' · '),
        highestMatchStatus: product.highestMatchStatus,
      });
    }
  }

  const warnings: string[] = [];
  if (gtinValidation && !gtinValidation.validCheckDigit) {
    warnings.push(
      gtinValidation.validFormat
        ? `Supplied barcode failed GS1 check digit (expected ${gtinValidation.expectedCheckDigit}).`
        : 'Supplied barcode length does not match standard GTIN-8/12/13/14 formats.',
    );
  }
  if (
    matchingOwnedProducts.some(
      (m) => m.highestMatchStatus === 'confirmed_match' || m.highestMatchStatus === 'potential_match',
    )
  ) {
    warnings.push(
      'An identical or closely matched product already registered in your Vault carries an active recall match flag.',
    );
  }

  return {
    gtinValidation,
    matchingOwnedProducts,
    warnings,
  };
}

export interface CyberPassportReadinessReport {
  passportId: string;
  completedChecks: number;
  totalChecks: number;
  readinessPct: number;
  checks: Array<{ id: string; label: string; populated: boolean; detail: string }>;
  nonCertificationDisclosure: string;
}

export function evaluateCyberPassportReadiness(
  passport: CyberPassport,
): CyberPassportReadinessReport {
  const checks = [
    {
      id: 'firmware',
      label: 'Active Firmware Version',
      populated: Boolean(passport.firmwareVersion?.trim()),
      detail: passport.firmwareVersion ? `v${passport.firmwareVersion}` : 'Missing',
    },
    {
      id: 'runtime',
      label: 'OS / MCU Runtime',
      populated: Boolean(passport.osOrRuntime?.trim()),
      detail: passport.osOrRuntime || 'Not recorded',
    },
    {
      id: 'eos',
      label: 'End-of-Support Date (EoS)',
      populated: Boolean(passport.supportEndDate?.trim()),
      detail: passport.supportEndDate || 'Not recorded',
    },
    {
      id: 'sbom',
      label: 'CycloneDX / SPDX Component Inventory',
      populated: passport.components.length > 0,
      detail: `${passport.components.length} component(s)`,
    },
    {
      id: 'updates',
      label: 'Firmware Release History',
      populated: passport.updateHistory.length > 0,
      detail: `${passport.updateHistory.length} release entry/entries`,
    },
    {
      id: 'verified',
      label: 'Reviewer Documentation Sign-Off',
      populated: passport.reviewStatus === 'verified',
      detail: passport.reviewStatus.replace('_', ' '),
    },
  ];

  const completedChecks = checks.filter((c) => c.populated).length;
  const totalChecks = checks.length;
  const readinessPct = Math.round((completedChecks / totalChecks) * 100);

  return {
    passportId: passport.id,
    completedChecks,
    totalChecks,
    readinessPct,
    checks,
    nonCertificationDisclosure:
      'Documentation readiness tracks submitted firmware/SBOM records only and is not a penetration test, CRA legal certification, or security guarantee.',
  };
}
