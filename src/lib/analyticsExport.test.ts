import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRecallAndInventoryAnalyticsCsv,
  buildRecallInventoryAnalyticsReport,
  formatAnalyticsCsvFilename,
} from './analyticsExport';
import { createDemoProducts, SEED_RECALL_NOTICES } from './seedData';

const DEMO_PRODUCTS = createDemoProducts('user_analytics_test');

test('buildRecallInventoryAnalyticsReport aggregates inventory, warranty, and recall notice metrics', () => {
  const report = buildRecallInventoryAnalyticsReport({
    products: DEMO_PRODUCTS,
    notices: SEED_RECALL_NOTICES,
    referenceDateIso: '2026-12-10',
  });

  assert.equal(report.summary.totalProducts, 4);
  assert.equal(report.summary.confirmedMatches, 1);
  assert.equal(report.summary.potentialMatches, 1);
  assert.equal(report.summary.clearProducts, 2);
  // Only 3 published notices in SEED_RECALL_NOTICES (4th is pending_verification)
  assert.equal(report.summary.publishedNoticesCount, 3);
  assert.ok(report.categories.some((c) => c.category === 'Electrical appliances' && c.productCount === 3));
  assert.ok(report.authorities.length >= 2);
  assert.equal(report.productLedger.length, 4);
  const kettleLedger = report.productLedger.find((r) => r.productId === 'prod_demo_kettle');
  assert.ok(kettleLedger);
  assert.ok(kettleLedger.matchedNoticeCodes.includes('SEED-BIS-2026-014'));
});

test('buildRecallAndInventoryAnalyticsCsv neutralizes CSV formula injection and writes all sections', () => {
  const injectedProduct = {
    ...DEMO_PRODUCTS[0],
    id: 'prod_formula',
    name: '=CMD("calc")',
    brand: '+MaliciousBrand',
    serialNumber: '@SUM(A1:A9)',
  };

  const report = buildRecallInventoryAnalyticsReport({
    products: [injectedProduct],
    notices: SEED_RECALL_NOTICES,
    referenceDateIso: '2026-12-10',
  });

  const csv = buildRecallAndInventoryAnalyticsCsv(report, { includeBom: true });
  assert.ok(csv.startsWith('\uFEFFSECTION,'));
  assert.ok(csv.includes('Category Analytics'));
  assert.ok(csv.includes('Warranty Analytics'));
  assert.ok(csv.includes('Authority Analytics'));
  assert.ok(csv.includes('Product Safety Ledger'));
  assert.ok(csv.includes('Published Notices'));
  assert.ok(csv.includes("'=CMD"));
  assert.ok(csv.includes("'+MaliciousBrand"));
  assert.ok(csv.includes("'@SUM(A1:A9)"));

  const filename = formatAnalyticsCsvFilename('tracenest-analytics', new Date('2026-12-11T00:00:00Z'));
  assert.equal(filename, 'tracenest-analytics-2026-12-11.csv');
});
