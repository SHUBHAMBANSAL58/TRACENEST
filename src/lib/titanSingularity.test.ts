import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDemoBomNodes,
  createDemoCyberPassports,
  createDemoEngineeringChanges,
  createDemoManufacturingBatches,
  createDemoMaterials,
  createDemoProducts,
  createDemoQualityCases,
  createDemoRequirements,
  createDemoSpareParts,
  createDemoTestLabReports,
  createDemoWorkInstructions,
  SEED_RECALL_NOTICES,
} from './seedData.ts';
import {
  auditCalibrationValidity,
  buildBatchGenealogyTree,
  buildBitemporalFactTimeline,
  buildEvidenceAssuranceCases,
  buildMaterialFlowSankeyData,
  buildQualityDefectPareto,
  buildRequirementVerificationMatrix,
  computeLifecycleTcoComparison,
  evaluateSparePartsCompatibility,
  getCanonicalSchemaRegistry,
  planNexusGraphQuery,
  serializeProductJsonLd,
} from './titanSingularity.ts';

const ownerId = 'demo_consumer_01';
const products = createDemoProducts(ownerId);
const purifier = products.find((p) => p.id === 'prod_demo_purifier')!;
const powerbank = products.find((p) => p.id === 'prod_demo_powerbank')!;
const bomNodes = createDemoBomNodes(ownerId);
const requirements = createDemoRequirements(ownerId);
const materials = createDemoMaterials(ownerId);
const labReports = createDemoTestLabReports(ownerId);
const batches = createDemoManufacturingBatches(ownerId);
const spares = createDemoSpareParts(ownerId);
const qualityCases = createDemoQualityCases(ownerId);
const ecos = createDemoEngineeringChanges(ownerId);
const cyberPassports = createDemoCyberPassports(ownerId);
const workInstructions = createDemoWorkInstructions(ownerId);

test('buildBatchGenealogyTree connects supplier lots, materials, BOM, manufacturing batches, and field events', () => {
  const tree = buildBatchGenealogyTree({
    product: purifier,
    materials,
    bomNodes,
    batches,
    matches: [],
    qualityCases,
  });

  assert.equal(tree.productId, purifier.id);
  assert.ok(tree.nodes.some((n) => n.tier === 'supplier_lot' && n.code === 'LOT-PC-2026-09A'));
  assert.ok(tree.nodes.some((n) => n.tier === 'mfg_batch' && n.code === 'AH-2026-B4'));
  assert.ok(tree.nodes.some((n) => n.tier === 'field_event' && n.code === 'CAPA-2026-011'));
  assert.ok(tree.edges.some((e) => e.label === 'assembled_into'));
});

test('buildRequirementVerificationMatrix enforces Approved != Verified and catches expired equipment calibration', () => {
  const purifierMatrix = buildRequirementVerificationMatrix({
    requirements,
    labReports,
    productId: purifier.id,
    referenceDateIso: '2026-12-07',
  });
  const sbomReq = purifierMatrix.find((r) => r.reqCode === 'REQ-CYB-101')!;
  assert.equal(sbomReq.verificationState, 'verified_with_active_lab_report');
  assert.equal(sbomReq.calibrationValid, true);

  const powerbankMatrix = buildRequirementVerificationMatrix({
    requirements,
    labReports,
    productId: powerbank.id,
    referenceDateIso: '2026-12-07',
  });
  const thermalReq = powerbankMatrix.find((r) => r.reqCode === 'REQ-SAF-201')!;
  assert.equal(thermalReq.approvalStatus, 'approved');
  assert.equal(thermalReq.calibrationValid, false);
  assert.equal(thermalReq.verificationState, 'calibration_expired_gap');

  const untestedApproved = buildRequirementVerificationMatrix({
    requirements: [
      {
        ...requirements[1],
        status: 'approved',
      },
    ],
    labReports: [],
  });
  assert.equal(untestedApproved[0].verificationState, 'untested_approved_gap');
});

test('auditCalibrationValidity detects expired vs active calibration dates', () => {
  const expired = auditCalibrationValidity(labReports[1], '2026-12-07');
  assert.equal(expired.valid, false);
  const active = auditCalibrationValidity(labReports[0], '2026-12-07');
  assert.equal(active.valid, true);
});

test('buildMaterialFlowSankeyData preserves exact mass conservation across nodes and links', () => {
  const sankey = buildMaterialFlowSankeyData({
    productId: purifier.id,
    materials,
    bomNodes,
  });

  assert.equal(sankey.totalMassGrams, 1850 + 145 + 620);
  const col0Mass = sankey.nodes.filter((n) => n.column === 0).reduce((s, n) => s + n.grams, 0);
  const col1Mass = sankey.nodes.filter((n) => n.column === 1).reduce((s, n) => s + n.grams, 0);
  const col2Mass = sankey.nodes.filter((n) => n.column === 2).reduce((s, n) => s + n.grams, 0);

  assert.equal(col0Mass, sankey.totalMassGrams);
  assert.equal(col1Mass, sankey.totalMassGrams);
  assert.equal(col2Mass, sankey.totalMassGrams);
  assert.ok(sankey.unattributedBomCount >= 1);
});

