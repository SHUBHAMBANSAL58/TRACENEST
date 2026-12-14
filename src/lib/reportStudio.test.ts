import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGroundedDashboardIntelligenceSnapshot,
  evaluateHypotheticalScenario,
  formatReportAsCsv,
  formatReportAsMarkdown,
  generateStructuredIntelligenceReport,
  normalizeReportType,
} from './reportStudio';
import {
  createDemoBomNodes,
  createDemoCyberPassports,
  createDemoEvidenceRecords,
  createDemoProducts,
  SEED_RECALL_NOTICES,
} from './seedData';

test('buildGroundedDashboardIntelligenceSnapshot extracts confirmed alerts and missing identifiers honestly', () => {
  const products = createDemoProducts('demo_owner');
  const notices = SEED_RECALL_NOTICES;
  const evidence = createDemoEvidenceRecords('demo_owner');
  const passports = createDemoCyberPassports('demo_owner');

  const snapshot = buildGroundedDashboardIntelligenceSnapshot({
    products,
    notices,
    evidenceRecords: evidence,
    cyberPassports: passports,
    nowMs: Date.parse('2026-06-01T00:00:00Z'),
  });

  assert.ok(snapshot.highlights.length >= 1 && snapshot.highlights.length <= 4);
  assert.ok(snapshot.highlights.some((h) => h.severity === 'critical' && h.sourceRef.startsWith('product:')));
  assert.match(snapshot.honestDisclosure, /unverified records/i);

  const emptySnapshot = buildGroundedDashboardIntelligenceSnapshot({
    products: [],
    notices: [],
  });
  assert.equal(emptySnapshot.attentionCount, 0);
  assert.equal(emptySnapshot.highlights[0].id, 'portfolio:nominal');
});

test('generateStructuredIntelligenceReport covers all 5 report types with citations and Markdown export', () => {
  const products = createDemoProducts('demo_owner');
  const notices = SEED_RECALL_NOTICES;
  const evidence = createDemoEvidenceRecords('demo_owner');
  const bomNodes = createDemoBomNodes('demo_owner');

  for (const reportType of [
    'portfolio_intelligence',
    'recall_investigation',
    'data_quality_audit',
    'product_provenance',
    'product_comparison',
  ] as const) {
    const report = generateStructuredIntelligenceReport({
      reportType,
      products,
      notices,
      evidenceRecords: evidence,
      bomNodes,
      selectedProductId: products[0]?.id,
      comparisonProductIds: products.slice(0, 2).map((p) => p.id),
      nowIso: '2026-08-01T12:00:00Z',
    });

    assert.ok(report.title.length > 5);
    assert.ok(report.verifiedFacts.length >= 2);
    assert.ok(report.honestGuarantee.length > 10);

    const md = formatReportAsMarkdown(report);
    assert.match(md, /## Verified Facts/);
    assert.match(md, /## Disclosed Data Gaps/);
    assert.match(md, /Honesty & Provenance Notice/);

    const csv = formatReportAsCsv(report);
    assert.match(csv, /^"Section","Label","Value","SourceReference"/);
    assert.match(csv, /"Verified Fact"/);
  }
});

test('normalizeReportType maps deep-link aliases and supports pinned Investigation Tray scoping + CSV formula safety', () => {
  assert.equal(normalizeReportType('recall_investigation'), 'recall_investigation');
  assert.equal(normalizeReportType('supply_chain_risk'), 'portfolio_intelligence');
  assert.equal(normalizeReportType('warranty_audit'), 'portfolio_intelligence');
  assert.equal(normalizeReportType('product_safety_summary'), 'product_provenance');
  assert.equal(normalizeReportType('unknown_value'), 'portfolio_intelligence');

  const products = createDemoProducts('demo_owner');
  const target = products[0];
  const scopedReport = generateStructuredIntelligenceReport({
    reportType: 'portfolio_intelligence',
    products,
    notices: SEED_RECALL_NOTICES,
    pinnedTrayItems: [
      {
        id: `product:${target.id}`,
        kind: 'product',
        label: target.name,
        sublabel: '=HYPERLINK("https://evil.test","Check")',
        to: `/vault/${target.id}`,
        pinnedAt: '2026-08-01T00:00:00Z',
      },
    ],
  });

  assert.match(scopedReport.executiveSummary, /Scoped to 1 pinned Investigation Tray/);
  assert.ok(scopedReport.verifiedFacts.some((f) => f.sourceRef === `tray:product:${target.id}`));
  const itemsFact = scopedReport.verifiedFacts.find((f) => f.label === 'Registered Portfolio Items');
  assert.equal(itemsFact?.value, '1');

  const csv = formatReportAsCsv(scopedReport);
  // Neutralize formula-leading text if present in first column/value
  assert.ok(!csv.includes('"=HYPERLINK'));
});

test('evaluateHypotheticalScenario models what-if impacts with explicit hypothetical disclosure', () => {
  const products = createDemoProducts('demo_owner');
  products[2] = { ...products[2], serialNumber: '', batchNumber: '' };
  const bomNodes = createDemoBomNodes('demo_owner');
  const targetSupplier = bomNodes.find((b) => b.supplierName)?.supplierName || 'Volta';

  const result = evaluateHypotheticalScenario({
    products,
    bomNodes,
    input: {
      targetSupplierName: targetSupplier,
      simulateRecallBatchExpansionPct: 25,
      simulateIdentifierBackfillPct: 100,
    },
  });

  assert.equal(result.isHypothetical, true);
  assert.match(result.disclaimer, /Hypothetical what-if simulation/i);
  assert.ok(result.projectedAmbiguousProductsAfterBackfill <= result.baselineAmbiguousProducts);
  assert.ok(result.projectedRecallExposedCount >= result.baselineRecallExposedCount);
  assert.equal(result.impactNotes.length, 3);
});
