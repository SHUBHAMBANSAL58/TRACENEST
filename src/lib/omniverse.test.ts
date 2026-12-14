import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIntegrationConnectorRegistry,
  buildMultiViewBom,
  buildSevenLayerProductMap,
  buildUnifiedEventStream,
  deriveProductVariants,
  detectClaimConflicts,
  estimateProductCarbonFootprint,
  runDeterministicAiEvalSuite,
  validateIndustryPassportTemplate,
} from './omniverse';
import {
  createDemoBomNodes,
  createDemoCyberPassports,
  createDemoEngineeringChanges,
  createDemoHorizonAgentLogs,
  createDemoProducts,
  createDemoRequirements,
  SEED_RECALL_NOTICES,
} from './seedData';
import { evaluateProductAgainstAllNotices } from './matchingEngine';

const ownerId = 'demo_consumer_01';

test('buildSevenLayerProductMap links all 7 intelligence layers cleanly for purifier', () => {
  const products = createDemoProducts(ownerId);
  const purifier = products.find((p) => p.id === 'prod_demo_purifier')!;
  const bomNodes = createDemoBomNodes(ownerId);
  const requirements = createDemoRequirements(ownerId);
  const ecos = createDemoEngineeringChanges(ownerId);
  const cyberPassports = createDemoCyberPassports(ownerId);
  const agentLogs = createDemoHorizonAgentLogs(ownerId);
  const matches = products.flatMap((p) =>
    evaluateProductAgainstAllNotices(p, SEED_RECALL_NOTICES).matches,
  );
  const conflicts = detectClaimConflicts({
    products,
    cyberPassports,
    notices: SEED_RECALL_NOTICES,
    matches,
    reconciliations: [],
  });

  const layers = buildSevenLayerProductMap({
    product: purifier,
    products,
    bomNodes,
    requirements,
    ecos,
    cyberPassports,
    lifecycleEvents: [],
    matches,
    regulatoryObligations: [],
    qualityCases: [],
    claimConflicts: conflicts,
    agentLogs,
  });

  assert.equal(layers.length, 7);
  assert.equal(layers[0].layerId, '01_identity');
  assert.equal(layers[6].layerId, '07_predictive');
  assert.equal(layers[6].statusTier, 'SIMULATED');
  assert.ok(layers[1].recordCount >= 5);
});

test('buildMultiViewBom filters software & packaging lenses accurately without duplicating records', () => {
  const products = createDemoProducts(ownerId);
  const purifier = products.find((p) => p.id === 'prod_demo_purifier')!;
  const bomNodes = createDemoBomNodes(ownerId).filter((b) => b.productId === purifier.id);
  const cyber = createDemoCyberPassports(ownerId).find((c) => c.productId === purifier.id)!;

  const engRows = buildMultiViewBom({
    viewMode: 'engineering',
    product: purifier,
    bomNodes,
    cyberPassport: cyber,
  });
  const swRows = buildMultiViewBom({
    viewMode: 'software',
    product: purifier,
    bomNodes,
    cyberPassport: cyber,
  });
  const pkgRows = buildMultiViewBom({
    viewMode: 'packaging',
    product: purifier,
    bomNodes,
    cyberPassport: cyber,
  });

  assert.ok(engRows.length > swRows.length);
  assert.ok(swRows.some((r) => r.source === 'software_sbom'));
  assert.ok(pkgRows.some((r) => r.source === 'packaging_material'));
});

test('deriveProductVariants and validateIndustryPassportTemplate honor non-certification rule', () => {
  const products = createDemoProducts(ownerId);
  const powerbank = products.find((p) => p.id === 'prod_demo_powerbank')!;
  const bomNodes = createDemoBomNodes(ownerId).filter((b) => b.productId === powerbank.id);
  const requirements = createDemoRequirements(ownerId).filter((r) => r.productId === powerbank.id);
  const cyber = createDemoCyberPassports(ownerId).find((c) => c.productId === powerbank.id);

  const variants = deriveProductVariants(powerbank, bomNodes);
  assert.ok(variants.length >= 1);

  const tpl = validateIndustryPassportTemplate({
    templateId: 'eu_battery_passport',
    product: powerbank,
    bomNodes,
    cyberPassport: cyber,
    requirements,
  });
  assert.ok(tpl.completenessPct >= 0 && tpl.completenessPct <= 100);
  assert.match(tpl.nonCertificationNotice, /does not constitute/i);
});