test('evaluateSparePartsCompatibility strictly isolates OEM approved spares from unverified candidates', () => {
  const split = evaluateSparePartsCompatibility(spares, purifier.id);
  assert.equal(split.oemApproved.length, 1);
  assert.equal(split.oemApproved[0].partCode, 'OEM-FLT-H13-300');
  assert.equal(split.unverifiedCandidates.length, 1);
  assert.equal(split.unverifiedCandidates[0].partCode, 'CAND-PM25-OPT2');
});

test('work instructions distinguish approved SOP from unapproved draft instructions', () => {
  const approved = workInstructions.filter((w) => w.approvalStatus === 'approved_sop');
  const drafts = workInstructions.filter((w) => w.approvalStatus === 'draft_unofficial');
  assert.equal(approved.length, 1);
  assert.equal(drafts.length, 1);
});

test('computeLifecycleTcoComparison marks scenarios as SIMULATED and quantifies repair vs replacement', () => {
  const tco = computeLifecycleTcoComparison({
    product: purifier,
    spareParts: spares,
    unitPurchasePriceUsd: 160,
    annualMaintenanceUsd: 30,
    repairServiceLaborUsd: 25,
    productMassKg: 4.5,
    horizonYears: 5,
  });

  assert.equal(tco.statusTier, 'SIMULATED');
  assert.equal(tco.rows.length, 3);
  const repair = tco.rows.find((r) => r.scenarioId === 'repair_extend')!;
  const replace = tco.rows.find((r) => r.scenarioId === 'replace_new')!;
  assert.ok(repair.projectedTotalCostUsd < replace.projectedTotalCostUsd);
  assert.ok(repair.estimatedCo2eKg < replace.estimatedCo2eKg);
});

test('buildEvidenceAssuranceCases separates fileIntegrity, issuerAuthenticity, claimAccuracy, and regulatoryValidity', () => {
  const cases = buildEvidenceAssuranceCases({
    product: purifier,
    cyberPassports,
    labReports,
    materials,
    requirements,
  });

  assert.ok(cases.length >= 3);
  for (const c of cases) {
    assert.ok(c.trustSplit.fileIntegrity.digest.startsWith('tn-fnv64:'));
    assert.equal(c.trustSplit.regulatoryValidity.state, 'not_legally_certified');
  }
});

test('buildQualityDefectPareto, bitemporal timeline, canonical schemas, and JSON-LD serialize cleanly', () => {
  const pareto = buildQualityDefectPareto({ qualityCases, labReports });
  assert.ok(pareto.length >= 2);
  assert.equal(pareto[pareto.length - 1].cumulativePct, 100);

  const timeline = buildBitemporalFactTimeline({
    product: purifier,
    materials,
    batches,
    labReports,
    qualityCases,
    lifecycleEvents: [],
  });
  assert.ok(timeline.length >= 4);
  assert.ok(timeline.every((row) => Boolean(row.validFrom) && Boolean(row.recordedAt)));

  const schemas = getCanonicalSchemaRegistry({
    products: products.length,
    bomNodes: bomNodes.length,
    materials: materials.length,
    labReports: labReports.length,
    cyberPassports: cyberPassports.length,
  });
  assert.equal(schemas.length, 5);

  const jsonLd = JSON.parse(
    serializeProductJsonLd({
      product: purifier,
      bomNodes,
      materials,
      cyberPassport: cyberPassports[0],
    })
  );
  assert.equal(jsonLd['@type'], 'IndividualProduct');
  assert.equal(jsonLd.name, purifier.name);
});

test('planNexusGraphQuery traverses multi-domain records and produces grounded citations', () => {
  const retrieval = planNexusGraphQuery({
    query: 'Why is PM2.5 sensor single-source risk impacting ECO-2026-014 and CAPA-2026-011?',
    productId: purifier.id,
    products,
    bomNodes,
    requirements,
    ecos,
    qualityCases,
    materials,
    labReports,
    batches,
    notices: SEED_RECALL_NOTICES,
    matches: [],
  });

  assert.ok(retrieval.matchedNodes.length >= 4);
  assert.ok(retrieval.traversedEdges.length >= 2);
  assert.ok(retrieval.citations.includes('bom:SNS-LASER-P3'));
  assert.ok(retrieval.citations.includes('eco:ECO-2026-014'));
  assert.ok(retrieval.citations.includes('quality:CAPA-2026-011'));
});
