import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANALYTICS_SAMPLE_PROMPTS,
  auditPortfolioDataQuality,
  buildDppInteroperabilityEnvelope,
  buildGs1DigitalLinkUri,
  computeSha256Hex,
  evaluateMaintenanceSchedules,
  executeConstrainedAnalyticsQuery,
  planAnalyticsQuery,
} from './v10Analytics';
import type {
  BomNode,
  CyberPassport,
  Product,
  ProductLifecycleEvent,
  QualityCaseRecord,
} from '../types/tracenest';

const REF_DATE = '2026-12-09';
const NOW = '2026-12-09T00:00:00.000Z';

const baseProduct: Product = {
  id: 'p-1',
  ownerId: 'user-a',
  name: 'AeroPure Hepa Pro',
  brand: 'AeroPure',
  manufacturer: 'AeroPure Dynamics',
  category: 'Electrical appliances',
  barcode: '4006381333931',
  modelNumber: 'AP-900',
  batchNumber: 'LOT-2026-A',
  serialNumber: 'SN-100',
  purchaseDate: '2026-01-01',
  warrantyExpiryDate: '2026-12-20',
  alertSubscription: true,
  highestMatchStatus: 'confirmed_match',
  createdAt: NOW,
  updatedAt: NOW,
};

const incompleteProduct: Product = {
  id: 'p-2',
  ownerId: 'user-a',
  name: 'Smart Kettle Mini',
  brand: 'ThermoBrew',
  category: 'Electrical appliances',
  barcode: '012345678905',
  serialNumber: 'DUP-1',
  purchaseDate: '2026-11-28',
  alertSubscription: true,
  highestMatchStatus: 'potential_match',
  createdAt: NOW,
  updatedAt: NOW,
};

const duplicateBarcodeProduct: Product = {
  id: 'p-3',
  ownerId: 'user-a',
  name: 'Smart Kettle Clone',
  brand: 'ThermoBrew',
  category: 'Electronics',
  barcode: '0012345678905',
  modelNumber: 'TK-1',
  batchNumber: 'B-2',
  serialNumber: 'DUP-1',
  purchaseDate: '2026-11-01',
  warrantyExpiryDate: '2028-01-01',
  alertSubscription: false,
  highestMatchStatus: 'no_match',
  createdAt: NOW,
  updatedAt: NOW,
};

test('planAnalyticsQuery maps NL prompts strictly to the 8 allowlisted intents', () => {
  assert.ok(ANALYTICS_SAMPLE_PROMPTS.length >= 6);
  assert.equal(planAnalyticsQuery('Which products have incomplete passports?').intent, 'incomplete_passports');
  assert.equal(planAnalyticsQuery('Show items with expiring warranties.').intent, 'expiring_warranties');
  assert.equal(planAnalyticsQuery('List products needing safety review.').intent, 'needs_safety_review');
  assert.equal(planAnalyticsQuery('Which products have overdue maintenance?').intent, 'overdue_maintenance');
  assert.equal(planAnalyticsQuery('Check barcode checksum or duplicate serials').intent, 'data_quality_issues');
  assert.equal(planAnalyticsQuery('Which connected items lack verified cyber SBOM?').intent, 'unverified_cyber_sboms');
  assert.equal(planAnalyticsQuery('Show single-source or EOL BOM risk').intent, 'single_source_exposure');
  assert.equal(planAnalyticsQuery('List open CAPA quality defect cases').intent, 'open_capa_cases');

  const constrained = planAnalyticsQuery('arbitrary text', 'overdue_maintenance');
  assert.equal(constrained.plannerSource, 'gemini_constrained');
  assert.equal(constrained.scopeOwnerOnly, true);
});

test('evaluateMaintenanceSchedules classifies overdue, due_soon, and up_to_date reliably', () => {
  const events: ProductLifecycleEvent[] = [
    {
      id: 'ev-1',
      ownerId: 'user-a',
      productId: 'p-3',
      stage: 'MAINTENANCE',
      title: 'Initial filter and firmware check',
      description: 'OK',
      eventDate: '2026-12-01',
      provenance: 'user_submitted_information',
      createdAt: NOW,
    },
  ];
  const schedules = evaluateMaintenanceSchedules(
    [baseProduct, incompleteProduct, duplicateBarcodeProduct],
    events,
    REF_DATE,
  );
  const p1 = schedules.find((s) => s.productId === 'p-1')!;
  const p2 = schedules.find((s) => s.productId === 'p-2')!;
  const p3 = schedules.find((s) => s.productId === 'p-3')!;

  assert.equal(p1.state, 'overdue');
  assert.equal(p2.state, 'up_to_date');
  assert.equal(p3.state, 'up_to_date');
  assert.equal(p3.lastMaintenanceDate, '2026-12-01');
});

