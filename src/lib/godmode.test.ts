import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvidenceVaultAudit,
  buildSupplierIntelligenceNetwork,
  generatePortfolioCsvReport,
  generatePortfolioHtmlReport,
  generateSupplierCsvReport,
  sanitizeCsvCell,
  simulateSupplierDisruption,
} from './godmode';
import {
  createDemoBomNodes,
  createDemoCyberPassports,
  createDemoEngineeringChanges,
  createDemoObligations,
  createDemoProducts,
  createDemoRequirements,
  SEED_RECALL_NOTICES,
  SEED_REGULATORY_DOCUMENTS,
} from './seedData';

const SAMPLE_LIFECYCLE_EVENTS = [
  {
    id: 'evt_demo_1',
    ownerId: 'demo_user',
    productId: 'prod_demo_purifier',
    stage: 'REGISTRATION' as const,
    title: 'Registered in Vault',
    description: 'Initial registration recorded.',
    eventDate: '2026-01-20',
    provenance: 'platform_generated_analysis' as const,
    createdAt: '2026-01-20T10:00:00.000Z',
  },
];

test('Supplier Intelligence Network aggregates BOM + SBOM suppliers and flags single-source exposure', () => {
  const ownerId = 'demo_user';
  const products = createDemoProducts(ownerId);
  const bomNodes = createDemoBomNodes(ownerId);
  const cyberPassports = createDemoCyberPassports(ownerId);
  const ecos = createDemoEngineeringChanges(ownerId);

  const network = buildSupplierIntelligenceNetwork({
    products,
    bomNodes,
    cyberPassports,
    matches: [],
    ecos,
  });

  assert.ok(network.totalSuppliers >= 3);
  assert.ok(network.singleSourcePartCount >= 1);
  assert.ok(
    network.suppliers.some(
      (s) => s.supplierName.toLowerCase().includes('sensirion') && s.singleSourceCount >= 1,
    ),
  );
  for (const s of network.suppliers) {
    assert.ok(s.concentrationPct >= 0 && s.concentrationPct <= 100);
  }
});

test('Simulated Supplier Disruption propagates upward from single-source leaf component to parent product', () => {
  const ownerId = 'demo_user';
  const products = createDemoProducts(ownerId);
  const bomNodes = createDemoBomNodes(ownerId);
  const cyberPassports = createDemoCyberPassports(ownerId);
  const requirements = createDemoRequirements(ownerId);

  const sim = simulateSupplierDisruption({
    supplierName: 'Sensirion Optical Systems',
    products,
    bomNodes,
    cyberPassports,
    requirements,
  });

  assert.equal(sim.statusTier, 'SIMULATED');
  assert.ok(sim.affectedBomNodes.some((b) => b.partNumber === 'SNS-LASER-P3'));
  assert.ok(sim.affectedBomNodes.some((b) => b.id === 'bom_purifier_top'));
  assert.ok(sim.affectedProducts.some((p) => p.id === 'prod_demo_purifier'));
  assert.ok(sim.disclosure.includes('SIMULATED'));
});

test('Evidence Vault Audit detects firmware drift, missing obligation evidence, and builds explainable readiness', () => {
  const ownerId = 'demo_user';
  const products = createDemoProducts(ownerId);
  const bomNodes = createDemoBomNodes(ownerId);
  const cyberPassports = createDemoCyberPassports(ownerId);
  const requirements = createDemoRequirements(ownerId);
  const obligations = createDemoObligations(ownerId);

  const mutatedBom = [
    ...bomNodes,
    {
      id: 'bom_fw_drift_test',
      ownerId,
      productId: 'prod_demo_purifier',
      partNumber: 'FW-MCU-MAIN',
      revision: '1.9.0-old',
      name: 'Purifier MCU Firmware Image',
      nodeType: 'firmware' as const,
      quantity: 1,
      unit: 'image',
      lifecycleState: 'active' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  const mutatedObligations = [
    ...obligations,
    {
      id: 'ob_missing_ev',
      ownerId,
      documentId: 'regdoc_eu_cra_2024',
      regCode: 'EU-CRA-2024',
      title: 'Missing Evidence Obligation',
      category: 'Electronics' as const,
      dueDate: '2026-12-15',
      status: 'approved' as const,
      evidenceNotes: '   ',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const audit = buildEvidenceVaultAudit({
    products,
    notices: SEED_RECALL_NOTICES,
    matches: [],
    recallActions: [],
    lifecycleEvents: SAMPLE_LIFECYCLE_EVENTS,
    cyberPassports,
    regulatoryDocuments: SEED_REGULATORY_DOCUMENTS,
    obligations: mutatedObligations,
    requirements,
    bomNodes: mutatedBom,
    referenceDateIso: '2026-12-06T00:00:00.000Z',
  });

  assert.ok(audit.contradictions.some((c) => c.category === 'firmware_revision_mismatch'));
  assert.ok(audit.contradictions.some((c) => c.category === 'unverified_approved_obligation'));
  assert.equal(audit.readinessPillars.length, 5);
  assert.ok(audit.expiryWatch.length >= 1);
  assert.ok(audit.disclosure.includes('never certify'));
});

test('CSV formula neutralization and HTML portfolio dossier prevent script or formula injection', () => {
  assert.equal(sanitizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), `"'${'+SUM(A1:A2)'}"`);
  assert.equal(sanitizeCsvCell('@evil'), `"'@evil"`);
  assert.equal(sanitizeCsvCell('Normal Brand'), '"Normal Brand"');

  const ownerId = 'demo_user';
  const products = createDemoProducts(ownerId);
  products[0].name = '<script>alert(1)</script> Kettle';
  products[0].notes = '=HYPERLINK("http://evil.test")';
  const bomNodes = createDemoBomNodes(ownerId);
  const cyberPassports = createDemoCyberPassports(ownerId);
  const ecos = createDemoEngineeringChanges(ownerId);
  const network = buildSupplierIntelligenceNetwork({
    products,
    bomNodes,
    cyberPassports,
    matches: [],
    ecos,
  });
  const audit = buildEvidenceVaultAudit({
    products,
    notices: SEED_RECALL_NOTICES,
    matches: [],
    recallActions: [],
    lifecycleEvents: SAMPLE_LIFECYCLE_EVENTS,
    cyberPassports,
    regulatoryDocuments: SEED_REGULATORY_DOCUMENTS,
    obligations: createDemoObligations(ownerId),
    requirements: createDemoRequirements(ownerId),
    bomNodes,
    referenceDateIso: '2026-12-06T00:00:00.000Z',
  });

  const csv = generatePortfolioCsvReport({ products, cyberPassports, bomNodes });
  assert.ok(csv.includes('Product Name'));

  const supplierCsv = generateSupplierCsvReport(network);
  assert.ok(supplierCsv.includes('Supplier Name'));

  const html = generatePortfolioHtmlReport({ products, network, audit });
  assert.ok(!html.includes('<script>alert(1)</script>'));
});