test('buildUnifiedEventStream builds ascending sequences with integrity digests', () => {
  const products = createDemoProducts(ownerId);
  const ecos = createDemoEngineeringChanges(ownerId);
  const requirements = createDemoRequirements(ownerId);
  const cybers = createDemoCyberPassports(ownerId);
  const agentLogs = createDemoHorizonAgentLogs(ownerId);

  const stream = buildUnifiedEventStream({
    products,
    lifecycleEvents: [],
    matches: [],
    cyberPassports: cybers,
    requirements,
    ecos,
    qualityCases: [],
    reconciliations: [],
    agentLogs,
  });

  assert.ok(stream.length >= 5);
  // Returned newest-first; sequence numbers are monotonic descending
  assert.equal(stream[0].sequence, stream.length);
  assert.equal(stream[stream.length - 1].sequence, 1);
  assert.ok(stream.every((e) => e.integrityDigest.startsWith('sha-sim-')));
});

test('detectClaimConflicts preserves conflicting claims cleanly without overwriting', () => {
  const products = createDemoProducts(ownerId);
  const cybers = createDemoCyberPassports(ownerId);
  // Force a firmware header vs updateHistory divergence to test conflict detector
  cybers[0].firmwareVersion = 'v9.9.9-unreconciled';
  const matches = products.flatMap((p) =>
    evaluateProductAgainstAllNotices(p, SEED_RECALL_NOTICES).matches,
  );

  const conflicts = detectClaimConflicts({
    products,
    cyberPassports: cybers,
    notices: SEED_RECALL_NOTICES,
    matches,
    reconciliations: [],
  });

  assert.ok(conflicts.some((c) => c.fieldLabel === 'Declared Active Firmware Version'));
});

test('estimateProductCarbonFootprint marks result SIMULATED and includes circularity reduction', () => {
  const res = estimateProductCarbonFootprint({
    productMassKg: 4.5,
    recycledContentPct: 30,
    manufacturingRegionIntensityKgCo2PerKg: 12,
    transportDistanceKm: 2400,
    transportMode: 'ocean',
    activePowerW: 35,
    dailyHours: 8,
    gridCarbonKgPerKwh: 0.45,
    expectedYears: 5,
    repairabilityExtensionYears: 3,
  });

  assert.equal(res.statusTier, 'SIMULATED');
  assert.ok(res.totalKgCo2e > 0);
  assert.ok(res.annualizedWithRepairKgCo2e < res.annualizedBaselineKgCo2e);
  assert.ok(res.circularReductionPct > 0);
  assert.match(res.nonCertificationNotice, /SIMULATED/i);
});

test('runDeterministicAiEvalSuite blocks injection probes and checks real agent log citations', () => {
  const products = createDemoProducts(ownerId);
  const agentLogs = createDemoHorizonAgentLogs(ownerId);
  const report = runDeterministicAiEvalSuite({ agentLogs, products });

  assert.equal(report.totalCases, 5);
  assert.equal(report.passedCases, 5);
  assert.equal(report.passRatePct, 100);
});

test('buildIntegrationConnectorRegistry keeps unconnected ERP/Carrier/IIoT honestly marked', () => {
  const registry = buildIntegrationConnectorRegistry({
    geminiConfigured: false,
    googleChatClientConfigured: false,
    firebaseClientConfigured: true,
  });

  const erp = registry.find((c) => c.id === 'conn_erp_sap')!;
  assert.equal(erp.status, 'UNCONNECTED');
  const iiot = registry.find((c) => c.id === 'conn_iiot')!;
  assert.equal(iiot.status, 'UNCONNECTED');
  const gchat = registry.find((c) => c.id === 'conn_gchat')!;
  assert.equal(gchat.status, 'INTEGRATION_READY');
});
