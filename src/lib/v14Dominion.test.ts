import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCyberPassportCycloneDxExport,
  buildCyberPassportSnapshot,
  buildCyberRemediationPlan,
  buildEvidenceTrustGraph,
  buildPortfolioEvidenceTrustGraph,
  buildV14ImplementationLedger,
  detectVaultDuplicateClusters,
} from './v14Dominion';
import { DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS } from './integrations';
import { evaluateCyberPassportReadiness } from './singularityV11';
import type {
  BomNode,
  CyberPassport,
  EvidenceRecord,
  Product,
  ProductMatch,
  ProductRequirement,
  RecallNotice,
  TestLabReport,
} from '../types/tracenest';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-1',
    ownerId: 'user-1',
    name: 'VoltaGrid Smart PD Charger 65W',
    brand: 'VoltaGrid',
    manufacturer: 'VoltaGrid Electronics Ltd.',
    category: 'Electronics',
    modelNumber: 'VG-PD65',
    barcode: '8901234567890',
    serialNumber: 'SN-1001',
    batchNumber: 'BATCH-2026A',
    alertSubscription: true,
    highestMatchStatus: 'no_match',
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('v14Dominion: detectVaultDuplicateClusters', () => {
  it('flags exact GTIN, serial, brand+model, and near-duplicate titles without crashing on unique items', () => {
    const products: Product[] = [
      makeProduct({ id: 'p1', barcode: '8901234567890', serialNumber: 'SN-AAA1', modelNumber: 'VG-65' }),
      makeProduct({ id: 'p2', barcode: '8901234567890', serialNumber: 'SN-AAA2', modelNumber: 'VG-65' }),
      makeProduct({
        id: 'p3',
        name: 'AeroPure HEPA Air Purifier Gen 2',
        brand: 'AeroPure',
        barcode: undefined,
        serialNumber: 'AP-990',
        modelNumber: 'AP-200',
      }),
      makeProduct({
        id: 'p4',
        name: 'AeroPure HEPA Air Purifier Gen 2 Pro',
        brand: 'AeroPure',
        barcode: undefined,
        serialNumber: 'AP-991',
        modelNumber: 'AP-200',
      }),
      makeProduct({
        id: 'p5',
        name: 'Completely Unique Espresso Grinder',
        brand: 'BrewCraft',
        barcode: '4006381333931',
        serialNumber: 'BC-1',
        modelNumber: 'BC-GR1',
      }),
    ];

    const report = detectVaultDuplicateClusters(products);
    assert.equal(report.totalProductsScanned, 5);
    assert.equal(report.exactCollisionCount, 1);
    assert.equal(report.candidateDuplicateCount >= 1, true);
    assert.equal(report.affectedProductCount, 4);
    assert.equal(
      report.clusters.some(
        (c) => c.reason === 'exact_gtin' && c.productIds.includes('p1') && c.productIds.includes('p2'),
      ),
      true,
    );
    assert.equal(
      report.clusters.some(
        (c) =>
          c.reason === 'brand_model_collision' &&
          c.productIds.includes('p3') &&
          c.productIds.includes('p4'),
      ),
      true,
    );
  });

  it('detects near-duplicate product titles even when model numbers differ or are missing', () => {
    const report = detectVaultDuplicateClusters([
      makeProduct({
        id: 'd1',
        name: 'ThermoShield Ceramic Space Heater 1500W',
        brand: 'ThermoShield',
        barcode: undefined,
        serialNumber: undefined,
        modelNumber: undefined,
      }),
      makeProduct({
        id: 'd2',
        name: 'ThermoShield Ceramic Space Heater 1500W Unit',
        brand: 'ThermoShield',
        barcode: undefined,
        serialNumber: undefined,
        modelNumber: undefined,
      }),
    ]);

    assert.equal(report.clusterCount, 1);
    assert.equal(report.clusters[0].reason, 'near_duplicate_name');
  });
});

