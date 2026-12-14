import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRecallInventoryAnalyticsReport } from './analyticsExport';
import {
  AVERY_LABEL_SPECS,
  buildRecallAndInventoryAnalyticsPdfDocument,
  computeAverySlotCoordinate,
} from './pdfGenerators';
import { createDemoProducts, SEED_RECALL_NOTICES } from './seedData';

test('AVERY_LABEL_SPECS defines standard 5160, 5163, and 5164 dimensions', () => {
  assert.equal(AVERY_LABEL_SPECS['5160'].cols * AVERY_LABEL_SPECS['5160'].rows, 30);
  assert.equal(AVERY_LABEL_SPECS['5163'].cols * AVERY_LABEL_SPECS['5163'].rows, 10);
  assert.equal(AVERY_LABEL_SPECS['5164'].cols * AVERY_LABEL_SPECS['5164'].rows, 6);
});

test('computeAverySlotCoordinate wraps pages and aligns grid slots accurately', () => {
  const first = computeAverySlotCoordinate(0, '5160');
  assert.equal(first.pageIndex, 0);
  assert.equal(first.col, 0);
  assert.equal(first.row, 0);
  assert.equal(first.xPt, AVERY_LABEL_SPECS['5160'].marginLeftPt);

  const secondRowFirstCol = computeAverySlotCoordinate(3, '5160');
  assert.equal(secondRowFirstCol.col, 0);
  assert.equal(secondRowFirstCol.row, 1);

  const secondPageFirst = computeAverySlotCoordinate(30, '5160');
  assert.equal(secondPageFirst.pageIndex, 1);
  assert.equal(secondPageFirst.col, 0);
  assert.equal(secondPageFirst.row, 0);
});

test('buildRecallAndInventoryAnalyticsPdfDocument produces a valid multi-section PDF document', () => {
  const report = buildRecallInventoryAnalyticsReport({
    products: createDemoProducts('user_pdf_test'),
    notices: SEED_RECALL_NOTICES,
    referenceDateIso: '2026-12-11',
  });
  const built = buildRecallAndInventoryAnalyticsPdfDocument(report);
  assert.equal(built.filename, 'tracenest-recall-inventory-analytics-2026-12-11.pdf');
  assert.ok(built.pageCount >= 1);
  const rawString = built.doc.output('datauristring');
  assert.ok(rawString.startsWith('data:application/pdf'));
});

