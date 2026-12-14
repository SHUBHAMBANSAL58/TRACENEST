import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPassportCompletenessStats,
  buildRecallRadarPlotPoints,
  computeProductIdentifierReadiness,
} from './recallRadarViz';
import { createDemoProducts, SEED_RECALL_NOTICES } from './seedData';
import type { PublicProductPassport } from '../types/tracenest';

test('buildRecallRadarPlotPoints assigns confirmed, potential, and registry rings deterministically', () => {
  const products = createDemoProducts('demo_owner');
  const publishedNotices = SEED_RECALL_NOTICES.filter(
    (n) => n.status === 'published' && n.verificationStatus === 'verified',
  );

  const firstRun = buildRecallRadarPlotPoints(publishedNotices, products);
  const secondRun = buildRecallRadarPlotPoints(publishedNotices, products);

  assert.equal(firstRun.points.length, publishedNotices.length);
  assert.deepEqual(
    firstRun.points.map((p) => ({ id: p.notice.id, ring: p.ring, x: p.x, y: p.y })),
    secondRun.points.map((p) => ({ id: p.notice.id, ring: p.ring, x: p.x, y: p.y })),
  );
  assert.ok(firstRun.confirmedCount >= 1);
  assert.equal(
    firstRun.confirmedCount + firstRun.potentialCount + firstRun.registryOnlyCount,
    publishedNotices.length,
  );
  for (const point of firstRun.points) {
    assert.ok(point.x >= 20 && point.x <= 380);
    assert.ok(point.y >= 20 && point.y <= 380);
    assert.ok(point.radiusRatio >= 0.2 && point.radiusRatio <= 0.92);
  }
});

test('buildPassportCompletenessStats counts disclosed vs withheld fields without fabricating safety claims', () => {
  const passport: PublicProductPassport = {
    shareId: 'share_demo_1',
    productId: 'prod_1',
    ownerId: 'demo_owner',
    name: 'AeroPure Hepa Pro',
    brand: 'AeroPure',
    category: 'Electrical appliances',
    modelNumber: 'AP-900',
    warrantyStatusLabel: 'Documented active (120 day(s) remaining)',
    highestMatchStatus: 'no_match',
    updatedAt: '2026-06-01T00:00:00Z',
  };

  const summary = buildPassportCompletenessStats(passport);
  assert.equal(summary.disclosedCount, 3);
  assert.equal(summary.totalOptionalFields, 5);
  assert.equal(summary.completenessPct, 60);
  assert.deepEqual(summary.disclosedLabels, ['Model Number', 'Warranty Status', 'Safety Match Status']);
  assert.deepEqual(summary.withheldLabels, ['Batch / Lot Code', 'Collection / Room']);
});

test('computeProductIdentifierReadiness counts registered recall-matching fields accurately', () => {
  const products = createDemoProducts('demo_owner');
  const full = computeProductIdentifierReadiness({
    ...products[0],
    modelNumber: 'VG-100',
    batchNumber: 'BATCH-1',
    serialNumber: 'SN-1234',
    warrantyExpiryDate: '2027-01-01',
  });
  assert.equal(full.presentCount, 4);
  assert.equal(full.missingFields.length, 0);

  const sparse = computeProductIdentifierReadiness({
    ...products[0],
    modelNumber: 'VG-100',
    batchNumber: '',
    lotNumber: '',
    serialNumber: '',
    warrantyExpiryDate: '',
  });
  assert.equal(sparse.presentCount, 1);
  assert.deepEqual(sparse.missingFields, ['Batch / Lot', 'Serial', 'Warranty']);
});