test('auditPortfolioDataQuality flags duplicate serials, leading-zero collisions, and accurate coverage percentages', () => {
  const summary = auditPortfolioDataQuality({
    products: [baseProduct, incompleteProduct, duplicateBarcodeProduct],
    lifecycleEvents: [],
    cyberPassports: [],
    referenceDateIso: REF_DATE,
  });

  assert.equal(summary.totalProducts, 3);
  assert.equal(summary.passportCoveragePct, 67);
  assert.ok(summary.overdueMaintenanceCount >= 1);
  assert.ok(summary.issues.some((i) => i.issueLabel.includes('Duplicate serial')));
  assert.ok(summary.issues.some((i) => i.issueLabel.includes('Leading-zero barcode collision')));
  assert.ok(summary.issues.some((i) => i.issueLabel.includes('Missing both modelNumber and batchNumber')));
});

test('executeConstrainedAnalyticsQuery returns accurate scoped results across intents', () => {
  const bomNodes: BomNode[] = [
    {
      id: 'bom-1',
      ownerId: 'user-a',
      productId: 'p-3',
      partNumber: 'MCU-RISC-9',
      revision: 'A',
      name: 'Single-Source MCU',
      nodeType: 'component',
      quantity: 1,
      unit: 'pcs',
      lifecycleState: 'single_source_risk',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  const qualityCases: QualityCaseRecord[] = [
    {
      id: 'qc-1',
      ownerId: 'user-a',
      productId: 'p-1',
      caseNumber: 'CAPA-2026-1',
      title: 'Thermal relay chatter investigation',
      inspectionType: 'thermal_safety',
      severity: 'major',
      status: 'open',
      defectSummary: 'Thermal relay chatter under load',
      containmentAction: 'Quarantine suspect lot',
      rootCause: 'Pending',
      capaPlan: 'Replace relay vendor',
      linkedBomIds: [],
      createdByUid: 'user-a',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  const cyberPassports: CyberPassport[] = [
    {
      id: 'cp-1',
      ownerId: 'user-a',
      productId: 'p-1',
      productName: 'AeroPure Hepa Pro',
      brand: 'AeroPure',
      firmwareVersion: '2.1.0',
      sbomFormat: 'cyclonedx_json',
      components: [],
      dependencies: [],
      advisories: [],
      updateHistory: [],
      reviewStatus: 'pending_review',
      provenance: 'user_submitted_information',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const run = (q: string) =>
    executeConstrainedAnalyticsQuery({
      query: q,
      plan: planAnalyticsQuery(q),
      products: [baseProduct, incompleteProduct, duplicateBarcodeProduct],
      lifecycleEvents: [],
      cyberPassports,
      bomNodes,
      qualityCases,
      reminderWindowDays: 30,
      referenceDateIso: REF_DATE,
    });

  assert.deepEqual(
    run('Which products have incomplete passports?').matches.map((m) => m.productId),
    ['p-2'],
  );
  assert.deepEqual(
    run('Show items with expiring warranties.').matches.map((m) => m.productId),
    ['p-1'],
  );
  assert.equal(run('List products needing safety review.').matches.length, 2);
  assert.deepEqual(
    run('Show single-source or EOL BOM risk').matches.map((m) => m.productId),
    ['p-3'],
  );
  assert.deepEqual(
    run('List open CAPA quality defect cases').matches.map((m) => m.productId),
    ['p-1'],
  );
  assert.equal(run('Which connected items lack verified cyber SBOM?').matches.length, 3);
});

test('GS1 Digital Link builder, Web Crypto SHA-256 digest, and W3C VC unsigned draft work accurately', async () => {
  const gs1 = buildGs1DigitalLinkUri(baseProduct);
  assert.equal(gs1.gtin14Normalized, '04006381333931');
  assert.equal(gs1.gtinCheckValid, true);
  assert.equal(
    gs1.gs1DigitalLinkUri,
    'https://id.gs1.org/01/04006381333931/21/SN-100?10=LOT-2026-A',
  );

  // Known NIST SHA-256 vector for "abc"
  const abcHash = await computeSha256Hex('abc');
  assert.equal(
    abcHash,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );

  const envelope = await buildDppInteroperabilityEnvelope({
    product: baseProduct,
    publicShareUrl: 'https://tracenest.app/passport/tok-1',
  });
  assert.equal(envelope.sha256IntegrityDigest.length, 64);
  const meta = envelope.w3cVerifiableCredentialDraft.tracenestMetadata as { signingStatus?: string };
  assert.equal(meta.signingStatus, 'unsigned_export_preview');
  assert.match(envelope.integrityScopeNote, /does NOT certify issuer authenticity/i);
});