describe('v14Dominion: buildEvidenceTrustGraph', () => {
  it('distinguishes human-verified proof from uploaded_unverified evidence and Approved!=Verified requirements', () => {
    const product = makeProduct({ id: 'p-1' });
    const evidence: EvidenceRecord[] = [
      {
        id: 'ev-unver',
        ownerId: 'user-1',
        productId: 'p-1',
        title: 'Owner Receipt Scan',
        docType: 'warranty_receipt',
        sha256Digest: 'a'.repeat(64),
        verificationState: 'uploaded_unverified',
        createdAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
      {
        id: 'ev-ver',
        ownerId: 'user-1',
        productId: 'p-1',
        title: 'UL Safety Certificate',
        docType: 'safety_certificate',
        sha256Digest: 'b'.repeat(64),
        verificationState: 'human_verified',
        expiresAt: '2028-01-01',
        createdAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-02T00:00:00.000Z',
      },
    ];
    const reqs: ProductRequirement[] = [
      {
        id: 'req-1',
        ownerId: 'user-1',
        productId: 'p-1',
        reqCode: 'REQ-THM-01',
        title: 'Thermal Cutoff <= 85C',
        description: 'Must disconnect load above 85C',
        reqType: 'safety',
        priority: 'critical',
        status: 'approved',
        linkedBomIds: ['bom-1'],
        provenance: 'verified_business_source',
        createdAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
    ];
    const labs: TestLabReport[] = [
      {
        id: 'lab-1',
        ownerId: 'user-1',
        productId: 'p-1',
        reportCode: 'LAB-900',
        labName: 'Apex Thermal Lab',
        procedureName: 'IEC 62368 Thermal',
        linkedRequirementId: 'req-1',
        sampleBatch: 'BATCH-2026A',
        equipmentId: 'CAL-09',
        calibrationExpiresAt: '2027-06-01',
        measuredOutcome: '81.2C Pass',
        passed: true,
        recordedByUid: 'user-1',
        provenance: 'verified_business_source',
        nonCertificationNotice: 'Lab test record only.',
        recordedAt: '2026-05-03T00:00:00.000Z',
      },
    ];
    const bomNodes: BomNode[] = [
      {
        id: 'bom-1',
        ownerId: 'user-1',
        productId: 'p-1',
        partNumber: 'IC-PD-88',
        name: 'USB-PD Controller IC',
        nodeType: 'component',
        revision: 'A',
        quantity: 1,
        unit: 'pcs',
        lifecycleState: 'single_source_risk',
        supplierName: 'SiliconCore Semi',
        createdAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
    ];
    const matches: ProductMatch[] = [
      {
        id: 'm-1',
        ownerId: 'user-1',
        productId: 'p-1',
        noticeId: 'not-1',
        matchStatus: 'potential_match',
        matchingRule: 'brand_model',
        matchingIdentifiers: ['VG-PD65'],
        evidence: 'Model prefix matched bulletin',
        evaluatedAt: '2026-05-05T00:00:00.000Z',
        algorithmVersion: '2.0',
      },
    ];
    const notices: RecallNotice[] = [
      {
        id: 'not-1',
        noticeCode: 'REC-2026-10',
        title: 'Thermal Adapter Advisory',
        productName: 'VoltaGrid Smart PD Charger 65W',
        brand: 'VoltaGrid',
        manufacturer: 'VoltaGrid Electronics Ltd.',
        category: 'Electronics',
        issuingAuthority: 'CPSC',
        publicationDate: '2026-05-04',
        officialDescription: 'Overheating risk observed in sample lot.',
        recommendedAction: 'Apply firmware thermal cap.',
        sourceUrl: 'https://example.gov/rec',
        affectedModels: ['VG-PD65'],
        affectedBatches: [],
        affectedSerialRanges: [],
        status: 'published',
        verificationStatus: 'verified',
        isSeedData: false,
        createdByUid: 'admin-1',
        createdAt: '2026-05-04T00:00:00.000Z',
        updatedAt: '2026-05-04T00:00:00.000Z',
      },
    ];

    const graph = buildEvidenceTrustGraph({
      product,
      requirements: reqs,
      bomNodes,
      evidenceRecords: evidence,
      testLabReports: labs,
      matches,
      notices,
      referenceDateIso: '2026-06-01',
    });

    assert.equal(graph.counts.verifiedEvidenceCount, 2);
    assert.equal(graph.counts.unverifiedEvidenceCount, 1);
    assert.equal(graph.nodes.some((n) => n.id === 'sup:siliconcore semi'), true);
    assert.equal(graph.nodes.some((n) => n.id === 'notice:not-1'), true);
    assert.equal(graph.edges.some((e) => e.relationship === 'supplied_by'), true);
  });

  it('builds portfolio graph summarizing missing evidence and risk nodes', () => {
    const graph = buildPortfolioEvidenceTrustGraph({
      products: [makeProduct({ id: 'p-1' }), makeProduct({ id: 'p-2', name: 'Smart Kettle' })],
      evidenceRecords: [],
      bomNodes: [],
      matches: [],
      notices: [],
    });
    assert.equal(graph.counts.missingEvidenceClaimCount, 2);
    assert.equal(graph.nodes.length, 2);
  });
});

describe('v14Dominion: Cyber Passport Snapshot, CycloneDX & Remediation + Audit Ledger', () => {
  it('exports snapshot JSON, valid CycloneDX 1.5 manifest, and remediation steps for incomplete passports', () => {
    const passport: CyberPassport = {
      id: 'cp-1',
      ownerId: 'user-1',
      productId: 'prod-1',
      productName: 'VoltaGrid Smart PD Charger 65W',
      brand: 'VoltaGrid',
      firmwareVersion: '1.2.0',
      sbomFormat: 'cyclonedx_json',
      components: [
        {
          id: 'cmp-1',
          name: 'tinycrypt',
          version: '0.2.8',
          license: 'BSD-3-Clause',
          purl: 'pkg:generic/tinycrypt@0.2.8',
          sourceType: 'cyclonedx_json',
        },
      ],
      dependencies: [],
      updateHistory: [],
      advisories: [],
      reviewStatus: 'pending_review',
      provenance: 'user_submitted_information',
      createdAt: '2026-05-01T00:00:00.000Z',
      updatedAt: '2026-05-01T00:00:00.000Z',
    };

    const readiness = evaluateCyberPassportReadiness(passport);
    const plan = buildCyberRemediationPlan(passport, readiness);
    assert.equal(plan.some((a) => a.checkId === 'runtime'), true);
    assert.equal(plan.some((a) => a.checkId === 'eos'), true);
    assert.equal(plan.some((a) => a.checkId === 'updates'), true);

    const snapshot = JSON.parse(buildCyberPassportSnapshot(passport, readiness, '2026-06-01T00:00:00.000Z'));
    assert.equal(snapshot.schema, 'tracenest.cyber-passport.snapshot.v14');
    assert.equal(snapshot.sbomSummary.componentCount, 1);

    const cdx = JSON.parse(buildCyberPassportCycloneDxExport(passport, '2026-06-01T00:00:00.000Z'));
    assert.equal(cdx.bomFormat, 'CycloneDX');
    assert.equal(cdx.specVersion, '1.5');
    assert.equal(cdx.components.length, 1);
  });

  it('builds V14 implementation ledger preserving unconfigured status for Twilio/Resend/SMTP', () => {
    const ledger = buildV14ImplementationLedger(DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS);
    const twilio = ledger.find((e) => e.id === 'TN-V14-12');
    const resend = ledger.find((e) => e.id === 'TN-V14-13');
    const smtp = ledger.find((e) => e.id === 'TN-V14-14');
    assert.equal(twilio?.status, 'NOT_CONFIGURED');
    assert.equal(resend?.status, 'NOT_CONFIGURED');
    assert.equal(smtp?.status, 'NOT_CONFIGURED');
  });
});
