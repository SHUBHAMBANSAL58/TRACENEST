import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildManufacturerIntelligenceProfile,
  buildProductSustainabilitySummary,
  buildUnifiedProductDigitalThread,
  computeProductPassportCompleteness,
  evaluateCyberPassportReadiness,
  evaluateTrustScanVaultContext,
} from './singularityV11';
import type {
  BomNode,
  CyberPassport,
  MaterialDeclaration,
  Product,
  ProductMatch,
  ProductRequirement,
  RecallNotice,
  ServiceSparePartRecord,
  TestLabReport,
} from '../types/tracenest';

const SAMPLE_PRODUCT: Product = {
  id: 'prod-1',
  ownerId: 'u1',
  name: 'AeroPure Pro HEPA Air Purifier',
  brand: 'AeroPure',
  manufacturer: 'AeroPure Environmental Systems Pvt Ltd',
  category: 'Electrical appliances',
  barcode: '8901425009123',
  modelNumber: 'AP-900',
  batchNumber: 'BATCH-2026-01',
  warrantyExpiryDate: '2027-06-01',
  purchaseDate: '2025-06-01',
  alertSubscription: true,
  highestMatchStatus: 'no_match',
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const SAMPLE_BOM: BomNode[] = [
  {
    id: 'bom-1',
    ownerId: 'u1',
    productId: 'prod-1',
    partNumber: 'AP-MTR-01',
    revision: 'B',
    name: 'Brushless DC Blower Motor',
    nodeType: 'component',
    quantity: 1,
    unit: 'pcs',
    supplierName: 'Nidec Industrial Components',
    lifecycleState: 'active',
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
  },
  {
    id: 'bom-2',
    ownerId: 'u1',
    productId: 'prod-1',
    partNumber: 'AP-PSU-02',
    revision: 'A',
    name: '24V Switching Power Module',
    nodeType: 'component',
    quantity: 1,
    unit: 'pcs',
    supplierName: 'Delta Power Co',
    lifecycleState: 'single_source_risk',
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
  },
];

const SAMPLE_MATERIALS: MaterialDeclaration[] = [
  {
    id: 'mat-1',
    ownerId: 'u1',
    productId: 'prod-1',
    materialCode: 'MAT-ABS-01',
    materialName: 'Recycled ABS Housing',
    materialClass: 'polymer',
    massGrams: 1000,
    recycledPct: 60,
    recyclablePct: 90,
    originCountry: 'India',
    supplierName: 'PolyCycle Polymers',
    supplierLotCode: 'LOT-PC-11',
    restrictedSubstances: [],
    reviewStatus: 'human_reviewed',
    provenance: 'verified_manufacturer_source',
    validFrom: '2026-01-01',
    recordedAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
  {
    id: 'mat-2',
    ownerId: 'u1',
    productId: 'prod-1',
    materialCode: 'MAT-AL-02',
    materialName: 'Aluminum Motor Frame',
    materialClass: 'alloy',
    massGrams: 1000,
    recycledPct: 40,
    recyclablePct: 100,
    originCountry: 'Germany',
    supplierName: 'RheinMetall Alloy',
    supplierLotCode: 'LOT-RM-44',
    restrictedSubstances: [
      {
        substanceName: 'Lead (Pb)',
        casNumber: '7439-92-1',
        regulation: 'RoHS',
        concentrationPct: 0.15,
        status: 'restricted_flag',
      },
    ],
    reviewStatus: 'flagged',
    provenance: 'verified_manufacturer_source',
    validFrom: '2026-01-01',
    recordedAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
];

test('computeProductPassportCompleteness computes mandatory, evidence coverage, and non-compliance disclaimer', () => {
  const report = computeProductPassportCompleteness({
    product: SAMPLE_PRODUCT,
    bomNodes: SAMPLE_BOM,
    materials: SAMPLE_MATERIALS,
    nowMs: Date.parse('2026-12-10T00:00:00Z'),
  });

  assert.equal(report.completedMandatoryFields, 7);
  assert.equal(report.totalMandatoryFields, 7);
  assert.equal(report.missingMandatory.length, 0);
  assert.equal(report.evidenceLinkCount, 2);
  assert.equal(report.evidenceCoveragePct, 50);
  assert.equal(report.freshnessStatus, 'fresh');
  assert.ok(report.nonComplianceDisclaimer.includes('does not certify legal compliance'));
});

test('computeProductPassportCompleteness highlights missing mandatory fields when sparse', () => {
  const sparse: Product = {
    ...SAMPLE_PRODUCT,
    manufacturer: undefined,
    modelNumber: undefined,
    batchNumber: undefined,
    barcode: undefined,
    updatedAt: '2025-01-01T00:00:00Z',
  };
  const report = computeProductPassportCompleteness({
    product: sparse,
    nowMs: Date.parse('2026-12-10T00:00:00Z'),
  });
  assert.equal(report.completedMandatoryFields, 3);
  assert.ok(report.missingMandatory.includes('OEM Manufacturer'));
  assert.ok(report.missingMandatory.includes('GTIN / Barcode'));
  assert.equal(report.freshnessStatus, 'stale');
});

test('buildManufacturerIntelligenceProfile aggregates origins, suppliers, notices, and provenance gaps', () => {
  const notice: RecallNotice = {
    id: 'n-1',
    noticeCode: 'CPSC-2026-01',
    title: 'AeroPure Motor Thermal Advisory',
    productName: 'AeroPure Pro HEPA Air Purifier',
    brand: 'AeroPure',
    manufacturer: 'AeroPure Environmental Systems Pvt Ltd',
    category: 'Electrical appliances',
    affectedModels: ['AP-900'],
    affectedBatches: [],
    affectedSerialRanges: [],
    issuingAuthority: 'BIS',
    publicationDate: '2026-11-01',
    sourceUrl: 'https://bis.gov.in',
    officialDescription: 'Inspection notice',
    recommendedAction: 'Verify unit batch',
    status: 'published',
    verificationStatus: 'verified',
    isSeedData: false,
    createdByUid: 'admin',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };

  const profile = buildManufacturerIntelligenceProfile({
    product: SAMPLE_PRODUCT,
    notices: [notice],
    materials: SAMPLE_MATERIALS,
    bomNodes: SAMPLE_BOM,
  });

  assert.equal(profile.attributionRecorded, true);
  assert.deepEqual(profile.recordedOriginCountries.sort(), ['Germany', 'India']);
  assert.equal(profile.matchingPublishedNotices.length, 1);
  assert.equal(profile.provenanceGaps.length, 0);
});

test('buildProductSustainabilitySummary computes mass-weighted averages and marks parametric LCA SIMULATED', () => {
  const spares: ServiceSparePartRecord[] = [
    {
      id: 'sp-1',
      ownerId: 'u1',
      productId: 'prod-1',
      partCode: 'SP-PSU-02',
      name: '24V Power Module Kit',
      supplierName: 'Delta Power Co',
      compatibilityTier: 'oem_approved',
      estimatedUnitCostUsd: 29,
      availabilityNote: 'In stock',
      compatibilityReason: 'Direct OEM fit',
      createdAt: '2026-11-01T00:00:00Z',
    },
  ];

  const summary = buildProductSustainabilitySummary({
    product: SAMPLE_PRODUCT,
    materials: SAMPLE_MATERIALS,
    bomNodes: SAMPLE_BOM,
    spareParts: spares,
  });

  assert.equal(summary.totalRecordedMassGrams, 2000);
  assert.equal(summary.weightedRecycledPct, 50);
  assert.equal(summary.weightedRecyclablePct, 95);
  assert.equal(summary.restrictedSubstanceFlags, 1);
  assert.equal(summary.oemRepairSpareCount, 1);
  assert.equal(summary.eolBomBlockerCount, 1);
  assert.equal(summary.evidenceState, 'recorded');
  assert.equal(summary.parametricLcaEstimate.statusTier, 'SIMULATED');
});

test('buildUnifiedProductDigitalThread detects unactioned recall matches and calibration/untested req gaps', () => {
  const reqs: ProductRequirement[] = [
    {
      id: 'req-1',
      ownerId: 'u1',
      productId: 'prod-1',
      reqCode: 'REQ-SAF-01',
      title: 'Thermal Cutoff Protection',
      description: 'Must trip at 115C',
      reqType: 'safety',
      status: 'approved',
      priority: 'critical',
      linkedBomIds: ['bom-2'],
      provenance: 'verified_manufacturer_source',
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
  ];
  const expiredLab: TestLabReport = {
    id: 'lab-1',
    ownerId: 'u1',
    productId: 'prod-1',
    reportCode: 'LAB-01',
    procedureName: 'Thermal Cutoff Test',
    labName: 'Intertek',
    equipmentId: 'EQ-9',
    calibrationExpiresAt: '2025-01-01',
    sampleBatch: 'BATCH-2026-01',
    measuredOutcome: '114.2C',
    passed: true,
    linkedRequirementId: 'req-1',
    recordedByUid: 'u1',
    provenance: 'verified_business_source',
    nonCertificationNotice: 'Internal bench test only',
    recordedAt: '2026-10-01T00:00:00Z',
  };
  const match: ProductMatch = {
    id: 'm-1',
    ownerId: 'u1',
    productId: 'prod-1',
    noticeId: 'n-1',
    matchStatus: 'confirmed_match',
    matchingRule: 'MODEL_EXACT',
    matchingIdentifiers: ['AP-900'],
    evidence: 'Model AP-900 matched verified notice',
    algorithmVersion: '2.0.0',
    evaluatedAt: '2026-12-01T00:00:00Z',
  };

  const thread = buildUnifiedProductDigitalThread({
    product: { ...SAMPLE_PRODUCT, barcode: '1234567890123' }, // intentionally bad check digit
    bomNodes: SAMPLE_BOM,
    requirements: reqs,
    testLabReports: [expiredLab],
    matches: [match],
    actions: [],
    nowMs: Date.parse('2026-12-10T00:00:00Z'),
  });

  assert.equal(thread.stages.length, 8);
  assert.ok(thread.claimToEvidenceGaps.some((g) => g.id === 'gap-unactioned-recall'));
  assert.ok(thread.claimToEvidenceGaps.some((g) => g.id === 'gap-approved-untested-req'));
  assert.ok(thread.claimToEvidenceGaps.some((g) => g.id === 'gap-gtin-checkdigit'));
});

test('evaluateTrustScanVaultContext detects matching owned product & GTIN integrity issues', () => {
  const result = evaluateTrustScanVaultContext({
    query: {
      productName: 'AeroPure Pro HEPA Air Purifier',
      brand: 'AeroPure',
      modelNumber: 'AP-900',
      barcode: '1234567890123',
    },
    ownedProducts: [{ ...SAMPLE_PRODUCT, highestMatchStatus: 'confirmed_match' }],
  });

  assert.equal(result.matchingOwnedProducts.length, 1);
  assert.equal(result.gtinValidation?.validCheckDigit, false);
  assert.equal(result.warnings.length, 2);
});

test('evaluateCyberPassportReadiness measures firmware/SBOM documentation without claiming security certification', () => {
  const passport: CyberPassport = {
    id: 'cp-1',
    ownerId: 'u1',
    productId: 'prod-1',
    productName: 'AeroPure Pro HEPA Air Purifier',
    brand: 'AeroPure',
    firmwareVersion: '1.4.2',
    osOrRuntime: 'FreeRTOS 10.5',
    supportEndDate: '2028-12-31',
    sbomFormat: 'cyclonedx_json',
    components: [
      {
        id: 'c1',
        name: 'tinycrypt',
        version: '0.2.8',
        sourceType: 'cyclonedx_json',
      },
    ],
    dependencies: [],
    advisories: [],
    updateHistory: [],
    reviewStatus: 'pending_review',
    provenance: 'user_submitted_information',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };

  const readiness = evaluateCyberPassportReadiness(passport);
  assert.equal(readiness.completedChecks, 4);
  assert.equal(readiness.totalChecks, 6);
  assert.ok(readiness.nonCertificationDisclosure.includes('not a penetration test'));
});
